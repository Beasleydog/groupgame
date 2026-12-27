import { Entity } from '../core/entity.ts';
import { DANGER, GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import { Player } from '../core/player.ts';
import type { Heavy, World } from '../core/world.ts';

/** A crate that only budges when `need` people push the same way. `bouncy`: spring-topped Trampoline Crate! */
export class Box extends Entity<{ x: number; y: number; w?: number; h?: number; need?: number; bouncy?: boolean }> implements Heavy {
  override z = 25;
  readonly heavy = this.props.need ?? 1;
  pushers = 0;
  readonly crate = this.body({
    x: this.props.x, y: this.props.y - (this.props.h ?? 60), w: this.props.w ?? 60, h: this.props.h ?? 60,
    dynamic: true, pushable: true,
  });
  private nextScrape = 0;
  private pop = 0;
  private homeDim?: 0 | 1;
  override init() { this.homeDim = this.dim; }
  override update(w: World) {
    const b = this.crate;
    this.pop *= 0.85;
    if (this.pushers >= this.heavy && b.movedX !== b.carriedX && w.time >= this.nextScrape) {
      w.emit({ type: 'sound', name: 'slide', x: b.cx, y: b.bottom });
      this.nextScrape = w.time + 0.31;
    }
    if (this.props.bouncy) {
      for (const r of w.physics.ridersOf(b)) {
        if (r.owner instanceof Player && !r.owner.heldBy && !r.owner.stone) {
          r.owner.launch(r.vx, -940);
          this.pop = 1;
          w.emit({ type: 'sound', name: 'boing', x: r.cx, y: b.y });
          w.emit({ type: 'burst', x: r.cx, y: b.y, color: GOLD, n: 8 });
        }
      }
    }
    if (b.y > w.level.bounds.killY) { this.dim = b.dim = this.homeDim; b.x = this.props.x; b.y = this.props.y - b.h; b.vy = 0; }
  }
  override draw(g: Gfx) {
    const b = this.crate;
    g.box(b.x, b.y, b.w, b.h, '#d99a5b', 6, 3.5);
    g.box(b.x + 8, b.y + 8, b.w - 16, b.h - 16, '#efb878', 4, 2.5);
    if (this.props.bouncy) {
      const lift = this.pop * 6;
      g.box(b.x + 4, b.y - 6 - lift, b.w - 8, 12, DANGER, 5, 2.5);
      g.c.fillStyle = GOLD;
      for (let x = b.x + 14; x < b.right - 14; x += 18) g.c.fillRect(x, b.y - 4 - lift, 8, 6);
      g.box(b.x + 10, b.y - 1 - lift, b.w - 20, 3, PAPER, 1, 0);
    }
    if (this.heavy > 1) {
      const s = Math.min(30, b.h * 0.5, b.w * 0.38);
      g.text(`${this.pushers}/${this.heavy}`, b.cx, b.cy + (this.props.bouncy ? 4 : 1), s, this.pushers >= this.heavy ? '#1f8f4d' : INK);
    }
  }
}
