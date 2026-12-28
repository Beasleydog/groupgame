import { apart, Body, ghosts, overlaps, type Dim, type Rect } from './body.ts';

/**
 * Moves bodies one pixel at a time and resolves pushing, carrying and stacking on the way.
 * Slower than a swept solver on paper, but a level has a few dozen bodies, and every step is
 * exact: seven people in a tower on a moving platform behave.
 */
/** Bodies are filed in columns this wide, and in every column they come within MARGIN of. */
const COLUMN = 256, MARGIN = 200, NONE: readonly Body[] = [];

export class Physics {
  readonly bodies: Body[] = [];
  /** Lists are replaced, never changed, so a loop over one is safe while things move. All in the order of `bodies`. */
  private readonly columns = new Map<number, readonly Body[]>();
  private added = 0;
  /** While an entity or player acts, queries only see the dimension it is in. */
  view: { dim?: Dim } = {};
  /** Called when something is squashed between a kinematic body and something immovable. */
  onCrush: (victim: Body, by: Body) => void = () => {};

  add(b: Body) { this.bodies.push(b); b.order = this.added++; b.index = this; this.moved(b); return b; }
  remove(b: Body) {
    const i = this.bodies.indexOf(b);
    if (i < 0) return;
    this.bodies.splice(i, 1);
    for (let k = b.from; k <= b.to; k++) this.leave(k, b);
    b.index = null; b.from = 0; b.to = -1;
  }

  /** Everything that could touch r, and some that cannot: a level is long, and most of it is far away. */
  near(r: Rect): readonly Body[] {
    if (r.w > MARGIN * 2 - 4) return this.bodies;
    return this.columns.get(Math.floor((r.x + r.w / 2) / COLUMN)) ?? NONE;
  }
  moved(b: Body) {
    const from = Math.floor((b.x - MARGIN) / COLUMN), to = Math.floor((b.x + b.w + MARGIN) / COLUMN);
    if (from === b.from && to === b.to) return;
    for (let k = b.from; k <= b.to; k++) if (k < from || k > to) this.leave(k, b);
    for (let k = from; k <= to; k++) {
      if (k >= b.from && k <= b.to) continue;
      const old = this.columns.get(k) ?? NONE, at = old.findIndex((o) => o.order > b.order);
      this.columns.set(k, at < 0 ? [...old, b] : [...old.slice(0, at), b, ...old.slice(at)]);
    }
    b.from = from; b.to = to;
  }
  private leave(k: number, b: Body) { this.columns.set(k, this.columns.get(k)!.filter((o) => o !== b)); }

  beginTick() {
    for (const b of this.bodies) {
      b.movedX = b.movedY = b.carriedX = b.carriedY = 0;
      b.pushLeft = b.pushRight = 0;
    }
  }

  /** Move by a possibly fractional distance. Returns false if something stopped it. */
  moveX(b: Body, dx: number): boolean {
    b.rx += dx;
    let n = Math.round(b.rx);
    b.rx -= n;
    const s = Math.sign(n);
    while (n !== 0) {
      if (!this.stepX(b, s)) { b.rx = 0; return false; }
      n -= s;
    }
    return true;
  }

  moveY(b: Body, dy: number): boolean {
    b.ry += dy;
    let n = Math.round(b.ry);
    b.ry -= n;
    const s = Math.sign(n);
    while (n !== 0) {
      if (!this.stepY(b, s)) { b.ry = 0; return false; }
      n -= s;
    }
    return true;
  }

  private stepX(b: Body, s: number, depth = 0): boolean {
    if (depth > 24) return false;
    const next: Rect = { x: b.x + s, y: b.y, w: b.w, h: b.h };
    if (b.solid || b.dynamic) {
      for (const o of this.near(b)) {
        if (!this.blocks(b, o, next) || (o.oneWay && b.dynamic)) continue;
        if (b.oneWay && !b.dynamic) continue;
        // A lip of a pixel or two, where a bridge meets the ground, is not a wall.
        if (b.dynamic && !o.dynamic && depth === 0 && b.vy >= 0 && b.bottom - o.y > 0 && b.bottom - o.y <= 2) {
          let up = b.bottom - o.y;
          while (up > 0 && this.stepY(b, -1)) up--;
          if (!up) return this.stepX(b, s, 1);
        }
        if (!this.shove(b, o, s, depth)) {
          if (!b.dynamic && o.dynamic) { this.onCrush(o, b); if (!o.active) continue; }
          return false;
        }
      }
    }
    const riders = b.solid && !b.slick ? this.ridersOf(b) : [];
    b.x += s; b.movedX += s;
    for (const r of riders) {
      // Standing on two moving things must not move you twice as far.
      if (Math.abs(b.movedX) > Math.abs(r.carriedX) || Math.sign(r.carriedX) === -s) {
        if (this.stepX(r, s, depth + 1)) r.carriedX += s;
      }
    }
    return true;
  }

