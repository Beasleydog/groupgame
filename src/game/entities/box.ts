import { Entity } from '../core/entity.ts';
import { INK, type Gfx } from '../core/gfx.ts';
import type { Heavy, World } from '../core/world.ts';

/** A crate that only budges when `need` people push the same way. x is its left edge, y the floor. */
export class Box extends Entity<{ x: number; y: number; w?: number; h?: number; need?: number }> implements Heavy {
  override z = 25;
  readonly heavy = this.props.need ?? 1;
  pushers = 0;
  readonly crate = this.body({
    x: this.props.x, y: this.props.y - (this.props.h ?? 60), w: this.props.w ?? 60, h: this.props.h ?? 60,
    dynamic: true, pushable: true,
  });
  private nextScrape = 0;
  override update(w: World) {
    const b = this.crate;
    if (this.pushers >= this.heavy && b.movedX !== b.carriedX && w.time >= this.nextScrape) {
      w.emit({ type: 'sound', name: 'slide', x: b.cx, y: b.bottom });
      this.nextScrape = w.time + 0.31;
    }
    if (b.y > w.level.bounds.killY) { b.x = this.props.x; b.y = this.props.y - b.h; b.vy = 0; }
  }
  override draw(g: Gfx) {
    const b = this.crate;
    g.box(b.x, b.y, b.w, b.h, '#d99a5b', 6, 3.5);
    g.box(b.x + 8, b.y + 8, b.w - 16, b.h - 16, '#efb878', 4, 2.5);
    if (this.heavy > 1) {
      const s = Math.min(30, b.h * 0.5, b.w * 0.38);
      g.text(`${this.pushers}/${this.heavy}`, b.cx, b.cy + 1, s, this.pushers >= this.heavy ? '#1f8f4d' : INK);
    }
  }
}
