import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Cord } from '../entities/cord.ts';
import { Laser } from '../entities/laser.ts';
import { Spikes } from '../entities/spikes.ts';
import { crowd, share } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import { Mover } from '../entities/mover.ts';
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

/**
 * A wall too high to get over from a crate, and too high from a friend. From a friend on a crate it is not, and a good
 * throw from up there does it as well. Whoever gets over lets the wall down.
 */
export const crateWall = (o: { fraction?: number } = {}): Room => ({
  lay(b, r) {
    b.uses('stack').uses('throw');
    b.flatPx(crowd(b.n)).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 84, h: 76, need: share(b.n, o.fraction ?? 0.6) }).flat(8);
    b.mark(r('wall')).add(Mover, { x: b.x, y: b.y - 200, w: 60, h: 200, dy: 200, when: r('over'), stay: true, look: 'wall', speed: 170 }).flat(1.5).flat(2);
    button(b, r('over'), 1, { latch: true }).flat(3);
  },
  *solve(bot, r) {
    const wall = bot.at(r('wall')), over = () => bot.on(r('over')), { w } = bot, crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === bot.at(r('crate')))!.crate;
    yield* heave(bot, bot.at(r('crate')), (c) => wall - c.right <= 5);
    yield* bot.sync();
    const step = w.players[bot.n - 1], up = () => step.grounded && step.body.bottom === crate.y && Math.abs(step.body.cx - crate.right + 18) < 8;
    if (bot.role === 0) while (!over()) { if (bot.b.bottom > crate.y) yield* bot.go(crate.x - 50, { max: 2 }); yield* bot.go(crate.right - 18, { tol: 4, max: 3 }); yield* bot.hold(crate.right - 18, () => over() || !up()); yield; }
    else if (bot.role === 1) while (!over()) {
      yield* bot.go(crate.x - 60, { max: 3 }); yield* bot.until(() => up() || over());
      if (over()) break;
      yield* bot.hopTo(crate.x + 14); yield* bot.mount(step.slot);
      if (bot.b.bottom <= crate.y - PLAYER.h) yield* bot.leap(() => bot.p.grounded && bot.b.vy >= 0);
      if (bot.b.cx > wall) yield* bot.go(bot.at(r('over')), { max: 5 });
      yield;
    } else yield* bot.hold(crate.x - 70 - bot.role * 34, over);
    yield* bot.idle(1.3 + bot.role * 0.12);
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

/** Spikes too wide to jump, a ceiling too low to throw anybody under, and a crate with nowhere to go. Except in. */
export const stopgap = (o: { fraction?: number } = {}): Room => {
  const PIT = 6, DEEP = 60, W = 100;
  return {
    lay(b, r) {
      b.flatPx(crowd(b.n)).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: W, h: DEEP, need: share(b.n, o.fraction ?? 0.6) }).flat(6).mark(r('edge'));
      b.block(-2, 6.6, PIT + 3, 3).add(Spikes, { x: b.x, y: b.y + DEEP - 22, w: PIT * TILE }).block(0, -DEEP / TILE, PIT, 10).gap(PIT).flat(4);
    },
    *solve(bot, r) {
      const floor = bot.floorAt(r('edge'));
      yield* heave(bot, bot.at(r('crate')), (c) => c.y >= floor);
      yield* bot.sync(); yield* bot.idle(bot.role * 0.45);
      yield* bot.go(bot.at(r('edge')) + (PIT + 2) * TILE - bot.role * 8, { through: true });
    },
  };
};

/** Three bells too high for anybody, and not one of them rings for long. The crate gets you up there, if it never stops. */
export const scaffold = (o: { linger?: number } = {}): Room => {
  const TALL = 60, BELL = 210, APART = 5, bells = [0, 1, 2];
  return {
    lay(b, r) {
      b.flatPx(crowd(b.n)).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 90, h: TALL, need: share(b.n - 1, 0.6) }).flat(5);
      for (const i of bells) b.mark(r('bell' + i)).add(Cord, { x: b.x, y: b.y - BELL, top: b.y - BELL - 170, emits: r('ring' + i), linger: o.linger ?? 5.4 }).flat(i < 2 ? APART : 4.5);
      gate(b, bells.map((i) => r('ring' + i)).join(' & '), r('gate'), { stay: true }).flat(3);
    },
    *solve(bot, r) {
      const { w } = bot, crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === bot.at(r('crate')))!.crate, rider = w.players[bot.n - 1], last = bot.at(r('bell2'));
      const slab = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === bot.at(r('gate')) - 16)!, open = () => slab.state.gone, up = () => rider.grounded && rider.body.bottom === crate.y;
      yield* bot.lineUp(crate.x - 24);
      if (bot.role) {
        yield* bot.until(up); yield* bot.idle(0.3);
        while (!open() && crate.cx < last + 26) { bot.steer(bot.b.right < crate.x + 4 ? 1 : -1); yield; }
        yield* bot.until(open);
      } else {
        yield* bot.hopTo(crate.cx);
        while (!open()) {
          const d = crate.cx + 6 - bot.b.cx, next = bells.map((i) => bot.at(r('bell' + i))).find((_, i) => !bot.on(r('ring' + i)));
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          // It keeps going while we are up there, so we aim for where it will be.
          bot.jump = bot.p.grounded ? next !== undefined && next - bot.b.cx < 36 && next - bot.b.cx > -20 : bot.b.vy < 0;
          yield;
        }
      }
      yield* bot.idle(0.3 + bot.role * 0.12);
    },
  };
};
