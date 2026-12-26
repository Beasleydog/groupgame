import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, type Gfx } from '../core/gfx.ts';
import { drawHat, type Power } from '../core/powers.ts';
import type { World } from '../core/world.ts';
import { Hat } from './hat.ts';

/** Sits by its nest until somebody walks past in a hat. Then the hat lives in the nest. x, y: the ledge the nest is on. */
export class Magpie extends Entity<{ x: number; y: number; reach: number }, { full: boolean }> {
  override state = { full: false };
  override persistent = true;
  override z = 64;
  private t = -1;
  private mark = -1;
  private loot: Power | null = null;
  private at = { x: this.props.x - 34, y: this.props.y };
  private from = { ...this.at };
  private nest!: Hat;
  override init(w: World) { this.nest = w.entities.find((e): e is Hat => e instanceof Hat && e.props.x === this.props.x && e.props.y === this.props.y)!; }
  get busy() { return this.t >= 0; }

  override update(w: World) {
    const { x, y, reach } = this.props, home = { x: x - 34, y };
    if (this.t < 0) {
      if (this.state.full) return;
      const p = w.players.find((p) => p.present && p.power && Math.abs(p.body.cx - x) < reach);
      if (!p) return;
      this.t = 0; this.mark = p.slot; this.from = { ...home };
      w.emit({ type: 'sound', name: 'caw', x, y });
      return;
    }
    this.t += TICK;
    const p = w.players[this.mark];
    if (!this.loot) {
      const k = Math.min(1, this.t / 0.55), e = k * k * (3 - 2 * k);
      this.at = { x: this.from.x + (p.body.cx - this.from.x) * e, y: this.from.y + (p.body.y - 8 - this.from.y) * e };
      if (k < 1) return;
      if (!p.present || !p.power) { this.t = -1; this.at = home; return; }
      this.loot = p.power; p.power = null; this.t = 0; this.from = { ...this.at };
      w.emit({ type: 'sound', name: 'hat', x: this.at.x, y: this.at.y }); w.emit({ type: 'burst', x: this.at.x, y: this.at.y, color: '#3b3560', n: 12 }); w.emit({ type: 'buzz', player: p.slot, ms: 150 });
    } else {
      const k = Math.min(1, this.t / 0.7), e = k * k * (3 - 2 * k);
      this.at = { x: this.from.x + (home.x - this.from.x) * e, y: this.from.y + (home.y - this.from.y) * e - Math.sin(k * Math.PI) * 60 };
      if (k < 1) return;
      this.nest.state.has = this.loot; this.loot = null; this.state.full = true; this.t = -1; this.at = home;
      w.emit({ type: 'sound', name: 'caw', x, y });
    }
  }
  override draw(g: Gfx, w: World) {
    const { x, y } = this.props, c = g.c, t = g.time, flying = this.busy, flap = flying ? Math.sin(t * 34) : 0;
    // The nest is full of other people's things.
    c.beginPath(); c.moveTo(x - 24, y - 12); c.quadraticCurveTo(x, y + 6, x + 24, y - 12); c.lineTo(x + 18, y); c.lineTo(x - 18, y); c.closePath(); c.fillStyle = '#b98a58'; c.fill(); c.lineWidth = 2.4; c.strokeStyle = '#6b4a35'; c.stroke();
    for (const i of [-1, 0, 1]) { c.beginPath(); c.moveTo(x + i * 14 - 9, y - 9); c.lineTo(x + i * 14 + 8, y - 3); c.stroke(); }
    const near = w.players.find((p) => p.present), d = flying ? Math.sign((this.loot ? x : w.players[this.mark].body.cx) - this.at.x) || 1 : near && near.body.cx > this.at.x ? 1 : -1;
    c.save(); c.translate(this.at.x, this.at.y); c.scale(d, 1);
    if (!flying) { for (const s of [-3, 4]) { c.beginPath(); c.moveTo(s, -8); c.lineTo(s, 0); c.lineWidth = 2.4; c.strokeStyle = '#e39a3c'; c.stroke(); } if (this.state.full) c.translate(0, -Math.abs(Math.sin(t * 9)) * 4); }
    g.poly([[-10, -14], [-34, -12 + flap * 3], [-30, -20], [-8, -22]], '#2f2b52', 2.2);
    c.beginPath(); c.ellipse(0, -18, 15, 11.5, -0.25, 0, 7); c.fillStyle = '#3f3a6b'; c.fill(); c.lineWidth = 2.4; c.strokeStyle = '#211d3d'; c.stroke();
    c.beginPath(); c.ellipse(4, -13, 9, 6.5, -0.2, 0, 7); c.fillStyle = '#f4f0ff'; c.fill();
    g.circle(12, -28, 9, '#3f3a6b', 2.4); g.poly([[19, -31], [32, -27], [19, -23]], '#ffb13d', 2);
    g.circle(14, -30, 3.2, '#ffffff', 0); g.circle(15, -30, 1.7, INK, 0);
    c.save(); c.translate(-3, -21); c.rotate(flying ? -0.4 + flap * 0.9 : 0.15); c.beginPath(); c.ellipse(-8, 0, 15, 6.5, 0.1, 0, 7); c.fillStyle = '#5a7bd8'; c.fill(); c.lineWidth = 2.2; c.strokeStyle = '#211d3d'; c.stroke(); c.restore();
    if (this.loot) { c.translate(10, 4); drawHat(g, this.loot, t); }
    c.restore();
  }
}
