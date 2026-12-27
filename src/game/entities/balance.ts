import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { Player } from '../core/player.ts';
import { INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';
import { Box } from './box.ts';

/**
 * Two platforms on one rope: the heavier side sinks and lifts the other. Stays level while `lock`
 * is true, and until `wake` people are aboard, so the first one on cannot spoil it for the rest.
 */
export class Balance extends Entity<{ x1: number; x2: number; y: number; w: number; range: number; pulley: number; speed?: number; lock?: string; wake?: number; crates?: boolean }> {
  override z = 20;
  readonly a = this.body({ x: this.props.x1, y: this.props.y, w: this.props.w, h: 20 });
  readonly b = this.body({ x: this.props.x2, y: this.props.y, w: this.props.w, h: 20 });
  private off = 0;
  private count = [0, 0];
  private awake = false;

  override move(w: World) {
    const { range, y, speed = 110, crates } = this.props;
    const weigh = (s: typeof this.a) => [...w.physics.loadOn(s)].reduce((n, o) => n + (o.owner instanceof Player ? o.owner.weight : crates && o.owner instanceof Box ? 1 : 0), 0);
    this.count = [weigh(this.a), weigh(this.b)];
    const aboard = this.count[0] + this.count[1];
    if (aboard >= (this.props.wake ?? 0)) this.awake = true;
    else if (aboard === 0) this.awake = false;
    const target = !this.awake ? 0 : this.props.lock && w.signals.test(this.props.lock) ? 0 : Math.sign(this.count[0] - this.count[1]) * range;
    const d = target - this.off;
    this.off += Math.sign(d) * Math.min(Math.abs(d), speed * TICK);
    w.physics.moveY(this.a, Math.round(y + this.off) - this.a.y);
    w.physics.moveY(this.b, Math.round(y - this.off) - this.b.y);
  }
  override draw(g: Gfx) {
    const c = g.c, top = this.props.pulley;
    c.lineWidth = 4; c.strokeStyle = INK; c.beginPath();
    c.moveTo(this.a.cx, this.a.y); c.lineTo(this.a.cx, top); c.lineTo(this.b.cx, top); c.lineTo(this.b.cx, this.b.y); c.stroke();
    g.circle(this.a.cx, top, 12, PAPER); g.circle(this.b.cx, top, 12, PAPER);
    [this.a, this.b].forEach((s, i) => { g.box(s.x, s.y, s.w, s.h, PAPER, 6); g.text(String(this.count[i]), s.cx, s.y + 11, 16); });
    if (this.props.wake && !this.awake) g.count(this.count[0] + this.count[1], this.props.wake, (this.a.cx + this.b.cx) / 2, top - 34);
  }
}
