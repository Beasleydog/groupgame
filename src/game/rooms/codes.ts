import { TILE } from '../core/constants.ts';
import { CodeLock, RUNE_W } from '../entities/code-lock.ts';
import { crowd } from '../level/scale.ts';
import { gate } from './parts.ts';
import type { Room } from './room.ts';

/** Four blocks to hit in an order nobody knows all of. Everybody is told one step of it, in private. */
export const codeLock = (o: { length?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 7);
    b.flatPx(crowd(b.n, 2));
    const xs = [0, 1, 2, 3].map((i) => b.x + (1 + i * 3) * TILE);
    xs.forEach((x, i) => b.mark(r(`rune${i}`), x - b.x + RUNE_W / 2));
    b.add(CodeLock, { xs, y: b.y - 86, zone: { x: b.x - crowd(b.n, 2), w: crowd(b.n, 2) + 13 * TILE }, length: Math.max(o.length ?? 4, b.n), emits: r('open') });
    b.flat(12);
    gate(b, r('open'), r('gate'), { stay: true }).flat(1.5);
  },
  *solve(bot, r) {
    const lock = bot.w.entities.find((e): e is CodeLock => e instanceof CodeLock && e.props.emits === r('open'))!;
    // In the order people happen to be standing, so nobody has to climb over anybody.
    yield* bot.settle();
    const line = yield* bot.decide(() => [...bot.mates].sort((a, b) => a.body.cx - b.body.cx).map((p) => p.slot));
    const hands = bot.n < 4 ? 1 : 4, mine = line.indexOf(bot.slot) - (bot.n - hands);
    const spot = (i: number) => bot.at(r(`rune${i}`));
    if (mine < 0) yield* bot.go(spot(0) - 110 + mine * 26);
    else {
      yield* bot.go(spot(mine)); yield* bot.settle();
      while (!lock.state.done) {
        const next = lock.code[lock.at], owner = next % hands;
        if (lock.armed && owner === mine) {
          yield* bot.go(spot(next), { tol: 9 });
          const before = lock.at;
          yield* bot.hop(); yield* bot.idle(0.15);
          if (lock.at === before && !lock.state.done) yield;
        } else yield;
      }
    }
    yield* bot.until(() => bot.on(r('open'))); yield* bot.idle(0.4);
  },
});
