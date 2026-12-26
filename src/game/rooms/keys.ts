import { Key } from '../entities/key.ts';
import type { Room } from './room.ts';

/** A key floating just within reach. Goes before a locked exit. */
export const floatingKey = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 4.4);
    b.flat(4).block(1, 2, 3, 0.5, true).add(Key, { x: b.x + 100, y: b.y - 110 }).mark(r('key'), 100).flat(6);
  },
  *solve(bot, r) {
    if (bot.role === 0) {
      yield* bot.go(bot.at(r('key')) - 20);
      while (!bot.hasKey()) yield* bot.hop();
    } else {
      yield* bot.go(bot.at(r('key')) - 160 - bot.role * 32);
      yield* bot.until(() => bot.doorOpen());
    }
  },
});
