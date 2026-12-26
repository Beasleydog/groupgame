import { apart, overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, mix, PAPER, type Gfx } from '../core/gfx.ts';
import type { Power } from '../core/powers.ts';
import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { Cracked } from './cracked.ts';

const W = 74, H = 58, FAST = 430;

/**
 * Lives between x and `to`, and runs at the nearest person in there. He cannot stop, so a wall at the end of his run
 * is a problem for the wall. Being hit does not kill: it sends you a long way. Butting through a Cracked knocks him out for good.
 */
export class Bully extends Entity<{ x: number; to: number; y: number }, { out: boolean }> {
  override state = { out: false };
  override persistent = true;
  override z = 41;
  x = this.props.x + (this.props.to - this.props.x) * 0.35;
  dir = 1;
  mode: 'idle' | 'aim' | 'charge' | 'dizzy' = 'idle';
  /** Seconds left of what he is doing. */
  left = 0;
  private step = 0;
  get area(): Rect { return { x: this.x - W / 2, y: this.props.y - H, w: W, h: H }; }
  override restored() { if (this.state.out) this.x = this.props.to - W / 2 - 4; }

  override struck(kind: Power, area: Rect, _p: Player, w: World) {
    if (this.state.out || !overlaps(area, this.area)) return;
    // Too big to blow away, but nobody likes a wet face.
    this.mode = 'dizzy'; this.left = kind === 'spark' ? 4 : 2;
    w.emit({ type: 'sound', name: 'squeak', x: this.x, y: this.props.y });
  }
  override update(w: World) {
    if (this.state.out) return;
    const { x, to, y } = this.props, lo = x + W / 2, hi = to - W / 2;
    this.left -= TICK;
    if (this.mode === 'idle') {
      const near = w.players.filter((p) => p.present && !apart(p.body, this) && p.body.cx > x && p.body.cx < to && p.body.bottom > y - 170 && p.body.bottom < y + 5)
        .sort((a, b) => Math.abs(a.body.cx - this.x) - Math.abs(b.body.cx - this.x))[0];
      if (near && this.left <= 0) { this.dir = Math.sign(near.body.cx - this.x) || 1; this.mode = 'aim'; this.left = 0.7; w.emit({ type: 'sound', name: 'growl', x: this.x, y }); }
    } else if (this.mode === 'aim') {
      if (this.left <= 0) { this.mode = 'charge'; }
    } else if (this.mode === 'dizzy') { if (this.left <= 0) { this.mode = 'idle'; this.left = 0.3; } }
    else {
      this.x += this.dir * FAST * TICK; this.step += TICK;
      if (w.ticks % 5 === 0) w.emit({ type: 'burst', x: this.x - this.dir * 34, y: y - 4, color: '#ffffff', n: 2 });
      if (this.x <= lo || this.x >= hi) {
        this.x = Math.max(lo, Math.min(hi, this.x)); this.mode = 'dizzy'; this.left = 1.6;
        w.emit({ type: 'sound', name: 'thud', x: this.x, y }); w.emit({ type: 'shake', amount: 7 });
        const wall = w.entities.find((e): e is Cracked => e instanceof Cracked && !e.state.gone && Math.abs((this.dir > 0 ? e.wall.x - to : x - e.wall.right)) < 12);
        if (wall) { wall.smash(w); this.state.out = true; }
      }
      for (const p of w.playersIn(this.area)) if (!p.stone && p.thrown <= 0) {
        p.launch(-this.dir * 420, -620); p.thrown = 0.6; p.stun = 0.4;
        w.emit({ type: 'sound', name: 'boing', x: p.body.cx, y }); w.emit({ type: 'buzz', player: p.slot, ms: 120 });
      }
    }
  }
  override draw(g: Gfx) {
    const { y } = this.props, c = g.c, t = g.time, out = this.state.out, woozy = out || this.mode === 'dizzy', aim = this.mode === 'aim', run = this.mode === 'charge';
    const hue = aim ? mix('#e86a4a', '#ff2f3f', 0.5 + 0.5 * Math.sin(t * 30)) : woozy ? '#d9a48e' : '#e86a4a', line = mix('#e86a4a', '#3b2350', 0.62);
    c.save(); c.translate(this.x + (aim ? Math.sin(t * 60) * 1.5 - this.dir * 5 : 0), y); c.scale(this.dir, 1);
    if (out) c.rotate(-0.09);
    for (const [i, x] of [-22, -8, 10, 24].entries()) { const s = run ? Math.sin(this.step * 26 + i * 1.7) * 7 : aim && i === 3 ? Math.sin(t * 22) * 5 : 0; g.box(x - 6 + s, -14 - Math.max(0, s * 0.5), 12, 14, line, 5, 0); }
    c.beginPath(); c.moveTo(-36, -14); c.quadraticCurveTo(-42, -52, -8, -56); c.quadraticCurveTo(34, -60, 36, -30); c.quadraticCurveTo(38, -10, 22, -9); c.lineTo(-28, -9); c.quadraticCurveTo(-35, -9, -36, -14); c.closePath();
    c.fillStyle = hue; c.fill(); c.lineWidth = 3; c.strokeStyle = line; c.lineJoin = 'round'; c.stroke();
    c.fillStyle = '#ffffff33'; c.beginPath(); c.ellipse(-8, -48, 18, 5, -0.12, 0, 7); c.fill();
    // Forehead first.
    c.beginPath(); c.ellipse(30, -36, 10, 17, 0.12, 0, 7); c.fillStyle = PAPER; c.fill(); c.lineWidth = 2.4; c.stroke();
    for (const s of [0, 1]) g.poly([[14 + s * 13, -52], [20 + s * 13, -70 + s * 3], [25 + s * 12, -50]], PAPER, 2.4);
    if (woozy) { for (const x of [10, 22]) { g.text('×', x, -34, 20, INK); } }
    else { for (const x of [10, 21]) { g.circle(x, -35, 4.6, '#ffffff', 1.4); g.circle(x + 1.5, -34, 2.1, INK, 0); } c.beginPath(); c.moveTo(3, -43); c.lineTo(26, -38); c.lineWidth = 4; c.strokeStyle = line; c.stroke(); }
    c.beginPath(); c.arc(-40, -34, 8, 1, 4); c.lineWidth = 4; c.strokeStyle = line; c.stroke();
    if (aim) for (const s of [0, 1]) { const k = (t * 4 + s * 0.5) % 1; c.globalAlpha = 1 - k; g.circle(40 + k * 16, -22 - s * 7 - k * 6, 3 + k * 6, '#ffffff', 0); }
    c.restore();
    if (woozy) for (let i = 0; i < 4; i++) { const a = t * 4 + i * 1.6; g.text('★', this.x + Math.cos(a) * 28, y - 72 + Math.sin(a) * 6, 16, '#ffc531'); }
    if (aim) g.text('!', this.x, y - 86, 34, '#ff2f3f');
  }
}
