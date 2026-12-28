import { TICK, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Arrival } from '../entities/arrival.ts';
import { Box } from '../entities/box.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { FlipBlock, Flipper } from '../entities/flip.ts';
import { Mover } from '../entities/mover.ts';
import { Ration } from '../entities/ration.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { Watcher } from '../entities/watcher.ts';
import { crowd, lerpN } from '../level/scale.ts';
import { arrival, bridge, button, gate } from './parts.ts';
import type { Room } from './room.ts';

const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/** Walk along flat ground without ever jumping (essential inside Ration / Flipper zones). */
function* walkTo(bot: Bot, x: number, tol = 5, stop?: () => boolean): Script {
  for (let t = 0; t < 600 && !stop?.(); t++) {
    const d = x - bot.b.cx;
    if (Math.abs(d) <= tol && Math.abs(bot.b.vx) < 40 && bot.p.grounded) return;
    if (!(Math.abs(d) < 14 && Math.abs(bot.b.vx) > 95 && Math.sign(bot.b.vx) === Math.sign(d))) {
      if (Math.abs(d) > 2) bot.steer(Math.sign(d));
    }
    yield;
  }
}

/** Hold a ground position without ever jumping. */
function* holdFlat(bot: Bot, x: number, until: () => boolean): Script {
  while (!until()) {
    const d = x - bot.b.cx;
    if (Math.abs(d) > 8 && !(Math.abs(d) < 16 && Math.abs(bot.b.vx) > 90 && Math.sign(bot.b.vx) === Math.sign(d))) {
      bot.steer(Math.sign(d));
    }
    yield;
  }
}

/** Line up cleanly outside the zone and wait until nobody is perched on a teammate's head. */
function* flatLineUp(bot: Bot, x: number, floor: number): Script {
  yield* bot.lineUp(x);
  yield* bot.until(() => bot.w.players.every((p) => p.grounded && p.body.bottom >= floor - 2));
  yield* bot.sync();
}

/**
 * Zero-jump conveyor throw: Thrower stands right of the flyer queue at `throwX`, faces left to grab each
 * flyer in turn, faces right at `throwX`, and tosses them across without anyone ever spending a jump.
 */
function* scoopAndThrow(
  bot: Bot,
  throwX: number,
  flyers: number[],
  cleared: (role: number) => boolean,
  abort: () => boolean,
): Script {
  for (const fRole of flyers) {
    const flyer = who(bot, fRole);
    while (!cleared(fRole) && !abort()) {
      yield* walkTo(bot, throwX, 4, () => cleared(fRole) || abort());
      if (cleared(fRole) || abort()) break;
      // Wait for flyer to walk up behind Thrower (at throwX - 31) and ensure nobody is on Thrower's head
      yield* bot.until(() =>
        (flyer.grounded && Math.abs(flyer.body.cx - (throwX - 31)) < 10 && Math.abs(flyer.body.vx) < 18 && bot.w.physics.ridersOf(bot.b).length === 0)
        || cleared(fRole)
        || abort(),
      );
      if (cleared(fRole) || abort()) break;
      // Turn left and scoop flyer onto Thrower's head
      bot.left = true; yield;
      yield* bot.until(() => bot.p.cooldown <= 0 || abort());
      while (!bot.p.holding && !cleared(fRole) && !abort()) {
        if (bot.p.facing > 0) { bot.left = true; yield; continue; }
        yield* bot.press();
        yield* bot.idle(0.06);
      }
      if (!bot.p.holding || abort()) continue;
      // Step cleanly back to throwX facing right and toss!
      yield* walkTo(bot, throwX, 4, abort);
      while (bot.p.facing < 0 && !abort()) { bot.right = true; yield; }
      yield* bot.idle(0.04);
      if (bot.p.holding && !abort()) yield* bot.press();
      // Wait for flyer to land or clear before scooping the next teammate
      yield* bot.until(() => (flyer.grounded && flyer.heldBy === null) || cleared(fRole) || abort());
      yield* bot.idle(0.12);
    }
  }
}

/**
 * Penny Pincher: 1 shared jump for two hurdles (`2.8t` bridge + `2.0t` sinking wall), each wanting
 * half the crew (`Math.max(1, Math.floor(n / 2))`) on its latched button. Throwing teammates across
 * costs 0 jumps!
 */
