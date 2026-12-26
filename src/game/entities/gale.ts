import { Entity } from '../core/entity.ts';
import { PLAYER, TICK } from '../core/constants.ts';
import type { Gfx } from '../core/gfx.ts';
import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';

export const LEE = 280;
/** Getting anywhere speed, everybody packed together. */
const WITH = 95;
/** And on your own. */
const ALONE = -130;

/**
 * Wind from the right. Alone it takes you back where you came from; `need` people shoulder to
 * shoulder can walk through it. Behind solid ground, or behind somebody made of stone, it is calm.
 * `need` of Infinity is a storm no huddle can beat.
 */
export class Gale extends Entity<{ x: number; y: number; w: number; h: number; need: number; off?: string; /** Comes in gusts: seconds blowing, then seconds calm. Starts calm. */ on?: number; pause?: number }> {
  override z = 65;
  private calm = 0;
  private need = this.props.need;
  private packs = new Map<number, number>();

  override move(w: World) {
    const { off, x, w: width } = this.props;
    // Whoever is through already is no use to the rest, so the wind stops counting on them.
    const need = Math.max(1, this.props.need - w.players.filter((p) => p.exited || p.body.x > x + width).length);
    this.need = need;
    const still = (!!off && w.signals.test(off)) || !this.blowing(w);
    this.calm += ((still ? 1 : 0) - this.calm) * 8 * TICK;
    this.packs.clear();
    if (still) return;
    for (const p of w.playersIn(this.props)) {
      if (p.stone || this.sheltered(w, p)) continue;
      const pack = this.pack(w, p);
      this.packs.set(p.slot, pack);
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
    // Gusts curl around a statue. A crate in a steady storm shelters the whole line.
    const b = p.body, r = { x: b.right, y: b.y + 8, w: this.props.on ? 24 : LEE, h: 16 };
    return w.physics.query(r, (o) => o !== b && o.solid && !o.oneWay && (!('slot' in (o.owner as object ?? {})) || (o.owner as Player).stone)).length > 0;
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
    const { x, y, w: width, h } = this.props, need = this.need, c = g.c;
    const soon = this.calmFor(w);
    if (soon > 0 && soon < 0.7) { c.save(); c.globalAlpha = 0.35 + 0.35 * Math.sin(g.time * 30); c.lineWidth = 6; c.strokeStyle = '#ffffff'; c.beginPath(); c.moveTo(x + width - 8, y + 10); c.lineTo(x + width - 8, y + h); c.stroke(); c.restore(); }
    c.save(); c.beginPath(); c.rect(x, y, width, h); c.clip();
    c.globalAlpha = 0.6 * (1 - this.calm); c.strokeStyle = '#ffffff'; c.lineCap = 'round';
    for (let i = 0; i < width / 26; i++) {
      const seed = (i * 97.13) % 1, fast = 420 + ((i * 53) % 240), len = 40 + ((i * 31) % 70);
      const px = x + width - ((g.time * fast + i * 211 + seed * 90) % (width + len)), py = y + 14 + ((i * 67) % (h - 24));
      c.lineWidth = 2 + (i % 3); c.beginPath(); c.moveTo(px, py); c.quadraticCurveTo(px + len / 2, py + Math.sin(g.time * 3 + i) * 7, px + len, py); c.stroke();
    }
    c.restore();
    if (!Number.isFinite(need)) return;
    const top = [...this.packs].sort((a, b) => b[1] - a[1])[0];
    if (top) { const b = w.players[top[0]].body; g.count(top[1], need, b.cx, b.y - 62); }
  }
}
