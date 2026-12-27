import { Entity } from '../core/entity.ts';
import type { World } from '../core/world.ts';

/**
 * A line on the floor that nobody sees. Once everybody is past x it says so, for good: a danger can go away without
 * anybody having to stand on something and be counted.
 */
export class Arrival extends Entity<{ x: number; emits: string }, { all: boolean }> {
  override state = { all: false };
  override persistent = true;

  override update(w: World) {
    if (w.players.every((p) => p.exited || (!p.dead && p.body.cx > this.props.x))) this.state.all = true;
    if (this.state.all) w.signals.emit(this.props.emits);
  }
}
