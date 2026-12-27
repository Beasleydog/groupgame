import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/**
 * A ghost that only comes closer while nobody is looking. Somebody has to face it, all the time.
 * Wakes once everybody is past `startAt`, and will not follow past `endAt`. y is the floor.
 */
export class Shy extends Entity<{ x: number; startAt: number; endAt: number; y: number; speed: number; /** How far off it can be and still mind being looked at. */ sight?: number }> {
  override z = 62;
  x = this.props.x;
  awake = false;
  /** Whoever is facing it right now. */
  seenBy = -1;
  private hide = 0;
  private gone = 0;
  override update(w: World) {
    const { startAt, endAt, speed, y, sight = 900 } = this.props, there = w.players.filter((p) => p.present);
    if (!this.awake) {
      if (!there.length || !there.every((p) => p.body.cx > startAt)) return;
      this.awake = true; w.emit({ type: 'sound', name: 'boo', x: this.x, y });
    }
    // Everybody got through. It goes home.
    if (this.gone || (there.length && there.every((p) => p.body.x > endAt))) { this.gone += TICK; return; }
    const seer = there.find((p) => p.facing === Math.sign(this.x - p.body.cx) && Math.abs(this.x - p.body.cx) < sight);
    if (!!seer !== this.seenBy >= 0) w.emit({ type: 'sound', name: seer ? 'squeak' : 'tick', x: this.x, y });
    this.seenBy = seer?.slot ?? -1;
    this.hide += ((seer ? 1 : 0) - this.hide) * 0.2;
    if (seer) return;
    const near = there.sort((a, b) => Math.abs(a.body.cx - this.x) - Math.abs(b.body.cx - this.x))[0];
    if (!near) return;
    this.x = Math.min(endAt, this.x + Math.sign(near.body.cx - this.x) * speed * TICK);
    for (const p of there) if (Math.abs(p.body.cx - this.x) < 34 && p.body.bottom > y - 95) { w.kill(p, 'did not look behind them'); return; }
  }
  override draw(g: Gfx, w: World) {
    if (!this.awake || this.gone > 1) return;
    const c = g.c, t = g.time, y = this.props.y - 44 + Math.sin(t * 2.4) * 5, h = this.hide;
    const d = Math.sign((w.players.find((p) => p.present)?.body.cx ?? this.x + 1) - this.x) || 1;
    c.save(); c.translate(this.x, y); c.globalAlpha = (0.92 - h * 0.35) * (1 - this.gone); c.scale(d * (1 - h * 0.08), 1 + h * 0.04);
    c.beginPath(); c.moveTo(-32, 30); c.quadraticCurveTo(-38, -36, 0, -38); c.quadraticCurveTo(38, -36, 32, 30);
    for (let i = 0; i < 4; i++) { const x = 32 - i * 16; c.quadraticCurveTo(x - 4, 42 + Math.sin(t * 6 + i) * 4, x - 8, 30); c.quadraticCurveTo(x - 12, 22, x - 16, 30); }
    c.closePath(); c.fillStyle = '#f4f0ff'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#8a7cb8'; c.lineJoin = 'round'; c.stroke();
    c.fillStyle = '#ff9db5aa'; for (const s of [-1, 1]) { c.beginPath(); c.ellipse(5 + s * 17, 2, 6, 3.4, 0, 0, 7); c.fill(); }
    if (h > 0.5) { // Paws over its eyes. If it cannot see you, you cannot see it.
      for (const s of [-1, 1]) g.circle(5 + s * 9, -8, 9, '#e4dcfa', 2.4);
      c.beginPath(); c.arc(5, 9, 3, 0, 7); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
    } else {
      for (const s of [-1, 1]) { g.circle(5 + s * 10, -9, 6.5, INK, 0); g.circle(7 + s * 10, -11, 2.2, '#ffffff', 0); }
      c.beginPath(); c.arc(5, 4, 11, 0, Math.PI); c.closePath(); c.fillStyle = '#5a2350'; c.fill();
      for (const x of [-1, 5, 11]) g.poly([[x - 3, 4], [x + 3, 4], [x, 9]], '#ffffff', 0);
    }
    c.restore();
  }
}
