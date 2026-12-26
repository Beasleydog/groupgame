import { Entity } from '../core/entity.ts';
import { GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** The way out. The level is won when everybody is inside. x is its left edge, y the floor. */
export class Exit extends Entity<{ x: number; y: number; locked?: boolean }, { open: boolean }> {
  override state = { open: !this.props.locked };
  override persistent = true;
  override z = 5;

  get area() { return { x: this.props.x + 14, y: this.props.y - 90, w: 36, h: 90 }; }

  unlock(w: World) {
    if (this.state.open) return;
    this.state.open = true;
    w.emit({ type: 'sound', name: 'unlock', x: this.props.x, y: this.props.y });
    w.emit({ type: 'burst', x: this.props.x + 32, y: this.props.y - 40, color: GOLD, n: 24 });
  }
  override update(w: World) {
    if (!this.state.open) return;
    for (const p of w.playersIn(this.area)) if (p.cooldown <= 0 && !p.heldBy) w.enterExit(p);
  }
  override draw(g: Gfx, w: World) {
    const { x, y } = this.props;
    g.box(x - 6, y - 90, 76, 90, PAPER, 14, 4);
    g.box(x + 6, y - 76, 52, 76, this.state.open ? INK : '#8d86a3', 10, 3);
    if (!this.state.open) { g.circle(x + 32, y - 42, 8, GOLD); g.box(x + 28, y - 38, 8, 18, GOLD, 2, 2); }
    else g.count(w.players.filter((p) => p.exited).length, w.n, x + 32, y - 112);
  }
}
