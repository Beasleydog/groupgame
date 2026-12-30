import type { World } from '../game/core/world';
import type { Rect } from '../game/core/body';
import { INK } from '../game/core/gfx';
import { Checkpoint } from '../game/entities/checkpoint';
import { Sign } from '../game/entities/sign';

/** Seconds of standing still before the name comes up, and how long it takes to. */
const WAIT = 0.35, FADE = 0.18;
/** Seconds between looking for a better place. */
const THINK = 0.25;
/** `x`, `y`: their feet. */
export interface Tag { slot: number; x: number; y: number; text: string; color: string }
/** Somewhere a name had better not be, and how bad it is there. */
export type Taken = Rect & { cost: number };
/** What the names have to stay inside, and how big a unit is on the screen. */
export interface Area { left: number; right: number; top: number; bottom: number; scale: number }
type Point = { x: number; y: number };

/** The room somebody takes up, ears and all. */
const body = (t: Point): Rect => ({ x: t.x - 18, y: t.y - 54, w: 36, h: 56 });
const shared = (a: Rect, b: Rect) => Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x)) * Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
/** Which way a name is from the chest of its owner. */
const angle = (o: Point) => Math.atan2(o.y + 22, o.x);
/** Whether the line from a to b goes through r. */
function through(a: Point, b: Point, r: Rect) {
  for (let i = 1; i < 8; i++) {
    const x = a.x + ((b.x - a.x) * i) / 8, y = a.y + ((b.y - a.y) * i) / 8;
    if (x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h) return true;
  }
  return false;
}
/**
 * The middle of each name, relative to the feet of who it belongs to: the nearest place around them that covers nothing.
 * People in a crowd get theirs in different directions, but no further away for it than that is worth.
 * `was` is where they are now, which they keep unless somewhere else is clearly better.
 */
export function place(tags: readonly (Tag & { w: number; h: number })[], taken: readonly Taken[], area: Area, was: ReadonlyMap<number, Point> = new Map()): Point[] {
  const box = (t: { x: number; y: number; w: number; h: number }, o: Point): Rect => ({ x: t.x + o.x - t.w / 2, y: t.y + o.y - t.h / 2, w: t.w, h: t.h });
  const at: (Point | undefined)[] = tags.map((t) => was.get(t.slot));
  const cost = (i: number, o: Point) => {
    const t = tags[i], b = box(t, o), whole = t.w * t.h, mid = { x: t.x + o.x, y: t.y + o.y }, chest = { x: t.x, y: t.y - 22 };
    // Up is where one looks first.
    let c = Math.hypot(o.x, (o.y + 26) * 1.15) + (o.y > 0 ? 12 : 0);
    const out = whole - shared(b, { x: area.left, y: area.top, w: area.right - area.left, h: area.bottom - area.top });
    c += (out / whole) * 3000;
    for (const r of taken) { const s = shared(b, r); if (s) c += r.cost * (0.25 + s / Math.min(whole, r.w * r.h)); }
    tags.forEach((q, j) => {
      const person = body(q);
      if (shared(b, person)) c += 700;
      if (j === i) return;
      if (through(mid, chest, person)) c += 90;
      // Nobody should think it is somebody else's.
      if (Math.hypot(mid.x - q.x, mid.y - q.y + 22) < Math.hypot(o.x, o.y + 22)) c += 45;
      const p = at[j];
      if (!p) return;
      // Fanned out: names of people close together point away from each other.
      if (Math.hypot(q.x - t.x, q.y - t.y) < 150) {
        const between = Math.abs(Math.atan2(Math.sin(angle(o) - angle(p)), Math.cos(angle(o) - angle(p))));
        c += 26 * (1 - between / Math.PI) ** 2;
      }
      const other = box(q, p);
      if (shared(b, { x: other.x - 4, y: other.y - 3, w: other.w + 8, h: other.h + 6 })) c += 1500;
      if (through(mid, chest, other) || through({ x: q.x + p.x, y: q.y + p.y }, { x: q.x, y: q.y - 22 }, b)) c += 120;
    });
    return c;
  };
  for (let round = 0; round < 3; round++) tags.forEach((t, i) => {
    const old = at[i];
    let best = old, least = old ? cost(i, old) - 30 : Infinity;
    const over = -56 - t.h / 2, under = 6 + t.h / 2;
    const beside = 22 + t.w / 2, row = t.h + 5;
    for (const y of [over, over - row * 0.5, over - row, over - row * 1.5, over - row * 2, over - row * 3, over - row * 4, -46, -24, under, under + row * 0.5, under + row, under + row * 2])
      for (const x of [0, 12, 25, 40, 55, 75, 100, 130, 165, 200, beside, beside + 20]) for (const s of x ? [-1, 1] : [1]) {
        const o = { x: x * s, y }, c = cost(i, o);
        if (c < least) { least = c; best = o; }
      }
    at[i] = best;
  });
  return at as Point[];
}

