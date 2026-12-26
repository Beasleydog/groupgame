import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Drum } from '../entities/drum.ts';
import { FlipBlock, Flipper } from '../entities/flip.ts';
import { Gong } from '../entities/gong.ts';
import { crowd } from '../level/scale.ts';
import { gate } from './parts.ts';
import type { Room } from './room.ts';

/** The door opens when everybody jumps at the same moment. The first lesson in counting to three. */
export const gong = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    const w = crowd(b.n, 3);
    if (o.sign) b.sign(o.sign, 0, 8.4);
    b.flat(1).add(Gong, { x: b.x + w / 2, y: b.y, w, need: b.n, emits: r('rung') }).mark(r('gong'), w / 2).flatPx(w).flat(0.5);
    gate(b, r('rung'), r('gate'), { stay: true }).flat(1.5);
  },
  *solve(bot, r) {
    while (!(yield* bot.agree(() => bot.on(r('rung'))))) { yield* bot.together(bot.spread(r('gong'))); yield; yield; }
    yield* bot.idle(0.4);
  },
});

/** A drum that throws everybody onto a ledge, if they all land on it together. */
export const drumLedge = (o: { up?: number; sign?: string } = {}): Room => {
  const up = o.up ?? 6;
  return {
    lay(b, r) {
      const w = crowd(b.n, 2.5);
      if (o.sign) b.sign(o.sign, 0, 4.4);
      b.flat(o.sign ? 5 : 2);
      b.add(Drum, { x: b.x, y: b.y, w, need: b.n, lift: up * TILE + 62 }).mark(r('drum'), w / 2);
      // Up through the ledge from below, so it does not matter who stands where.
      b.block(0, up, w / TILE, 0.45, true);
      b.x += Math.round(w);
      b.rise(up).mark(r('top')).flat(2);
    },
    *solve(bot, r) {
      const floor = bot.floorAt(r('drum')), there = () => bot.mates.every((p) => p.body.bottom <= floor - up * TILE + 2);
      yield* bot.lineUp(bot.at(r('drum')) + (bot.n - 1) * 16);
      while (!(yield* bot.agree(there))) {
        // Somebody was left behind: whoever made it comes back down for them.
        if (bot.b.bottom < floor - TILE) yield* bot.go(bot.at(r('drum')) - crowd(bot.n, 2.5) / 2 - 30, { max: 4 });
        yield* bot.settle(); yield* bot.sync();
        yield* bot.walk(bot.spread(r('drum')));
        yield* bot.settle(); yield* bot.sync(); yield* bot.hop();
        yield* bot.idle(0.25); // the drum answers
        yield* bot.settle();
      }
    },
  };
};

const STEP = 72;

/**
 * Floors that swap whenever anyone jumps: pink out, teal in. Everybody jumps together and climbs;
 * anybody who jumps alone drops the lot of them.
 */
export const flipTower = (o: { floors?: number; sign?: string } = {}): Room => {
  const floors = o.floors ?? 4;
  return {
    lay(b, r) {
      const w = crowd(b.n, 3), on = r('flip');
      if (o.sign) b.sign(o.sign, 0, 4.4).flat(5);
      b.flat(1);
      b.add(Flipper, { x: b.x - 20, y: b.y - floors * STEP + 10, w: w + 20, h: floors * STEP - 8, emits: on });
      for (let i = 1; i < floors; i++) {
        b.add(FlipBlock, { x: b.x, y: b.y - i * STEP, w, h: 18, when: i % 2 ? on : `!${on}`, tone: i % 2 ? 1 : 0, oneWay: true });
      }
      b.block(0, (floors * STEP) / TILE, w / TILE, 0.45, true);
      b.mark(r('tower'), w / 2).flatPx(w).risePx(floors * STEP).flat(2);
    },
    *solve(bot, r) {
      const top = bot.floorAt(r('tower')) - floors * STEP;
      yield* bot.lineUp(bot.at(r('tower')) + (bot.n - 1) * 16);
      while (!(yield* bot.agree(() => bot.mates.every((p) => p.body.bottom <= top + 2)))) {
        yield* bot.walk(bot.spread(r('tower')));
        yield* bot.settle(); yield* bot.sync();
        if (bot.b.bottom > top + 2) yield* bot.hop();
        yield* bot.idle(0.15); yield* bot.settle();
      }
    },
  };
};

/** The same idea sideways: walk to where the next floor will be, and jump together to swap them. */
export const flipBridge = (o: { count?: number; sign?: string } = {}): Room => {
  const count = o.count ?? 3, span = (n: number) => n * (PLAYER.w + 7) + 70;
  return {
    lay(b, r) {
      const s = span(b.n), on = r('flip'), all = (count + 1) * s;
      if (o.sign) b.sign(o.sign, -1, 4.4);
      b.flat(4).mark(r('near'));
      b.add(Flipper, { x: b.x - 30, y: b.y - 200, w: all + 30 + crowd(b.n, 1), h: 220, need: b.n, emits: on });
      for (let i = 0; i < count; i++) {
        b.add(FlipBlock, { x: b.x + i * s, y: b.y, w: 2 * s, h: 24, when: i % 2 ? on : `!${on}`, tone: i % 2 ? 1 : 0 });
      }
      b.x += Math.round(all);
      b.flatPx(crowd(b.n, 1));
    },
    *solve(bot, r) {
      const s = span(bot.n), x0 = bot.at(r('near')), mine = (bot.seat - (bot.n - 1) / 2) * 33;
      for (let i = 0; i < count - 1; i++) {
        const want = i % 2 ? r('flip') : `!${r('flip')}`;
        // Somebody hopping on the way here may have left it the wrong way round.
        if (i === 0) { yield* bot.lineUp(x0 - 24); yield* bot.idle(0.5); }
        if (!(yield* bot.agree(() => bot.on(want)))) { yield* bot.hop(); yield* bot.idle(0.5); }
        yield* bot.walk(x0 + (i + 1.5) * s + mine); // walk: a stray hop here flips it
        yield* bot.settle(); yield* bot.sync(); yield* bot.hop(); yield* bot.idle(0.4);
      }
      yield* bot.settle(); yield* bot.sync();
      yield* bot.walk(x0 + (count + 1) * s + 24 + bot.seat * 33);
      yield* bot.sync();
    },
  };
};

/** Used by rooms where the whole group has to be somewhere before anyone does anything. */
export function* gather(bot: Bot, x: number): Script { yield* bot.go(x); yield* bot.settle(); yield* bot.sync(); }
