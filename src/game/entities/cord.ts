import { Entity } from '../core/entity.ts';
import { GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** A bell on a cord. Touch it and it rings. Where it hangs is the puzzle. */
export class Cord extends Entity<{ x: number; y: number; top: number; emits: string; /** Goes quiet again after this many seconds. Without it, it has rung for good. */ linger?: number }, { rung: boolean }> {
  override z = 12;
  override state = { rung: false };
  private at = -9;
  override update(w: World) {
    const { x, y, emits, linger } = this.props;
    if (linger && w.time - this.at > linger) this.state.rung = false;
    if (!this.state.rung && w.playersIn({ x: x - 20, y: y - 20, w: 40, h: 44 }).length) {
      this.state.rung = true; this.at = w.time;
      w.emit({ type: 'sound', name: 'gong', x, y });
    }
    if (this.state.rung) w.signals.emit(emits);
  }
  override draw(g: Gfx, w: World) {
    const { x, y, top } = this.props, c = g.c, since = w.time - this.at, sway = this.state.rung ? Math.sin(since * 14) * 14 * Math.exp(-since * 1.6) : Math.sin(w.time * 2) * 2;
    c.strokeStyle = INK; c.lineWidth = 4; c.beginPath(); c.moveTo(x, top); c.lineTo(x + sway * 0.4, y - 18); c.stroke();
    c.save(); c.translate(x + sway * 0.4, y - 18); c.rotate(-sway * 0.03);
    g.circle(0, 34, 6, INK);
    g.poly([[-9, 4], [9, 4], [14, 22], [20, 32], [-20, 32], [-14, 22]], this.state.rung ? '#7be08a' : GOLD, 3.5);
    g.circle(0, 3, 5, PAPER); c.restore();
    const { linger } = this.props;
    if (linger && this.state.rung) { c.beginPath(); c.arc(x, y - 44, 11, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, 1 - since / linger)); c.lineWidth = 5; c.strokeStyle = '#7be08a'; c.stroke(); }
  }
}
