import { Entity } from '../core/entity.ts';
import { GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** How far apart the first and last jump may be. Loose enough for a room full of people counting to three. */
export const TOGETHER = 0.42;

/** Rings once `need` people below it jump at the same moment. x is its middle, y the floor. */
export class Gong extends Entity<{ x: number; y: number; w: number; need: number; emits: string; /** Only rings while this is on. */ when?: string }, { rung: boolean }> {
  override state = { rung: false };
  override persistent = true;
  override z = 8;
  private swing = 0;
  private up: number[] = [];
  private best = 0;
  private bestAt = -9;

  override update(w: World) {
    const { x, y, w: width, need, emits, when } = this.props;
    this.swing *= 0.97;
    if (this.state.rung) { w.signals.emit(emits); return; }
    const under = w.playersIn({ x: x - width / 2, y: y - 190, w: width, h: 190 });
    this.up = under.filter((p) => w.time - p.jumpedAt < TOGETHER).map((p) => p.slot);
    if (this.up.length && (this.up.length >= this.best || w.time - this.bestAt > 1.2)) { this.best = this.up.length; this.bestAt = w.time; }
    if (this.up.length < need || (when && !w.signals.test(when))) return;
    this.state.rung = true; this.swing = 1;
    w.emit({ type: 'sound', name: 'gong', x, y }); w.emit({ type: 'shake', amount: 7 });
    w.emit({ type: 'burst', x, y: y - 180, color: GOLD, n: 26 });
    for (const p of under) w.emit({ type: 'buzz', player: p.slot, ms: 90 });
  }
  override draw(g: Gfx, w: World) {
    const { x, y, w: width, need } = this.props, c = g.c, top = y - 262, cy = y - 200;
    c.lineWidth = 4; c.strokeStyle = INK; c.lineCap = 'round';
    c.beginPath(); c.moveTo(x - 58, top); c.lineTo(x + 58, top); c.stroke();
    c.save(); c.translate(x, top); c.rotate(Math.sin(g.time * 22) * this.swing * 0.22); c.translate(-x, -top);
    c.beginPath(); c.moveTo(x - 24, top); c.lineTo(x - 18, cy - 30); c.moveTo(x + 24, top); c.lineTo(x + 18, cy - 30); c.stroke();
    g.circle(x, cy, 37, this.state.rung ? '#7be08a' : GOLD, 4); g.circle(x, cy, 23, this.state.rung ? '#b6f3bf' : '#ffe08a', 2.5);
    c.restore();
    if (this.state.rung) return;
    // One pip each; the best try of the last second stays lit, so people can see who was late.
    const lit = w.time - this.bestAt < 1.2 ? this.best : 0;
    for (let i = 0; i < need; i++) g.circle(x + (i - (need - 1) / 2) * 17, cy + 56, 6, i < lit ? GOLD : PAPER, 2.5);
    c.save(); c.globalAlpha = 0.35; c.setLineDash([4, 10]); c.lineWidth = 4;
    c.beginPath(); c.moveTo(x - width / 2, y - 5); c.lineTo(x + width / 2, y - 5); c.stroke(); c.restore();
  }
}
