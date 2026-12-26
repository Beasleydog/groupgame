import { Entity } from '../core/entity.ts';
import { GOLD, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** Worth nothing except bragging rights, which is why people will die for it. */
export class Coin extends Entity<{ x: number; y: number }, { taken: boolean }> {
  override state = { taken: false };
  override persistent = true;
  override update(w: World) {
    if (this.state.taken) return;
    const { x, y } = this.props;
    const p = w.playersIn({ x: x - 13, y: y - 13, w: 26, h: 26 })[0];
    if (!p) return;
    this.state.taken = true;
    w.stats[p.slot].coins++;
    w.emit({ type: 'sound', name: 'coin', x, y });
    w.emit({ type: 'burst', x, y, color: GOLD, n: 8 });
  }
  override draw(g: Gfx) {
    if (this.state.taken) return;
    const { x, y } = this.props, k = Math.abs(Math.cos(g.time * 2.5 + x));
    g.box(x - 12 * k - 2, y - 13, 24 * k + 4, 26, GOLD, 13);
  }
}
