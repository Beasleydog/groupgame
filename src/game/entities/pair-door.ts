import { Entity } from '../core/entity.ts';
import { GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';

/**
 * Lets somebody through to the right only while they carry a friend, or are the friend. Back to the left anybody can go.
 * So whoever is left over has to be fetched. x is its left edge, y the floor.
 */
export class PairDoor extends Entity<{ x: number; y: number; w: number; h: number }> {
  override z = 23;
  readonly slab = this.body({ x: this.props.x, y: this.props.y - this.props.h, w: this.props.w, h: this.props.h });
  private lift = 0;
  /** How many of the two on the sign are lit. */
  private lit = 0;

  override init(w: World) {
    const b = this.slab;
    // Whoever is halfway through when they are dropped is not stuck: things that already overlap never block.
    b.ghostTo = (o) => o.owner instanceof Player && (w.n < 2 || !!o.owner.heldBy || !!o.owner.holding || o.x >= b.right);
  }
  override update(w: World) {
    const b = this.slab, was = this.lift, here = w.playersIn({ x: b.x - 70, y: b.y, w: b.w + 70, h: b.h });
    this.lit = here.some((p) => p.heldBy || p.holding) ? 2 : here.length ? 1 : 0;
    const going = w.playersIn({ x: b.x - 14, y: b.y, w: b.w + 28, h: b.h }).some((p) => p.heldBy || p.holding || p.body.right > b.x + 1);
    this.lift = Math.max(0, Math.min(1, this.lift + (going ? 0.16 : -0.1)));
    if (going && !was) w.emit({ type: 'sound', name: 'gate', x: b.cx, y: b.cy });
  }
  override draw(g: Gfx) {
    const { x, y, w, h } = this.slab, c = g.c, tall = h - this.lift * (h - 10);
    g.box(x, y, w, tall, PAPER, 5);
    c.fillStyle = INK; for (let v = y + tall - 12; v > y + 6; v -= 16) c.fillRect(x + 6, v, w - 12, 3);
    // Going back is free.
    if (this.lift < 0.3) g.poly([[x + 6, y + tall / 2], [x + w - 7, y + tall / 2 - 11], [x + w - 7, y + tall / 2 + 11]], GOLD, 2);
    const mx = x + w / 2, top = y - 78;
    g.box(mx - 25, top, 50, 68, INK, 10, 3);
    for (let i = 0; i < 2; i++) {
      const on = this.lit > i, py = top + 36 - i * 27, fill = on ? (i ? '#7be08a' : GOLD) : '#5a5470';
      g.box(mx - 11, py, 22, 25, fill, 8, 2);
      c.fillStyle = INK; c.fillRect(mx - 1, py + 8, 3, 6); c.fillRect(mx + 5, py + 8, 3, 6);
    }
  }
}