export const pennyPincher = (): Room => {
  const crewOf = (n: number) => Math.max(1, Math.floor(n / 2));
  return {
    lay(b, r) {
      b.uses('throw');
      const crew = crewOf(b.n);
      b.flat(2).flatPx(crowd(b.n, 0.5));
      const x = b.mark(r('line')).x, top = b.y;
      b.sign('BUDGET: 1 JUMP\nThrows are tax-free!', -0.4, 4.6);

      // Hurdle 1: 2.8t bridge + need: crew latch
      b.flatPx(crowd(b.n, 0.8)).mark(r('edge0'));
      bridge(b, 2.8, r('open0'), { stay: true }).mark(r('land0'));
      b.flat(1.2);
      button(b, r('open0'), crew, { latch: true }).flat(1.2);

      // Middle staging + Hurdle 2: 2.0t sinking wall + need: crew latch
      b.flatPx(crowd(b.n, 1.0)).mark(r('wall1'));
      b.sign('Still 1 jump left...', -1.8, 4.6);
      b.add(Mover, {
        x: b.x + 1, y: b.y - 2 * TILE, w: 1.6 * TILE - 2, h: 6 * TILE,
        dy: 2 * TILE, when: r('open1'), stay: true, look: 'floor', speed: 130,
      }).gap(1.6).mark(r('land1'));
      b.flat(1.2);
      button(b, r('open1'), crew, { latch: true }).sign('Tax refund!', 0.2, 3.6).flat(1.5);

      const y = top - 420;
      b.add(Ration, { x, y, w: b.x - x, h: top - y, jumps: 1, off: r('open1') });
      b.flatPx(crowd(b.n, 0.5));
    },
    *solve(bot, r) {
      const crew = crewOf(bot.n);
      const edge0 = bot.at(r('edge0')), open0X = bot.at(r('open0')), land0 = bot.at(r('land0'));
      const wall1 = bot.at(r('wall1')), open1X = bot.at(r('open1')), land1 = bot.at(r('land1'));
      const open0 = () => bot.on(r('open0')), open1 = () => bot.on(r('open1'));

      // Line up outside the Ration zone so lineUp hops never touch the jump budget.
      yield* flatLineUp(bot, bot.at(r('line')) - 24, bot.floorAt(r('line')));

      // --- Hurdle 1: role 0 throws roles 1..crew across the 2.8t pit (0 jumps!) ---
      const throw0X = edge0 - 26;
      const flyers0 = Array.from({ length: crew }, (_, i) => i + 1);
      const cleared0 = (fRole: number) => who(bot, fRole).grounded && who(bot, fRole).body.cx >= land0 + 8;

      if (bot.role === 0) {
        yield* scoopAndThrow(bot, throw0X, flyers0, cleared0, open0);
        yield* holdFlat(bot, throw0X - 18, open0);
      } else if (bot.role <= crew) {
        const idx = bot.role - 1;
        // Spread on open0 with role 1 rightmost so Hurdle 2 needs zero crossing!
        const padSlot = open0X + ((crew - 1) / 2 - idx) * 32;
        if (idx > 0 && !cleared0(bot.role)) {
          yield* holdFlat(bot, throw0X - 31 - idx * 34, () => cleared0(idx) || cleared0(bot.role) || open0());
        }
        while (!cleared0(bot.role) && !open0()) {
          yield* walkTo(bot, throw0X - 31, 6, () => bot.p.heldBy !== null || open0());
          yield* bot.until(() => bot.p.heldBy !== null || open0());
          if (open0()) break;
          yield* bot.until(() => bot.p.heldBy === null || open0());
          while (!bot.p.grounded && !open0()) { bot.right = true; yield; }
        }
        yield* holdFlat(bot, padSlot, open0);
      } else {
        yield* holdFlat(bot, throw0X - 31 - bot.role * 34, open0);
      }

      // Wait for Hurdle 1 bridge to fully extend, then move cleanly up to Hurdle 2!
      yield* bot.idle(0.55);

      // --- Hurdle 2: sort by current x so rightmost is Thrower 2 and next `crew` behind are Flyers 2 (0 crossing!) ---
      yield* bot.sync();
      const order2 = yield* bot.decide(() =>
        [...bot.w.players]
          .sort((a, b) => b.body.cx - a.body.cx)
          .map((p) => bot.n - 1 - p.slot),
      );
      const throw1X = wall1 - 76;
      const thrower2 = order2[0];
      const flyers1 = order2.slice(1, 1 + crew);
      const cleared1 = (fRole: number) => who(bot, fRole).grounded && who(bot, fRole).body.cx >= land1 + 8;

      if (bot.role === thrower2) {
        yield* scoopAndThrow(bot, throw1X, flyers1, cleared1, open1);
        yield* holdFlat(bot, throw1X - 18, open1);
      } else if (flyers1.includes(bot.role)) {
        const idx = flyers1.indexOf(bot.role);
        const padSlot = open1X + ((crew - 1) / 2 - idx) * 32;
        if (idx > 0) {
          yield* holdFlat(bot, throw1X - 31 - idx * 34, () => cleared1(flyers1[idx - 1]) || open1());
        }
        while (!cleared1(bot.role) && !open1()) {
          yield* walkTo(bot, throw1X - 31, 6, () => bot.p.heldBy !== null || open1());
          yield* bot.until(() => bot.p.heldBy !== null || open1());
          if (open1()) break;
          yield* bot.until(() => bot.p.heldBy === null || open1());
          while (!bot.p.grounded && !open1()) { bot.right = true; yield; }
        }
        yield* holdFlat(bot, padSlot, open1);
      } else {
        const rank = order2.indexOf(bot.role);
        yield* holdFlat(bot, throw1X - 31 - rank * 34, open1);
      }

      // Wait for the 2.0t sinking wall to sink flush before walking out
      yield* bot.idle(1.0);
      yield* walkTo(bot, open1X + 80);
    },
  };
};

