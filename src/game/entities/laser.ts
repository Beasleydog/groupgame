import { Entity } from '../core/entity.ts';
import { apart, overlaps } from '../core/body.ts';
import { Player, type Team } from '../core/player.ts';
import { DANGER as RED, INK, TEAM, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

export interface LaserProps {
  /** The emitter. The beam starts here and stops at the first solid thing that is not a person. */
  x: number; y: number;
  aim: 'left' | 'right' | 'down' | 'up';
  range?: number;
  /** Off while this signal expression is true. */
  off?: string;
  /** Harmless to this team, and stopped by them. Deadly to the other one. */
  team?: Team;
  /** Blinks: seconds on, then seconds off. */
  on?: number; pause?: number; phase?: number;
}

export class Laser extends Entity<LaserProps> {
  override z = 30;
  private lit = false;
  private warn = false;
  private beam = { x: 0, y: 0, w: 0, h: 0 };

  /** Does it stop on something before it gets down to this height? */
  short(y: number) { return this.props.aim === 'down' && this.beam.h > 0 && this.beam.y + this.beam.h <= y; }

  override update(w: World) {
    const { x, y, aim, range = 1600, off, on = 0, pause = 0, phase = 0 } = this.props;
    const cycle = on + pause, t = cycle ? (w.time + phase) % cycle : 0;
    const was = this.lit;
    this.lit = !(off && w.signals.test(off)) && (!cycle || t < on);
    this.warn = !this.lit && !!cycle && t > cycle - 0.45;
    if (this.lit !== was && !cycle) w.emit({ type: 'sound', name: 'zap', x, y });
    const horizontal = aim === 'left' || aim === 'right', s = aim === 'right' || aim === 'down' ? 1 : -1;
    const full = horizontal
      ? { x: s > 0 ? x : x - range, y: y - 4, w: range, h: 8 }
      : { x: x - 4, y: s > 0 ? y : y - range, w: 8, h: range };
    let len = range;
    for (const b of w.physics.near(full)) {
      if (!b.active || !b.solid || !overlaps(full, b) || apart(this, b)) continue;
      if (b.owner instanceof Player && !b.owner.stone && b.owner.team !== this.props.team) continue;
      const d = horizontal ? (s > 0 ? b.x - x : x - b.right) : s > 0 ? b.y - y : y - b.bottom;
      if (d >= -4) len = Math.min(len, Math.max(0, d));
    }
    this.beam = horizontal
      ? { x: s > 0 ? x : x - len, y: y - 4, w: len, h: 8 }
      : { x: x - 4, y: s > 0 ? y : y - len, w: 8, h: len };
    const team = this.props.team, hit = w.playersIn(this.reach()).filter((p) => team === undefined || this.beam.w > this.beam.h || Math.abs(p.body.cx - x) < 7);
    if (this.lit) for (const p of hit) {
      if (!p.stone && p.team !== this.props.team) w.kill(p, 'got toasted');
    }
  }
  /** Team beams forgive a rough edge, so sheltering under somebody does not take pixel-perfect feet. */
  private reach() {
    const b = this.beam;
    return this.props.team === undefined || b.w > b.h ? b : { x: b.x + 3.5, y: b.y, w: 1, h: b.h };
  }
  override draw(g: Gfx) {
    const { x, y, team } = this.props, b = this.beam, DANGER = team === undefined ? RED : TEAM[team];
    if (this.lit) {
      g.c.fillStyle = DANGER; g.c.fillRect(b.x, b.y - 1, b.w, b.h + 2);
      g.c.fillStyle = '#ffffff'; b.w > b.h ? g.c.fillRect(b.x, b.y + 2.5, b.w, 3) : g.c.fillRect(b.x + 2.5, b.y, 3, b.h);
    } else if (this.warn) {
      g.c.fillStyle = DANGER; b.w > b.h ? g.c.fillRect(b.x, b.y + 3, b.w, 2) : g.c.fillRect(b.x + 3, b.y, 2, b.h);
    }
    g.box(x - 13, y - 13, 26, 26, INK, 7, 0); g.circle(x, y, 6, this.lit ? DANGER : '#6f6888', 0);
    if (team !== undefined) g.emblem(team, x, y - 30, 15);
  }
}
