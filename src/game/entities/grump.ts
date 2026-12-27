import { apart, overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, mix, PAPER, type Gfx } from '../core/gfx.ts';
import type { Power } from '../core/powers.ts';
import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';

const W = 38, H = 32, DAZE = 3.5;

/**
 * Walks up and down between two places in a bad mood. Its sides are prickly. Landing on it only dazes it;
 * getting rid of one takes a hat, or a friend who has eaten something. x and to: how far it walks, y the floor.
 */
export class Grump extends Entity<{ x: number; to: number; y: number; speed?: number }, { gone: boolean }> {
  override state = { gone: false };
  override persistent = true;
  override z = 40;
  x = (this.props.x + this.props.to) / 2;
  dir = -1;
  /** Seconds until it is cross again. */
  daze = 0;
  /** How it is leaving us: off into the distance, or up in smoke. */
  private exit: { vx: number; vy: number; dy: number; turn: number; t: number } | null = null;
  private squash = 0;
  /** Where it is, feet on the floor. */
  get area(): Rect { return { x: this.x - W / 2, y: this.props.y - H, w: W, h: H }; }
  get awake() { return !this.state.gone && !this.daze; }

  /** Hit by something that is not a person. */
  boot(dir: number, w: World) { if (!this.state.gone) this.leave(dir * 380, -560, w); }
  private leave(vx: number, vy: number, w: World) {
    this.state.gone = true; this.exit = { vx, vy, dy: 0, turn: 0, t: 0 };
    w.emit({ type: 'sound', name: 'squeak', x: this.x, y: this.props.y }); w.emit({ type: 'burst', x: this.x, y: this.props.y - 16, color: '#9a6bd6', n: 16 });
  }
  override poke(reach: Rect, _p: Player, w: World) {
    if (this.state.gone || !this.daze || !overlaps(reach, this.area)) return false;
    this.squash = 1; w.emit({ type: 'sound', name: 'boing', x: this.x, y: this.props.y });
    return true;
  }
  override struck(kind: Power, area: Rect, p: Player, w: World) {
    if (this.state.gone || !overlaps(area, this.area)) return;
    const d = Math.sign(this.x - p.body.cx) || 1;
    if (kind === 'fire') this.leave(d * 40, -420, w);
    if (kind === 'wind') this.leave(d * 620, -640, w);
    if (kind === 'spark') this.daze = DAZE * 2;
    // Wet through and miserable, but still there.
    if (kind === 'water') { this.daze = DAZE; this.x = Math.max(this.props.x + W / 2, Math.min(this.props.to - W / 2, this.x + d * 46)); }
  }
  override update(w: World) {
    this.squash *= 0.86;
    if (this.exit) { const e = this.exit; e.t += TICK; this.x += e.vx * TICK; e.dy += e.vy * TICK; e.vy += 1500 * TICK; e.turn += e.vx * TICK * 0.03; if (e.t > 2) this.exit = null; }
    if (this.state.gone) return;
    const { x, to, y, speed = 52 } = this.props;
    this.daze = Math.max(0, this.daze - TICK);
    // Never wakes up with somebody standing in it.
    if (this.daze && this.daze < 0.1 && w.playersIn({ x: this.x - 40, y: y - H, w: 80, h: H }).length) this.daze = 0.1;
    if (!this.daze) {
      this.x += this.dir * speed * TICK;
      if (this.x < x + W / 2) this.dir = 1;
      if (this.x > to - W / 2) this.dir = -1;
    }
    const me = this.area;
    for (const p of w.players) {
      if (!p.present || p.stone || apart(p.body, this) || !overlaps(p.body, { x: me.x + 4, y: me.y + 2, w: me.w - 8, h: me.h - 2 })) continue;
      if (p.snack?.kind === 'bun' || p.snack?.kind === 'chili') { this.leave(Math.sign(this.x - p.body.cx) * 380, -560, w); return; }
      if (this.daze > DAZE - 0.15) continue;
      // Coming down on any part of it will do. Only walking into it is a mistake.
      // Once is enough: nobody gets stuck bouncing on the same one.
      if (this.daze && p.body.vy > 0) continue;
      // Feet near the top of it count as well: a low jump with a friend on your head should not be a trap.
      if (p.body.vy > 60 || (p.body.vy > -40 && p.body.bottom < me.y + 14)) {
        this.daze = DAZE; this.squash = 1.4; p.launch(p.body.vx, -520);
        w.emit({ type: 'sound', name: 'boing', x: this.x, y: me.y });
      } else if (!this.daze) { w.kill(p, 'upset a Grump'); return; }
    }
  }
  override draw(g: Gfx) {
    if (this.state.gone && !this.exit) return;
    const { y } = this.props, c = g.c, t = g.time, e = this.exit, dazed = this.daze > 0, hue = dazed ? '#b9a3dd' : '#8b5fd0', line = mix(hue, '#3b2350', 0.62);
    c.save(); c.translate(this.x, y + (e?.dy ?? 0)); if (e) { c.globalAlpha = Math.max(0, 1 - e.t / 1.6); c.translate(0, -16); c.rotate(e.turn); c.translate(0, 16); }
    const sink = dazed ? 0.72 : 1, trot = dazed ? 0 : Math.sin(t * 13);
    c.scale(1 + this.squash * 0.22, sink - this.squash * 0.25);
    for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 9 + trot * 3 * s, -3 - Math.max(0, trot * s) * 4, 7, 4, 0, 0, 7); c.fillStyle = line; c.fill(); }
    // Spikes all round the sides, a flat springy top.
    for (const s of [-1, 1]) for (const v of [-9, -17, -24]) g.poly([[s * 15, v - 5], [s * 15, v + 5], [s * 24, v - 2]], PAPER, 1.8);
    c.beginPath(); c.moveTo(-18, -7); c.quadraticCurveTo(-20, -33, -9, -33); c.lineTo(9, -33); c.quadraticCurveTo(20, -33, 18, -7); c.quadraticCurveTo(0, -1, -18, -7); c.closePath();
    c.fillStyle = hue; c.fill(); c.lineWidth = 2.6; c.strokeStyle = line; c.lineJoin = 'round'; c.stroke();
    c.fillStyle = '#ffffff40'; c.beginPath(); c.ellipse(-4, -29, 8, 2.6, 0, 0, 7); c.fill();
    const fx = this.dir * 3;
    for (const s of [-1, 1]) {
      const ex = fx + s * 7;
      if (dazed) { c.beginPath(); for (let a = 0; a < 9; a += 0.5) c.lineTo(ex + Math.cos(a + t * 5) * a * 0.55, -20 + Math.sin(a + t * 5) * a * 0.55); c.lineWidth = 1.6; c.strokeStyle = INK; c.stroke(); continue; }
      g.circle(ex, -19, 5, '#ffffff', 1.4); g.circle(ex + this.dir * 1.6, -18, 2.3, INK, 0);
      c.beginPath(); c.moveTo(ex - s * 5, -21.5); c.lineTo(ex + s * 6, -27); c.lineWidth = 3.4; c.strokeStyle = line; c.stroke();
    }
    c.beginPath(); c.arc(fx, -6.5, 4.5, Math.PI + 0.3, -0.3); c.lineWidth = 2.2; c.strokeStyle = INK; c.stroke();
    c.restore();
    if (dazed && !e) for (let i = 0; i < 3; i++) { const a = t * 4 + i * 2.1; g.text('★', this.x + Math.cos(a) * 17, y - 38 + Math.sin(a) * 5, 13, '#ffc531'); }
  }
}
