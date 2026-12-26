import { TILE } from '../core/constants.ts';
import { Ration } from '../entities/ration.ts';
import { Button } from '../entities/button.ts';
import { Mover } from '../entities/mover.ts';
import { crowd } from '../level/scale.ts';
import { bridge, button, gate } from './parts.ts';
import type { Room } from './room.ts';

/** A gap with a bridge, or a wall with a lift. Either way one jump from one person opens it. */
export type Hurdle = 'gap' | 'wall';

/** Hurdles that take one jump from one person. The group shares a handful, so the rest have to behave. */
export const ration = (o: { hurdles?: Hurdle[]; spare?: number; sign?: string } = {}): Room => {
  const hurdles = o.hurdles ?? ['gap', 'wall', 'gap'];
  return {
    lay(b, r) {
      if (o.sign) b.sign(o.sign, 0, 5.4);
      b.flat(2).flatPx(crowd(b.n, 0));
      const x = b.mark(r('line')).x, top = b.y;
      hurdles.forEach((h, i) => {
        const open = r(`open${i}`);
        b.flatPx(crowd(b.n, 1)).mark(r(`edge${i}`));
        if (h === 'wall') {
          // The crowd stands on what turns out to be the lift.
          const w = crowd(b.n, 2);
          b.mark(r(`edge${i}`), w).add(Mover, { x: b.x, y: b.y + 1, w, h: 24, dy: -2 * TILE - 1, when: open, stay: true, look: 'floor', speed: 130 });
          b.x += Math.round(w) + 1; b.rise(2);
        } else bridge(b, 2.8, open, { stay: true });
        b.mark(r(`land${i}`)).flat(1.2);
        button(b, open, 1, { latch: true }).flat(1);
      });
      const y = Math.min(top, b.y) - 420;
      b.add(Ration, { x, y, w: b.x - x, h: Math.max(top, b.y) - y, jumps: hurdles.length + (o.spare ?? 1), off: r(`open${hurdles.length - 1}`) });
      b.flatPx(crowd(b.n, 1));
    },
    *solve(bot, r) {
      yield* bot.lineUp(bot.at(r('line')) - 24);
      for (let i = 0; i < hurdles.length; i++) {
        const wall = hurdles[i] === 'wall', open = r(`open${i}`), edge = bot.at(r(`edge${i}`)), place = bot.role;
        if (place) yield* bot.walk(edge - (wall ? 40 : 60) - place * 33);
        yield* bot.settle(); yield* bot.sync();
        if (!place) { yield* bot.walk(edge - 16); yield* bot.hopTo(bot.at(r(`land${i}`)) + 26); yield* bot.walk(bot.at(open)); }
        yield* bot.until(() => bot.on(open)); yield* bot.idle(wall ? 1.2 : 0.9);
        if (place) yield* bot.idle(0.2);
        yield* bot.walk(bot.at(open) + 44 - place * 33);
        yield* bot.sync();
      }
    },
  };
};

/**
 * Everybody has a jump of their own, and there is a shelf for each of them. Whoever opens a gate is
 * left up on the shelf while the rest walk through below, so the next one is always somebody else.
 */
export const oneEach = (o: { sign?: string } = {}): Room => {
  // Two people would be done in no time, so they get two each.
  const each = (n: number) => (n < 4 ? 2 : 1), gates = (n: number) => n * each(n);
  return {
    lay(b, r) {
      if (o.sign) b.sign(o.sign, 0, 5.4);
      b.flat(2).flatPx(crowd(b.n));
      const x = b.mark(r('line')).x, y = b.y, last = gates(b.n) - 1;
      for (let i = 0; i <= last; i++) {
        b.flatPx(Math.max(24, (b.n - 2) * 33)).block(0, 2, 2.4, 0.45, true).mark(r(`shelf${i}`), 48);
        b.add(Button, { x: b.x + 14, y: b.y - 2 * TILE, w: 68, emits: r(`open${i}`), latch: true }).flat(3.2);
        gate(b, r(`open${i}`), r(`gate${i}`), { stay: true });
      }
      b.add(Ration, { x, y: y - 420, w: b.x - x, h: 420, jumps: each(b.n), each: true, off: r(`open${last}`) });
      b.flatPx(crowd(b.n, 1));
    },
    *solve(bot, r) {
      const { n } = bot, total = gates(n);
      yield* bot.lineUp(bot.at(r('line')) - 24);
      for (let i = 0; i < total; i++) {
        // The queue turns over: front person hops, everybody else goes under, and they join the back.
        const place = (bot.role - (i % n) + n) % n, at = bot.at(r(`shelf${i}`)), door = bot.at(r(`gate${i}`));
        if (place) yield* bot.walk(at - 28 - place * 33);
        yield* bot.sync();
        if (!place) {
          yield* bot.walk(at); yield* bot.hopTo(at);
          yield* bot.until(() => bot.w.players.every((p) => p === bot.p || p.body.cx > door));
          yield* bot.walk(door - 40); yield* bot.settle();
        } else { yield* bot.until(() => bot.on(r(`open${i}`))); yield* bot.idle(0.4 + place * 0.05); }
        yield* bot.idle(place * 0.05);
        const next = i + 1 < total ? bot.at(r(`shelf${i + 1}`)) - 28 : door + 40 + n * 33;
        yield* bot.walk(next - ((place - 1 + n) % n) * 33);
      }
      yield* bot.sync();
    },
  };
};
