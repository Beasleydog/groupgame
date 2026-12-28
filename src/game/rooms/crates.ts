import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { Cord } from '../entities/cord.ts';
import { Ice } from '../entities/ice.ts';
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
export const crateStep = (o: { fraction?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0.4, 4.2);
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
      b.flatPx(crowd(b.n)).sign('Fill the pothole!', 0.4, 4.4).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: W, h: DEEP, need: share(b.n, o.fraction ?? 0.6) }).flat(6).mark(r('edge'));
      b.block(-2, 6.6, PIT + 3, 3).add(Spikes, { x: b.x, y: b.y + DEEP - 22, w: PIT * TILE }).block(0, -DEEP / TILE, PIT, 10).gap(PIT).sign('Nailed it.', 0.6, 3.3).flat(4);
    },
    *solve(bot, r) {
      const floor = bot.floorAt(r('edge'));
      yield* heave(bot, bot.at(r('crate')), (c) => c.y >= floor);
      yield* bot.sync(); yield* bot.idle(bot.role * 0.45);
      yield* bot.go(bot.at(r('edge')) + (PIT + 2) * TILE - bot.role * 8, { through: true });
    },
  };
};

/** Three (or four at 5-7p) bells too high for anybody, and not one of them rings for long. The crate gets you up there, if it never stops. */
export const scaffold = (o: { linger?: number } = {}): Room => {
  const TALL = 60, BELL = 210, APART = 5;
  const bellList = (n: number) => (n >= 5 ? [0, 1, 2, 3] : [0, 1, 2]);
  return {
    lay(b, r) {
      const bells = bellList(b.n);
      b.flatPx(crowd(b.n)).sign("Don't stop pushing!", 0.2, 4.4).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 90, h: TALL, need: share(b.n - 1, 0.6) }).flat(5);
      for (const i of bells) {
        if (i === 1) b.sign(b.n >= 5 ? '4-bell solo!' : 'Ring them all!', -0.4, 8.2);
        b.mark(r('bell' + i)).add(Cord, { x: b.x, y: b.y - BELL, top: b.y - BELL - 170, emits: r('ring' + i), linger: o.linger ?? (b.n >= 5 ? 6.8 : 5.4) }).flat(i < bells.length - 1 ? APART : 4.5);
      }
      gate(b, bells.map((i) => r('ring' + i)).join(' & '), r('gate'), { stay: true });
      b.sign('Victory slide!', 0.2, 3.4).add(Ice, { x: b.x + 8, y: b.y, w: 2.2 * TILE }).flat(3);
    },
    *solve(bot, r) {
      const bells = bellList(bot.n), { w } = bot, crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === bot.at(r('crate')))!.crate, rider = w.players[bot.n - 1], last = bot.at(r('bell' + (bells.length - 1)));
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

/**
 * Moving Day: introduces the Trampoline Crate (Box with bouncy: true). Bounce exactly half the group onto Loft A
 * (5.5t high) to hold the Crate Gate open, while the exact remaining half pushes the Trampoline Crate through into
 * Zone 2 and bounces onto Loft B to latch both gates permanently.
 */
