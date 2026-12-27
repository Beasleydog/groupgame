import { Entity } from '../core/entity.ts';
import { mix, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** A wall that has seen better days. Somebody running flat out on a chili goes straight through it, and so does somebody thrown at it with their mouth on fire. */
export class Cracked extends Entity<{ x: number; y: number; w: number; h: number }, { gone: boolean }> {
  override state = { gone: false };
  override persistent = true;
  override z = 21;
  readonly wall = this.body({ x: this.props.x, y: this.props.y - this.props.h, w: this.props.w, h: this.props.h });
  override restored() { this.wall.active = !this.state.gone; }
  override move(w: World) {
    if (this.state.gone) return;
    const b = this.wall;
    const p = w.playersIn({ x: b.x - 8, y: b.y, w: b.w + 16, h: b.h }).find((p) => p.snack?.kind === 'chili' && (p.thrown > 0 || (Math.abs(p.body.vx) > 230 && Math.sign(b.cx - p.body.cx) === Math.sign(p.body.vx))));
    if (!p) return;
    this.smash(w);
  }
  smash(w: World) {
    const b = this.wall;
    this.state.gone = true; b.active = false;
    w.emit({ type: 'sound', name: 'crumble', x: b.cx, y: b.cy }); w.emit({ type: 'shake', amount: 9 });
    for (let i = 0; i < 5; i++) w.emit({ type: 'burst', x: b.cx, y: b.y + (b.h * (i + 0.5)) / 5, color: i % 2 ? '#d9b08c' : '#b98a68', n: 8 });
  }
  override draw(g: Gfx) {
    if (this.state.gone) return;
    const { x, y, w, h } = this.wall, c = g.c, brick = '#d9b08c';
    g.box(x, y, w, h, brick, 5, 3);
    c.strokeStyle = mix(brick, '#3b2350', 0.35); c.lineWidth = 2; c.beginPath();
    for (let i = 0; i * 20 < h - 8; i++) { const v = y + 20 + i * 20; if (v < y + h - 5) { c.moveTo(x + 3, v); c.lineTo(x + w - 3, v); } const q = x + w * (i % 2 ? 0.33 : 0.66); c.moveTo(q, v - 20 + (i ? 0 : 3)); c.lineTo(q, Math.min(v, y + h - 3)); }
    c.stroke();
    c.strokeStyle = '#5a3b46'; c.lineWidth = 3; c.beginPath(); c.moveTo(x + w * 0.4, y + 4); c.lineTo(x + w * 0.62, y + h * 0.26); c.lineTo(x + w * 0.3, y + h * 0.48); c.lineTo(x + w * 0.66, y + h * 0.7); c.lineTo(x + w * 0.42, y + h - 5); c.moveTo(x + w * 0.3, y + h * 0.48); c.lineTo(x + 5, y + h * 0.58); c.moveTo(x + w * 0.62, y + h * 0.26); c.lineTo(x + w - 5, y + h * 0.18); c.stroke();
  }
}
