import { Entity } from '../core/entity.ts';
import { overlaps } from '../core/body.ts';
import { TICK, TILE } from '../core/constants.ts';
import { INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

const H = 64, SHAKE = 0.4, NAP = 1.2, RISE = 140;
/** How close you have to come before it drops. */
const NOSE = 46;

/**
 * Hangs over the path and drops on whoever comes close. Put your nose in, step back, let it land, and go under while
 * it winds itself up. x is its left edge, y the floor. `emits` is sent while it is sitting on the floor, for
 * things that need something heavier than people.
 */
export class Stomper extends Entity<{ x: number; y: number; w?: number; up?: number; rest?: number; emits?: string }> {
  override z = 45;
  readonly w = this.props.w ?? 2 * TILE;
  private top = this.props.y - (this.props.up ?? 4.6 * TILE) - H;
  readonly slab = this.body({ x: this.props.x, y: this.top, w: this.w, h: H });
  mode: 'up' | 'shake' | 'fall' | 'down' | 'rise' | 'nap' = 'up';
  private t = 0;
  private v = 0;
  /** Only when it is on its way down. */
  get crush() { return this.mode === 'fall'; }

  /** Is it safe to walk under it for this many seconds? */
  clear(s: number) {
    const left = (this.slab.y - this.top) / RISE;
    if (this.mode === 'nap') return NAP - this.t > s;
    return this.mode === 'rise' && this.props.y - this.slab.bottom > 44 && left + NAP > s;
  }
  private set(mode: Stomper['mode']) { this.mode = mode; this.t = 0; this.v = 0; }
  override move(w: World) {
    const { x, y, rest = 1.1 } = this.props, b = this.slab;
    this.t += TICK;
    if (this.mode === 'up') {
      const zone = { x: x - NOSE, y: b.bottom, w: this.w + 2 * NOSE, h: y - b.bottom };
      if (w.players.some((p) => p.present && (p.body.dim === undefined || b.dim === undefined || p.body.dim === b.dim) && overlaps(zone, p.body))) { this.set('shake'); w.emit({ type: 'sound', name: 'growl', x: b.cx, y: b.cy }); }
    } else if (this.mode === 'shake' && this.t > SHAKE) this.set('fall');
    else if (this.mode === 'fall') {
      this.v = Math.min(1000, this.v + 3600 * TICK);
      w.physics.moveY(b, Math.min(this.v * TICK, y - b.bottom));
      if (b.bottom >= y || this.t > 1) { this.set('down'); w.emit({ type: 'sound', name: 'stomp', x: b.cx, y }); w.emit({ type: 'shake', amount: 5 }); w.emit({ type: 'burst', x: b.cx, y, color: '#d9d2e6', n: 10 }); }
    } else if (this.mode === 'down' && this.t > rest) this.set('rise');
    else if (this.mode === 'rise') { w.physics.moveY(b, -Math.min(RISE * TICK, b.y - this.top)); if (b.y <= this.top) this.set('nap'); }
    else if (this.mode === 'nap' && this.t > NAP) this.set('up');
  }
  override update(w: World) { if (this.mode === 'down' && this.props.emits) w.signals.emit(this.props.emits); }
  override draw(g: Gfx) {
    const b = this.slab, { y, emits } = this.props, { mode } = this, x = b.x + (mode === 'shake' ? Math.sin(g.time * 75) * 3 : 0), c = g.c;
    if (emits) { const on = mode === 'down'; g.box(b.x + 6, y - (on ? 3 : 9), b.w - 12, on ? 5 : 11, on ? '#7be08a' : PAPER, 4); }
    // Its chain, and where it is going to land.
    c.fillStyle = INK; for (let k = this.top - 120; k < b.y; k += 14) c.fillRect(b.cx - 3, k, 6, 9);
    c.globalAlpha = 0.16; c.beginPath(); c.ellipse(b.cx, y, b.w * 0.55, 6, 0, 0, 7); c.fill(); c.globalAlpha = 1;
    for (let i = 0; i < 4; i++) { const px = x + 6 + (i * (b.w - 12)) / 4, pw = (b.w - 12) / 4; g.poly([[px, b.bottom - 6], [px + pw / 2, b.bottom + 3], [px + pw, b.bottom - 6]], PAPER, 2); }
    g.box(x, b.y, b.w, b.h - 5, '#8a93b8', 10);
    const cy = b.y + 26, asleep = mode === 'rise' || mode === 'nap', cross = mode === 'shake' || mode === 'fall';
    for (const s of [-1, 1]) {
      const ex = x + b.w / 2 + s * 17;
      c.strokeStyle = INK; c.lineWidth = 3;
      if (asleep) { c.beginPath(); c.arc(ex, cy - 2, 6, 0.3, Math.PI - 0.3); c.stroke(); continue; }
      g.circle(ex, cy, cross ? 9 : 7, '#ffffff', 2); g.circle(ex, cy + 3, 3.4, INK, 0);
      c.beginPath(); c.moveTo(ex - s * 9, cy - (cross ? 5 : 8)); c.lineTo(ex + s * 9, cy - 12); c.lineWidth = 4; c.stroke();
    }
    c.beginPath(); c.moveTo(x + b.w / 2 - 12, b.y + 46); c.lineTo(x + b.w / 2 + 12, b.y + 46); c.lineWidth = 3.4; c.stroke();
  }
}
