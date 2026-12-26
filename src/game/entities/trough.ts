import { overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { GOLD, INK, type Gfx } from '../core/gfx.ts';
import type { Power } from '../core/powers.ts';
import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';

const WET = 6;

/** A gutter that runs to a motor out of reach. Dry, nothing happens; wet, it carries a spark all the way. */
export class Trough extends Entity<{ x: number; y: number; w: number; emits: string }, { on: boolean }> {
  override state = { on: false };
  override persistent = true;
  override z = 23;
  wet = 0;
  /** How far along the charge is, 0 to 1; -1 when there is none. */
  private charge = -1;
  private spin = 0;

  override struck(kind: Power, area: Rect, _p: Player, w: World) {
    const { x, y, w: width } = this.props;
    if (this.state.on || !overlaps(area, { x, y: y - 14, w: width - 90, h: 16 })) return;
    if (kind === 'water') this.wet = WET;
    if (kind === 'spark' && this.charge < 0) {
      if (this.wet) { this.charge = 0; w.emit({ type: 'sound', name: 'spark', x, y }); }
      else w.emit({ type: 'burst', x: Math.max(x, area.x), y: y - 6, color: GOLD, n: 5 });
    }
  }
  override update(w: World) {
    const { x, y, w: width, emits } = this.props;
    if (this.charge < 0) this.wet = Math.max(0, this.wet - TICK);
    else if (!this.state.on) {
      this.charge += (TICK * 420) / width;
      if (w.ticks % 3 === 0) w.emit({ type: 'burst', x: x + width * this.charge, y: y - 6, color: GOLD, n: 1 });
      if (this.charge >= 1) { this.state.on = true; w.emit({ type: 'sound', name: 'unlock', x: x + width, y }); w.emit({ type: 'shake', amount: 4 }); }
    }
    if (this.state.on) { this.spin += TICK * 7; w.signals.emit(emits); }
  }
  override draw(g: Gfx) {
    const { x, y, w } = this.props, c = g.c, level = this.state.on ? 1 : Math.min(1, this.wet / 1.5), motor = x + w - 34;
    g.box(x, y - 6, w - 62, 12, '#77718f', 4, 2.4);
    c.fillStyle = '#4a4563'; c.fillRect(x + 5, y - 3, w - 72, 6);
    if (level) { c.save(); c.globalAlpha = level; c.beginPath(); c.moveTo(x + 5, y + 3); for (let i = x + 5; i <= x + w - 67; i += 8) c.lineTo(i, y - 5 + Math.sin(g.time * 6 + i * 0.09) * 1.6); c.lineTo(x + w - 67, y + 3); c.closePath(); c.fillStyle = '#46aef7'; c.fill(); c.restore(); }
    if (this.charge >= 0 && !this.state.on) {
      const px = x + w * this.charge; c.beginPath(); c.moveTo(x + 6, y - 4); for (let i = x + 14; i < px; i += 11) c.lineTo(i, y - 5 - Math.random() * 11); c.lineWidth = 3; c.strokeStyle = '#fff7c2'; c.stroke();
    }
    g.box(motor - 24, y - 48, 50, 48, '#8f7bd6', 8, 3);
    c.save(); c.translate(motor + 1, y - 25); c.rotate(this.spin);
    for (let i = 0; i < 6; i++) { c.rotate(Math.PI / 3); g.box(-3.5, -19, 7, 9, GOLD, 2, 1.8); }
    g.circle(0, 0, 13, GOLD, 2.4); c.restore();
    for (const s of [-1, 1]) g.circle(motor + 1 + s * 4.5, y - 27, 2, INK, 0);
    c.beginPath(); c.lineWidth = 2; c.strokeStyle = INK; if (this.state.on) c.arc(motor + 1, y - 24, 4, 0.2, Math.PI - 0.2); else { c.moveTo(motor - 3, y - 20); c.lineTo(motor + 5, y - 20); } c.stroke();
  }
}
