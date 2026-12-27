import { TILE } from '../core/constants.ts';
import { Button } from '../entities/button.ts';
import { Chaser } from '../entities/chaser.ts';
import { Conveyor } from '../entities/conveyor.ts';
import { Crumble } from '../entities/crumble.ts';
import { Key } from '../entities/key.ts';
import { Laser } from '../entities/laser.ts';
import { crowd, lerpN } from '../level/scale.ts';
import { button, trapdoor } from './parts.ts';
import { nest, type Room } from './room.ts';

/** A belt over a pit, and a red button behind you that reverses it. */
export const belt = (o: { tiles?: number; speed?: number } = {}): Room => ({
  lay(b, r) {
    const tiles = o.tiles ?? 9;
    b.add(Button, { x: b.x, y: b.y, emits: r('reverse'), evil: true }).flat(3);
    b.add(Conveyor, { x: b.x, y: b.y, w: tiles * TILE, speed: o.speed ?? 90, flip: r('reverse') });
    b.gap(tiles).flat(2);
  },
});

/** Planks that fall soon after they are touched. `rush`: meant to be run across together. */
export const crumbles = (o: { count?: number; rush?: boolean; sign?: string } = {}): Room => {
  const count = o.count ?? 4;
  return {
    lay(b, r) {
      if (o.sign) b.sign(o.sign, 0, 4);
      b.flat(1).mark(r('near'));
      for (let i = 0; i < count; i++) {
        const w = o.rush ? 130 : 110;
        b.gap(o.rush ? 1.4 : 1.6).add(Crumble, { x: b.x, y: b.y, w, delay: o.rush ? lerpN(b.n, 1.2, 4) : lerpN(b.n, 0.6, 1.1), back: o.rush ? 9 : 2 });
        b.x += w;
      }
      b.gap(o.rush ? 1.4 : 1.6).mark(r('far')).flat(2);
    },
    *solve(bot, r) {
      if (o.rush) return;
      // One at a time, front of the queue first, and only while every plank is there.
      const far = bot.at(r('far')), near = bot.at(r('near'));
      const planks = bot.w.entities.filter((e): e is Crumble => e instanceof Crumble && e.props.x > near && e.props.x < far);
      yield* bot.go(near - 30 - bot.role * 34);
      yield* bot.until(() => planks.every((c) => c.ready) && bot.w.players.every((p, i) => i <= bot.slot || p.body.x > far));
      yield* bot.go(far + 30, { through: true });
    },
  };
};

/** A red button in the way and floors that open on both sides of it. */
export const lies = (o: { count?: number; tiles?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    const tiles = o.tiles ?? 3;
    if (o.sign) b.sign(o.sign, 1, 4.4);
    b.flat(2);
    for (let i = 0; i < (o.count ?? 1); i++) {
      const sig = r(`oops${i}`);
      trapdoor(b, tiles, sig);
      b.add(Button, { x: b.x + 9, y: b.y, emits: sig, evil: true }).flat(1.65);
      trapdoor(b, tiles, sig);
      b.flat(1.5);
    }
  },
  *solve(bot) { yield* bot.idle(bot.role * 0.5); },
});

/**
 * Big red buttons, and one floor between all of you. Whoever treads on one is left standing on it, watching everybody
 * else go. There is nothing to work out here, which is why somebody will get it wrong.
 */
export const redButtons = (o: { count?: number } = {}): Room => ({
  lay(b, r) {
    b.uses('careful');
    b.flat(2);
    for (let i = 0; i < (o.count ?? 4); i++) {
      trapdoor(b, 2.7, r('oops'));
      b.add(Button, { x: b.x + 9, y: b.y, emits: r('oops'), evil: true }).flat(1.65);
    }
    trapdoor(b, 2.7, r('oops'));
    b.flat(2);
  },
  *solve(bot) { yield* bot.idle(bot.role * 0.35); },
});

/** Platforms with a blinking beam across each. */
export const beams = (o: { count?: number } = {}): Room => ({
  lay(b) {
    for (let i = 0; i < (o.count ?? 3); i++) {
      b.add(Laser, { x: b.x + 125, y: b.y - 6 * TILE, aim: 'down', on: 1.1, pause: lerpN(b.n, 1.6, 2.2), phase: i * 0.8 }).flat(5).gap(2);
    }
    b.flat(2);
  },
  *solve(bot) { yield* bot.idle(bot.role * 0.6); },
});

/** The key is behind a beam, which is off only while somebody stays behind on the button. */
export const guardedKey = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 5);
    button(b, r('safe'), Math.max(1, b.n - 1), { stop: true }).flat(3).flatPx(crowd(b.n));
    b.mark(r('beam'), 20).add(Laser, { x: b.x + 20, y: b.y - 7 * TILE, aim: 'down', off: `${r('safe')} | ${r('done')}` }).flat(4);
    b.add(Button, { x: b.x, y: b.y, emits: r('done'), latch: true }).add(Key, { x: b.x + 24, y: b.y - 50 }).mark(r('done'), 24).flat(3);
  },
  *solve(bot, r) {
    // Stop anywhere on the pad, including on another helper's head. Trying
    // to swap assigned seats here can bring the laser back on mid-crossing.
    if (bot.role > 0) {
      const x = bot.at(r('safe')), half = (bot.n - 1) * 18;
      while (!bot.on(r('done'))) {
        const ahead = bot.w.players.slice(0, -1).filter(p => p.body.cx > bot.b.cx).length;
        bot.right = bot.b.cx < x + half - 22 - ahead * 31;
        bot.left = bot.b.cx > x + half;
        yield;
      }
      return;
    }
    yield* bot.go(bot.at(r('beam')) - 80 - bot.role * 32);
    // Somebody walking across the button is not the same as somebody staying on it.
    for (let steady = 0; steady < 30; ) {
      steady = bot.on(r('safe')) ? steady + 1 : 0;
      yield;
    }
    yield* bot.go(bot.at(r('done')));
    if (!bot.hasKey()) yield* bot.until(() => bot.doorOpen());
  },
});

/** Wraps other rooms: a wall of teeth comes after everybody from the moment the first one enters. */
export const chase = (rooms: Room[], o: { speed?: (n: number) => number } = {}): Room => {
  const inner = nest(rooms);
  return {
    lay(b, r) {
      const startAt = b.x, y = b.y;
      inner.lay(b, r);
      b.add(Chaser, { x: startAt - 600 - b.n * 50, startAt, endAt: b.x + 20, speed: o.speed?.(b.n) ?? lerpN(b.n, 175, 140), top: y - 1400, bottom: y + 900 });
      b.flat(1);
    },
    solve: inner.solve,
  };
};
