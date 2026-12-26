import type { Dim } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { INK, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

export const RIFT = '#c86bff';

/**
 * A door to the other dimension. Same place, different ground, and nobody can touch anybody on the
 * other side; but a button pressed there still works here. `room` limits how many it lets through.
 * x is its middle, y the floor.
 */
export class Rift extends Entity<{ x: number; y: number; to: Dim; room?: number; h?: number }> {
  override z = 15;
  private gone = 0;
  private pop = 0;

  override update(w: World) {
    const { x, y, to, room = Infinity, h = 84 } = this.props;
    this.pop *= 0.9;
    if (this.gone >= room) return;
    for (const p of w.playersIn({ x: x - 12, y: y - h, w: 24, h })) {
      if (p.body.dim === to || this.gone >= room) continue;
      p.body.dim = to; this.gone++; this.pop = 1;
      w.emit({ type: 'sound', name: 'swap', x, y });
      w.emit({ type: 'burst', x: p.body.cx, y: p.body.cy, color: RIFT, n: 18 });
      w.emit({ type: 'buzz', player: p.slot, ms: 90 });
    }
  }
  override draw(g: Gfx) {
    const { x, y, room, h = 84 } = this.props, c = g.c, shut = this.gone >= (room ?? Infinity);
    c.save(); c.translate(x, y - h / 2);
    const wide = (shut ? 6 : 24) + this.pop * 16;
    c.beginPath(); c.ellipse(0, 0, wide, h / 2, 0, 0, 7); c.fillStyle = shut ? '#6f6888' : INK; c.fill(); c.lineWidth = 5; c.strokeStyle = shut ? INK : RIFT; c.stroke();
    if (!shut) for (let i = 0; i < 3; i++) {
      const k = (g.time * 0.6 + i / 3) % 1;
      c.globalAlpha = 1 - k; c.lineWidth = 3; c.beginPath(); c.ellipse(0, 0, wide * k, (h / 2) * k, 0, 0, 7); c.stroke();
    }
    c.restore();
    if (room !== undefined && !shut) g.count(this.gone, room, x, y - h - 24);
  }
}
