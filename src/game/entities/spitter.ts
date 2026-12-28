import { apart, overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, type Gfx } from '../core/gfx.ts';
import type { Power } from '../core/powers.ts';
import { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { Cracked } from './cracked.ts';
import { Grump } from './grump.ts';

const TARGETS = [Grump, Cracked];

const SIZE = 42, R = 13, WARN = 0.45;
export interface Shot { x: number; dir: number }

/**
 * A little cannon with one idea. Jump over what it spits, or land on it. It will not fire at anybody right in front of
 * its nose. What it spits goes through cracked walls and Grumps, so it can be made useful.
 */
export class Spitter extends Entity<{ x: number; y: number; dir: 1 | -1; range: number; every?: number; phase?: number; speed?: number }> {
  override z = 46;
  readonly box = this.body({ x: this.props.x, y: this.props.y - SIZE, w: SIZE, h: SIZE });
  shots: Shot[] = [];
  private t = this.props.phase ?? 0;
  private kick = 0;
  get speed() { return this.props.speed ?? 170; }
  area(s: Shot): Rect { return { x: s.x - R, y: this.props.y - 20 - R, w: 2 * R, h: 2 * R }; }
  private nose(): Rect { const { x, y, dir } = this.props; return { x: dir > 0 ? x + SIZE : x - 84, y: y - SIZE, w: 84, h: SIZE }; }

  override struck(kind: Power, area: Rect, p: Player) {
    // A gust turns them round.
    if (kind === 'wind') for (const s of this.shots) if (overlaps(area, this.area(s))) s.dir = Math.sign(s.x - p.body.cx) || 1;
  }
  override update(w: World) {
    const { x, y, dir, range, every = 2.7 } = this.props;
    this.t += TICK; this.kick *= 0.88;
    if (this.t >= every) {
      if (w.playersIn(this.nose()).length) this.t = every - WARN;
      else { this.t = 0; this.kick = 1; this.shots.push({ x: dir > 0 ? x + SIZE + R : x - R, dir }); w.emit({ type: 'sound', name: 'kick', x, y }); }
    }
    this.shots = this.shots.filter((s) => {
      s.x += s.dir * this.speed * TICK;
      const me = this.area(s), pop = () => { w.emit({ type: 'burst', x: s.x, y: y - 20, color: '#4a4560', n: 9 }); return false; };
      if (Math.abs(s.x - x) > range) return pop();
      for (const e of w.of<Grump | Cracked>(TARGETS)) {
        if (apart(e, this)) continue;
        if (e instanceof Grump && !e.state.gone && overlaps(me, e.area)) { e.struck('wind', me, { body: { cx: s.x - s.dir * 20 } } as unknown as Player, w); return pop(); }
        if (e instanceof Cracked && !e.state.gone && overlaps({ ...me, x: me.x - 6, w: me.w + 12 }, e.wall)) { e.smash(w); return pop(); }
      }
      if (w.physics.near(me).some((b) => b.active && b.solid && !b.oneWay && !(b.owner instanceof Player) && b !== this.box && !apart(b, this) && overlaps(me, b))) return pop();
      for (const p of w.players) {
        if (!p.present || apart(p.body, this) || !overlaps({ x: me.x + 4, y: me.y + 4, w: me.w - 8, h: me.h - 4 }, p.body)) continue;
        if (p.stone || p.snack?.kind === 'bun') return pop();
        if (p.body.vy > 60) { p.launch(p.body.vx, -430); w.emit({ type: 'sound', name: 'boing', x: s.x, y }); return pop(); }
        w.kill(p, 'was spat at'); return pop();
      }
      return true;
    });
  }
  override draw(g: Gfx) {
    const { x, y, dir, every = 2.7 } = this.props, c = g.c, warn = this.t > every - WARN ? Math.sin(g.time * 50) * 2 : 0;
    for (const s of this.shots) {
      const me = this.area(s), cy = me.y + R;
      g.circle(s.x, cy, R + 1, '#4a4560', 3); g.circle(s.x - 4, cy - 5, 3, '#ffffff90', 0);
      for (const k of [-1, 1]) g.circle(s.x + s.dir * 5 + k * 4, cy - 1, 2.6, '#ffffff', 0);
      c.fillStyle = INK; c.globalAlpha = 0.2; for (let i = 1; i < 4; i++) { c.beginPath(); c.arc(s.x - s.dir * (R + i * 9), cy, 6 - i, 0, 7); c.fill(); } c.globalAlpha = 1;
    }
    const cx = x + SIZE / 2 - dir * this.kick * 6 + warn;
    g.box(cx - SIZE / 2, y - 12, SIZE, 12, '#7b5a4a', 4);
    g.box(cx - 17, y - SIZE, 34, 34, '#5f6b9e', 14);
    g.box(dir > 0 ? cx + 9 : cx - 23, y - SIZE + 4, 14, 27, '#8390cf', 5);
    g.circle(cx - dir * 4, y - SIZE + 13, 5, '#ffffff', 1.6); g.circle(cx - dir * 2, y - SIZE + 13, 2.3, INK, 0);
  }
}
