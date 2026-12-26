import { Entity } from '../core/entity.ts';
import { Player } from '../core/player.ts';
import { DANGER, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** Bounces whoever touches it. `power` is launch speed (693 is a normal jump). y is the floor. */
export class Spring extends Entity<{ x: number; y: number; power?: number; push?: number }> {
  private squash = 0;
  override update(w: World) {
    const { x, y, power = 1050, push = 0 } = this.props;
    this.squash *= 0.86;
    for (const b of w.physics.query({ x: x + 4, y: y - 14, w: 40, h: 14 }, (o) => o.owner instanceof Player && o.vy >= 0)) {
      const p = b.owner as Player;
      if (p.heldBy) continue;
      p.launch(push || b.vx, -power);
      this.squash = 1;
      w.emit({ type: 'sound', name: 'bounce', x, y });
    }
  }
  override draw(g: Gfx) {
    const { x, y } = this.props, h = 16 + this.squash * 16;
    g.poly([[x + 10, y], [x + 38, y - h * 0.4], [x + 10, y - h * 0.7], [x + 38, y - h]], PAPER, 3);
    g.box(x + 2, y - h - 4, 44, 9, DANGER, 4);
  }
}
