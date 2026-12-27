// People as things that get sent somewhere: popped up by a flame, blown across by a gust, flung by a plank, posted with a bomb.
import { PLAYER, TILE } from '../core/constants.ts';
import type { Power } from '../core/powers.ts';
import { Catapult } from '../entities/catapult.ts';
import { Ember } from '../entities/ember.ts';
import { Stomper } from '../entities/stomper.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { crowd } from '../level/scale.ts';
import { bridge, button, gate, loft } from './parts.ts';
import type { Room } from './room.ts';
import { THROW_GAP } from './throws.ts';

/** Bots: in the air, with a ledge to the right of us. */
export function* sail(bot: Bot): Script { yield; while (!bot.p.grounded) { bot.right = true; yield; } }

/** Bots: off the far end of somewhere high, without looking first. */
export function* stepOff(bot: Bot, x: number): Script { while (bot.b.x < x || !bot.p.grounded) { if (bot.b.x < x) bot.right = true; yield; } }

const PERCH = 92;
/** Higher than a gust can send somebody who only jumped. With two people there is nobody left to light the flame. */
const cliff = (n: number) => (n > 2 ? 244 : 164);
/**
 * A cliff that no jump, stack or throw gets to. A flame under somebody sends them straight up, and a gust from the perch
 * sends them across, if it catches them at the top. With two of you a jump has to do for the flame.
 */
export const cannon = (): Room => ({
  lay(b, r) {
    b.uses('hat');
    b.flatPx(crowd(b.n)).flat(4.2).block(-3.7, PERCH / TILE, 2.2, 0.4, true).mark(r('perch'), -1.5 * TILE - 18);
    loft(b, r, { gap: 3.2, up: cliff(b.n), wide: 4 }).flat(3);
  },
  *solve(bot, r) {
    const edge = bot.at(r('edge')), floor = bot.floorAt(r('edge')), open = () => bot.on(r('open')), { players } = bot.w, two = bot.n < 3;
    const wears = (k: Power) => players.find((p) => p.power === k), blower = wears('wind')!, popper = two ? undefined : wears('fire');
    const flyer = [...players].reverse().find((p) => p !== blower && p !== popper)!, high = () => floor - flyer.body.bottom;
    const waits = players.filter((p) => p !== blower && p !== popper && p !== flyer), perch = bot.at(r('perch'));
    const set = (p: typeof flyer, x: number, up = 0) => p.grounded && p.body.bottom === floor - up && Math.abs(p.body.cx - x) < 9 && Math.abs(p.body.vx) < 9 && p.facing > 0;
    const ready = () => set(blower, perch, PERCH) && set(flyer, edge - 20) && (!popper || set(popper, edge - 54));
    yield* bot.lineUp(edge - 185, [flyer, ...(popper ? [popper] : []), blower, ...waits].map((p) => p.slot));
    if (bot.p === popper) yield* bot.until(() => flyer.body.x > edge - 60);
    const face = function* (): Script { while (bot.p.facing < 0) { bot.right = true; yield; } };
    // Jumped up there to get past somebody. Down again, on the side we belong.
    const stray = function* (s: number): Script { for (let t = 0; t < 90 && (bot.b.bottom < floor || !bot.p.grounded); t++) { bot.steer(bot.p.grounded ? s : Math.sign((s > 0 ? edge - 38 : edge - 190) - bot.b.cx)); yield; } };
    while (!open()) {
      if (bot.p !== blower && bot.p.grounded && bot.b.bottom < floor && bot.b.bottom > floor - cliff(bot.n)) yield* stray(bot.p === popper || bot.p === flyer ? 1 : -1);
      if (bot.p === blower) {
        if (bot.b.bottom !== floor - PERCH) { yield* bot.until(() => !popper || set(popper, edge - 54) || open()); if (Math.abs(bot.b.cx - perch) > 14) yield* bot.go(perch - 9, { tol: 6, max: 3 }); yield* bot.hopTo(perch); bot.perched = true; }
        if (Math.abs(bot.b.cx - perch) > 7) yield* bot.walk(perch);
        yield* face();
        if (high() > (two ? 78 : 158)) { yield* bot.press(); yield* bot.idle(0.6); }
      } else if (bot.p === popper) {
        if (Math.abs(bot.b.cx - edge + 54) > 6) yield* bot.go(edge - 54, { tol: 4, max: 3 });
        yield* face();
        if (ready()) { yield* bot.idle(0.3); if (ready()) yield* bot.press(); yield* bot.idle(1.2); }
      } else if (bot.p === flyer) {
        if (bot.b.bottom <= floor - cliff(bot.n)) { yield* bot.go(bot.at(r('open')), { max: 4 }); yield; continue; }
        if (bot.p.grounded) { yield* bot.go(edge - 20, { tol: 4, max: 3 }); yield* face(); }
        if (two && ready()) { yield* bot.idle(0.3); bot.jump = true; yield; while (bot.b.vy < 0) { bot.jump = true; yield; } }
        if (bot.b.vx > 200) yield* sail(bot);
      } else { const x = edge - 188 - (waits.indexOf(bot.p) + 3) * 33; if (Math.abs(bot.b.cx - x) > 14) yield* bot.go(x, { max: 3 }); }
      yield;
    }
    bot.perched = false;
    if (bot.p === flyer) yield* stepOff(bot, bot.at(r('loft')) + 4 * TILE + 20);
    yield* bot.idle(0.7 + bot.role * 0.1);
  },
});