/** Everything in a level that is worth seeing. */
export function sights(w: World, dim: number, area: Area): Taken[] {
  const all: Taken[] = [], add = (x: number, y: number, wide: number, high: number, cost: number) => {
    if (x < area.right && x + wide > area.left && y < area.bottom && y + high > area.top) all.push({ x, y, w: wide, h: high, cost });
  };
  for (const e of w.entities) {
    if (e.dim !== undefined && e.dim !== dim) continue;
    if (e instanceof Sign) {
      const lines = e.props.text.split('\n');
      add(e.props.x, e.props.y - 20, Math.max(...lines.map((l) => l.length)) * 14, lines.length * 30 + 10, 300);
      continue;
    }
    // A flag is a lot taller than where it stands.
    if (e instanceof Checkpoint) { add(e.props.x - 10, e.props.y - 135, 80, 135, 300); continue; }
    for (const b of e.bodies) if (b.active) add(b.x - 4, b.y - 4, b.w + 8, b.h + 8, 400);
    // Most have a place and a size, and are drawn standing on it. Whole regions of wind and such are not in the way.
    const { x, y, w: wide = 40, h: high = 0 } = e.props as Partial<Rect>;
    if (typeof x !== 'number' || typeof y !== 'number' || wide * Math.max(high, 60) > 90_000) continue;
    add(x - 8, y - (high ? 10 : 64), wide + 16, high ? high + 20 : 74, 300);
  }
  // The top of the ground, where things stand. The inside of it is as good a place as any.
  for (const s of w.level.solids) if (s.dim === undefined || s.dim === dim) add(s.x, s.y - 2, s.w, Math.min(s.h, 20), 60);
  return all;
}

/** Big names around whoever stands still. */
export class Tags {
  private rest = new Map<number, number>();
  /** Where each is going, and where it is. */
  private goal = new Map<number, Point>();
  private put = new Map<number, Point>();
  private due = new Map<number, number>();
  private known = new Map<number, string>();
  clear() { for (const m of [this.rest, this.goal, this.put, this.due, this.known]) m.clear(); }
  /** Once a frame. */
  update(w: World, dt: number) {
    for (const p of w.players) {
      const still = p.present && p.dir === 0 && p.grounded && Math.abs(p.body.vx) < 5;
      this.rest.set(p.slot, still ? (this.rest.get(p.slot) ?? 0) + dt : 0);
      if (!still) { this.goal.delete(p.slot); this.put.delete(p.slot); }
    }
  }
  /** How much of it shows, from 0 to 1. */
  shown(slot: number) { return Math.max(0, Math.min(1, ((this.rest.get(slot) ?? 0) - WAIT) / FADE)); }
  /** `others`: people who are on the move. */
  draw(c: CanvasRenderingContext2D, w: World, dim: number, tags: Tag[], others: readonly Point[], area: Area, dt: number) {
    if (!tags.length) return;
    // As big on a small screen as on a large one.
    const size = Math.max(21, Math.min(32, 28 / area.scale));
    c.font = `800 ${size}px "M PLUS Rounded 1c", sans-serif`;
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round'; c.lineCap = 'round';
    const due = (this.due.get(dim) ?? 0) - dt, who = tags.map((t) => t.slot + t.text).join();
    this.due.set(dim, due);
    // Somebody who took one step and stopped again is on the same list, but has no place any more.
    if (due <= 0 || who !== this.known.get(dim) || tags.some((t) => !this.goal.has(t.slot))) {
      this.due.set(dim, THINK);
      this.known.set(dim, who);
      const sized = tags.map((t) => ({ ...t, w: c.measureText(t.text).width + size * 0.9, h: size * 1.35 }));
      const taken = [...sights(w, dim, area), ...others.map((o) => ({ ...body(o), cost: 500 }))];
      place(sized, taken, area, this.goal).forEach((o, i) => this.goal.set(tags[i].slot, o));
    }
    for (const t of tags) {
      const to = this.goal.get(t.slot)!, k = this.shown(t.slot), at = this.put.get(t.slot) ?? { ...to }, ease = 1 - Math.exp(-dt * 12);
      at.x += (to.x - at.x) * ease; at.y += (to.y - at.y) * ease;
      this.put.set(t.slot, at);
      const x = t.x + at.x, y = t.y + at.y, half = size * 0.68, wide = c.measureText(t.text).width / 2 + size * 0.45;
      c.globalAlpha = k;
      if (Math.abs(at.x) > 30 || y < t.y - 60 - half * 2 || y > t.y + 14 + half) {
        // From the edge of the name to the edge of whoever it is.
        const chest = { x: t.x, y: t.y - 22 }, a = Math.atan2(chest.y - y, chest.x - x);
        const off = (p: number, q: number) => Math.min(p / Math.abs(Math.cos(a) || 1e-6), q / Math.abs(Math.sin(a) || 1e-6));
        const from = off(wide, half), tip = Math.hypot(chest.x - x, chest.y - y) - off(21, 30);
        if (tip - from > 8) {
          const px = (d: number) => x + Math.cos(a) * d, py = (d: number) => y + Math.sin(a) * d;
          c.beginPath(); c.moveTo(px(from), py(from)); c.lineTo(px(tip), py(tip));
          for (const s of [-0.6, 0.6]) { c.moveTo(px(tip), py(tip)); c.lineTo(px(tip) - Math.cos(a + s) * 8, py(tip) - Math.sin(a + s) * 8); }
          c.lineWidth = 6.5; c.strokeStyle = INK; c.stroke();
          c.lineWidth = 3; c.strokeStyle = t.color; c.stroke();
        }
      }
      c.beginPath(); c.roundRect(x - wide, y - half, wide * 2, half * 2, size * 0.4);
      c.fillStyle = '#ffffff'; c.fill();
      c.lineWidth = 2.5; c.strokeStyle = INK; c.stroke();
      c.fillStyle = INK; c.fillText(t.text, x, y + size * 0.05);
      c.globalAlpha = 1;
    }
  }
}
