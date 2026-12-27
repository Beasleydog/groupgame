import { TILE } from '../core/constants.ts';
import { Box } from '../entities/box.ts';
import { Gale } from '../entities/gale.ts';
import { Laser } from '../entities/laser.ts';
import { crowd, share } from '../level/scale.ts';
import { heave } from './crates.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

/** A headwind nobody can walk into alone. Shoulder to shoulder, the group can. */
export const headwind = (o: { tiles?: number; spikes?: boolean; sign?: string } = {}): Room => ({
  lay(b, r) {
    const tiles = o.tiles ?? 12;
    if (o.sign) b.sign(o.sign, 0, 5);
    b.flat(1);
    if (o.spikes) b.spikes(2);
    b.flatPx(crowd(b.n, 2) + (b.n - 1) * 30).mark(r('line'));
    b.add(Gale, { x: b.x, y: b.y - 260, w: tiles * TILE, h: 270, need: b.n }).flat(tiles).mark(r('calm')).flat(3);
  },
  *solve(bot, r) {
    yield* bot.lineUp(bot.at(r('line')) - 26, undefined, 30);
    while (bot.b.x < bot.at(r('calm')) + 4) { bot.right = true; yield; }
  },
});

/** A storm no huddle can beat, and a crate big enough to hide behind. */
export const stormCrate = (o: { tiles?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    const tiles = o.tiles ?? 12;
    if (o.sign) b.sign(o.sign, 0, 5);
    b.flat(1).flatPx(crowd(b.n)).mark(r('crate')).add(Box, { x: b.x, y: b.y, h: 80, need: share(b.n, 0.6) }).flat(2);
    b.add(Gale, { x: b.x, y: b.y - 260, w: (tiles + 1) * TILE, h: 270, need: Infinity, off: r('off') }).flat(tiles);
    button(b, r('off'), b.n + 1, { boxes: true, latch: true, w: 90 }).flat(3);
  },
  *solve(bot, r) {
    yield* heave(bot, bot.at(r('crate')), () => bot.on(r('off')));
    yield* bot.idle(0.6);
  },
});

/**
 * Red light, green light. Run while it is quiet; when it is not, whoever is in front turns to
 * stone and everybody else gets behind them. Needs the stone ability. `with` a beam or gusts of wind.
 */
export const statues = (o: { with?: 'beam' | 'wind'; tiles?: number; sign?: string } = {}): Room => {
  const ON = 1.6, PAUSE = 1.7;
  return {
    lay(b, r) {
      b.uses('stone');
      const tiles = o.tiles ?? 18, x0 = b.x;
      if (o.sign) b.sign(o.sign, 0, 5);
      if (o.with === 'wind') {
        b.flat(1).spikes(1.6);
        b.flatPx(crowd(b.n, 2) + (b.n - 1) * 30).mark(r('line'));
        b.add(Gale, { x: b.x, y: b.y - 260, w: tiles * TILE, h: 270, need: Infinity, on: ON, pause: PAUSE });
        b.flat(tiles).mark(r('end')).flat(3);
        return;
      }
      b.flat(2).flatPx(crowd(b.n, 2)).mark(r('line')).flat(tiles).mark(r('end'));
      button(b, r('off'), b.n, { latch: true, stone: true }).flat(1.2);
      b.add(Laser, { x: b.x - 6, y: b.y - 20, aim: 'left', range: b.x - bAt(x0, b.n) - 6, on: ON, pause: PAUSE, phase: ON, off: r('off') });
      gate(b, r('off'), r('gate'), { stay: true }).flat(2);
    },
    *solve(bot, r) {
      const end = bot.at(r('end')), lead = bot.w.players[bot.n - 1], cycle = ON + PAUSE;
      const quiet = () => PAUSE - (bot.w.time % cycle);
      yield* bot.lineUp(bot.at(r('line')) - 26);
      yield* bot.until(() => quiet() > PAUSE - 0.1);
      const goal = o.with === 'wind' ? end + 230 - bot.role * 33 : bot.spread(r('off'));
      const done = () => (o.with === 'wind' ? bot.b.cx > end + 20 && lead.body.cx > end + 200 : bot.on(r('off')));
      while (!done()) {
        if (o.with !== 'wind' && Math.abs(bot.b.cx - goal) < 12) { bot.action = true; yield; continue; }
        if (o.with === 'wind' && quiet() < 0.25 && bot.b.x < end) { bot.action = true; yield; continue; }
        if (bot.role === 0) {
          if (quiet() < 0.3) bot.action = o.with === 'wind' ? bot.b.x < end : true;
          else if (bot.b.cx < goal) bot.right = true;
          if (o.with === 'wind' && bot.b.x > end + 4 && bot.b.cx < goal) { bot.action = false; bot.right = true; }
        } else if (quiet() > 0.25 && bot.b.cx < Math.min(goal, lead.body.cx - 30 * bot.role)) bot.right = true;
        else if (o.with === 'wind' && bot.b.x > end + 4 && bot.b.cx < goal) bot.right = true;
        yield;
      }
      yield* bot.idle(0.2);
    },
  };
};
/** Where the beam should stop short of, so nobody is shot while still reading the sign. */
const bAt = (x0: number, n: number) => x0 + 2 * TILE + crowd(n, 2) + 12;