export const movingDay = (o: { crush?: boolean } = {}): Room => ({
  lay(b, r) {
    const leftNeed = Math.max(1, Math.floor(b.n / 2)), rightNeed = leftNeed, pushNeed = b.n - leftNeed;
    const up = 5.5, loftW = b.n >= 6 ? 4.2 : 3.5, padW = Math.max(48, leftNeed * 36 + 8);
    b.flatPx(crowd(b.n, 0)).flat(1);
    // Zone 1 + Loft A (one-way so players bounce cleanly up through the floor from the Trampoline Crate)
    const z1 = b.x;
    b.block(0.8, up, loftW, 0.45, true).sign('Upstairs!', 1.2, up + 2.3);
    const padAX = z1 + (0.8 + loftW / 2) * TILE - padW / 2;
    b.add(Button, { x: padAX, y: b.y - up * TILE, w: padW, emits: r('a'), need: leftNeed, until: r('b') });
    b.mark(r('a'), padAX - z1 + padW / 2);
    b.flat(1.5).sign('BOING!', 0.2, 3.6).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 96, h: 60, need: pushNeed, bouncy: true }).flat(6.5);
    // Crate Gate (3t tall opening)
    b.sign('Push it through!', -1.8, 4.8);
    gate(b, `${r('a')} | ${r('b')}`, r('mid'), { returnSpeed: 420, crush: o.crush });
    // Zone 2 + Loft B (one-way)
    const z2 = b.x;
    b.block(1.2, up, loftW, 0.45, true).sign(b.n >= 4 ? 'Penthouse crew!' : 'Moving in!', 1.5, up + 2.3);
    const padBX = z2 + (1.2 + loftW / 2) * TILE - padW / 2;
    b.add(Button, { x: padBX, y: b.y - up * TILE, w: padW, emits: r('b'), need: rightNeed, latch: true });
    b.mark(r('b'), padBX - z2 + padW / 2);
    b.flat(8);
    gate(b, r('b'), r('gate'), { stay: true }).sign('Lease signed!', 0.3, 3.4).flat(2);
  },
  *solve(bot, r) {
    const leftNeed = Math.max(1, Math.floor(bot.n / 2)), crateStart = bot.at(r('crate'));
    const padA = bot.at(r('a')), padB = bot.at(r('b'));
    const floor = bot.floorAt(r('crate')), loftY = floor - 5.5 * TILE;
    const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
    const done = () => bot.on(r('b'));
    const isLoftA = bot.role < leftNeed;
    const bounceTo = function* (targetX: number): Script {
      while (bot.b.bottom > loftY + 4 && !done()) {
        if (bot.p.grounded && bot.b.bottom === floor) {
          // Hop onto the trampoline crate!
          const approach = crate.cx < targetX ? crate.x - 24 : crate.right + 24;
          if (Math.abs(bot.b.cx - approach) > 16) yield* bot.go(approach, { tol: 10, max: 1.5 });
          bot.jump = true; yield;
          for (let t = 0; t < 35 && bot.b.vy > -750 && !done(); t++) {
            bot.jump = bot.b.vy < 0;
            bot.steer(Math.sign(crate.cx - bot.b.cx));
            yield;
          }
        }
        // Riding the big -940 launch up to the loft!
        while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
          if (Math.abs(bot.b.cx - targetX) > 6) bot.steer(Math.sign(targetX - bot.b.cx));
          yield;
        }
        yield;
      }
    };
    if (isLoftA) {
      const spotA = padA + (bot.role - (leftNeed - 1) / 2) * 30;
      yield* bounceTo(spotA);
      while (!done()) {
        if (bot.b.bottom > loftY + 4) yield* bounceTo(spotA);
        if (Math.abs(bot.b.cx - spotA) > 8) bot.steer(Math.sign(spotA - bot.b.cx));
        yield;
      }
      // Drop off Loft A and walk right through the permanently open gates.
      while (bot.b.bottom < floor - TILE) { bot.right = true; yield; }
      yield* bot.idle(0.25);
      return;
    }
    // Pushers: wait until Loft A opens the middle gate, push the Trampoline Crate under Loft B, then bounce onto Loft B!
    const pushIdx = bot.role - leftNeed;
    yield* bot.go(crateStart - 40 - pushIdx * 32, { tol: 8 });
    yield* bot.until(() => bot.on(r('a')) || done());
    yield* bot.idle(0.35);
    yield* heave(bot, crateStart, (c) => c.cx >= padB - 10 || done());
    if (!done()) {
      const spotB = padB + (pushIdx - (leftNeed - 1) / 2) * 30;
      if (pushIdx < leftNeed) yield* bounceTo(spotB);
      while (!done()) {
        if (pushIdx < leftNeed && bot.b.bottom <= loftY + 4 && Math.abs(bot.b.cx - spotB) > 8) bot.steer(Math.sign(spotB - bot.b.cx));
        yield;
      }
    }
    while (bot.b.bottom < floor - TILE) { bot.right = true; yield; }
    yield* bot.idle(0.3);
  },
});
