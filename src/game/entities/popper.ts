import { Entity } from '../core/entity.ts';
import { INK, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

const FLIGHT = 0.95;

/** Lives in a pit and jumps out of it, regular as a clock. x is the middle of the pit, y the level of the ground. */
export class Popper extends Entity<{ x: number; y: number; every?: number; phase?: number; high?: number }> {
  override z = 48;
  private was = false;
  private t(w: World) { return (w.time + (this.props.phase ?? 0)) % (this.props.every ?? 2.9); }
  /** Will it stay down there for another `s` seconds? */
  clear(w: World, s: number) { const t = this.t(w); return t > FLIGHT && t + s < (this.props.every ?? 2.9); }
  /** Height of its middle. */
  private up(w: World) { const k = this.t(w) / FLIGHT; return k > 1 ? null : this.props.y + 70 - ((this.props.high ?? 125) + 70) * 4 * k * (1 - k); }
  override update(w: World) {
    const { x, y } = this.props, cy = this.up(w);
    if (cy !== null && !this.was) { w.emit({ type: 'sound', name: 'splash', x, y }); w.emit({ type: 'burst', x, y: y + 30, color: '#ff9a3d', n: 8 }); }
    this.was = cy !== null;
    if (cy !== null) for (const p of w.playersIn({ x: x - 13, y: cy - 13, w: 26, h: 26 })) if (!p.stone) w.kill(p, 'met a Popper');
  }
  override draw(g: Gfx, w: World) {
    const { x, y, every = 2.9 } = this.props, cy = this.up(w), c = g.c, soon = every - this.t(w);
    if (cy === null) {
      // Bubbles just before it comes.
      if (soon < 0.6) for (let i = 0; i < 3; i++) g.circle(x - 14 + i * 14, y + 34 - ((g.time * 90 + i * 17) % 34), 4 + i, '#ffb35c', 1.6);
      return;
    }
    const up = this.t(w) < FLIGHT / 2 ? 1 : -1;
    for (const s of [-1, 0, 1]) g.poly([[x + s * 11 - 6, cy + up * 10], [x + s * 9, cy + up * (30 + Math.sin(g.time * 30 + s) * 5)], [x + s * 11 + 6, cy + up * 10]], '#ffc531', 0);
    g.circle(x, cy, 18, '#ff6a3a', 3);
    for (const s of [-1, 1]) { g.circle(x + s * 7, cy - up * 4, 5, '#ffffff', 1.4); g.circle(x + s * 7, cy - up * 6, 2.3, INK, 0); }
    c.beginPath(); c.arc(x, cy + 7, 4.5, 0, 7); c.fillStyle = INK; c.fill();
  }
}
