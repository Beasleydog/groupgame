import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** On for as long as `need` of the people over the dashed line have their feet off the ground, and a moment longer. */
export class Bells extends Entity<{ x: number; y: number; w: number; need: number; emits: string }> {
  override z = 12;
  private up = 0;
  private left = 0;
  override update(w: World) {
    const { x, y, w: width, need, emits } = this.props, was = this.left > 0;
    this.up = w.playersIn({ x, y: y - 220, w: width, h: 220 }).filter((p) => !p.grounded && !p.heldBy).length;
    this.left = this.up >= need ? 0.3 : this.left - TICK;
    if (this.left <= 0) return;
    if (!was) w.emit({ type: 'sound', name: 'press', x: x + width / 2, y });
    w.signals.emit(emits);
  }
  override draw(g: Gfx) {
    const { x, y, w, need } = this.props, c = g.c, on = this.left > 0;
    c.save(); c.setLineDash([4, 10]); c.lineCap = 'round'; c.lineWidth = 6; c.strokeStyle = on ? '#7be08a' : INK; c.beginPath(); c.moveTo(x, y - 4); c.lineTo(x + w, y - 4); c.stroke(); c.restore();
    // One arrow each, lit while they are up.
    for (let i = 0; i < need; i++) { const cx = x + w / 2 + (i - (need - 1) / 2) * 22, cy = y + 20; g.poly([[cx - 9, cy + 7], [cx, cy - 8], [cx + 9, cy + 7]], on || i < this.up ? GOLD : PAPER, 2.5); }
  }
}
