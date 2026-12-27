import { apart } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';
import { TOGETHER } from './gong.ts';

/**
 * Something large and friendly that spikes do not bother. The whole group rides it. It walks the way
 * they lean, and jumps when `hop` of them jump together. It will not leave until everyone is aboard.
 */
export class BigGuy extends Entity<{ x: number; y: number; w: number; h: number; hop: number; /** Once he gets this far he says so. */ endX?: number; emits?: string; tint?: string }> {
  override z = 26;
  readonly back = this.body({ x: this.props.x, y: this.props.y - this.props.h, w: this.props.w, h: this.props.h, dynamic: true });
  /** -1..1: which way, and how much, people are leaning. */
  lean = 0;
  aboard = 0;
  private hopAt = -9;
  private step = 0;
  private awake = false;

  get speed() { return 150; }

  override move(w: World) {
    const b = this.back, riders = w.players.filter((p) => p.present && !apart(p.body, this) && p.body.right > b.x && p.body.x < b.right && p.body.bottom <= b.y + 2 && p.body.bottom > b.y - 330);
    this.aboard = riders.length;
    const living = w.players.filter((p) => p.present && !apart(p.body, this)).length;
    this.awake = this.aboard >= living && living > 0;
    if (!this.awake) { this.lean = 0; b.vx *= 0.8; return; }
    const mean = riders.reduce((s, p) => s + p.body.cx - b.cx, 0) / riders.length / (b.w * 0.25);
    this.lean = Math.abs(mean) < 0.16 ? 0 : Math.max(-1, Math.min(1, mean));
    b.vx += (this.lean * this.speed - b.vx) * 0.12;
    if (Math.abs(b.vx) < 2) b.vx = 0;
    this.step += Math.abs(b.vx) * TICK * 0.05;
    const grounded = w.physics.groundUnder(b) !== null;
    if (grounded && w.time - this.hopAt > 0.7 && riders.filter((p) => w.time - p.jumpedAt < TOGETHER).length >= this.props.hop) {
      this.hopAt = w.time; b.vy = -640;
      w.emit({ type: 'sound', name: 'stomp', x: b.cx, y: b.bottom });
    }
  }
  override update(w: World) {
    const { endX = Infinity, emits } = this.props;
    if (emits && this.back.right >= endX - 8) w.signals.emit(emits);
    // If he falls down a hole, so does the plan.
    if (this.back.y > w.level.bounds.killY - 60) for (const p of w.players) w.kill(p, 'lost the big guy');
  }
  override draw(g: Gfx, w: World) {
    const b = this.back, c = g.c, face = this.lean * 16, kick = Math.sin(this.step * 6) * 7;
    for (const s of [-1, 1]) for (const k of [0.3, 0.42]) g.box(b.cx + s * b.w * k - 11 + (this.lean ? kick * s : 0), b.bottom - 13, 22, 13, INK, 6, 0);
    g.box(b.x, b.y, b.w, b.h - 6, this.props.tint ?? '#7ad0a3', 20, 4);
    g.box(b.x + 10, b.y + 5, b.w - 20, 9, '#ffffff55', 5, 0);
    const ey = b.y + b.h * 0.42, blink = g.time % 4.1 < 0.12, asleep = !this.awake;
    for (const s of [-1, 1]) {
      const ex = b.cx + s * 26 + face;
      if (asleep || blink) { c.beginPath(); c.lineWidth = 4; c.strokeStyle = INK; c.arc(ex, ey - 2, 9, 0.25, Math.PI - 0.25); c.stroke(); }
      else { g.circle(ex, ey, 11, '#ffffff', 3); g.circle(ex + this.lean * 5, ey + 1, 5, INK, 0); }
    }
    c.beginPath(); c.lineWidth = 4; c.strokeStyle = INK;
    if (asleep) c.arc(b.cx + face, ey + 20, 5, 0, 7); else c.arc(b.cx + face, ey + 12, 12, 0.3, Math.PI - 0.3);
    c.stroke();
    if (asleep && this.aboard) g.count(this.aboard, w.players.filter((p) => p.present && !apart(p.body, this)).length, b.cx, b.y - 74);
    // Which way he thinks you mean.
    g.box(b.cx - 44, b.bottom - 25, 88, 9, PAPER, 5, 2.5); g.circle(b.cx + this.lean * 38, b.bottom - 20.5, 7, '#ffc531', 2.5);
  }
}