  /** Can b, moving in direction s, move o out of the way by one pixel? */
  private shove(b: Body, o: Body, s: number, depth: number): boolean {
    if (!o.dynamic) return false;
    if (b.dynamic) {
      if (!o.pushable) return false;
      if ((s > 0 ? o.pushRight : o.pushLeft) < 1) return false;
      if (!this.stepX(o, s, depth + 1)) return false;
      if (s > 0) o.pushRight--; else o.pushLeft--;
      o.lastPusher = b;
      return true;
    }
    return this.stepX(o, s, depth + 1); // movers push anything that can move
  }

  private stepY(b: Body, s: number, depth = 0): boolean {
    if (depth > 24) return false;
    const next: Rect = { x: b.x, y: b.y + s, w: b.w, h: b.h };
    if (b.solid || b.dynamic) {
      for (const o of this.near(b)) {
        if (!this.blocks(b, o, next)) continue;
        if (o.oneWay && !(s > 0 && b.bottom <= o.y)) continue;
        if (b.oneWay && !(s < 0 && o.bottom <= b.y)) continue;
        const canMove = o.dynamic && (!b.dynamic || s < 0) && this.stepY(o, s, depth + 1);
        if (!canMove) {
          if (!b.dynamic && o.dynamic) { this.onCrush(o, b); if (!o.active) continue; }
          return false;
        }
      }
    }
    const riders = s > 0 && b.solid ? this.ridersOf(b) : [];
    b.y += s; b.movedY += s;
    for (const r of riders) {
      // Something shooting upwards should leave the thing it was standing on.
      if (r.vy < 0) continue;
      if (Math.abs(b.movedY) > Math.abs(r.carriedY) && this.stepY(r, s, depth + 1)) r.carriedY += s;
    }
    return true;
  }

  /** Would b hit o at `next`? Bodies that already overlap never block, so nothing gets stuck. */
  private blocks(b: Body, o: Body, next: Rect): boolean {
    // Doors and lifts slide through the scenery; only things that can move get in their way.
    if (!b.dynamic && !o.dynamic) return false;
    return o !== b && o.active && o.solid && overlaps(next, o) && !overlaps(b, o) && !ghosts(b, o);
  }

  ridersOf(b: Body): Body[] {
    const out: Body[] = [];
    for (const o of this.near(b)) {
      if (o !== b && o.active && o.dynamic && o.bottom === b.y && o.x < b.right && o.right > b.x && !ghosts(b, o)) out.push(o);
    }
    return out;
  }

  /** Everything stacked on b, directly or on top of someone who is. */
  loadOn(b: Body, seen = new Set<Body>()): Set<Body> {
    for (const r of this.ridersOf(b)) if (!seen.has(r)) { seen.add(r); this.loadOn(r, seen); }
    return seen;
  }

  /** What b is standing on, if anything. */
  groundUnder(b: Body): Body | null {
    let best: Body | null = null;
    for (const o of this.near(b)) {
      if (o === b || !o.active || !o.solid || o.y !== b.bottom || o.x >= b.right || o.right <= b.x || ghosts(b, o)) continue;
      if (!best || Math.min(o.right, b.right) - Math.max(o.x, b.x) > Math.min(best.right, b.right) - Math.max(best.x, b.x)) best = o;
    }
    return best;
  }

  /** Is there something above b to stand on, for somebody the wrong way up? */
  ceilingOver(b: Body): boolean {
    return this.near(b).some((o) => o !== b && o.active && o.solid && !o.oneWay && o.bottom === b.y && o.x < b.right && o.right > b.x && !ghosts(b, o));
  }

  /** Solid bodies touching b's side in direction s. */
  beside(b: Body, s: number): Body[] {
    const probe = { x: s > 0 ? b.right : b.x - 1, y: b.y, w: 1, h: b.h };
    return this.near(probe).filter((o) => o !== b && o.active && o.solid && !o.oneWay && overlaps(probe, o) && !ghosts(b, o));
  }

  query(r: Rect, pred: (b: Body) => boolean = () => true): Body[] {
    return this.near(r).filter((b) => b.active && !apart(b, this.view) && overlaps(r, b) && pred(b));
  }

  isFree(r: Rect, ignore: Body[] = []): boolean {
    return !this.near(r).some((b) => b.active && b.solid && !b.oneWay && !apart(b, this.view) && !ignore.includes(b) && overlaps(r, b));
  }
}
