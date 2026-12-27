import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { DANGER, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** It waits for people further back than this, so nobody pays for a friend who runs ahead. */
const LATE = 420;

/** A wall of teeth that sweeps right once somebody crosses `startAt`, and stops at `endAt`. */
export class Chaser extends Entity<{ x: number; startAt: number; endAt: number; speed: number; top: number; bottom: number }> {
  override z = 70;
  x = this.props.x;
  private running = false;

  override update(w: World) {
    const { startAt, endAt, speed } = this.props;
    if (!this.running) {
      if (this.x < endAt && w.players.some((p) => p.present && p.body.x > startAt && p.body.x < endAt) && w.players.every((p) => !p.present || p.body.x > startAt - LATE)) {
        this.running = true;
        w.emit({ type: 'shake', amount: 8 }); w.emit({ type: 'sound', name: 'thud', x: this.x, y: 0 });
      }
      return;
    }
    if (this.x < endAt) this.x += speed * TICK; else return;
    for (const p of w.players) if (p.present && p.body.x < this.x) w.kill(p, 'was too slow');
  }
  override draw(g: Gfx) {
    if (!this.running) return;
    const { top, bottom } = this.props, x = this.x;
    g.c.fillStyle = INK; g.c.fillRect(x - 2400, top, 2400, bottom - top);
    const bite = Math.sin(g.time * 14) * 6;
    for (let y = top; y < bottom; y += 40) g.poly([[x - 2, y], [x + 26 + bite, y + 20], [x - 2, y + 40]], PAPER, 3);
    for (let y = top + 200; y < bottom; y += 480) {
      g.circle(x - 60, y, 26, PAPER, 0); g.circle(x - 50, y, 11, DANGER, 0);
    }
  }
}
