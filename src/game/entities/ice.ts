import { Entity } from '../core/entity.ts';
import { INK, type Gfx } from '../core/gfx.ts';
import { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';

/**
 * Slippery frozen floor. Riders keep their momentum when letting go of movement and need extra
 * distance to brake or turn around. Works flush over solid ground or across a gap as an ice bridge.
 */
export class Ice extends Entity<{ x: number; y: number; w: number; slip?: number }> {
  override z = 10;
  readonly slab = this.body({ x: this.props.x, y: this.props.y, w: this.props.w, h: 24 });

  override move(w: World) {
    const slip = this.props.slip ?? 0.085;
    for (const b of w.physics.ridersOf(this.slab)) {
      const p = b.owner;
      if (!(p instanceof Player)) continue;
      p.slip = Math.min(p.slip, slip);
      if (Math.abs(b.vx) > 55 && p.dir !== Math.sign(b.vx) && w.ticks % 5 === 0) {
        w.emit({ type: 'burst', x: b.cx, y: b.bottom - 2, color: '#e8fbff', n: 3 });
      }
    }
  }

  override draw(g: Gfx) {
    const { x, y, w } = this.props, c = g.c;
    g.box(x, y, w, 20, '#9ce8ff', 4, 2.5);
    // Glossy top sheen and diagonal frost highlights.
    g.box(x + 4, y + 3, w - 8, 5, '#e8fbffaa', 3, 0);
    c.save();
    c.beginPath(); c.rect(x + 2, y + 2, w - 4, 16); c.clip();
    c.strokeStyle = '#ffffff99'; c.lineWidth = 4; c.lineCap = 'round';
    for (let sx = x + 14; sx < x + w; sx += 38) {
      c.beginPath(); c.moveTo(sx, y + 16); c.lineTo(sx + 10, y + 4); c.stroke();
    }
    c.restore();
    // Little icicle teeth along the underside.
    c.fillStyle = '#c8f4ff'; c.strokeStyle = INK; c.lineWidth = 1.8;
    for (let ix = x + 10; ix < x + w - 12; ix += 24) {
      const len = 7 + ((Math.round(ix) * 13) % 7);
      c.beginPath(); c.moveTo(ix, y + 19); c.lineTo(ix + 5, y + 19 + len); c.lineTo(ix + 10, y + 19); c.closePath();
      c.fill(); c.stroke();
    }
  }
}
