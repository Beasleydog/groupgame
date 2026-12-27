import { overlaps, type Body } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { PLAYER, TICK } from '../core/constants.ts';
import type { Gfx } from '../core/gfx.ts';
import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { Ball } from './ball.ts';

export const LEE = 280;
/** Getting anywhere speed, everybody packed together. */
const WITH = 95;
/** And on your own. */
const ALONE = -130;

/**
 * Horizontal wind. Default `dir: -1` blows from the right: alone it takes you back where you came
 * from; `need` people shoulder to shoulder can walk through it. `dir: 1` is a tailwind to the right.
 * Behind solid ground, crates, or somebody made of stone, it is calm. `need` of Infinity is a storm
 * no huddle can beat.
 */
export class Gale extends Entity<{
  x: number; y: number; w: number; h: number; need: number;
  /** Direction the wind blows: -1 (headwind, default) or 1 (tailwind). */
  dir?: -1 | 1;
  /** Optional signal that turns the wind ON. */
  when?: string;
  off?: string;
  /** Comes in gusts: seconds blowing, then seconds calm. Starts calm. */
  on?: number; pause?: number;
  /** Optional px/s push when moving with the wind, airborne/thrown, or in a tailwind. */
  push?: number;
  /** Optional streak tint color (default '#ffffff'). */
  tint?: string;
  /** Optional horizontal px/s^2 push applied to flying Beach Balls inside the wind. */
  ballPush?: number;
}> {
  override z = 65;
  private calm = 0;
  private need = this.props.need;
  private packs = new Map<number, number>();

  override move(w: World) {
    const { off, when, x, w: width, dir = -1, push, ballPush } = this.props;
    // Whoever is through already is no use to the rest, so the wind stops counting on them.
    const need = Math.max(1, this.props.need - w.players.filter((p) => p.exited || (dir < 0 ? p.body.x > x + width : p.body.right < x)).length);
    this.need = need;
    const still = (!!when && !w.signals.test(when)) || (!!off && w.signals.test(off)) || !this.blowing(w);
    this.calm += ((still ? 1 : 0) - this.calm) * 8 * TICK;
    this.packs.clear();
    if (still) return;
    if (ballPush) {
      for (const e of w.entities) {
        if (e instanceof Ball && e.state.out && e.flying && overlaps(this.props, e.skin)) {
          e.skin.vx = Math.max(-520, Math.min(520, e.skin.vx + dir * ballPush * TICK));
        }
      }
    }
    for (const p of w.playersIn(this.props)) {
      if (p.stone || this.sheltered(w, p)) continue;
      if (dir > 0) {
        const boost = push ?? 190;
        p.drift = p.dir === 0 && p.thrown <= 0 && p.grounded ? Math.min(boost, 170) : boost;
        continue;
      }
      const pack = this.pack(w, p);
      this.packs.set(p.slot, pack);
      if (push !== undefined && p.dir <= 0) {
        p.drift = p.dir === 0 && p.thrown <= 0 ? -Math.min(push, 170) : -push;
        continue;
      }
      const net = ALONE + (WITH - ALONE) * (need <= 1 ? 1 : Math.min(1, (pack - 1) / (need - 1)));
      p.drift = net - PLAYER.speed;
      // Standing still in it slides you back at a walk, rather than like a leaf.
      if (p.dir === 0) p.drift = Math.max(p.drift, -170);
    }
  }
  /** Seconds until it next blows. 0 while it does. */
  calmFor(w: World) {
    const { on = 0, pause = 0 } = this.props;
    if (!on) return 0;
    const t = w.time % (on + pause);
    return Math.max(0, pause - t);
  }
  private blowing(w: World) { return this.calmFor(w) <= 0; }
  /** Something solid close by on the windward side, at chest height. */
  sheltered(w: World, p: Player): boolean {
    const b = p.body, dir = this.props.dir ?? -1;
    const isPlayer = (o: Body) => 'slot' in (o.owner as object ?? {});
    const hit = (dist: number, pred: (o: Body) => boolean) => {
      const r = { x: dir < 0 ? b.right : b.x - dist, y: b.y + 8, w: dist, h: 16 };
      return w.physics.query(r, (o) => o !== b && o.solid && !o.oneWay && pred(o)).length > 0;
    };
    // Solid terrain and crates shelter LEE even during gusts; gusts still curl around a stone statue (24px).
    if (hit(LEE, (o) => !isPlayer(o))) return true;
    return hit(this.props.on ? 24 : LEE, (o) => isPlayer(o) && (o.owner as Player).stone);
  }
  /** Everybody joined to p by touching somebody who touches somebody. */
  private pack(w: World, p: Player): number {
    const seen = new Set([p]), todo = [p];
    while (todo.length) {
      const a = todo.pop()!.body;
      for (const o of w.players) {
        if (seen.has(o) || !o.present || o.stone) continue;
        const b = o.body, dx = Math.max(a.x - b.right, b.x - a.right), dy = Math.max(a.y - b.bottom, b.y - a.bottom);
        if (dx <= 12 && dy <= 2) { seen.add(o); todo.push(o); }
      }
    }
    return seen.size;
  }
  override draw(g: Gfx, w: World) {
    const { x, y, w: width, h, dir = -1, tint = '#ffffff' } = this.props, need = this.need, c = g.c;
    const soon = this.calmFor(w);
    if (soon > 0 && soon < 0.7) {
      const edgeX = dir < 0 ? x + width - 8 : x + 8;
      c.save(); c.globalAlpha = 0.35 + 0.35 * Math.sin(g.time * 30); c.lineWidth = 6; c.strokeStyle = tint;
      c.beginPath(); c.moveTo(edgeX, y + 10); c.lineTo(edgeX, y + h); c.stroke(); c.restore();
    }
    c.save(); c.beginPath(); c.rect(x, y, width, h); c.clip();
    c.globalAlpha = 0.6 * (1 - this.calm); c.strokeStyle = tint; c.lineCap = 'round';
    for (let i = 0; i < width / 26; i++) {
      const seed = (i * 97.13) % 1, fast = 420 + ((i * 53) % 240), len = 40 + ((i * 31) % 70);
      const travel = (g.time * fast + i * 211 + seed * 90) % (width + len);
      const px = dir < 0 ? x + width - travel : x - len + travel;
      const py = y + 14 + ((i * 67) % (h - 24));
      c.lineWidth = 2 + (i % 3); c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px + len / 2, py + Math.sin(g.time * 3 + i) * 7, px + len, py); c.stroke();
    }
    c.restore();
    if (dir > 0 || !Number.isFinite(need)) return;
    const top = [...this.packs].sort((a, b) => b[1] - a[1])[0];
    if (top) { const b = w.players[top[0]].body; g.count(top[1], need, b.cx, b.y - 62); }
  }
}
