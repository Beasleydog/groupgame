import { overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, mix, type Gfx } from '../core/gfx.ts';
import { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { Drum } from './drum.ts';

const LOW = 26, RISE = 38;

/** A large pudding. Every poke puffs it up, and it sighs back down; jump on it when it is full to reach `lift` px. */
export class Jelly extends Entity<{ x: number; y: number; w: number; /** Pokes to fill it, if they come quickly. */ pokes: number; lift: number }> {
  override z = 24;
  /** 0 flat, 1 as fat as it gets. */
  size = 0;
  override readonly always = true;
  private wobble = 0;
  private standing = new Set<number>();
  readonly top = this.body({ x: this.props.x, y: this.props.y - LOW, w: this.props.w, h: LOW });

  override poke(reach: Rect, _p: Player, w: World) {
    if (!overlaps({ ...reach, h: reach.h + 8 }, this.top)) return false;
    this.size = Math.min(1, this.size + 1 / this.props.pokes); this.wobble = 1;
    w.emit({ type: 'sound', name: 'boing', x: this.top.cx, y: this.top.y });
    return true;
  }
  override move(w: World) {
    this.size = Math.max(0, this.size - TICK * 0.1);
    this.wobble *= 0.93;
    const want = this.props.y - LOW - Math.round(this.size * RISE), d = want - this.top.y;
    if (d) { w.physics.moveY(this.top, Math.sign(d) * Math.min(3, Math.abs(d))); this.top.h = this.props.y - this.top.y; }
  }
  override update(w: World) {
    const on = new Set<number>();
    for (const b of w.physics.ridersOf(this.top)) if (b.owner instanceof Player) on.add(b.owner.slot);
    for (const s of on) if (!this.standing.has(s) && w.time - w.players[s].jumpedAt < 1.4) {
      const p = w.players[s], h = 60 + (this.props.lift - 60 + 45) * this.size ** 1.5;
      p.launch(p.body.vx, -Drum.speed(h)); this.wobble = 1.6;
      w.emit({ type: 'sound', name: 'bounce', x: p.body.cx, y: p.body.bottom });
      on.delete(s);
    }
    this.standing = on;
  }
  override draw(g: Gfx) {
    const { x, w } = this.props, y = this.top.y, bottom = this.props.y, c = g.c, j = Math.sin(g.time * 26) * this.wobble * 5, hue = mix('#ff8ac2', '#ffd23f', this.size > 0.96 ? 0.75 : 0);
    c.beginPath(); c.moveTo(x - 3 - j, bottom); c.quadraticCurveTo(x - 9 - this.size * 12 - j, y + 8, x + 16, y - 1 + j * 0.3);
    c.quadraticCurveTo(x + w / 2, y - 3 + j, x + w - 16, y - 1 + j * 0.3); c.quadraticCurveTo(x + w + 9 + this.size * 12 + j, y + 8, x + w + 3 + j, bottom); c.closePath();
    c.save(); c.globalAlpha = 0.93; c.fillStyle = hue; c.fill(); c.restore(); c.lineWidth = 3; c.strokeStyle = mix(hue, '#3b2350', 0.55); c.stroke();
    c.fillStyle = '#ffffff70'; c.beginPath(); c.ellipse(x + w * 0.16, y + 8, w * 0.09, 3.2, -0.05, 0, 7); c.fill();
    // A sleepy face that wakes up as it fills.
    const m = x + w / 2, fy = (y + bottom) / 2 + 1;
    for (const s of [-1, 1]) { if (this.size < 0.35) { c.beginPath(); c.arc(m + s * 13, fy - 3, 4, 0.2, Math.PI - 0.2); c.lineWidth = 2.4; c.strokeStyle = INK; c.stroke(); } else g.circle(m + s * 13, fy - 3, 3 + this.size * 1.4, INK, 0); c.fillStyle = '#ff4f8a66'; c.beginPath(); c.ellipse(m + s * 22, fy + 3, 4.5, 2.6, 0, 0, 7); c.fill(); }
    c.beginPath(); if (this.size > 0.96) { c.arc(m, fy + 2, 6, 0, Math.PI); c.fillStyle = '#8c1c34'; c.fill(); } else { c.arc(m, fy + 1, 4, 0.3, Math.PI - 0.3); c.lineWidth = 2.2; c.strokeStyle = INK; c.stroke(); }
    g.box(m - 42, bottom + 10, 84, 10, '#fff6e5', 5, 2.4); g.box(m - 40, bottom + 12, Math.max(3, 80 * this.size), 6, this.size > 0.96 ? '#7be08a' : '#ff8ac2', 3, 0);
  }
}
