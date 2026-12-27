import { Entity } from '../core/entity.ts';
import { GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

export interface HoopProps {
  /** The left end of the ring, and its height. */
  x: number; y: number; w: number;
  /** Goals it wants. */
  need?: number;
  /** On from the last goal onwards. */
  emits: string;
  /** Where its post stands. Left out, it hangs in the air. */
  floor?: number;
  /** Height of the board behind the ring. */
  board?: number;
  /** Slides from side to side: how far each way, and how long there and back takes. */
  sway?: { px: number; secs: number };
}

/** A ring with a net. Only a ball coming down through the top of it counts. What the ball bounces off is in ball.ts. */
export class Hoop extends Entity<HoopProps, { goals: number }> {
  override state = { goals: 0 };
  override persistent = true;
  override z = 24;
  readonly need = this.props.need ?? 1;
  private swish = 0;
  private x = this.props.x;
  get left() { return this.x; }
  get right() { return this.x + this.props.w; }
  get full() { return this.state.goals >= this.need; }
  /** Where the left of the ring is at a given time. */
  at(time: number) { const { x, sway } = this.props; return sway && !this.full ? x + sway.px * Math.sin((time / sway.secs) * Math.PI * 2) : x; }
  score(w: World, by: number | null) {
    this.swish = 1;
    const x = this.x + this.props.w / 2, { y, emits } = this.props;
    if (this.full) return;
    this.state.goals++;
    if (by !== null) w.culprit.set(emits, by);
    w.emit({ type: 'burst', x, y, color: GOLD, n: this.full ? 30 : 14 });
    w.emit({ type: 'sound', name: this.full ? 'unlock' : 'coin', x, y });
  }
  override move(w: World) { this.x = this.at(w.time); }
  override update(w: World) { this.swish *= 0.93; if (this.full) w.signals.emit(this.props.emits); }
  override draw(g: Gfx) {
    const { y, w, floor, board = 78 } = this.props, c = g.c, x = this.x, r = x + w, deep = 46 + this.swish * 16, pinch = 15 + Math.sin(this.swish * 9) * this.swish * 9;
    if (floor !== undefined) { g.box(r + 9, y - 20, 9, floor - y + 20, '#a9a6b5', 3, 2.6); }
    if (board) { g.box(r + 3, y - board, 10, board + 12, PAPER, 4, 3); g.box(r + 3, y - board * 0.55, 10, board * 0.35, '#ff7a4d', 2, 2); }
    // The net: strings that cross, pulled down for a moment by a ball going through.
    c.beginPath();
    for (let i = 0; i <= 5; i++) {
      const top = x + (w * i) / 5;
      for (const j of [i - 1, i + 1]) if (j >= 0 && j <= 5) { c.moveTo(top, y); c.quadraticCurveTo(top + (j - i) * 6, y + deep * 0.5, x + pinch + ((w - pinch * 2) * j) / 5, y + deep); }
    }
    c.lineWidth = 2.2; c.strokeStyle = '#ffffffdd'; c.stroke();
    g.box(x - 5, y - 4, w + 10, 9, this.full ? GOLD : '#ff7a4d', 4, 2.6);
    if (this.need > 1 && !this.full) g.count(this.state.goals, this.need, x + w / 2, y - board - 22);
    c.fillStyle = INK;
  }
}
