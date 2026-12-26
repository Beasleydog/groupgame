import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { DANGER, GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/**
 * A lit bomb. Whoever carries it has `fuse` seconds to touch somebody else, who starts afresh.
 * Hands that just held it are too hot to take it back for `cool` seconds, so it has to go round the
 * group. Bring it to `goalX` and it blows a hole in whatever listens to `emits`.
 */
export class Ember extends Entity<{ x: number; y: number; fuse: number; cool: number; goalX: number; goalY: number; emits: string }, { done: boolean }> {
  override state = { done: false };
  override persistent = true;
  override z = 60;
  by: number | null = null;
  left = this.props.fuse;
  private hot = new Map<number, number>();
  private x = this.props.x;
  private y = this.props.y;

  /** May this player take it right now? */
  ready(slot: number, w: World) { return (this.hot.get(slot) ?? -9) <= w.time; }

  override update(w: World) {
    const { fuse, cool, goalX, goalY, emits } = this.props;
    if (this.state.done) { w.signals.emit(emits); return; }
    if (this.by === null) {
      const p = w.playersIn({ x: this.x - 18, y: this.y - 18, w: 36, h: 36 })[0];
      if (p) this.take(p.slot, w);
      return;
    }
    const p = w.players[this.by], b = p.body;
    if (!p.present) return;
    this.x = b.cx; this.y = b.y - 20;
    const before = Math.ceil(this.left * 2);
    this.left -= TICK;
    if (this.left < 2 && Math.ceil(this.left * 2) < before) { w.emit({ type: 'sound', name: 'fuse', x: this.x, y: this.y }); w.emit({ type: 'buzz', player: p.slot, ms: 30 }); }
    if (Math.abs(b.cx - goalX) < 44 && Math.abs(b.bottom - goalY) < 90) {
      this.state.done = true;
      w.emit({ type: 'sound', name: 'thud', x: goalX, y: goalY }); w.emit({ type: 'shake', amount: 14 });
      w.emit({ type: 'burst', x: goalX, y: goalY - 40, color: GOLD, n: 40 });
      return;
    }
    if (this.left <= 0) {
      w.emit({ type: 'burst', x: this.x, y: this.y, color: DANGER, n: 30 });
      w.kill(p, 'was still holding it');
      return;
    }
    const reach = { x: b.x - 10, y: b.y - 4, w: b.w + 20, h: b.h + 8 };
    const next = w.playersIn(reach).find((o) => o !== p && this.ready(o.slot, w));
    if (next) { this.hot.set(p.slot, w.time + cool); this.left = fuse; this.take(next.slot, w); }
  }
  private take(slot: number, w: World) {
    this.by = slot;
    w.emit({ type: 'sound', name: 'pass', x: this.x, y: this.y });
    w.emit({ type: 'buzz', player: slot, ms: 50 });
  }
  override draw(g: Gfx, w: World) {
    const { goalX, goalY, fuse } = this.props, c = g.c;
    if (!this.state.done) {
      c.save(); c.globalAlpha = 0.6 + 0.3 * Math.sin(g.time * 5); c.setLineDash([8, 8]); c.lineWidth = 4; c.strokeStyle = DANGER;
      c.beginPath(); c.arc(goalX, goalY - 34, 30, 0, 7); c.stroke(); c.restore();
      g.poly([[goalX - 10, goalY - 84], [goalX + 10, goalY - 84], [goalX, goalY - 70]], DANGER, 2.5);
    } else return;
    for (const [slot, until] of this.hot) {
      const p = w.players[slot];
      if (until > w.time && p?.present) for (const s of [-1, 1]) g.circle(p.body.cx + s * 17, p.body.cy + 5, 4.5, DANGER, 2);
    }
    const k = this.by === null ? 1 : Math.max(0, this.left / fuse), beat = 1 + (k < 0.5 ? Math.sin(g.time * (30 - 30 * k)) * 0.13 : 0);
    const y = this.y + (this.by === null ? Math.sin(g.time * 3) * 4 : 0), r = 14 * beat;
    c.lineWidth = 3; c.strokeStyle = INK; c.beginPath(); c.moveTo(this.x + 5, y - r); c.quadraticCurveTo(this.x + 14, y - r - 10, this.x + 9 + 7 * k, y - r - 14 * k); c.stroke();
    const sx = this.x + 9 + 7 * k, sy = y - r - 14 * k;
    for (let i = 0; i < 5; i++) { const a = g.time * 9 + i * 1.26; g.circle(sx + Math.cos(a) * 6, sy + Math.sin(a) * 6, 2.4, i % 2 ? GOLD : DANGER, 0); }
    g.circle(this.x, y, r, k < 0.35 && Math.sin(g.time * 26) > 0 ? DANGER : INK, 3);
    g.circle(this.x - 5, y - 5, 3.5, PAPER, 0);
    if (this.by !== null) {
      c.lineWidth = 5; c.strokeStyle = k < 0.35 ? DANGER : GOLD; c.beginPath(); c.arc(this.x, y, r + 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); c.stroke();
    }
  }
}
