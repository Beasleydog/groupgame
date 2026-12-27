import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import type { Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** Gives way shortly after the first person lands on it, then comes back. First across is safest. */
export class Crumble extends Entity<{ x: number; y: number; w: number; delay?: number; back?: number }> {
  override z = 20;
  readonly slab = this.body({ x: this.props.x, y: this.props.y, w: this.props.w, h: 20 });
  private t = 0;
  private phase: 'solid' | 'shaking' | 'gone' = 'solid';

  get ready() { return this.phase === 'solid'; }
  /** Seconds it can still be stood on. */
  get left() { return this.phase === 'solid' ? Infinity : this.phase === 'gone' ? 0 : (this.props.delay ?? 0.6) - this.t; }

  override update(w: World) {
    const { delay = 0.6, back = 2.5 } = this.props, b = this.slab;
    this.t += TICK;
    if (this.phase === 'solid' && w.physics.ridersOf(b).length) {
      this.phase = 'shaking'; this.t = 0;
      w.emit({ type: 'sound', name: 'crumble', x: b.cx, y: b.y });
    } else if (this.phase === 'shaking' && this.t > delay) {
      this.phase = 'gone'; this.t = 0; b.active = false;
      w.emit({ type: 'burst', x: b.cx, y: b.y, color: '#c9b79c', n: 10 });
    } else if (this.phase === 'gone' && this.t > back) {
      b.active = true;
      if (w.playersIn(b).length) b.active = false; else this.phase = 'solid';
    }
  }
  override draw(g: Gfx) {
    if (this.phase === 'gone') return;
    const b = this.slab, j = this.phase === 'shaking' ? Math.sin(g.time * 70) * 2.5 : 0;
    g.box(b.x + j, b.y, b.w, b.h, '#c9b79c', 5);
    g.c.beginPath(); g.c.lineWidth = 2;
    for (let x = b.x + 18; x < b.right - 6; x += 26) { g.c.moveTo(x + j, b.y + 2); g.c.lineTo(x - 6 + j, b.y + 10); g.c.lineTo(x + 2 + j, b.bottom - 2); }
    g.c.stroke();
  }
}
