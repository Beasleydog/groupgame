import { TICK } from '../core/constants.ts';
import { INK, type Gfx } from '../core/gfx.ts';
import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import type { Modifier } from '../level/types.ts';

/** Ropes everybody together in a line. Someone with their feet down holds whoever fell. */
export class Tether implements Modifier {
  readonly name = 'tether';
  private climb: number[] = [];
  constructor(private length = 150) {}
  reset() { this.climb = []; }

  private links(w: World): [Player, Player][] {
    const line = w.players.filter((p) => p.present);
    return line.slice(1).map((p, i) => [line[i], p]);
  }

  update(w: World) {
    this.climb = w.players.map((_, i) => Math.max(0, (this.climb[i] ?? 0) - TICK));
    // A few passes, so a pull travels down a chain of seven within a tick or two.
    for (let pass = 0; pass < 4; pass++) for (const [a, b] of this.links(w)) {
      const dx = b.body.cx - a.body.cx, dy = b.body.cy - a.body.cy, d = Math.hypot(dx, dy);
      const over = d - this.length;
      if (over <= 0) continue;
      const ux = dx / d, uy = dy / d;
      const firmA = a.grounded, firmB = b.grounded;
      const ka = firmA === firmB ? 0.5 : firmA ? 0.1 : 0.9;
      this.pull(w, a, ux, uy, over * ka);
      this.pull(w, b, -ux, -uy, over * (1 - ka));
      if (pass) continue;
      this.tug(w, a, b); this.tug(w, b, a);
    }
  }
  private pull(w: World, p: Player, ux: number, uy: number, by: number) {
    const b = p.body, away = b.vx * ux + b.vy * uy;
    if (away < 0) { b.vx -= ux * away * 0.8; b.vy -= uy * away * 0.8; }
    if (Math.abs(ux * by) > 0.05) w.physics.moveX(b, ux * by);
    if (Math.abs(uy * by) > 0.05) w.physics.moveY(b, uy * by);
  }
  /** Hanging below a teammate, jump climbs the rope. */
  private tug(w: World, p: Player, anchor: Player) {
    if (p.grounded || !p.input.jumpPressed || this.climb[p.slot] > 0 || anchor.body.cy > p.body.cy - 30) return;
    this.climb[p.slot] = 0.45;
    p.jump(w, 0.95);
  }
  draw(g: Gfx, w: World) {
    const c = g.c;
    for (const [a, b] of this.links(w)) {
      const d = Math.hypot(b.body.cx - a.body.cx, b.body.cy - a.body.cy), slack = Math.max(0, this.length - d) * 0.5;
      const path = () => {
        c.beginPath(); c.moveTo(a.body.cx, a.body.cy + 4);
        c.quadraticCurveTo((a.body.cx + b.body.cx) / 2, (a.body.cy + b.body.cy) / 2 + 4 + slack, b.body.cx, b.body.cy + 4);
        c.stroke();
      };
      c.lineCap = 'round';
      c.strokeStyle = INK; c.lineWidth = 9; path();
      c.strokeStyle = d > this.length - 4 ? '#ff8b5c' : '#ffe08a'; c.lineWidth = 4; path();
    }
  }
}
