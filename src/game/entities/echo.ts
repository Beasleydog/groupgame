import type { Body } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { PLAYER, TICK } from '../core/constants.ts';
import { DANGER, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

interface Take { slot: number; path: { x: number; y: number; f: number }[] }

/**
 * A tape machine. When `rec` goes on it films everybody in its zone for `seconds`, then plays them
 * back for ever. Echoes press buttons and can be stood on; otherwise you walk straight through
 * them. Set off `rec` again to film over the old take.
 */
export class Echo extends Entity<{ x: number; y: number; w: number; h: number; seconds: number; rec: string }> {
  override z = 48;
  mode: 'idle' | 'rec' | 'play' = 'idle';
  at = 0;
  takes: Take[] = [];
  readonly figures: Body[] = [];
  private was = false;
  get length() { return Math.round(this.props.seconds / TICK); }

  override init(w: World) {
    for (let i = 0; i < w.n; i++) {
      const b = this.body({ x: this.props.x, y: this.props.y, w: PLAYER.w, h: PLAYER.h, oneWay: true });
      b.active = false; b.person = true;
      this.figures.push(b);
    }
  }
  override move(w: World) {
    const on = w.signals.test(this.props.rec), hit = on && !this.was;
    this.was = on;
    if (hit && this.mode !== 'rec') {
      this.mode = 'rec'; this.at = 0;
      this.figures.forEach((f) => { f.active = false; });
      this.takes = w.playersIn(this.props).map((p) => ({ slot: p.slot, path: [] }));
      w.emit({ type: 'sound', name: 'clap', x: this.props.x, y: this.props.y });
    }
    if (this.mode === 'play') {
      this.at = (this.at + 1) % this.length;
      this.takes.forEach((t, i) => {
        const f = this.figures[i], p = t.path[Math.min(this.at, t.path.length - 1)];
        if (this.at === 0 || !f.active) { f.x = p.x; f.y = p.y; f.rx = f.ry = 0; f.active = true; return; }
        // Always towards where the take says, so a door in the way only holds them up.
        if (p.x !== f.x) w.physics.moveX(f, p.x - f.x);
        if (p.y !== f.y) w.physics.moveY(f, p.y - f.y);
      });
    }
  }
  override update(w: World) {
    if (this.mode !== 'rec') return;
    for (const t of this.takes) { const p = w.players[t.slot]; t.path.push({ x: p.body.x, y: p.body.y, f: p.facing }); }
    this.at++;
    const left = (this.length - this.at) * TICK;
    if (left < 3 && Math.ceil(left) !== Math.ceil(left + TICK)) w.emit({ type: 'sound', name: 'tick', x: this.props.x, y: this.props.y });
    if (this.at >= this.length) { this.mode = 'play'; this.at = -1; w.emit({ type: 'sound', name: 'rewind', x: this.props.x, y: this.props.y }); }
  }
  /** Seconds until the tape starts over. */
  get left() { return (this.length - this.at) * TICK; }

  override draw(g: Gfx, w: World) {
    const { x, y, w: width, h } = this.props, c = g.c;
    if (this.mode === 'idle') return;
    c.save(); c.setLineDash([14, 14]); c.lineDashOffset = this.mode === 'play' ? -g.time * 30 : 0; c.lineWidth = 4;
    c.strokeStyle = this.mode === 'rec' ? DANGER : '#ffffff99'; c.strokeRect(x, y, width, h); c.restore();
    if (this.mode === 'play') this.takes.forEach((t, i) => {
      const f = this.figures[i], q = t.path[Math.max(0, Math.min(this.at, t.path.length - 1))], step = Math.sin(g.time * 24 + i) * (Math.abs(f.movedX) > 1 ? 4 : 0);
      c.save(); c.translate(f.cx, f.bottom); c.globalAlpha = 0.62;
      for (const s of [-1, 1]) g.box(s * 7 - 4 + step, -9, 8, 9, INK, 4, 0);
      g.box(-f.w / 2, -f.h, f.w, f.h - 4, g.hue(t.slot), 9, 2.5);
      c.globalAlpha = 0.35; for (let k = -f.h + 5; k < -8; k += 6) { c.fillStyle = '#ffffff'; c.fillRect(-f.w / 2 + 2, k, f.w - 4, 2); }
      c.globalAlpha = 0.9; for (const s of [-1, 1]) g.box(s * 5 + q.f * 2 - 2, -23, 4, 6, INK, 2, 0);
      c.restore();
    });
    const near = w.players.filter((p) => p.present && p.body.cx > x && p.body.cx < x + width);
    const at = near.length ? near.reduce((s, p) => s + p.body.cx, 0) / near.length : x + 90, cx = Math.max(x + 96, Math.min(x + width - 96, at)), cy = y + 34;
    const rec = this.mode === 'rec', k = this.at / this.length;
    g.box(cx - 88, cy - 21, 176, 42, PAPER, 12, 4);
    if (rec) { if (g.time % 1 < 0.6) g.circle(cx - 66, cy, 9, DANGER, 2.5); } else g.poly([[cx - 74, cy - 9], [cx - 58, cy], [cx - 74, cy + 9]], '#7be08a', 2.5);
    g.box(cx - 46, cy - 7, 118, 14, '#0000001a', 7, 2.5); g.box(cx - 45, cy - 6, Math.max(3, 116 * Math.max(0, k)), 12, rec ? DANGER : '#7be08a', 6, 0);
  }
}
