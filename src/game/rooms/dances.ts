import { DanceFloor } from '../entities/dance-floor.ts';
import { crowd } from '../level/scale.ts';
import { gate } from './parts.ts';
import type { Room } from './room.ts';

/**
 * A club that opens its back door once everybody has done the same move together. With `secret`
 * only one phone knows the move, so the rest have to watch that person and copy.
 */
export const danceFloor = (o: { rounds?: number; secret?: boolean; sign?: string } = {}): Room => ({
  lay(b, r) {
    const w = crowd(b.n, 3);
    if (o.sign) b.sign(o.sign, 0, 5.6);
    b.flat(o.sign ? 7 : 1.5).add(DanceFloor, { x: b.x, y: b.y, w, rounds: o.rounds ?? 3, emits: r('done'), secret: o.secret }).mark(r('floor'), w / 2).flatPx(w).flat(1);
    gate(b, r('done'), r('gate'), { stay: true }).flat(1.5);
  },
  *solve(bot, r) {
    const club = bot.w.entities.find((e): e is DanceFloor => e instanceof DanceFloor && e.props.emits === r('done'))!;
    while (!bot.on(r('done'))) {
      yield* bot.hold(bot.spread(r('floor')), () => bot.p.grounded && Math.abs(bot.spread(r('floor')) - bot.b.cx) < 60);
      yield* bot.idle(0.2 + bot.seat * 0.12);
      if (club.state.done) { yield; continue; }
      const lead = bot.w.players[club.dancer];
      // Copy whoever knows, as people have to.
      const move = !o.secret || lead === bot.p ? club.wants : lead.emote?.id;
      if (move !== undefined && bot.p.emote?.id !== move) bot.p.react(bot.w, move);
      yield;
    }
    yield* bot.idle(0.4);
  },
});
