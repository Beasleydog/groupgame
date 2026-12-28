import { apart, overlaps } from '../core/body.ts';
import { PLAYER, TICK } from '../core/constants.ts';
import { Entity } from '../core/entity.ts';
import { INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';
import { Ball } from './ball.ts';

export interface UpdraftProps {
  /** Left edge and base (floor or vent) height. The air column rises `h` px above `y`. */
  x: number; y: number; w: number; h: number;
  /** Signal expression powering the fan. Always on when omitted. */
  when?: string;
  /** Maximum upward speed for players (px/s). */
  speed?: number;
  /** A way out of a pit: only lifts whoever is below this height, and leaves people walking past the top alone. */
  lip?: number;
}

/**
 * A powered vertical air shaft. Floats players gently up to `y - h + 24` without touching `jumpedAt`
 * (so riding it never wakes Sleeping Evil Levi), and curves beach balls skyward!
 */
export class Updraft extends Entity<UpdraftProps> {
  override z = 16;
  private power = this.props.when ? 0 : 1;
  private spin = 0;

  override update(w: World) {
    const { x, y, w: width, h, when, speed = 320, lip } = this.props;
    const on = !when || w.signals.test(when);
    this.power = Math.max(0, Math.min(1, this.power + (on ? 1 : -1) * 10 * TICK));
    this.spin += 14 * this.power * TICK;
    if (!on) return;

    const col = { x, y: y - h, w: width, h };
    const targetY = y - h + 24;
    for (const p of w.players) {
      if (!p.present || p.heldBy || p.stone || apart(p.body, this) || !overlaps(p.body, col)) continue;
      if (lip !== undefined && p.body.bottom <= lip + 4) continue;
      if (lip !== undefined || p.body.bottom > targetY) {
        p.grounded = false;
        p.body.vy = Math.max(-speed, p.body.vy - (PLAYER.gravity + 1400) * TICK);
      } else {
        p.body.vy = Math.max(-90, p.body.vy - (PLAYER.gravity + 200) * TICK);
      }
    }
    for (const e of w.entities) {
      if (e instanceof Ball && e.state.out && !apart(e, this) && overlaps(e.skin, col)) {
        e.boost(Math.max(-420, e.skin.vy - (1500 + 2600) * TICK));
      }
    }
  }

  override draw(g: Gfx) {
    const { x, y, w: width, h } = this.props, c = g.c, p = this.power;

    // Rising wind column, translucent ribbons & sparkles while active
    if (p > 0.05) {
      c.save();
      c.beginPath();
      c.rect(x, y - h, width, h);
      c.clip();

      const grad = c.createLinearGradient(0, y, 0, y - h);
      grad.addColorStop(0, `rgba(145, 224, 255, ${(0.24 * p).toFixed(3)})`);
      grad.addColorStop(0.75, `rgba(215, 245, 255, ${(0.14 * p).toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      c.fillStyle = grad;
      c.fillRect(x, y - h, width, h);

      const ribbons = Math.max(3, Math.round(width / 22));
      c.lineCap = 'round';
      for (let i = 0; i < ribbons; i++) {
        const fast = 210 + ((i * 47) % 110);
        const len = 36 + ((i * 23) % 34);
        const travel = h + len + 18;
        const rx = x + 10 + ((width - 20) * (i + 0.5)) / ribbons;
        const py = y - ((g.time * fast + i * 79) % travel) + len * 0.5;
        const fade = Math.max(0, Math.min(1, (py - (y - h)) / 48)) * Math.max(0, Math.min(1, (y - py + len) / 32));
        c.globalAlpha = 0.62 * p * fade;
        c.strokeStyle = i % 2 === 0 ? '#ffffff' : '#9be8ff';
        c.lineWidth = i % 2 === 0 ? 2.6 : 2;
        c.beginPath();
        c.moveTo(rx + Math.sin(g.time * 5 + i) * 4, py);
        c.quadraticCurveTo(rx - Math.sin(g.time * 5 + i) * 5, py - len * 0.5, rx + Math.sin(g.time * 5 + i + 1) * 4, py - len);
        c.stroke();
      }

      const sparkles = Math.max(4, Math.round((width * h) / 4200));
      for (let i = 0; i < sparkles; i++) {
        const sx = x + 8 + (((i * 67 + 19) % 100) / 100) * (width - 16);
        const speed = 150 + ((i * 37) % 95);
        const sy = y - ((g.time * speed + i * 61) % h);
        const fade = Math.max(0, Math.min(1, (sy - (y - h)) / 36));
        c.globalAlpha = 0.72 * p * fade;
        c.fillStyle = i % 3 === 0 ? '#ffffff' : '#c2f0ff';
        c.beginPath();
        c.arc(sx + Math.sin(g.time * 4 + i * 2) * 3, sy, 1.8 + (i % 2) * 0.8, 0, Math.PI * 2);
        c.fill();
      }
      c.restore();
    }

    // Steel floor fan grate with spinning blades & status light
    g.box(x, y - 6, width, 16, '#5c6475', 5, 2.5);
    c.fillStyle = '#252936';
    c.fillRect(x + 8, y - 3, width - 16, 10);

    // Spinning blades inside the grate opening
    const slots = Math.max(3, Math.floor((width - 20) / 14));
    const step = (width - 20) / slots;
    for (let i = 0; i < slots; i++) {
      const bx = x + 10 + (i + 0.5) * step;
      const wBlade = Math.max(2.5, Math.abs(Math.cos(this.spin + i * 0.9)) * (step * 0.65));
      c.fillStyle = p > 0.3 ? '#a9d6e5' : '#858e9e';
      c.fillRect(bx - wBlade / 2, y - 2, wBlade, 8);
    }

    // Protective grill bars over blades
    c.fillStyle = INK;
    c.fillRect(x + 6, y + 1, width - 12, 2);
    for (let gx = x + 12; gx < x + width - 10; gx += 16) c.fillRect(gx, y - 4, 2, 12);

    // Status light (green ON / slate OFF)
    g.circle(x + 9, y + 2, 4, p > 0.5 ? '#51cf66' : '#747d8c', 1.6);
    if (p > 0.5) {
      c.fillStyle = PAPER;
      c.beginPath();
      c.arc(x + 8, y + 1, 1.2, 0, Math.PI * 2);
      c.fill();
    }
  }
}
