import { TILE } from '../core/constants.ts';
import { button } from './parts.ts';
import type { Room } from './room.ts';

const HOP = 3.2;

/**
 * Spikes too wide to jump. Some of the group turn to stone in the middle and get walked on, and
 * have to hold on until the others reach the button that puts the spikes away.
 * Needs the stone ability.
 */
export const steppingStones = (o: { stones?: number; sign?: string } = {}): Room => {
  const stones = (n: number) => o.stones ?? (n < 4 ? 1 : 2);
  return {
    lay(b, r) {
      b.uses('stone');
      const k = Math.min(stones(b.n), b.n - 1);
      if (o.sign) b.sign(o.sign, 0, 5);
      b.flat(5).mark(r('edge')).spikes(HOP * (k + 1), r('safe')).mark(r('far')).flat(1.5);
      button(b, r('safe'), b.n - k, { latch: true }).flat(3);
    },
    *solve(bot, r) {
      const k = Math.min(stones(bot.n), bot.n - 1), edge = bot.at(r('edge')), safe = () => bot.on(r('safe'));
      const at = (i: number) => edge + (i + 1) * HOP * TILE, set = (i: number) => { const p = bot.w.players[bot.n - 1 - i]; return p.stone && p.grounded; };
      yield* bot.lineUp(edge - 46);
      if (bot.role < k) {
        yield* bot.until(() => bot.role === 0 || set(bot.role - 1)); yield* bot.idle(0.2);
        yield* bot.walk(edge - 6);
        // Over the ones already standing there, then down between them and the far side.
        if (bot.role > 0) yield* bot.go(at(bot.role - 1), { tol: 8 });
        bot.jump = true; bot.right = true; yield;
        while (bot.b.cx < at(bot.role) - 3) { bot.jump = bot.b.vy < 0; bot.right = true; yield; }
        while (!safe()) { bot.action = true; yield; }
        for (let t = 0; t < 60; t++) { bot.action = true; yield; }
        yield* bot.idle(0.1);
        return;
      }
      yield* bot.until(() => set(k - 1)); yield* bot.idle(0.3 + (bot.role - k) * 1.3);
      yield* bot.go(edge - 6);
      for (let i = 0; i < k; i++) yield* bot.hopTo(at(i));
      yield* bot.hopTo(bot.at(r('far')) + 24);
      yield* bot.hold(bot.spread(r('safe'), bot.slot, bot.n - k), safe);
      yield* bot.idle(0.8);
    },
  };
};
