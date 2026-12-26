import { overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, type Gfx } from '../core/gfx.ts';
import type { Power } from '../core/powers.ts';
import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { flame } from './bramble.ts';

/** Burning ground. Water keeps it down for a few seconds, and then it is back. */
export class Blaze extends Entity<{ x: number; y: number; w: number; /** Seconds a splash lasts. */ out?: number }> {
  override z = 51;
  /** Seconds until it is burning again. */
  left = 0;
  get lasts() { return this.props.out ?? 2.8; }

  override struck(kind: Power, area: Rect, _p: Player, w: World) {
    const { x, y, w: width } = this.props;
    if (kind !== 'water' || !overlaps(area, { x, y: y - 40, w: width, h: 40 })) return;
    this.left = this.lasts;
    w.emit({ type: 'sound', name: 'hiss', x: x + width / 2, y });
    for (let i = 0; i < 4; i++) w.emit({ type: 'burst', x: x + (width * (i + 0.5)) / 4, y: y - 14, color: '#ffffff', n: 4 });
  }
  override update(w: World) {
    const { x, y, w: width } = this.props;
    this.left = Math.max(0, this.left - TICK);
    if (this.left <= 0) for (const p of w.playersIn({ x: x + 6, y: y - 34, w: width - 12, h: 34 })) w.kill(p, 'got toasted');
  }
  override draw(g: Gfx) {
    const { x, y, w } = this.props, c = g.c, n = Math.max(3, Math.round(w / 21)), k = this.left <= 0 ? 1 : this.left < 0.9 ? 0.28 + 0.12 * Math.sin(g.time * 30) : 0.1;
    g.box(x, y - 5, w, 9, '#5a3b46', 4, 2);
    for (let i = 0; i < n; i++) { g.circle(x + ((i + 0.5) * w) / n, y - 4, 5, i % 2 ? '#3d2a36' : '#6b4450', 1.6); }
    if (k < 0.2) { c.save(); c.globalAlpha = 0.5; for (let i = 0; i < n; i += 2) { const q = (g.time * 0.7 + i * 0.3) % 1; c.globalAlpha = 0.45 * (1 - q); g.circle(x + ((i + 0.5) * w) / n, y - 10 - q * 38, 6 + q * 9, '#ffffff', 0); } c.restore(); }
    for (let i = 0; i < n; i++) flame(g, x + ((i + 0.5) * w) / n, y - 3, (23 + (i % 3) * 5) * k, i);
    if (this.left > 0) { g.box(x + w / 2 - 34, y - 88, 68, 11, '#fff6e5', 5, 2.4); g.box(x + w / 2 - 32, y - 86, Math.max(3, 64 * (this.left / this.lasts)), 7, this.left < 0.9 ? '#ff6a3a' : '#46aef7', 3, 0); c.fillStyle = INK; }
  }
}
