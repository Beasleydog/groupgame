import { apart, overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { Power } from '../core/powers.ts';
import { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { Cracked } from './cracked.ts';
import { EvilLevi } from './evil-levi.ts';
import { Grump } from './grump.ts';

const TARGETS = [Grump, EvilLevi, Cracked];

const W = 48, H = 44, R = 11, GRAV = 1250, WARN = 0.45;
export interface TennisBall { x: number; y: number; vx: number; vy: number; life: number }

export interface LeviLauncherProps {
  x: number; y: number; dir: 1 | -1; range: number;
  every?: number; phase?: number; speed?: number; lob?: number;
}

/**
 * Levi's blue-and-yellow tennis ball launcher. Fires bouncy neon-green tennis balls along the floor.
 * Run under high arcs, jump low bounces, or stomp a ball from above to pop it for an extra mid-air boost!
 */
export class LeviLauncher extends Entity<LeviLauncherProps> {
  override z = 46;
  readonly box = this.body({ x: this.props.x, y: this.props.y - H, w: W, h: H });
  balls: TennisBall[] = [];
  private t = this.props.phase ?? 0;
  private kick = 0;

  get speed() { return this.props.speed ?? 195; }
  area(b: TennisBall): Rect { return { x: b.x - R, y: b.y - R, w: 2 * R, h: 2 * R }; }
  private nose(): Rect { const { x, y, dir } = this.props; return { x: dir > 0 ? x + W : x - 80, y: y - H, w: 80, h: H }; }

  override struck(kind: Power, area: Rect, p: Player) {
    if (kind === 'wind') for (const b of this.balls) if (overlaps(area, this.area(b))) b.vx = (Math.sign(b.x - p.body.cx) || 1) * Math.abs(b.vx) * 1.3;
  }

  override update(w: World) {
    const { x, y, dir, range, every = 2.6, lob = 420 } = this.props;
    this.t += TICK; this.kick *= 0.86;
    if (this.t >= every) {
      if (w.playersIn(this.nose()).length) this.t = every - WARN;
      else {
        this.t = 0; this.kick = 1;
        this.balls.push({ x: dir > 0 ? x + W + R : x - R, y: y - 28, vx: dir * this.speed, vy: -lob, life: 6 });
        w.emit({ type: 'sound', name: 'boing', x, y });
      }
    }
    this.balls = this.balls.filter((b) => {
      b.life -= TICK;
      b.vy += GRAV * TICK;
      b.x += b.vx * TICK;
      b.y += b.vy * TICK;
      const pop = () => { w.emit({ type: 'burst', x: b.x, y: b.y, color: '#c7f43c', n: 8 }); return false; };
      if (b.life <= 0 || Math.abs(b.x - x) > range) return pop();
      if (b.y + R >= y) {
        b.y = y - R;
        b.vy = -Math.max(300, Math.abs(b.vy) * 0.78);
        w.emit({ type: 'sound', name: 'tick', x: b.x, y });
      }
      const me = this.area(b);
      for (const e of w.of<Grump | EvilLevi | Cracked>(TARGETS)) {
        if (apart(e, this)) continue;
        if ((e instanceof Grump || e instanceof EvilLevi) && !e.state.gone && overlaps(me, e.area)) {
          e.struck('wind', me, { body: { cx: b.x - Math.sign(b.vx) * 20 } } as unknown as Player, w);
          return pop();
        }
        if (e instanceof Cracked && !e.state.gone && overlaps({ ...me, x: me.x - 6, w: me.w + 12 }, e.wall)) { e.smash(w); return pop(); }
      }
      if (w.physics.near(me).some((s) => s.active && s.solid && !s.oneWay && !(s.owner instanceof Player) && s !== this.box && !apart(s, this) && overlaps(me, s))) return pop();
      for (const p of w.players) {
        if (!p.present || apart(p.body, this) || !overlaps({ x: me.x + 3, y: me.y + 3, w: me.w - 6, h: me.h - 4 }, p.body)) continue;
        if (p.stone || p.snack?.kind === 'bun') return pop();
        if (p.body.vy > 40 || p.body.bottom < b.y + 4) {
          p.launch(p.body.vx, -540);
          w.emit({ type: 'sound', name: 'boing', x: b.x, y: b.y });
          return pop();
        }
        w.kill(p, 'beaned by a tennis ball');
        return pop();
      }
      return true;
    });
  }

  override draw(g: Gfx) {
    const { x, y, dir, every = 2.6 } = this.props, c = g.c, warn = this.t > every - WARN ? Math.sin(g.time * 52) * 2 : 0;
    // Bouncing neon-green tennis balls with white seams
    for (const b of this.balls) {
      g.circle(b.x, b.y, R, '#c7f43c', 2.2);
      c.save(); c.translate(b.x, b.y); c.rotate(b.x * 0.06);
      c.beginPath(); c.arc(-4, 0, R - 3, -0.9, 0.9); c.lineWidth = 1.8; c.strokeStyle = PAPER; c.stroke();
      c.beginPath(); c.arc(4, 0, R - 3, Math.PI - 0.9, Math.PI + 0.9); c.stroke();
      c.restore();
    }
    const cx = x + W / 2 - dir * this.kick * 5 + warn;
    // Yellow flared top hopper funnel (iconic Levi Ball Launcher!)
    g.poly([[cx - 12, y - 34], [cx + 12, y - 34], [cx + 19, y - 50], [cx - 19, y - 50]], '#f4c542', 2.4);
    // Blue rounded launcher body
    g.box(cx - 22, y - 36, 44, 30, '#3c88d8', 10, 2.4);
    // Dark feet
    g.box(cx - 19, y - 8, 11, 8, '#26384d', 3, 1.5);
    g.box(cx + 8, y - 8, 11, 8, '#26384d', 3, 1.5);
    // Orange rim + dark circular barrel facing firing direction
    const bx = cx + dir * 10;
    g.circle(bx, y - 22, 10, '#f4a242', 2.2);
    g.circle(bx + dir * 2, y - 22, 6.5, INK, 0);
  }
}
