import { TILE } from '../core/constants.ts';
import { Cord } from '../entities/cord.ts';
import { Spikes } from '../entities/spikes.ts';
import { crowd } from '../level/scale.ts';
import { gate } from './parts.ts';
import { tied } from './rules.ts';
import type { Room } from './room.ts';

const WIDE = 2.6, ROPE = 150, HAUL = 145;
/** How many have to hang one below the other to reach. */
const chain = (n: number) => (n < 4 ? 1 : 2);

/**
 * A bell down a well, over spikes. Everybody is on one rope, so some go over the edge and the rest are what they hang
 * from. Nobody can let go, but anybody can wander too near the edge.
 */
export const bellWell = (o: { roped?: boolean } = {}): Room => {
  const well: Room = {
  lay(b, r) {
    const deep = chain(b.n) * ROPE;
    // Room to walk back in, which is how anybody gets hauled up again.
    b.flatPx(crowd(b.n) + chain(b.n) * HAUL - 40).mark(r('edge'));
    b.add(Cord, { x: b.x + 38, y: b.y + deep - 24, top: b.y - 150, emits: r('rung') });
    b.block(0, 3.75, WIDE, 0.4);
    b.add(Spikes, { x: b.x, y: b.y + deep + 52, w: WIDE * TILE }).block(0, -(deep + 74) / TILE, WIDE, 6);
    b.gap(WIDE).mark(r('far')).flat(3);
    gate(b, r('rung'), r('gate'), { stay: true }).flat(4);
  },
  *solve(bot, r) {
    const edge = bot.at(r('edge')), rung = () => bot.on(r('rung')), k = chain(bot.n), floor = bot.floorAt(r('edge'));
    const who = (role: number) => bot.w.players[bot.n - 1 - role].body, up = (role: number) => who(role).bottom <= floor + 2 && bot.w.players[bot.n - 1 - role].grounded;
    yield* bot.lineUp(edge - 24);
    if (bot.role < k) {
      yield* bot.until(() => bot.role === 0 || who(bot.role - 1).bottom > floor + 90);
      while (!rung()) { if (bot.b.cx < edge + WIDE * TILE / 2 - 6) bot.right = true; yield; }
      yield* bot.idle(0.3);
      // Haul, and everybody on the rope jumps at the same moment: one at a time only pulls the other down.
      while (!up(bot.role)) { bot.left = true; bot.jump = bot.w.ticks % 40 < 20; yield; }
      yield* bot.go(edge - 30 - bot.role * HAUL, { tol: 20, max: 2.5 });
    } else { yield* bot.hold(edge - 24 - (bot.role - k) * 34, rung); yield* bot.idle(0.4); const out = () => bot.mates.every((_, i) => i >= k || up(i)); while (!out()) { yield* bot.go(edge - 30 - k * HAUL - (bot.role - k) * 34, { tol: 20, max: 1 }); yield; } }
    yield* bot.until(() => bot.mates.every((_, i) => up(i)));
    yield* bot.sync();
  },
  };
  // In a level that is roped from end to end there is nothing to tie.
  return o.roped ? well : tied([well]);
};
