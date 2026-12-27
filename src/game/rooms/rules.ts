// Rules for a stretch of level instead of a whole one: whatever people learned under them can come back anywhere.
import { Dark } from '../modifiers/dark.ts';
import { Swap } from '../modifiers/swap.ts';
import { Tether } from '../modifiers/tether.ts';
import { lerpN } from '../level/scale.ts';
import type { Modifier } from '../level/types.ts';
import { button } from './parts.ts';
import { nest, type Room } from './room.ts';

const under = (make: (n: number) => Modifier, rooms: Room[]): Room => {
  const inner = nest(rooms);
  return {
    lay(b, r) { const x0 = b.x, rule = make(b.n); inner.lay(b, r); rule.area = { x0, x1: b.x }; b.rule(rule); },
    solve: inner.solve,
  };
};

/** Tied together from the pad with the rope on it to the far end. */
export const tied = (rooms: Room[]): Room => {
  const inner = nest(rooms);
  return {
    lay(b, r) {
      b.flat(1); const x0 = b.x;
      button(b, r('rope'), b.n, { latch: true, rope: true }).flat(3);
      inner.lay(b, r);
      const rope = new Tether(); rope.area = { x0, x1: b.x, when: r('rope') };
      b.rule(rope).flat(1);
    },
    *solve(bot, r) {
      yield* bot.lineUp(bot.at(r('rope')) + (bot.n - 1) * 17, undefined, 34);
      yield* bot.hold(bot.spread(r('rope')), () => bot.on(r('rope')));
      yield* bot.sync();
      yield* inner.solve(bot, r);
    },
  };
};
/** No light but what people bring. */
export const dark = (rooms: Room[]): Room => under(() => new Dark(), rooms);
/** Everybody becomes the next person along, every so often, for as long as all of them are in here. */
export const swapped = (rooms: Room[], o: { every?: number } = {}): Room => under((n) => new Swap(o.every ?? lerpN(n, 9, 12)), rooms);
