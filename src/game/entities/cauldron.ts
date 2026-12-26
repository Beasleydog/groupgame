import { overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, mix, type Gfx } from '../core/gfx.ts';
import type { Power } from '../core/powers.ts';
import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { flame } from './bramble.ts';

/** How long the fire keeps going, how long the water lasts, and how long a boil keeps steaming. */
const HOT = 4, FULL = 4, BOIL = 4.5;

/** Light the fire and fill the pot, in either order: steam lifts everybody over the grate up to `up` px. */
export class Cauldron extends Entity<{ x: number; y: number; w: number; up: number }> {
  override z = 13;
  hot = 0;
  full = 0;
  /** Seconds of steam left. */
  steam = 0;
  private get pot(): Rect { const { x, y, w } = this.props; return { x: x + w / 2 - 34, y: y - 70, w: 68, h: 70 }; }

  override struck(kind: Power, area: Rect, _p: Player, w: World) {
    if (!overlaps(area, this.pot)) return;
    const { x, y, w: width } = this.props;
    if (kind === 'fire') { this.hot = HOT; w.emit({ type: 'sound', name: 'light', x: x + width / 2, y }); }
    if (kind === 'water') this.full = FULL;
  }
  override update(w: World) {
    const { x, y, w: width, up } = this.props;
    this.hot = Math.max(0, this.hot - TICK); this.full = Math.max(0, this.full - TICK); this.steam = Math.max(0, this.steam - TICK);
    if (this.hot && this.full) {
      this.steam = BOIL; this.full = 0;
      w.emit({ type: 'sound', name: 'hiss', x: x + width / 2, y }); w.emit({ type: 'shake', amount: 3 });
    }
    if (!this.steam) return;
    for (const p of w.playersIn({ x, y: y - up - 20, w: width, h: up + 20 })) {
      // Float up, and hang there with room to steer.
      const target = y - up - 52, want = p.body.bottom > target + 30 ? -430 : (target - p.body.bottom) * 5;
      p.body.vy += (want - p.body.vy) * 0.22;
      if (p.body.vy < 0) p.grounded = false;
    }
  }
  override draw(g: Gfx) {
    const { x, y, w, up } = this.props, c = g.c, m = x + w / 2, t = g.time;
    if (this.steam) {
      const k = Math.min(1, this.steam, (BOIL - this.steam) * 4);
      c.save();
      const fog = c.createLinearGradient(0, y, 0, y - up - 60); fog.addColorStop(0, '#ffffffbb'); fog.addColorStop(1, '#ffffff00');
      c.globalAlpha = k * 0.8; c.fillStyle = fog; c.fillRect(x, y - up - 60, w, up + 60);
      for (let i = 0; i < w / 9; i++) {
        const q = (t * 0.75 + i * 0.377) % 1, r = 9 + q * 17;
        c.globalAlpha = k * 0.42 * (1 - q); c.fillStyle = '#ffffff';
        c.beginPath(); c.arc(x + ((i * 47) % w) + Math.sin(t * 3 + i) * 7, y - q * (up + 40), r, 0, 7); c.fill();
      }
      c.restore();
    }
    // The grate everybody stands on.
    g.box(x, y - 3, w, 9, '#77718f', 3, 2); c.fillStyle = '#4a4563'; for (let i = x + 9; i < x + w - 8; i += 15) c.fillRect(i, y - 1, 7, 4);
    if (this.hot) for (const i of [-1, 0, 1]) flame(g, m + i * 14, y - 1, 13 * Math.min(1, this.hot) + 2, i + 2);
    else for (const i of [-1, 1]) { c.save(); c.translate(m, y - 6); c.rotate(i * 0.3); g.box(-17, -3, 34, 6, '#a56f4c', 3, 1.8); c.restore(); }
    for (const s of [-1, 1]) g.box(m + s * 24 - 3, y - 24, 6, 24, '#4a4563', 2, 1.6);
    const shake = this.steam ? Math.sin(t * 50) : 0;
    c.save(); c.translate(m + shake, y - 40);
    c.beginPath(); c.moveTo(-31, -16); c.quadraticCurveTo(-38, 22, 0, 24); c.quadraticCurveTo(38, 22, 31, -16); c.closePath();
    c.fillStyle = '#5d5779'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#332d4c'; c.stroke();
    c.fillStyle = '#ffffff30'; c.beginPath(); c.ellipse(-17, 0, 5, 11, 0.2, 0, 7); c.fill();
    c.beginPath(); c.ellipse(0, -16, 33, 7, 0, 0, 7); c.fillStyle = this.full || this.steam ? '#46aef7' : mix('#5d5779', '#000000', 0.35); c.fill(); c.stroke();
    c.restore();
    // What it is still missing.
    if (!this.steam) for (const [i, on, ink] of [[-1, this.hot, '#ff7a3d'], [1, this.full, '#46aef7']] as const) {
      g.circle(m + i * 15, y - 84, 11, on ? ink : '#fff6e5', 2.4);
      if (i < 0) { if (!on) flame(g, m - 15, y - 78, 8); else g.circle(m - 15, y - 84, 4, '#ffffff', 0); }
      else { c.beginPath(); c.moveTo(m + 15, y - 92); c.quadraticCurveTo(m + 24, y - 80, m + 15, y - 78); c.quadraticCurveTo(m + 6, y - 80, m + 15, y - 92); c.fillStyle = on ? '#ffffff' : '#46aef7'; c.fill(); }
    }
    c.fillStyle = INK;
  }
}
