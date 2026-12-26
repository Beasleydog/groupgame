import { overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import type { Gfx } from '../core/gfx.ts';
import type { Power } from '../core/powers.ts';
import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';

/** A thicket in the way. Fire is the only thing that shifts it. */
export class Bramble extends Entity<{ x: number; y: number; w: number; h: number }, { lit: boolean; gone: boolean }> {
  override state = { lit: false, gone: false };
  override persistent = true;
  override z = 23;
  private burn = 0;
  readonly bush = this.body({ x: this.props.x, y: this.props.y - this.props.h, w: this.props.w, h: this.props.h });

  override struck(kind: Power, area: Rect, _p: Player, w: World) {
    if (kind !== 'fire' || this.state.lit || !overlaps(area, this.bush)) return;
    this.state.lit = true;
    w.emit({ type: 'sound', name: 'fire', x: this.bush.cx, y: this.bush.cy });
  }
  override restored() { if (this.state.lit) { this.state.gone = true; this.bush.active = false; } }
  override update(w: World) {
    if (!this.state.lit || this.state.gone) return;
    this.burn += TICK;
    if (w.ticks % 4 === 0) w.emit({ type: 'burst', x: this.bush.x + w.rng.next() * this.bush.w, y: this.bush.y + w.rng.next() * this.bush.h, color: w.rng.next() < 0.5 ? '#ff7a3d' : '#ffd34f', n: 2 });
    if (this.burn > 0.9) { this.state.gone = true; this.bush.active = false; }
  }
  override draw(g: Gfx) {
    if (this.state.gone) return;
    const { x, y, w, h } = this.bush, c = g.c, k = this.burn / 0.9, sway = Math.sin(g.time * 1.7) * 2;
    c.save(); c.globalAlpha = 1 - k * k;
    // Curls of vine, back to front, with thorns and a few berries.
    for (let i = 0; i < Math.ceil(h / 21); i++) for (const s of [0, 1, 2]) {
      const vx = x + w * (0.2 + s * 0.3) + sway * ((i % 2) - 0.5), vy = y + h - 13 - i * 21 + (s % 2) * 9, r = 14 + ((i * 3 + s * 5) % 5);
      g.circle(vx, vy, r, k > 0.1 ? '#8a5a35' : ['#3f8f56', '#56a863', '#347a4b'][(i + s) % 3], 2.4);
      for (let j = 0; j < 4; j++) { const a = j * 1.6 + i + s; g.poly([[vx + Math.cos(a) * r, vy + Math.sin(a) * r], [vx + Math.cos(a + 0.35) * r, vy + Math.sin(a + 0.35) * r], [vx + Math.cos(a + 0.17) * (r + 8), vy + Math.sin(a + 0.17) * (r + 8)]], '#f0e2b0', 1.4); }
      if ((i * 2 + s) % 4 === 0) g.circle(vx + 3, vy - 2, 4, '#ff5d7a', 1.6);
    }
    c.restore();
    if (k > 0) for (let i = 0; i < 6; i++) flame(g, x + ((i + 0.5) * w) / 6, y + h - (i % 3) * h * 0.3, 18 + (i % 2) * 8, i);
  }
}

/** One lick of flame, base at x, y. */
export function flame(g: Gfx, x: number, y: number, size: number, seed = 0) {
  const c = g.c, t = g.time * 9 + seed * 1.9, tip = Math.sin(t) * size * 0.16, tall = size * (1.5 + Math.sin(t * 1.3) * 0.18);
  for (const [k, fill] of [[1, '#ff6a3a'], [0.68, '#ff9f3d'], [0.38, '#ffe27a']] as const) {
    c.beginPath(); c.moveTo(x - size * 0.5 * k, y);
    c.quadraticCurveTo(x - size * 0.62 * k, y - tall * 0.42 * k, x + tip * k, y - tall * k);
    c.quadraticCurveTo(x + size * 0.62 * k, y - tall * 0.42 * k, x + size * 0.5 * k, y); c.closePath();
    c.fillStyle = fill; c.fill();
  }
}
