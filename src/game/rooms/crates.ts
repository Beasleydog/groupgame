import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Laser } from '../entities/laser.ts';
import { crowd, share } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

/** Bots: everybody gets behind the crate that started at x and leans on it. */
export function* heave(bot: Bot, x: number, done: (crate: Box['crate']) => boolean): Script {
  const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === x)!.crate;
  while (!done(crate)) { bot.steer(bot.b.right < crate.x + 4 ? 1 : -1); yield; }
}

/** Push a crate to a ledge that is too high without it. */
export const crateStep = (o: { fraction?: number } = {}): Room => ({
  lay(b, r) {
    b.flat(0.5).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 76, h: 76, need: share(b.n, o.fraction ?? 0.6) });
    b.flat(9).mark(r('ledge')).risePx(156).mark(r('top')).flat(4);
  },
  *solve(bot, r) {
    const ledge = bot.at(r('ledge')), floor = bot.b.bottom;
    yield* heave(bot, bot.at(r('crate')), (c) => ledge - c.right <= 6);
    yield* bot.idle(bot.role * 0.8);
    while (bot.b.bottom > floor - 156) {
      // Onto the crate, then onto the ledge.
      const hop = bot.p.grounded && (bot.p.pushing || bot.b.right > ledge - 40);
      bot.right = hop || bot.b.right < ledge - 2 || bot.b.vy < 0;
      bot.jump = hop || bot.b.vy < 0;
      yield;
    }
  },
});

/** The button wants more people than there are. A crate counts as everybody. */
export const crateButton = (o: { fraction?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 4);
    b.flatPx(crowd(b.n)).mark(r('crate')).add(Box, { x: b.x, y: b.y, need: share(b.n, o.fraction ?? 0.8) }).flat(7);
    // Overshooting can leave too few pushers on either side to recover the crate.
    button(b, r('open'), b.n + 1, { boxes: true, latch: true, w: 90 }).flat(4);
    gate(b, r('open'), r('gate')).flat(2);
  },
  *solve(bot, r) {
    yield* heave(bot, bot.at(r('crate')), () => bot.on(r('open')));
    yield* bot.idle(0.5);
  },
});

/** A beam sweeps the corridor at head height. The only cover is the crate you are pushing. */
export const crateShield = (o: { fraction?: number; tiles?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    const tiles = o.tiles ?? 17;
    if (o.sign) b.sign(o.sign, 0, 5);
    b.flatPx(crowd(b.n)).flat(1).mark(r('crate')).add(Box, { x: b.x, y: b.y, h: 84, need: share(b.n, o.fraction ?? 0.5) }).flat(tiles);
    button(b, r('off'), b.n + 1, { boxes: true, latch: true, w: 90 }).flat(1.5);
    b.block(0, 1.8, 1, 1.8).add(Laser, { x: b.x - 6, y: b.y - 34, aim: 'left', range: (tiles + 4) * TILE, off: r('off') }).flat(2);
  },
  *solve(bot, r) {
    yield* heave(bot, bot.at(r('crate')), () => bot.on(r('off')));
    yield* bot.idle(0.2);
  },
});
