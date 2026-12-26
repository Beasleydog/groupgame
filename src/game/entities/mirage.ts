import { Entity } from '../core/entity.ts';
import type { Gfx } from '../core/gfx.ts';

/** Looks exactly like a stepping stone. Is not one. The other dimension can see that. */
export class Mirage extends Entity<{ x: number; y: number; w: number; h: number }> {
  override z = 21;
  override draw(g: Gfx) { stone(g, this.props); }
}
/** The real thing, and how both are drawn. */
export class Slab extends Entity<{ x: number; y: number; w: number; h: number }> {
  override z = 21;
  readonly slab = this.body(this.props);
  override draw(g: Gfx) { stone(g, this.props); }
}
function stone(g: Gfx, { x, y, w, h }: { x: number; y: number; w: number; h: number }) {
  g.box(x, y, w, h, '#d9d3ea', 7);
  g.box(x + 9, y + 7, w * 0.35, 5, '#ffffff', 3, 0);
}
