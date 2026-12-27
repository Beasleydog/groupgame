import { apart } from '../core/body.ts';
import { TICK } from '../core/constants.ts';
import { Entity } from '../core/entity.ts';
import { INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';
import { Ball } from './ball.ts';

export interface BumperProps {
  /** Center of the pinball bumper. */
  x: number; y: number;
  /** Radius in px (default 22). */
  r?: number;
  /** Launch impulse speed in px/s (default 740). */
  power?: number;
  /** Optional signal expression enabling the bumper; always active when omitted. */
  when?: string;
  /** Neon rim color (default '#ff2ec4'). */
  color?: string;
}

/**
 * A neon pinball bumper. Launches players and beach balls radially on contact with a generous
 * arcade upward arc on side/upper hits, never snagging corners.
 */
export class Bumper extends Entity<BumperProps> {
  override z = 24;
  private cool = new Map<object, number>();
  private pop = 0;
  private on = !this.props.when;

  private bounceDir(dx: number, dy: number): [number, number] {
    const len = Math.hypot(dx, dy) || 1;
    let nx = dx / len, ny = dy / len;
    // Side & upper hits always give a generous upward arcade arc; only dead-bottom hits bounce downward.
    if (Math.abs(nx) > 0.35 && ny > -0.52) {
      ny = -0.52;
      const l2 = Math.hypot(nx, ny);
      nx /= l2; ny /= l2;
    }
    return [nx, ny];
  }

  override update(w: World) {
    const { x, y, r = 22, power = 740, when, color = '#ff2ec4' } = this.props;
    this.pop *= 0.84;
    for (const [k, t] of this.cool) {
      if (t <= TICK) this.cool.delete(k);
      else this.cool.set(k, t - TICK);
    }
    this.on = !when || w.signals.test(when);
    if (!this.on) return;

    for (const p of w.players) {
      if (!p.present || p.heldBy || p.stone || apart(p.body, this) || this.cool.has(p)) continue;
      const b = p.body;
      const cx = Math.max(b.x, Math.min(x, b.right));
      const cy = Math.max(b.y, Math.min(y, b.bottom));
      if (Math.hypot(cx - x, cy - y) >= r) continue;
      const [nx, ny] = this.bounceDir(b.cx - x, b.cy - y);
      p.launch(nx * power, ny * power);
      if (p.thrown > 0) p.thrown = Math.min(p.thrown, 0.14);
      this.cool.set(p, 0.15);
      this.pop = 1;
      w.emit({ type: 'sound', name: 'ping', x, y });
      w.emit({ type: 'burst', x, y, color, n: 10 });
      w.emit({ type: 'shake', amount: 3 });
      w.emit({ type: 'buzz', player: p.slot, ms: 45 });
    }

    for (const e of w.entities) {
      if (!(e instanceof Ball) || !e.state.out || apart(e, this) || this.cool.has(e)) continue;
      const b = e.skin;
      if (Math.hypot(b.cx - x, b.cy - y) >= r + e.size / 2) continue;
      const [nx, ny] = this.bounceDir(b.cx - x, b.cy - y);
      e.boost(ny * power * 0.92);
      b.vx = nx * power * 0.92;
      b.rx = b.ry = 0;
      this.cool.set(e, 0.22);
      this.pop = 1;
      w.emit({ type: 'sound', name: 'ping', x, y });
      w.emit({ type: 'burst', x, y, color, n: 10 });
    }
  }

  override draw(g: Gfx) {
    const { x, y, r = 22, color = '#ff2ec4' } = this.props, c = g.c;
    if (!this.on) {
      c.save();
      c.globalAlpha = 0.5;
      c.setLineDash([7, 6]);
      c.lineWidth = 3;
      c.strokeStyle = color;
      c.beginPath();
      c.arc(x, y, r - 1, 0, Math.PI * 2);
      c.stroke();
      c.restore();
      return;
    }
    const rad = r * (1 + this.pop * 0.28);
    // Outer neon halo
    c.save();
    c.globalAlpha = 0.26 + this.pop * 0.35;
    c.fillStyle = color;
    c.beginPath();
    c.arc(x, y, rad + 6, 0, Math.PI * 2);
    c.fill();
    c.restore();
    // Main bumper cap
    g.circle(x, y, rad, color, 3.2);
    g.circle(x, y, rad * 0.62, PAPER, 2.2);
    // 4-point arcade star inside
    const s = rad * 0.42;
    g.poly([[x, y - s], [x + s * 0.34, y - s * 0.34], [x + s, y], [x + s * 0.34, y + s * 0.34], [x, y + s], [x - s * 0.34, y + s * 0.34], [x - s, y], [x - s * 0.34, y - s * 0.34]], color, 1.5);
    c.fillStyle = INK;
  }
}
