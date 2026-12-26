import { Entity } from '../core/entity.ts';
import { DANGER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** Instant death. y is the top of the points. */
export class Spikes extends Entity<{ x: number; y: number; w: number; label?: string }> {
  override update(w: World) {
    const { x, y, w: width } = this.props;
    // Slightly smaller than drawn: a near miss should be a near miss.
    for (const p of w.playersIn({ x: x + 5, y: y + 7, w: width - 10, h: 15 })) w.kill(p, 'sat on spikes');
  }
  override draw(g: Gfx) {
    const { x, y, w } = this.props, n = Math.max(1, Math.round(w / 20)), s = w / n;
    for (let i = 0; i < n; i++) g.poly([[x + i * s, y + 23], [x + (i + 0.5) * s, y], [x + (i + 1) * s, y + 23]], DANGER, 2.5);
  }
}
