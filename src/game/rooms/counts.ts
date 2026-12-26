import { TILE } from '../core/constants.ts';
import { Hoist } from '../entities/hoist.ts';
import { Laser } from '../entities/laser.ts';
import { crowd, share } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

const SPLIT: Record<number, number[]> = { 1: [1], 2: [1, 1], 3: [1, 2], 4: [1, 2, 1], 5: [2, 1, 2], 6: [1, 3, 2], 7: [2, 4, 1] };
/** How n people are shared between the scales. */
const split = (n: number) => SPLIT[n] ?? [Math.floor(n / 3), n - 2 * Math.floor(n / 3), Math.floor(n / 3)];

/** Scales that each want an exact number of people, all at once. There are exactly enough of you. */
export const scales = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 5.6);
    b.flat(4);
    const pads = split(b.n), names = pads.map((_, i) => r(`scale${i}`));
    pads.forEach((need, i) => {
      // Wide enough for one too many, which is the point.
      if (i % 2) b.rise(2);
      button(b, names[i], need, { exact: true, w: (need + 1) * 38 + 8 }).flat(1);
      if (i % 2) b.rise(-2);
      b.flat(2);
    });
    gate(b, names.join(' & '), r('gate'), { stay: true }).flat(1.5);
  },
  *solve(bot, r) {
    const pads = split(bot.n);
    let pad = 0, seat = bot.slot;
    while (seat >= pads[pad]) seat -= pads[pad++];
    yield* bot.lineUp(bot.at(r('scale0')) - pads[0] * 19 - 30);
    yield* bot.hold(bot.spread(r(`scale${pad}`), seat, pads[pad]), () => pads.every((_, i) => bot.on(r(`scale${i}`))) || bot.w.players.some((p) => p.body.x > bot.at(r('gate')) - 40));
    yield* bot.idle(0.7);
  },
});

/**
 * One floor up for every person on the balcony plate. Too few and the others do not reach the door;
 * too many and they meet the beam. Then those upstairs bring the rest up.
 */
export const hoist = (o: { sign?: string } = {}): Room => {
  const crew = (n: number) => share(n, 0.5), STEP = 2 * TILE;
  return {
    lay(b, r) {
      const n = b.n, k = crew(n), plateW = n * 36, deckW = crowd(Math.max(k, n - k), 1.6), up = k * 2;
      if (o.sign) b.sign(o.sign, 0, 6.6).flat(4);
      b.flat(1.5).block(0, 2, plateW / TILE, 0.45, true);
      const plateX = b.x;
      b.mark(r('plate'), plateW / 2).flatPx(plateW).flat(2);
      b.add(Hoist, { x: b.x, y: b.y + 1, w: deckW, step: STEP, plateX, plateW, plateY: b.y - 2 * TILE, floors: n - 1, floor: k, auto: r('up'), need: k });
      b.mark(r('deck'), deckW / 2).x += Math.round(deckW) + 4;
      b.rise(up).block(0, 31.4, 1, 30);
      b.add(Laser, { x: b.x - 8, y: b.y - 66, aim: 'left', range: deckW });
      b.mark(r('ledge')).flat(3);
      button(b, r('up'), 1, { latch: true }).flat(2);
    },
    *solve(bot, r) {
      const k = crew(bot.n), low = bot.floorAt(r('plate')), high = low - k * STEP;
      yield* bot.lineUp(bot.at(r('plate')) - bot.n * 18 - 10);
      if (bot.slot < k) {
        // Not onto the balcony by accident while the others are still getting on.
        yield* bot.until(() => bot.w.players.every((p, i) => i < k || p.body.cx > bot.at(r('plate')) + bot.n * 18 + 20));
        yield* bot.go(bot.at(r('plate')) + (bot.slot - (k - 1) / 2) * 34);
        yield* bot.until(() => bot.w.players.every((p, i) => i < k || (p.grounded && Math.abs(p.body.cx - bot.at(r('deck'))) < (bot.n - k) * 17 + 8)));
        yield* bot.hop();
        yield* bot.until(() => bot.on(r('up'))); yield* bot.idle(1.2 + bot.role * 0.1);
        yield* bot.go(bot.at(r('plate')) + bot.n * 18 + 52 - (k - 1 - bot.slot) * 34);
        yield* bot.until(() => bot.w.entities.some((e) => e instanceof Hoist && e.props.auto === r('up') && Math.abs(e.deck.y - low) < 4));
        yield* bot.idle((k - 1 - bot.slot) * 0.35);
        yield* bot.go(bot.at(r('deck')) + (bot.slot - (k - 1) / 2) * 33);
        yield* bot.until(() => bot.b.bottom <= high + 6);
      } else {
        yield* bot.idle(bot.role * 0.12);
        yield* bot.go(bot.at(r('deck')) + (bot.slot - k - (bot.n - k - 1) / 2) * 33);
        yield* bot.until(() => bot.b.bottom <= high + 6);
        yield* bot.go(bot.at(r('up')) + 20 - bot.role * 6, { through: true });
      }
    },
  };
};
