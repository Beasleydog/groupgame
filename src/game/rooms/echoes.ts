import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Button } from '../entities/button.ts';
import { Echo } from '../entities/echo.ts';
import { Mover } from '../entities/mover.ts';
import { crowd, lerpN } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import type { Ref, Room } from './room.ts';

const tape = (bot: Bot, r: Ref) => bot.w.entities.find((e): e is Echo => e instanceof Echo && e.props.rec === r('rec'))!;

/** Everybody onto the record plate at once, then off it. */
function* film(bot: Bot, r: Ref): Script {
  yield* bot.lineUp(bot.at(r('rec')) - 30 - bot.n * 18);
  yield* bot.hold(bot.spread(r('rec')), () => tape(bot, r).mode === 'rec');
}

/**
 * The gate wants everybody on a plate, and the plate is nowhere near the gate. So film yourselves
 * standing on it, and walk through while your echoes hold it down.
 */
export const standIn = (o: { sign?: string; tiles?: number } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 7);
    b.flat(3).flatPx(crowd(b.n));
    const x = b.x - 40, y = b.y;
    button(b, r('rec'), b.n, { live: true, stop: true }).flat(3.5);
    button(b, r('hold'), b.n).flat(o.tiles ?? 4).block(0, 30, 0.8, 27);
    b.add(Mover, { x: b.x, y: b.y - 120, w: 32, h: 120, dy: -114, when: `${r('hold')} | ${r('release')}`, look: 'gate', speed: 380, returnSpeed: 160 }).mark(r('gate'), 16);
    b.add(Echo, { x, y: y - 330, w: b.x - x - 10, h: 340, seconds: lerpN(b.n, 7, 9), rec: r('rec') });
    // One successful crossing rescues the stragglers even if the recording ends.
    b.flat(1);
    button(b, r('release'), 1, { latch: true }).flatPx(72 + crowd(b.n, 0));
  },
  *solve(bot, r) {
    const t = tape(bot, r), gate = bot.at(r('gate')), far = gate + 60 + bot.slot * 33;
    const free = () => bot.on(r('release'));
    while (bot.b.x < gate + 20) {
      // Again from the top if the film ran out before anybody was through.
      if (!free()) {
        yield* film(bot, r);
        yield* bot.hold(bot.spread(r('hold')), () => t.mode === 'play' || free());
        yield* bot.go(gate - 40 - bot.role * 33, { max: 4 });
      }
      // It plays round and round. Once round without the gate opening means nobody was filmed on the plate.
      let seen = bot.w.time;
      const dud = () => !free() && (t.mode !== 'play' || bot.w.time - seen > 13);
      while (bot.b.x < gate + 20 && !dud()) {
        if (bot.on(r('hold'))) seen = bot.w.time;
        yield* bot.until(() => free() || dud() || (bot.on(r('hold')) && t.left > 1.3));
        yield* bot.go(far, { max: 1.5 });
      }
      yield;
    }
    yield* bot.go(far);
  },
});

/** A wall too high to jump. Film somebody standing at the foot of it, then use their echo as a step. */
export const ownShoulders = (o: { sign?: string } = {}): Room => {
  const UP = 3.2;
  return {
    lay(b, r) {
      b.uses('stack');
      if (o.sign) b.sign(o.sign, 0, 7);
      b.flat(3).flatPx(crowd(b.n));
      const x = b.x - 40, y = b.y;
      button(b, r('rec'), b.n, { live: true }).flat(3).flatPx(crowd(b.n)).mark(r('wall'));
      b.add(Echo, { x, y: y - 330, w: b.x - x, h: 340, seconds: lerpN(b.n, 6.5, 8), rec: r('rec') });
      b.rise(UP).flat(2).flatPx(crowd(b.n, 0));
    },
    *solve(bot, r) {
      const t = tape(bot, r), wall = bot.at(r('wall')), y0 = bot.floorAt(r('rec')), up = () => bot.b.bottom <= y0 - UP * TILE;
      yield* film(bot, r);
      // The whole group leans on the wall: more echoes, more steps.
      yield* bot.hold(wall - 18 - bot.role * 31, () => t.mode === 'play');
      yield* bot.idle(bot.role * 0.05);
      while (!up()) {
        yield* bot.go(wall - 96 - bot.role * 33, { max: 2.5 });
        yield* bot.until(() => t.left > 1 && t.left < 3.6 - bot.role * 0.25);
        const step = t.figures.filter((f) => f.active).sort((a, b) => b.x - a.x)[0];
        if (!step) { yield; continue; }
        yield* bot.go(step.x - 40, { max: 1 }); yield* bot.hopTo(step.cx);
        if (bot.b.bottom <= y0 - PLAYER.h + 2) yield* bot.hopTo(wall + 50 + bot.slot * 18);
        yield;
      }
      yield* bot.go(wall + 60 + bot.slot * 28);
    },
  };
};

/**
 * A scale that wants exactly twice as many people as there are. Film the whole group standing on
 * one half of it, then all go and stand on the other half next to yourselves.
 */
export const overbooked = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 7);
    b.flat(3).flatPx(crowd(b.n));
    const x = b.x - 40, y = b.y;
    button(b, r('rec'), b.n, { live: true }).flat(3);
    const w = b.n * 2 * 38 + 30, at = b.x;
    b.add(Button, { x: at, y, w, need: b.n * 2, exact: true, emits: r('full') }).mark(r('old'), w * 0.73).mark(r('new'), w * 0.26).flatPx(w).flat(2.5);
    b.add(Echo, { x, y: y - 330, w: b.x - x - 10, h: 340, seconds: lerpN(b.n, 7, 9), rec: r('rec') });
    gate(b, r('full'), r('gate'), { stay: true }).flat(1.5);
  },
  *solve(bot, r) {
    const t = tape(bot, r);
    yield* film(bot, r);
    // The far half first, so nobody has to push past the recording.
    yield* bot.hold(bot.spread(r('old')), () => t.mode === 'play' || bot.on(r('full')));
    yield* bot.hold(bot.spread(r('new')), () => bot.on(r('full')));
    yield* bot.idle(0.4);
  },
});
