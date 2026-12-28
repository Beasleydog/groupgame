import { applies } from './area.ts';
import { release } from '../core/player.ts';
import type { World } from '../core/world.ts';
import type { Area, Modifier } from '../level/types.ts';

/** Every so often everyone's controls move to the next person along. */
export class Swap implements Modifier {
  readonly name = 'swap';
  area?: Area;
  private shift = 0;
  private left: number;
  constructor(private every = 12) { this.left = every; }
  /** Seconds until the next swap; the host draws the countdown. */
  get countdown() { return this.left; }
  reset() { this.shift = 0; this.left = this.every; }

  remap(w: World, slots: number[]) {
    // In part of a level: only with everybody in it, and back to normal the moment anybody leaves.
    if (this.area && !w.players.every((p) => !p.present || applies(this, w, p))) {
      if (this.shift) { w.emit({ type: 'sound', name: 'swap', x: 0, y: 0 }); for (const p of w.players) w.emit({ type: 'buzz', player: p.slot, ms: 120 }); }
      this.reset(); return slots;
    }
    if (w.phase === 'play' && slots.length > 1) {
      const before = Math.ceil(this.left);
      this.left -= 1 / 60;
      if (this.left <= 0) {
        this.shift = (this.shift + 1) % slots.length;
        this.left = this.every;
        w.emit({ type: 'sound', name: 'swap', x: 0, y: 0 });
        w.players.forEach((p) => {
          // New hands start out empty: nobody finds themselves half way through somebody else's throw.
          release(p);
          w.emit({ type: 'burst', x: p.body.cx, y: p.body.cy, color: '#ffffff', n: 8 });
          w.emit({ type: 'buzz', player: p.slot, ms: 120 });
        });
      } else if (before <= 3 && Math.ceil(this.left) < before) w.emit({ type: 'sound', name: 'tick', x: 0, y: 0 });
    }
    return slots.map((_, i) => slots[(i + this.shift) % slots.length]);
  }
}
