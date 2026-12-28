import { apart, overlaps } from '../core/body.ts';
import { PLAYER, TICK } from '../core/constants.ts';
import { Entity } from '../core/entity.ts';
import { INK, type Gfx } from '../core/gfx.ts';
import type { Team } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { Ball } from './ball.ts';
import { Box } from './box.ts';

const LOOSE = [Ball, Box];

export interface MoonZoneProps {
  /** Top-left corner and size of the low-gravity bubble. */
  x: number; y: number; w: number; h: number;
  /** Effective gravity multiplier (default 0.38 = 38% Earth gravity). */
  gravity?: number;
  /** Optional signal expression powering the bubble; always on if omitted. */
  when?: string;
  /** Optional team restriction (0 = Sun, 1 = Moon); affects everyone if omitted. */
  team?: Team;
}

/**
 * A low-gravity Lunar Bubble. Inside it, airborne players, beach balls, and crates float in slow
 * motion and leap much higher and further than on Earth. Grounded bodies are untouched.
 */
export class MoonZone extends Entity<MoonZoneProps> {
  override z = 14;
  private power = this.props.when ? 0 : 1;

  override update(w: World) {
    const { x, y, w: width, h, gravity = 0.38, when, team } = this.props;
    const on = !when || w.signals.test(when);
    this.power = Math.max(0, Math.min(1, this.power + (on ? 1 : -1) * 10 * TICK));
    if (!on) return;

    const area = { x, y, w: width, h };
    const refund = 1 - gravity;
    for (const p of w.players) {
      if (!p.present || p.heldBy || p.stone || p.grounded || apart(p.body, this)) continue;
      if (team !== undefined && p.team !== team) continue;
      if (!overlaps(p.body, area)) continue;
      const fall = p.upside ? -1 : 1;
      p.body.vy -= fall * refund * PLAYER.gravity * TICK;
      if (p.body.vy * fall > 380) p.body.vy = fall * 380;
    }
    for (const e of w.of<Ball | Box>(LOOSE)) {
      if (apart(e, this)) continue;
      if (e instanceof Ball && e.state.out && !w.physics.groundUnder(e.skin) && overlaps(e.skin, area)) {
        e.skin.vy -= refund * 1500 * TICK;
        if (e.skin.vy > 340) e.skin.vy = 340;
      } else if (e instanceof Box && !w.physics.groundUnder(e.crate) && overlaps(e.crate, area)) {
        e.crate.vy -= refund * PLAYER.gravity * TICK;
        if (e.crate.vy > 340) e.crate.vy = 340;
      }
    }
  }

  override draw(g: Gfx) {
    const { x, y, w: width, h } = this.props, c = g.c, p = this.power;
    c.save();
    if (p > 0.05) {
      const grad = c.createLinearGradient(x, y, x, y + h);
      grad.addColorStop(0, `rgba(155, 123, 255, ${(0.22 * p).toFixed(3)})`);
      grad.addColorStop(0.55, `rgba(215, 211, 255, ${(0.14 * p).toFixed(3)})`);
      grad.addColorStop(1, `rgba(155, 123, 255, ${(0.2 * p).toFixed(3)})`);
      c.fillStyle = grad;
      c.beginPath();
      c.roundRect(x, y, width, h, 14);
      c.fill();

      // Drifting stardust sparkles inside the bubble.
      c.save();
      c.beginPath();
      c.roundRect(x + 2, y + 2, width - 4, h - 4, 12);
      c.clip();
      const stars = Math.max(6, Math.round((width * h) / 6500));
      for (let i = 0; i < stars; i++) {
        const sx = x + 12 + (((i * 73 + 29) % 100) / 100) * Math.max(8, width - 24);
        const speed = 18 + ((i * 19) % 26);
        const sy = y + h - ((g.time * speed + i * 53) % Math.max(16, h));
        const twinkle = 0.45 + 0.45 * Math.sin(g.time * 4 + i * 1.7);
        c.globalAlpha = p * twinkle;
        c.fillStyle = i % 3 === 0 ? '#ffffff' : '#e6deff';
        c.beginPath();
        c.arc(sx + Math.sin(g.time * 1.5 + i) * 5, sy, 1.8 + (i % 3) * 0.7, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    // Dashed silver bubble rim.
    c.globalAlpha = 0.25 + 0.65 * p;
    c.strokeStyle = p > 0.3 ? '#d7d3ff' : '#9b96b8';
    c.lineWidth = 3;
    c.setLineDash([10, 8]);
    c.lineDashOffset = -g.time * 18 * p;
    c.beginPath();
    c.roundRect(x + 1.5, y + 1.5, width - 3, h - 3, 14);
    c.stroke();
    c.setLineDash([]);

    // Crescent moon badge in the top-left corner.
    const bx = x + 22, by = y + 22;
    c.globalAlpha = 0.35 + 0.65 * p;
    c.fillStyle = p > 0.3 ? '#fff3a1' : '#b7b2cf';
    c.strokeStyle = INK;
    c.lineWidth = 2;
    c.beginPath();
    c.arc(bx, by, 9, 0.35, Math.PI * 1.65);
    c.arc(bx + 4, by - 1, 7, Math.PI * 1.55, 0.45, true);
    c.closePath();
    c.fill();
    c.stroke();
    c.restore();
  }
}