/**
 * Free Bounce: 0 JUMPS ALLOWED!
 * Throw `leftNeed` teammates onto the Trampoline Crate so they sky-bounce onto the one-way `5.3t` Loft A
 * to open the Middle Gate; `rightNeed` teammates push the crate through onto the Crate Pad (`midOpen` latch)
 * and straight into the `2.8t x 1.5t` deep recessed Spike Pit so its bouncy top sits flush at `y = 0` —
 * letting everybody walk onto it for 0 jumps and boing onto the `3.5t` Exit Deck!
 */
export const freeBounce = (): Room => {
  const leftOf = (n: number) => Math.floor(n / 2);
  return {
    lay(b, r) {
      b.uses('throw');
      const leftNeed = leftOf(b.n), rightNeed = b.n - leftNeed;
      const loftUp = 5.3, loftW = 4.4, padW = Math.max(52, leftNeed * 34 + 12);
      const pitW = 2.8, pitDeep = 60; // exact Trampoline Crate height (1.5t)

      b.flat(1.5).flatPx(crowd(b.n, 0.5));
      const zoneX = b.mark(r('line')).x, floor = b.y;
      b.sign('0 JUMPS ALLOWED\nBounce for free!', -0.4, 4.8);

      // Zone 1: runway for conveyor throw + Trampoline Crate beneath one-way 5.3t Loft A
      const runwayPx = Math.max(Math.round(5.8 * TILE), crowd(b.n, 0.4));
      b.flatPx(runwayPx);
      const loftStart = b.x;
      b.sign('VIP Loft', 0.8, 7.2);
      b.block(0, loftUp, loftW, 0.45, true);
      if (b.n >= 4) {
        b.add(Bumper, { x: loftStart + 2.2 * TILE, y: floor - 8.2 * TILE, r: 18, power: 680, color: '#ff2ec4' });
      }
      const padAX = loftStart + Math.round((loftW * TILE - padW) / 2);
      b.add(Button, { x: padAX, y: floor - loftUp * TILE, w: padW, emits: r('loftA'), need: leftNeed, until: r('midOpen') });
      b.mark(r('loftA'), padAX - loftStart + padW / 2);

      // Trampoline Crate positioned cleanly beneath Loft A
      const crateX = loftStart + Math.round(1.0 * TILE);
      b.add(Box, { x: crateX, y: floor, w: 92, h: 60, need: rightNeed, bouncy: true });
      b.mark(r('crate'), crateX - loftStart);
      b.flat(loftW);

      // Middle Gate (upper solid wall backs Loft A cleanly!)
      gate(b, `${r('loftA')} | ${r('midOpen')}`, r('mid'), { returnSpeed: 420 });

      // Zone 2: Crate Pad (latched) -> recessed 2.8t x 1.5t Spike Pit -> 3.5t Exit Deck
      b.flat(1.2);
      button(b, r('midOpen'), b.n + 1, { boxes: true, latch: true, w: 96 }).flat(1.6);

      // Recessed 2.8t x 1.5t Spike Pit: crate falls flush with top at y = floor!
      b.mark(r('pit')).sign('Park crate here', -0.9, 3.6);
      b.add(Spikes, { x: b.x + 2, y: floor + pitDeep - 22, w: pitW * TILE - 4 });
      b.block(0, -pitDeep / TILE, pitW, 21);
      b.gap(pitW);

      // 3.5t Exit Deck + Arrival(done)
      b.rise(3.5).mark(r('deck')).flat(1.4);
      arrival(b, r('done')).flat(1.4);

      const zoneTop = floor - 480;
      b.add(Ration, { x: zoneX, y: zoneTop, w: b.x - zoneX, h: floor - zoneTop, jumps: 0, off: r('done') });

      // Tax-free pinball victory bounce high off the Exit Deck once Ration turns off!
      b.add(Bumper, { x: b.x + 1.2 * TILE, y: floor - 5.4 * TILE, r: 20, power: 620, when: r('done'), color: '#39ff14' });
      b.sign('BOING! Tax-free!', 0.4, 2.2);
      b.rise(-3.5).flat(2);
    },
    *solve(bot, r) {
      const leftNeed = leftOf(bot.n), rightNeed = bot.n - leftNeed;
      const crateStart = bot.at(r('crate')), loftAX = bot.at(r('loftA')), midX = bot.at(r('mid'));
      const pitX = bot.at(r('pit')), deckX = bot.at(r('deck')), doneX = bot.at(r('done'));
      const floor = bot.floorAt(r('line')), loftY = floor - 5.3 * TILE, deckY = floor - 3.5 * TILE;
      const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const midOpen = () => bot.on(r('midOpen')), done = () => bot.on(r('done'));
      const crateFlush = () => crate.y >= floor - 1 && crate.x >= pitX - 2;
      const onLoft = (p: typeof bot.p) => p.grounded && p.body.bottom <= loftY + 4 && p.body.cx < midX;
      const onDeck = (p: typeof bot.p) => p.grounded && p.body.bottom <= deckY + 4 && p.body.cx >= deckX + 4;

      // Line up left of the 0-jump Ration zone!
      yield* flatLineUp(bot, bot.at(r('line')) - 24, floor);

      // --- Zone 1: role 0 throws roles 1..leftNeed onto the Trampoline Crate -> sky-bounce to Loft A! ---
      const throwX = crateStart + 46 - 224;
      const flyers = Array.from({ length: leftNeed }, (_, i) => i + 1);

      if (bot.role === 0) {
        yield* scoopAndThrow(bot, throwX, flyers, (f) => onLoft(who(bot, f)), midOpen);
        yield* holdFlat(bot, crateStart - 22, () => bot.on(r('loftA')) || midOpen());
      } else if (bot.role <= leftNeed) {
        const idx = bot.role - 1;
        const loftSlot = loftAX + ((leftNeed - 1) / 2 - idx) * 32;
        if (idx > 0 && !onLoft(bot.p)) {
          yield* holdFlat(bot, throwX - 31 - idx * 34, () => onLoft(who(bot, idx)) || onLoft(bot.p) || midOpen());
        }
        while (!onLoft(bot.p) && !midOpen()) {
          if (bot.p.grounded && bot.b.bottom >= floor - 4) {
            yield* walkTo(bot, throwX - 31, 6, () => bot.p.heldBy !== null || midOpen());
            yield* bot.until(() => bot.p.heldBy !== null || midOpen());
            if (midOpen()) break;
            yield* bot.until(() => bot.p.heldBy === null || midOpen());
          }
          // Steer cleanly onto Loft A after hitting the Trampoline Crate (vy spikes to -940!)
          let bounced = false;
          while ((!bot.p.grounded || !onLoft(bot.p)) && !midOpen()) {
            if (bot.b.vy <= -750) bounced = true;
            if (bounced) {
              const d = loftSlot - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            }
            if (bot.p.grounded && bot.b.bottom >= floor - 4) break;
            yield;
          }
        }
        // Hold Loft A until Crate Pad latches `midOpen`!
        yield* holdFlat(bot, loftSlot, midOpen);
        // Drop off the left side of Loft A back to floor (0 jumps!)
        while (bot.b.bottom < floor - 4 && !done()) { bot.left = true; yield; }
        yield* walkTo(bot, pitX - 46 - idx * 32, 8, () => crateFlush() || done());
      } else {
        // Remaining pushers wait safely behind flyers until Loft A opens the Middle Gate
        const pIdx = bot.role - leftNeed;
        yield* holdFlat(bot, throwX - 31 - bot.role * 34, () => bot.on(r('loftA')) || midOpen());
        yield* walkTo(bot, crateStart - 22 - pIdx * 32, 10, () => crateFlush() || done());
      }

      // --- Zone 2: rightNeed floor crew pushes crate onto midOpen & into the 1.5t recessed Spike Pit! ---
      const isPusher = bot.role === 0 || bot.role > leftNeed;
      if (isPusher) {
        yield* bot.until(() => bot.on(r('loftA')) || midOpen() || crateFlush());
        yield* bot.idle(0.35);
        while (!crateFlush() && !done()) {
          bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
          yield;
        }
        // Pause a tick so crate settles completely flush at y = floor
        yield* bot.idle(0.15);
      } else {
        yield* bot.until(() => crateFlush() || done());
      }

      // --- Finale: everybody walks onto the flush Trampoline Crate (0 jumps!) and boings onto 3.5t Exit Deck! ---
      const order = bot.role === 0 ? 0 : bot.role > leftNeed ? bot.role - leftNeed : rightNeed + bot.role - 1;
      const deckSlot = doneX + ((bot.n - 1) / 2 - order) * 32;
      yield* bot.idle(order * 0.16);
      while (!onDeck(bot.p) && !done()) {
        if (bot.p.grounded && bot.b.bottom >= floor - 4) {
          bot.right = true;
        } else {
          const aim = bot.b.bottom > deckY + 4 ? deckX + 48 : deckSlot;
          if (Math.abs(aim - bot.b.cx) > 6) bot.steer(Math.sign(aim - bot.b.cx));
        }
        yield;
      }
      yield* holdFlat(bot, deckSlot, done);
      yield* bot.idle(0.2);
    },
  };
};

