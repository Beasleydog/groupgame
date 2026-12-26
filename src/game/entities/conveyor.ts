import { Entity } from '../core/entity.ts';
import { Player } from '../core/player.ts';
import { INK, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** Ground that carries people along. speed > 0 is to the right. Reverses while `flip` is true. */
export class Conveyor extends Entity<{ x: number; y: number; w: number; speed: number; flip?: string }> {
  readonly belt = this.body({ x: this.props.x, y: this.props.y, w: this.props.w, h: 24 });
  private v = this.props.speed;
  override move(w: World) {
    this.v = this.props.speed * (this.props.flip && w.signals.test(this.props.flip) ? -1 : 1);
    for (const b of w.physics.ridersOf(this.belt)) if (b.owner instanceof Player) b.owner.drift = this.v;
  }
  override draw(g: Gfx) {
    const b = this.belt;
    g.box(b.x, b.y, b.w, b.h, '#6f6888', 12);
    g.c.save(); g.c.beginPath(); g.c.rect(b.x + 6, b.y, b.w - 12, b.h); g.c.clip();
    const o = ((g.time * this.v) % 40 + 40) % 40, s = Math.sign(this.v) * 7;
    for (let x = b.x - 40 + o; x < b.right + 40; x += 40) g.poly([[x - s, b.y + 6], [x + s, b.y + 12], [x - s, b.y + 18]], INK, 0);
    g.c.restore();
  }
}
