import { apart } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TEAM, type Gfx } from '../core/gfx.ts';
import { TICK } from '../core/constants.ts';
import type { World } from '../core/world.ts';

const HUES = ['#ff6f91', '#ffd23f', '#4cc9f0', '#7be08a', '#c08cff'];

/** A floor that likes an audience. It lights up under people pulling faces, more the more of them there are. Does nothing useful. */
export class Disco extends Entity<{ x: number; y: number; w: number }> {
  override z = 9;
  /** 0 asleep, 1 when at least half of everybody is at it. */
  heat = 0;
  private spots: number[] = [];
  private next = 0;
  override update(w: World) {
    const { x, y, w: width } = this.props;
    const on = w.players.filter((p) => p.present && p.emote && !apart(p.body, this) && p.body.cx > x && p.body.cx < x + width && Math.abs(p.body.bottom - y) < 140);
    this.spots = on.map((p) => p.body.cx);
    this.heat += (Math.min(1, on.length / Math.max(2, Math.ceil(w.n / 2))) - this.heat) * 0.06;
    this.next -= TICK;
    if (this.heat < 0.9 || this.next > 0) return;
    this.next = 0.5;
    const k = Math.floor(w.time * 2) % HUES.length;
    w.emit({ type: 'burst', x: x + (width * (k + 0.5)) / HUES.length, y: y - 150, color: HUES[k], n: 12 });
    if (k === 0) w.emit({ type: 'sound', name: 'clap', x: x + width / 2, y });
  }
  override draw(g: Gfx) {
    const { x, y, w } = this.props, c = g.c, n = Math.round(w / 40), cx = x + w / 2, top = y - 215;
    c.save();
    for (const s of this.spots) { c.globalAlpha = 0.22; c.fillStyle = HUES[Math.floor(g.time * 4 + s) % HUES.length]; c.beginPath(); c.moveTo(cx, top); c.lineTo(s - 34, y); c.lineTo(s + 34, y); c.closePath(); c.fill(); }
    c.restore();
    c.save();
    for (let i = 0; i < n; i++) { c.globalAlpha = 0.35 + 0.65 * this.heat; c.fillStyle = HUES[(i + Math.floor(g.time * (1 + this.heat * 5))) % HUES.length]; c.fillRect(x + (i * w) / n + 2, y, w / n - 4, 9); }
    c.restore();
    c.fillStyle = '#3b2350'; c.fillRect(cx - 1.5, top - 50, 3, 40);
    g.circle(cx, top, 17, '#dfe6f5', 3);
    for (let i = -1; i <= 1; i++) for (let j = -1; j <= 1; j++) if ((i + j + Math.floor(g.time * (1 + 6 * this.heat))) % 2) g.circle(cx + i * 8, top + j * 8, 2.6, i ? TEAM[0] : '#ffffff', 0);
  }
}