/** The plank only moves for something much heavier than you. There is something much heavier than you, and it falls for anybody who comes near. */
export const stompLaunch = (o: { up?: number } = {}): Room => {
  const up = (o.up ?? 7) * TILE;
  return {
    lay(b, r) {
      const pad = b.n * 32 + 12, w = 4.4 * TILE + pad;
      b.flatPx(crowd(b.n)).flat(1.5).mark(r('trap')).add(Stomper, { x: b.x, y: b.y, emits: r('hit'), rest: 0.8 });
      b.add(Catapult, { x: b.x, y: b.y, w, pad, lift: up + 60, when: r('hit') }).mark(r('pad'), w - pad / 2).flatPx(w);
      loft(b, r, { gap: 0, up, wide: 4 }).flat(3);
    },
    *solve(bot, r) {
      const trap = bot.at(r('trap')), top = bot.floorAt(r('trap')) - up, open = () => bot.on(r('open')), it = bot.w.entities.find((e): e is Stomper => e instanceof Stomper && e.props.x === trap)!;
      const { players } = bot.w, bait = bot.slot === 0, x = bot.at(r('pad')) + (bot.slot - bot.n / 2) * 32;
      if (bait) {
        yield* bot.go(trap - 70);
        yield* bot.until(() => players.every((p, i) => !i || (p.grounded && p.body.x > trap + 4.4 * TILE - 4)));
        while (!open()) {
          if (bot.b.x > trap - 20) { yield* bot.go(trap - 70); yield; continue; }
          if (it.mode === 'up') { if (bot.b.right < trap - 24) bot.right = true; } else if (bot.b.right > trap - 40) bot.left = true;
          yield;
        }
      } else while (!open()) {
        if (bot.b.bottom <= top && bot.p.grounded) yield* bot.go(bot.at(r('open')), { max: 2 });
        else if (!bot.p.grounded && bot.b.vy < -500) yield* sail(bot);
        else if (Math.abs(bot.b.cx - x) > 10) yield* bot.go(x, { max: 5 });
        yield;
      }
      if (bot.b.bottom <= top) yield* stepOff(bot, bot.at(r('loft')) + 4 * TILE + 20 + bot.slot * 12);
      yield* bot.idle(0.4 + bot.role * 0.1);
    },
  };
};

/** A bomb and a pit. Nobody can throw a bomb. Anybody can throw whoever is holding it. */
export const bombMail = (o: { fuse?: number } = {}): Room => ({
  lay(b, r) {
    b.uses('throw');
    b.flatPx(crowd(b.n)).flat(3.5);
    const x = b.x - 1.9 * TILE, y = b.y - 26;
    b.mark(r('edge')); bridge(b, THROW_GAP, r('over'), { stay: true }).flat(0.6);
    button(b, r('over'), 1, { latch: true }).flat(8).mark(r('goal'));
    b.add(Ember, { x, y, fuse: o.fuse ?? 3.4, goalX: b.x, goalY: b.y, emits: r('boom') }).mark(r('bomb'), x - b.x).flat(1.5);
    gate(b, r('boom'), r('gate'), { stay: true, speed: 900 }).flat(3);
  },
  *solve(bot, r) {
    const edge = bot.at(r('edge')), bomb = bot.w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === r('boom'))!, done = () => bomb.state.done;
    const at = bot.at(r('bomb')), flyer = bot.w.players[bot.n - 1], carrier = bot.w.players[bot.n - 2];
    yield* bot.lineUp(at - 46);
    if (bot.p === carrier) {
      yield* bot.until(() => flyer.grounded); while (bot.p.facing < 0) { bot.right = true; yield; }
      while (!bot.p.holding) { yield* bot.press(); if (!bot.p.holding && flyer.body.x - bot.b.right > 8) { bot.right = true; yield; } }
      while (bot.b.cx < edge - 8) { bot.right = true; yield; }
      // The moment it jumps across to them, and not after it has had time to jump back.
      yield* bot.until(() => bomb.by === flyer.slot); yield* bot.press();
    } else if (bot.p === flyer) {
      yield* bot.until(() => bot.p.heldBy !== null); yield* bot.until(() => bot.p.heldBy === null);
      yield* sail(bot);
      while (!done()) { if (bot.b.cx < bot.at(r('goal'))) bot.right = true; yield; }
    } else yield* bot.hold(at - 60 - bot.role * 34, () => bot.on(r('over')) && flyer.body.x > edge + THROW_GAP * TILE);
    yield* bot.until(() => bot.on(r('over'))); yield* bot.idle(0.6);
    if (bot.p !== flyer) yield* bot.go(bot.at(r('goal')) - 60 - bot.role * PLAYER.w, { max: 6 });
    yield* bot.until(done);
    yield* bot.idle(0.3);
  },
});
