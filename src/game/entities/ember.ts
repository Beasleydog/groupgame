import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { overlaps, type Rect } from '../core/body.ts';
import type { Power } from '../core/powers.ts';
import type { Player } from '../core/player.ts';
import { DANGER, GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/**
 * A lit bomb. Whoever carries it has `fuse` seconds to touch somebody else, who starts afresh.
 * Each present player gets a turn before a previous carrier can catch it again. With `memory`, only the last so many carriers have to wait. Bring it to `goalX` and it blows a hole in whatever listens to `emits`.
 */
export class Ember extends Entity<{ x: number; y: number; fuse: number; goalX: number; goalY: number; emits: string; memory?: number }, { done: boolean }> {
  override state = { done: false };
  override persistent = true;
  override z = 60;
  by: number | null = null;
  left = this.props.fuse;
  private readonly used = new Set<number>();
  passes = 0;
  private x = this.props.x;
  private y = this.props.y;

  /** Nobody gets it doused twice while holding it, or it would never have to be passed on. */
  doused = false;

  /** A splash on whoever has it buys them a whole new fuse. */
  override struck(kind: Power, area: Rect, _p: Player, w: World) {
    if (kind !== 'water' || this.by === null || this.doused || this.state.done || !overlaps(area, w.players[this.by].body)) return;
    this.doused = true; this.left = this.props.fuse;
    w.emit({ type: 'sound', name: 'splash', x: this.x, y: this.y }); w.emit({ type: 'burst', x: this.x, y: this.y, color: '#c5ecff', n: 16 });
  }

  /** May this player take it right now? */
  ready(slot: number, w: World) {
    return slot !== this.by && w.players[slot].present && !this.used.has(slot);
  }

  override update(w: World) {
    const { fuse, goalX, goalY, emits } = this.props;
    if (this.state.done) { w.signals.emit(emits); return; }
    if (this.by === null) {
      const p = w.playersIn({ x: this.x - 18, y: this.y - 18, w: 36, h: 36 })[0];
      if (p) this.take(p.slot, w);
      return;
    }
    const p = w.players[this.by], b = p.body;
    if (!p.present) {
      // A missing carrier cannot strand the bomb in midair or take it to an exit.
      const next = w.players.find(o => this.ready(o.slot, w)) ?? w.players.find(o => o.present);
      if (next) {
        if (this.used.has(next.slot)) this.used.clear();
        this.left = fuse;
        this.take(next.slot, w);
      }
      return;
    }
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
    // At the end of a round the current carrier starts the next chain.
    if (!w.players.some(o => this.ready(o.slot, w))) this.used.clear();
    if (fuse - this.left < 0.5 - 1e-9) return;
    const reach = { x: b.x - 22, y: b.y - 16, w: b.w + 44, h: b.h + 32 };
    const next = w.playersIn(reach).find(o => this.ready(o.slot, w));
    if (next) {
      this.used.add(p.slot);
      if (this.used.size > (this.props.memory ?? Infinity)) this.used.delete([...this.used][0]);
      this.left = fuse;
      this.passes++;
      this.take(next.slot, w);
    }
  }
  private take(slot: number, w: World) {
    this.by = slot; this.doused = false;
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
    if (this.by !== null) for (const p of w.players) {
      if (!this.ready(p.slot, w) || (g.dim !== undefined && p.body.dim !== g.dim)) continue;
      const x = p.body.cx, y = p.body.y - 17;
      g.poly([[x - 10, y - 6], [x + 10, y - 6], [x, y + 6]], GOLD, 2.5);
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
