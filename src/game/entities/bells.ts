import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import type { Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';
import { jumpStrip } from './jump-strip.ts';

/** On for as long as `need` of the people over the springy mat have their feet off the ground, and a moment longer. */
export class Bells extends Entity<{ x: number; y: number; w: number; need: number; emits: string }> {
  // Over the ground, which it is let into.
  override z = 23;
  /** How many are in the air now. What it opens has a lamp for each. */
  up = 0;
  private left = 0;
  override update(w: World) {
    const { x, y, w: width, need, emits } = this.props, was = this.left > 0;
    this.up = w.playersIn({ x, y: y - 220, w: width, h: 220 }).filter((p) => !p.grounded && !p.heldBy).length;
    this.left = this.up >= need ? 0.3 : this.left - TICK;
    if (this.left <= 0) return;
    if (!was) w.emit({ type: 'sound', name: 'press', x: x + width / 2, y });
    w.signals.emit(emits);
  }
  override draw(g: Gfx, w: World) {
    const { x, y, w: width } = this.props;
    jumpStrip(g, x, y, width, this.left > 0, w.players);
  }
}