/**
 * Flip the Bill: zone-wide Flipper (`need: 1`) + Ration (`jumps: 2`).
 * Pink starts SOLID, Teal starts OFF! Throw `crew` teammates across Pit 1 straight onto the `2.6t`
 * one-way Pink Balcony (`0` jumps!) to latch the Steel Gate BEFORE spending Jump #1 (Teal ON -> everyone
 * crosses Pit 1, Steel Gate, and `5.2t` Pit 2 onto East Bank), then spend Jump #2 (Teal OFF -> full-height
 * Teal Exit Wall vanishes -> walk to Arrival!).
 */
export const flipTheBill = (): Room => {
  const crewOf = (n: number) => Math.max(1, Math.floor(n / 2));
  return {
    lay(b, r) {
      b.uses('throw');
      const crew = crewOf(b.n);
      const pit1 = 3.8, pit2 = 5.2, balUp = 2.6;
      const balW = Math.max(4.6, Math.ceil((crew * 36 + 76) / TILE * 2) / 2);
      const padW = Math.max(52, crew * 34 + 12);

      b.flat(1.5).flatPx(crowd(b.n, 0.5));
      const zoneX = b.mark(r('line')).x, floor = b.y;
      b.sign("2 JUMPS TOTAL\nDon't flip early!", -0.4, 5.2);

      // West Bank + Pit 1 (3.8t Teal FlipBlock bridge — starts OFF!)
      b.flatPx(crowd(b.n, 0.8)).mark(r('edge1'));
      b.add(FlipBlock, { x: b.x, y: floor, w: pit1 * TILE, h: 24, when: r('flip'), tone: 1 });
      b.gap(pit1).mark(r('court'));

      // Middle Courtyard with one-way 2.6t Pink FlipBlock Balcony (starts SOLID!) backed by Steel Gate upper wall
      const courtX = b.x;
      b.sign('Pink = Safe (for now)', 0.2, 5.0);
      b.add(FlipBlock, {
        x: courtX, y: floor - balUp * TILE, w: balW * TILE, h: 18,
        when: `!${r('flip')}`, tone: 0, oneWay: true,
      });
      const padX = courtX + Math.round((balW * TILE - padW) / 2);
      b.add(Button, { x: padX, y: floor - balUp * TILE, w: padW, emits: r('unlock'), need: crew, latch: true });
      b.mark(r('unlock'), padX - courtX + padW / 2);
      b.flat(balW);

      // Steel Gate (upper solid wall backs Pink Balcony cleanly!)
      gate(b, r('unlock'), r('gate'), { stay: true });

      // Pit 2 (5.2t Teal FlipBlock bridge — starts OFF!)
      b.flat(0.8).mark(r('edge2'));
      b.add(FlipBlock, { x: b.x, y: floor, w: pit2 * TILE, h: 24, when: r('flip'), tone: 1 });
      b.gap(pit2).mark(r('east'));

      // East Bank (room for all n players to stand safely off Pit 2 before Jump #2!)
      b.flatPx(crowd(b.n, 1.2)).mark(r('wall')).sign('Spend jump #2 ->', -2.8, 4.4);

      // Full-height 14t Teal FlipBlock Exit Wall + solid ceiling cap
      b.block(0, 30, 0.8, 30 - 14);
      b.add(FlipBlock, { x: b.x, y: floor - 14 * TILE, w: 0.8 * TILE, h: 14 * TILE, when: r('flip'), tone: 1 });
      b.flat(0.8).flat(0.8);
      arrival(b, r('done')).flat(1.2);

      // Zone-wide Flipper (need: 1) + Ration (jumps: 2, off: done)
      const zoneTop = floor - 560;
      const zoneW = b.x - zoneX;
      b.add(Flipper, { x: zoneX, y: zoneTop, w: zoneW, h: floor - zoneTop + 40, need: 1, emits: r('flip') });
      b.add(Ration, { x: zoneX, y: zoneTop, w: zoneW, h: floor - zoneTop, jumps: 2, off: r('done') });
      b.flat(1.5);
    },
    *solve(bot, r) {
      const crew = crewOf(bot.n);
      const edge1 = bot.at(r('edge1')), courtX = bot.at(r('court')), unlockX = bot.at(r('unlock'));
      const eastX = bot.at(r('east')), wallX = bot.at(r('wall')), doneX = bot.at(r('done'));
      const floor = bot.floorAt(r('line')), balY = floor - 2.6 * TILE;
      const unlocked = () => bot.on(r('unlock')), flipped = () => bot.on(r('flip')), done = () => bot.on(r('done'));
      const onBalcony = (p: typeof bot.p) => p.grounded && p.body.bottom <= balY + 4 && p.body.cx >= courtX + 4;

      // Line up left of the Flipper + Ration zone so lineUp hops don't flip or cost jumps!
      yield* flatLineUp(bot, bot.at(r('line')) - 24, floor);

      // --- Phase 1 (0 jumps spent): Throw `crew` teammates across Pit 1 straight onto 2.6t Pink Balcony! ---
      const throwX = edge1 - 18;
      const flyers = Array.from({ length: crew }, (_, i) => i + 1);

      if (bot.role === 0) {
        yield* scoopAndThrow(bot, throwX, flyers, (f) => onBalcony(who(bot, f)), unlocked);
        yield* holdFlat(bot, throwX - 10, unlocked);
      } else if (bot.role <= crew) {
        const idx = bot.role - 1;
        const balSlot = unlockX + ((crew - 1) / 2 - idx) * 32;
        if (idx > 0 && !onBalcony(bot.p)) {
          yield* holdFlat(bot, throwX - 31 - idx * 34, () => onBalcony(who(bot, idx)) || onBalcony(bot.p) || unlocked());
        }
        while (!onBalcony(bot.p) && !unlocked()) {
          yield* walkTo(bot, throwX - 31, 6, () => bot.p.heldBy !== null || unlocked());
          yield* bot.until(() => bot.p.heldBy !== null || unlocked());
          if (unlocked()) break;
          yield* bot.until(() => bot.p.heldBy === null || unlocked());
          while (!bot.p.grounded && !unlocked()) {
            const d = balSlot - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
        }
        yield* holdFlat(bot, balSlot, unlocked);
      } else {
        yield* holdFlat(bot, throwX - 31 - bot.role * 34, unlocked);
      }

      // Wait for Steel Gate to open cleanly and everyone to settle
      yield* bot.idle(0.45);
      yield* bot.settle();
      yield* bot.sync();

      // --- Phase 2 (Jump #1): role 0 hops ONCE -> Teal bridges ON, Pink Balcony drops! ---
      if (bot.role === 0) {
        yield* bot.hop();
      }
      yield* bot.until(flipped);
      yield* bot.settle();

      // Sort by current x so everyone walks into non-crossing East Bank slots cleanly!
      const eastOrder = yield* bot.decide(() =>
        [...bot.w.players]
          .sort((a, b) => b.body.cx - a.body.cx)
          .map((p) => bot.n - 1 - p.slot),
      );
      const eastRank = eastOrder.indexOf(bot.role);
      const eastSlot = wallX - 24 - eastRank * 32;
      yield* walkTo(bot, eastSlot, 6);
      yield* bot.until(() => bot.w.players.every((p) => p.grounded && p.body.x > eastX + 8));
      yield* bot.sync();

      // --- Phase 3 (Jump #2): role 0 hops ONCE -> Teal Exit Wall vanishes -> walk to Arrival! ---
      if (bot.role === 0) {
        yield* bot.hop();
      }
      yield* bot.until(() => !flipped());
      yield* bot.idle(0.1);
      yield* walkTo(bot, doneX + ((bot.n - 1) / 2 - eastRank) * 32, 8, done);
      yield* holdFlat(bot, doneX + ((bot.n - 1) / 2 - eastRank) * 32, done);
      yield* bot.idle(0.2);
    },
  };
};

/**
 * Red Light Fan: zone-wide Watcher + 0-jump Ration + Sleeping Evil Levi + Powered Wind Chasm!
 * `holdNeed` teammates hold `fanA` on the West Bank while `flyNeed` teammates tiptoe past Sleeping
 * Evil Levi and glide across the `5.2t` Wind Chasm onto the `3.4t` East Cliff inside a single green-light
 * window, latching `allOn` so the holders can glide across too!
 */
export const redLightFan = (): Room => {
  const holdOf = (n: number) => Math.floor(n / 2);
  return {
    lay(b, r) {
      const holdNeed = holdOf(b.n), flyNeed = b.n - holdNeed;
      const fanAW = Math.max(56, holdNeed * 34 + 12);
      const allOnW = Math.max(56, flyNeed * 34 + 12);
      const cliffUp = 3.4, chasmW = 5.2;

      b.flat(1.5).flatPx(crowd(b.n, 0.5));
      const zoneX = b.mark(r('line')).x, floor = b.y;
      b.sign('0 JUMPS + RED LIGHT\nHold for wind!', -0.4, 5.0);

      // West Bank: fanA button + 3.2t Sleeping Evil Levi turf
      b.flat(0.8);
      button(b, r('fanA'), holdNeed, { w: fanAW, until: r('allOn') }).flat(0.6);
      const leviX = b.x;
      b.sign('Shhh... Levi is napping', -0.2, 3.0);
      b.add(EvilLevi, { x: leviX, to: leviX + 3.2 * TILE, y: floor, sleep: true });
      b.flat(3.2).flat(0.6).mark(r('chasm'));

      // 5.2t Wind Chasm with powered Updraft (0 jumps, never wakes Sleeping Levi!) + sky-high pinball assist
      b.sign('FREE LIFT!', 1.2, 5.4);
      b.add(Bumper, { x: b.x + 2.6 * TILE, y: floor - 6.8 * TILE, r: 20, power: 660, when: `${r('fanA')} | ${r('allOn')}`, color: '#4dabf7' });
      b.add(Updraft, {
        x: b.x - 0.35 * TILE, y: floor + 2.4 * TILE, w: 5.7 * TILE, h: 6.6 * TILE,
        when: `${r('fanA')} | ${r('allOn')}`, speed: 340,
      });
      b.gap(chasmW);

      // 3.4t East Cliff: latched allOn button + Arrival(safe) + drop back down
      b.rise(cliffUp).mark(r('cliff')).sign('Safe! Breathe!', 0.4, 3.6).flat(1.0);
      b.add(Arrival, { x: b.x - 8, emits: r('safe') });
      button(b, r('allOn'), flyNeed, { w: allOnW, latch: true });
      const extraCliffPx = Math.max(48, crowd(b.n, 0.8) - allOnW);
      b.flatPx(extraCliffPx).mark(r('cliffEnd'));

      const zoneTop = floor - 560;
      const zoneW = b.x - zoneX;
      b.add(Watcher, { x: zoneX, y: zoneTop, w: zoneW, h: floor - zoneTop, shut: lerpN(b.n, 3.8, 4.6), open: 1.5, off: r('safe') });
      // Extend Ration h by +90px below floor so its HUD sits cleanly below Watcher's timer bar with zero overlap!
      b.add(Ration, { x: zoneX, y: zoneTop, w: zoneW, h: floor - zoneTop + 90, jumps: 0, off: r('safe') });

      // Drop back down after Arrival(safe) turns both Watcher & Ration off
      b.rise(-cliffUp).flat(2.5);
    },
    *solve(bot, r) {
      const holdNeed = holdOf(bot.n), flyNeed = bot.n - holdNeed;
      const fanAX = bot.at(r('fanA')), chasmX = bot.at(r('chasm')), cliffX = bot.at(r('cliff'));
      const allOnX = bot.at(r('allOn')), cliffEnd = bot.at(r('cliffEnd'));
      const floor = bot.floorAt(r('line')), cliffY = floor - 3.4 * TILE;
      const eye = bot.w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.off === r('safe'))!;
      const fanBtn = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('fanA'))!;
      const allBtn = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('allOn'))!;
      const safe = () => bot.on(r('safe')), allOn = () => bot.on(r('allOn'));
      const fanLive = () => bot.on(`${r('fanA')} | ${r('allOn')}`);
      const onCliff = (p = bot.p) => p.grounded && p.body.bottom <= cliffY + 4 && p.body.cx >= cliffX + 22;

      // Line up cleanly BEFORE entering Watcher + Ration zone!
      yield* flatLineUp(bot, bot.at(r('line')) - 24, floor);

      const isFlyer = bot.role < flyNeed;
      const legs = (function* (): Script {
        const crossChasm = function* (destX: number, aheadRole?: number): Script {
          while (!onCliff() && !safe()) {
            // Wait safely behind the Updraft until anyone ahead has landed, fan is ON, and green light has >= 2.2s!
            const waitSpot = chasmX - 38;
            while (
              !safe() &&
              (bot.b.cx < waitSpot - 12 ||
                !fanLive() ||
                eye.active ||
                eye.left < 2.2 ||
                (aheadRole !== undefined && !onCliff(who(bot, aheadRole))))
            ) {
              if (Math.abs(waitSpot - bot.b.cx) > 6 && bot.b.cx < chasmX - 28) {
                bot.steer(Math.sign(waitSpot - bot.b.cx));
              }
              yield;
            }
            if (safe()) return;
            // Ride the Wind Chasm straight onto East Cliff!
            while (!onCliff() && !safe()) {
              bot.right = true;
              yield;
            }
          }
          // Walk cleanly onto destination slot on East Cliff
          yield* walkTo(bot, destX, 6, safe);
        };

        if (isFlyer) {
          const fIdx = bot.role; // 0 = rightmost slot on allOn
          const allSlot = flyNeed === 1
            ? allOnX
            : allBtn.props.x + allBtn.width - 18 - (fIdx / (flyNeed - 1)) * (allBtn.width - 36);
          yield* walkTo(bot, chasmX - 38 - fIdx * 32, 8, () => (fIdx === 0 ? fanLive() : onCliff(who(bot, fIdx - 1))) || safe());
          yield* crossChasm(allSlot, fIdx > 0 ? fIdx - 1 : undefined);
          yield* holdFlat(bot, allSlot, () => allOn() || safe());
          // Once allOn latches, scoot right so the landing area is wide open for Holders!
          const parkX = cliffEnd - 22 - fIdx * 32;
          yield* walkTo(bot, parkX, 6, safe);
          yield* holdFlat(bot, parkX, safe);
        } else {
          const hIdx = bot.role - flyNeed; // 0 = rightmost slot on fanA
          const fanSlot = holdNeed === 1
            ? fanAX
            : fanBtn.props.x + fanBtn.width - 18 - (hIdx / (holdNeed - 1)) * (fanBtn.width - 36);
          yield* walkTo(bot, fanSlot, 6, () => allOn() || safe());
          yield* holdFlat(bot, fanSlot, () => allOn() || safe());
          // allOn is latched! Tiptoe past Sleeping Evil Levi and glide one-by-one onto East Cliff!
          const parkX = cliffEnd - 22 - (flyNeed + hIdx) * 32;
          yield* walkTo(bot, chasmX - 38 - hIdx * 32, 8, () => (hIdx === 0 ? true : onCliff(who(bot, flyNeed + hIdx - 1))) || safe());
          yield* crossChasm(parkX, hIdx > 0 ? flyNeed + hIdx - 1 : undefined);
          yield* holdFlat(bot, parkX, safe);
        }
      })();

      // Red-light freeze wrapper: freeze cleanly on flat ground before Watcher opens!
      const inside = () => bot.b.right > eye.props.x - 16;
      const inChasm = () => bot.b.cx >= chasmX - 24 && bot.b.cx <= cliffX + 18;
      for (;;) {
        const mustFreeze = inside() && !safe() && !inChasm() && bot.p.grounded && (eye.active || eye.left < 0.45);
        if (mustFreeze) {
          bot.left = bot.right = bot.jump = bot.action = false;
          yield;
          continue;
        }
        if (legs.next().done) break;
        yield;
      }
      yield* bot.idle(TICK * 6);
    },
  };
};
