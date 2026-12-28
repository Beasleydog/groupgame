import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { Conveyor } from '../entities/conveyor.ts';
import { Ember } from '../entities/ember.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { FlipBlock, Flipper } from '../entities/flip.ts';
import { Gale } from '../entities/gale.ts';
import { Ice } from '../entities/ice.ts';
import { Laser } from '../entities/laser.ts';
import { Mover } from '../entities/mover.ts';
import { Ration } from '../entities/ration.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/** Place a hydraulic SinkPad over a spike pit of `depth` px. */
function placeSinkPad(
  b: Parameters<Room['lay']>[0],
  wPx: number,
  emits: string,
  o: { need?: number; depth?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const x = b.x, y = b.y, depth = o.depth ?? 80;
  b.add(SinkPad, { x, y, w: wPx, emits, depth, ...o });
  b.add(Spikes, { x: x + 2, y: y + depth, w: wPx - 4, off: o.until });
  b.block(0, -(depth + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/** Walk along flat ground without ever jumping (for Ration, Flipper, and low-Laser lanes). */
function* walkFlat(bot: Bot, x: number, tol = 5, stop?: () => boolean): Script {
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

/** Line up cleanly outside a zone and wait until nobody is perched on a teammate's head. */
function* flatLineUp(bot: Bot, x: number, floor: number): Script {
  yield* bot.lineUp(x);
  yield* bot.until(() => bot.w.players.every((p) => p.grounded && p.body.bottom >= floor - 2));
  yield* bot.sync();
}

/**
 * Zero-jump conveyor throw: Thrower stands at `throwX`, faces left to scoop each flyer from `throwX - 31`,
 * turns right at `throwX`, and tosses them cleanly across without spending a jump.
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
      yield* walkFlat(bot, throwX, 4, () => cleared(fRole) || abort());
      if (cleared(fRole) || abort()) break;
      yield* bot.until(() =>
        (flyer.grounded && Math.abs(flyer.body.cx - (throwX - 31)) < 10 && Math.abs(flyer.body.vx) < 18 && bot.w.physics.ridersOf(bot.b).length === 0)
        || cleared(fRole)
        || abort(),
      );
      if (cleared(fRole) || abort()) break;
      bot.left = true;
      yield;
      yield* bot.until(() => bot.p.cooldown <= 0 || abort());
      while (!bot.p.holding && !cleared(fRole) && !abort()) {
        if (bot.p.facing > 0) { bot.left = true; yield; continue; }
        yield* bot.press();
        yield* bot.idle(0.06);
      }
      if (!bot.p.holding || abort()) continue;
      yield* walkFlat(bot, throwX, 4, abort);
      while (bot.p.facing < 0 && !abort()) { bot.right = true; yield; }
      yield* bot.idle(0.04);
      if (bot.p.holding && !abort()) yield* bot.press();
      yield* bot.until(() => (flyer.grounded && flyer.heldBy === null) || cleared(fRole) || abort());
      yield* bot.idle(0.12);
    }
  }
}

/** Hold a SinkPad safely, hopping out cleanly to reset if it sinks past 48%. */
function* pumpSinkPad(bot: Bot, pad: SinkPad, spot: number, safeX: number, until: () => boolean, floorY?: number): Script {
  let resting = false;
  while (!until()) {
    if (pad.sunk > 0.48) resting = true;
    else if (pad.sunk < 0.14) resting = false;
    const target = resting ? safeX : spot;
    const d = target - bot.b.cx;
    const onPad = bot.b.cx >= pad.props.x - 8 && bot.b.cx <= pad.props.x + pad.width + 8;
    const stuckInOtherWell = floorY !== undefined && bot.p.grounded && bot.b.bottom > floorY + 6 && !onPad;
    if ((stuckInOtherWell || (resting && onPad && pad.sunk > 0.16)) && bot.p.grounded) {
      bot.jump = true;
    } else if (!bot.p.grounded && bot.b.vy < 0) {
      bot.jump = true;
    }
    if (Math.abs(d) > 6 && !(Math.abs(d) < 14 && Math.abs(bot.b.vx) > 95 && Math.sign(bot.b.vx) === Math.sign(d))) {
      bot.steer(Math.sign(d));
    }
    yield;
  }
}

/** Sprint right at full speed and leap cleanly across a Gale-powered pit. */
function* leapWindPit(bot: Bot, pitX: number, landX: number, floor: number): Script {
  while (!bot.p.grounded || bot.b.cx < landX) {
    bot.right = true;
    const nearEdge = bot.p.grounded && bot.b.right >= pitX - 1 && bot.b.x < pitX + 12 && bot.b.bottom <= floor + 6;
    if (nearEdge) bot.jump = true;
    else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
    yield;
  }
}

/**
 * Express Lane:
 * Under a chasing wall of teeth, SinkPad 1 flips wrong-way Conveyor 1 (-275 -> +275) and lifts
 * Toothed Crusher C1 under a 2.8t roof so runners hit latched `mid`; then SinkPad 2 powers a
 * Tailwind Gale (push 270) across a 7.0t spike pit under a low ceiling lip to latch `done` and
 * permanently open the Exit Gate!
 */
export const expressLane = (): Room => ({
  lay(b, r) {
    const need = b.n >= 4 ? 2 : 1;
    const runners = b.n - need;
    const padW = Math.max(60, need * 34 + 14);
    const floor = b.y;

    // Stage 1: SinkPad 1 -> runner queue strip -> wrong-way Conveyor 1 (-275) + Toothed Crusher C1 under 2.8t roof -> Latch `mid`
    b.flat(1.5).mark(r('s1'), padW / 2);
    b.sign('TOLL!', padW / 2 / TILE, 2.8);
    placeSinkPad(b, padW, r('p1'), { need, depth: 80, linger: 0.8, sinkSpeed: 26, perRider: 6, riseSpeed: 150, until: r('mid') });
    const stage1Queue = Math.max(1.2, runners * 0.72);
    b.flat(stage1Queue);

    const beltX = b.x;
    b.mark(r('belt'));
    b.sign('WRONG WAY!', 2.4, 3.6);
    b.add(Conveyor, { x: beltX, y: floor, w: 5.5 * TILE, speed: -275, flip: `${r('p1')} | ${r('mid')}` });
    b.block(0, -0.6, 5.5, 22);
    b.block(0, 30, 5.5, 30 - 2.8);
    b.add(Mover, {
      x: beltX + 2.2 * TILE, y: floor - 2.8 * TILE, w: 36, h: 2.8 * TILE,
      dy: -2.65 * TILE, when: `${r('p1')} | ${r('mid')}`, crush: true, look: 'gate', speed: 460, returnSpeed: 320,
    });
    b.mark(r('c1'), 2.2 * TILE);
    b.gap(5.5);

    b.flat(1.0);
    button(b, r('mid'), 1, { latch: true, w: 52 });
    b.flat(1.0);

    // Stage 2: SinkPad 2 -> calm staging + runway -> Tailwind Gale (dir 1, push 270) across 7.0t pit under low ceiling lip -> Latch `done` -> stay:true Exit Gate
    b.mark(r('s2'), padW / 2);
    b.sign('TURBO LANE ->', padW / 2 / TILE + 0.8, 2.8);
    placeSinkPad(b, padW, r('p2'), { need, depth: 80, linger: 1.0, sinkSpeed: 26, perRider: 6, riseSpeed: 150, until: r('done') });
    const stage2Runway = Math.max(3.2, runners * 0.8 + 1.4);
    b.flat(stage2Runway);

    const pitX = b.x;
    b.mark(r('pit'));
    // Low ceiling lip (3.7t clearance: normal jump arcs cleanly beneath, high throws bonk well short of 7.0t!)
    b.block(-0.4, 30, 7.6, 30 - 3.7);
    // Tailwind Gale starts cleanly AFTER calm runner staging strip (never overlaps Conveyor 1!)
    b.add(Gale, {
      x: pitX - 1.2 * TILE, y: floor - 3.7 * TILE, w: 8.7 * TILE, h: 3.9 * TILE,
      dir: 1, need: 1, push: 270, when: `${r('p2')} | ${r('done')}`, tint: '#a5e8ff',
    });
    b.add(Spikes, { x: pitX + 4, y: floor + 2.0 * TILE, w: 7.0 * TILE - 8 });
    b.block(0, -2.5, 7.0, 20);
    b.gap(7.0).mark(r('land'));

    b.flat(1.2);
    button(b, r('done'), 1, { latch: true, w: 52 });
    b.flat(1.0);
    gate(b, r('done'), r('gate'), { stay: true });
    b.sign('GREEN LIGHT!', 0.8, 2.5);
    b.flat(2.2);
  },
  *solve(bot, r) {
    const need = bot.n >= 4 ? 2 : 1;
    const s1 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))!;
    const s2 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p2'))!;
    const c1 = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - bot.at(r('c1'))) < 2)!;
    const beltX = bot.at(r('belt')), midX = bot.at(r('mid')), pitX = bot.at(r('pit'));
    const landX = bot.at(r('land')), doneX = bot.at(r('done')), gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('belt'));
    const isHolder = bot.role >= bot.n - need;
    const hIdx = bot.role - (bot.n - need);
    const padSpot = (pad: SinkPad) => pad.props.x + 16 + (need === 1 ? (pad.width - 32) / 2 : ((need - 1 - hIdx) / (need - 1)) * (pad.width - 32));
    const mid = () => bot.on(r('mid'));
    const done = () => bot.on(r('done'));
    const holders = Array.from({ length: need }, (_, i) => who(bot, bot.n - need + i));
    const holdersAtS2 = () => holders.every((p) => p.body.cx >= s2.props.x - 18);

    // --- Stage 1: Conveyor 1 + C1 -> Mid ---
    if (isHolder) {
      yield* pumpSinkPad(bot, s1, padSpot(s1), s1.props.x - 22 - hIdx * 28, mid);
      yield* bot.go(s2.props.x - 16 - hIdx * 26, { tol: 16, max: 3 });
    } else {
      const waitX = Math.max(s1.pad.right + 18, beltX - 24 - bot.role * 26);
      yield* bot.go(waitX, { tol: 12, max: 3 });
      yield* bot.until(() => (bot.on(`${r('p1')} | ${r('mid')}`) && c1.slab.bottom <= floor - 44) || mid());
      while (!mid() && bot.b.cx < midX + 6) {
        if (bot.on(`${r('p1')} | ${r('mid')}`) && c1.slab.bottom <= floor - 44) bot.right = true;
        else if (bot.b.cx > beltX - 12 && bot.b.cx < c1.slab.x) bot.left = true;
        yield;
      }
      yield* bot.hold(midX + (bot.role === 0 ? 0 : 18 + bot.role * 24), mid);
      const launchWait = Math.max(s2.pad.right + 20, pitX - 2.1 * TILE - bot.role * 26);
      yield* bot.go(launchWait, { tol: 14, through: true, max: 3 });
    }

    // --- Stage 2: SinkPad 2 -> Tailwind Gale across 7.0t Pit -> Done -> Exit Gate ---
    if (isHolder) {
      yield* pumpSinkPad(bot, s2, padSpot(s2), s2.props.x - 22 - hIdx * 28, done);
      yield* bot.idle(hIdx * 0.16);
      yield* leapWindPit(bot, pitX, landX + 20, floor);
      yield* bot.go(gateX + 56, { through: true });
    } else {
      const launchWait = Math.max(s2.pad.right + 20, pitX - 2.1 * TILE - bot.role * 26);
      // Role 0 launches immediately once Holders are actually holding SinkPad 2 (never self-triggered linger!), latching `done`!
      if (bot.role === 0) {
        yield* holdFlat(bot, launchWait, () => (holdersAtS2() && bot.on(`${r('p2')} | ${r('done')}`) && s2.sunk < 0.42) || done());
        yield* leapWindPit(bot, pitX, landX + 20, floor);
        yield* bot.hold(doneX, done);
      } else {
        yield* holdFlat(bot, launchWait, done);
        yield* bot.idle(bot.role * 0.16);
        yield* leapWindPit(bot, pitX, landX + 20, floor);
      }
      yield* bot.go(gateX + 56 + bot.role * 16, { through: true });
    }
  },
});

/**
 * Carpool Lane:
 * Ration({ jumps: 1, off: done })! Throw teammates (0 jumps!) across a 5.8t spike pit onto Median
 * Vent 1 (`need: n >= 4 ? 2 : 1`), powering Updraft 1 + elevated Sky Gale 1 (y: -7.0t..-1.5t, push 400)
 * so everyone left behind glides across with 0 jumps; repeat over a 5.8t sunken RC-Car Evil Levi trench
 * onto latched `done` to power Updraft 2 + Sky Gale 2!
 */
export const carpoolLane = (): Room => ({
  lay(b, r) {
    b.uses('throw');
    const need = b.n >= 4 ? 2 : 1;
    const padW = Math.max(56, need * 34 + 12);
    const floor = b.y;

    // Staging outside Ration so entry lineUp never touches the jump budget
    b.flat(1.5).flatPx(crowd(b.n, 0.4));
    const zoneX = b.mark(r('line')).x;
    b.sign('CARPOOL ONLY!', -0.4, 3.2);

    // West Bank + Updraft 1 + Sky Gale 1 (y: floor - 7.0t..floor - 1.5t, starts right of calm lift half!) + 5.8t Spike Pit
    const westPx = Math.max(Math.round(5.4 * TILE), crowd(b.n, 0.5));
    b.flatPx(westPx);
    const pit1X = b.mark(r('pit1')).x;
    b.sign('TOSS PASSENGER', -1.2, 2.7);
    b.add(Updraft, { x: pit1X - 2.8 * TILE, y: floor, w: 2.8 * TILE, h: 7.0 * TILE, when: `${r('v1')} | ${r('done')}` });
    b.add(Gale, {
      x: pit1X - 1.2 * TILE, y: floor - 7.0 * TILE, w: 7.8 * TILE, h: 5.5 * TILE,
      dir: 1, need: 1, push: 400, when: `${r('v1')} | ${r('done')}`, tint: '#a5e8ff',
    });
    b.add(Spikes, { x: pit1X + 4, y: floor + 1.5 * TILE, w: 5.8 * TILE - 8 });
    b.block(0, -2.0, 5.8, 20);
    b.gap(5.8).mark(r('land1'));

    // Median Bank: Landing + Vent 1 + staging + Updraft 2 + Sky Gale 2
    b.flat(1.2);
    b.sign('HOV EXPRESS', 0.4, 2.7);
    button(b, r('v1'), need, { linger: 0.75, until: r('done'), w: padW });
    const medianRunPx = Math.max(Math.round(4.4 * TILE), crowd(b.n, 0.5));
    b.flatPx(medianRunPx);

    // 5.8t Sunken RC-Car Evil Levi Trench (1.8t deep so falling in traps you with RC-Car Levi)
    const pit2X = b.mark(r('pit2')).x;
    b.sign('ROAD RAGE BELOW!', 2.4, 2.6);
    b.add(Updraft, { x: pit2X - 2.8 * TILE, y: floor, w: 2.8 * TILE, h: 7.0 * TILE, when: r('done') });
    b.add(Gale, {
      x: pit2X - 1.2 * TILE, y: floor - 7.0 * TILE, w: 7.8 * TILE, h: 5.5 * TILE,
      dir: 1, need: 1, push: 400, when: r('done'), tint: '#a5e8ff',
    });
    b.add(EvilLevi, { x: pit2X + 4, to: pit2X + 5.8 * TILE - 4, y: floor + 1.8 * TILE, rc: true, speed: 120, lunge: false });
    b.block(0, -1.8, 5.8, 20);
    b.gap(5.8).mark(r('land2'));

    // East Bank: Landing + latched `done`
    b.flat(1.2);
    button(b, r('done'), need, { latch: true, w: padW });
    b.sign('SMOOTH COMMUTE', 0.6, 2.6);
    b.flat(2.2);

    b.add(Ration, { x: zoneX, y: floor - 460, w: b.x - zoneX, h: 540, jumps: 1, off: r('done') });
    b.flat(1.2);
  },
  *solve(bot, r) {
    const need = bot.n >= 4 ? 2 : 1;
    const lineX = bot.at(r('line')), floor = bot.floorAt(r('line'));
    const pit1X = bot.at(r('pit1')), land1 = bot.at(r('land1')), v1X = bot.at(r('v1'));
    const pit2X = bot.at(r('pit2')), land2 = bot.at(r('land2')), doneX = bot.at(r('done'));
    const v1 = () => bot.on(r('v1')), done = () => bot.on(r('done'));
    const allOnMedian = () => bot.w.players.every((p) => p.grounded && p.body.cx >= land1 + 4);
    const allOnEast = () => bot.w.players.every((p) => p.grounded && p.body.cx >= land2 + 4);

    /** Float up in the calm left half of the updraft with 0 jumps, then sail across the pit in the Sky Gale. */
    const glidePit = function* (pitX: number, landX: number, targetX: number): Script {
      const ventCx = pitX - 2.0 * TILE;
      let launched = false;
      while (!(bot.p.grounded && bot.b.cx >= landX + 6 && bot.b.bottom >= floor - 2)) {
        if (!launched && bot.b.cx < pitX + 8) {
          if (bot.b.bottom <= floor - 5.2 * TILE) {
            launched = true;
            bot.right = true;
          } else {
            const d = ventCx - bot.b.cx;
            if (Math.abs(d) > 8 && !(Math.abs(d) < 26 && Math.abs(bot.b.vx) > 85 && Math.sign(bot.b.vx) === Math.sign(d))) {
              bot.steer(Math.sign(d));
            }
          }
        } else {
          launched = true;
          bot.right = true;
        }
        yield;
      }
      yield* walkFlat(bot, targetX, 8);
    };

    yield* flatLineUp(bot, lineX - 24, floor);

    // --- Stage 1: Throw `need` flyers across 5.8t Spike Pit onto Vent 1, then glide everyone else over! ---
    const throw1X = pit1X - 16;
    const flyers1 = Array.from({ length: need }, (_, i) => i + 1);
    const cleared1 = (fRole: number) => who(bot, fRole).grounded && who(bot, fRole).body.cx >= land1 + 8;

    if (bot.role === 0) {
      yield* scoopAndThrow(bot, throw1X, flyers1, cleared1, v1);
      yield* holdFlat(bot, pit1X - 2.0 * TILE, () => v1() || done());
      yield* glidePit(pit1X, land1, pit2X - 24);
    } else if (bot.role <= need) {
      const idx = bot.role - 1;
      const padSlot = v1X + ((need - 1) / 2 - idx) * 32;
      if (idx > 0 && !cleared1(bot.role)) {
        yield* holdFlat(bot, throw1X - 31 - idx * 34, () => cleared1(idx) || cleared1(bot.role) || v1());
      }
      while (!cleared1(bot.role) && !v1()) {
        yield* walkFlat(bot, throw1X - 31, 6, () => bot.p.heldBy !== null || v1());
        yield* bot.until(() => bot.p.heldBy !== null || v1());
        if (v1()) break;
        yield* bot.until(() => bot.p.heldBy === null || v1());
        while (!bot.p.grounded && !v1()) { bot.right = true; yield; }
      }
      yield* holdFlat(bot, padSlot, () => allOnMedian() && bot.w.players.every((p) => p.body.bottom >= floor - 2));
    } else {
      yield* holdFlat(bot, throw1X - 31 - bot.role * 32, () => v1() || done());
      yield* bot.idle((bot.role - need) * 0.35);
      yield* glidePit(pit1X, land1, Math.max(land1 + 24, pit2X - 24 - bot.role * 30));
    }

    // --- Stage 2: Sort by current x on Median (zero crossing!), throw `need` flyers across RC-Car Levi Trench onto `done`! ---
    yield* bot.sync();
    const order2 = yield* bot.decide(() =>
      [...bot.w.players].sort((a, b) => b.body.cx - a.body.cx).map((p) => bot.n - 1 - p.slot),
    );
    const throw2X = pit2X - 16;
    const thrower2 = order2[0];
    const flyers2 = order2.slice(1, 1 + need);
    const cleared2 = (fRole: number) => who(bot, fRole).grounded && who(bot, fRole).body.cx >= land2 + 8;

    if (bot.role === thrower2) {
      yield* scoopAndThrow(bot, throw2X, flyers2, cleared2, done);
      yield* holdFlat(bot, pit2X - 2.0 * TILE, done);
      yield* glidePit(pit2X, land2, doneX + 56);
    } else if (flyers2.includes(bot.role)) {
      const idx = flyers2.indexOf(bot.role);
      const padSlot = doneX + ((need - 1) / 2 - idx) * 32;
      if (idx > 0 && !cleared2(bot.role)) {
        yield* holdFlat(bot, throw2X - 31 - idx * 34, () => cleared2(flyers2[idx - 1]) || cleared2(bot.role) || done());
      }
      while (!cleared2(bot.role) && !done()) {
        yield* walkFlat(bot, throw2X - 31, 6, () => bot.p.heldBy !== null || done());
        yield* bot.until(() => bot.p.heldBy !== null || done());
        if (done()) break;
        yield* bot.until(() => bot.p.heldBy === null || done());
        while (!bot.p.grounded && !done()) { bot.right = true; yield; }
      }
      yield* holdFlat(bot, padSlot, allOnEast);
      yield* walkFlat(bot, doneX + 56);
    } else {
      const rank = order2.indexOf(bot.role);
      yield* holdFlat(bot, throw2X - 31 - rank * 32, done);
      yield* bot.idle((rank - need) * 0.3);
      yield* glidePit(pit2X, land2, doneX + 56);
    }
  },
});

/**
 * Crossing Guard:
 * Raised 2.8t Traffic Control Balcony oversees a flat 2-lane highway beneath a 5.0t Overpass!
 * Pushers walk straight underneath the Control Balcony into Lane 1 (never tripping SinkPads!),
 * roll the Lowrider Trampoline Crate (h: 36, bouncy) through Gate A into the laser-free Intersection Box
 * and hop onto the 1.6t Pull-Off Ledge; Guards open Gate A + Gate B so RC-Car Evil Levi(s) roar from
 * Lane 2 into Lane 1, then slam Gate A shut; Pushers roll the crate into East Bounce Bay (`parked`) and
 * bounce onto the 5.0t Overpass (`done` latch), powering the West Rescue Updraft so Guards soar onto the Overpass!
 */
export const crossingGuard = (): Room => {
  const split = (n: number) => {
    const gA = n >= 6 ? 2 : 1;
    const gB = n >= 7 ? 2 : n >= 4 ? 1 : 0;
    const guards = gA + gB;
    return { gA, gB, guards, pushN: n - guards };
  };
  return {
    lay(b, r) {
      const { gA, gB, pushN } = split(b.n);
      const padAW = gA >= 2 ? 96 : 56;
      const padBW = gB >= 2 ? 96 : 56;
      const floor = b.y;
      const balcUp = 2.6; // 104px up: 1 easy mid-step at 1.3t, 40px SinkPad depth + solid floor leaves 42px clear tunnel below!
      const balcY = floor - balcUp * TILE;
      const overUp = 5.1; // 204px up: Trampoline Crate (h:36) bounces to 220px; gives 2.5t (100px) headroom on Control Balcony!
      const overY = floor - overUp * TILE;
      const padDepth = 40;

      // Staging + 1.3t step onto the 2.6t Raised Traffic Control Balcony
      b.flatPx(crowd(b.n, 0.3));
      b.mark(r('entry'));
      b.sign('TRAFFIC CONTROL ^', -0.4, 2.8);
      b.block(0.1, 1.3, 1.3, 0.35, true);
      b.flat(1.5);

      // --- 2.6t Raised Traffic Control Balcony (above flat road tunnel for Pushers!) ---
      const balcX = b.x;
      const updraftW = 2.0, gap1W = 1.0, gapMidW = gB >= 2 ? 1.8 : 1.5, endLipW = 1.9;
      const padAT = padAW / TILE, padBT = padBW / TILE;
      const balcW = updraftW + gap1W + padAT + gapMidW + padBT + endLipW;

      // Solid balcony floor segments + West Rescue Updraft + SinkPad A + SinkPad B (isolated in shallow solid-bottomed recesses!)
      b.mark(r('updraft'), (updraftW * TILE) / 2);
      b.add(Updraft, { x: balcX, y: balcY, w: updraftW * TILE, h: 3.3 * TILE, when: r('done') });
      // Solid floor under updraft + gap before SinkPad A
      b.block(0, balcUp, updraftW + gap1W, 0.45, false);

      // SinkPad A on Control Balcony
      const sAX = balcX + Math.round((updraftW + gap1W) * TILE);
      b.add(SinkPad, {
        x: sAX, y: balcY, w: padAW, emits: r('pA'), need: gA, depth: padDepth,
        linger: b.n <= 3 ? 1.4 : 0.45, sinkSpeed: 16, perRider: 4, riseSpeed: 190, until: r('done'),
      });
      b.add(Spikes, { x: sAX + 2, y: balcY + padDepth, w: padAW - 4, off: r('done') });
      b.mark(r('sA'), sAX - balcX + padAW / 2);

      // Solid divider between SinkPad A and SinkPad B (1.5t = 60px wide: holds up to 2 Guard B players safely!)
      b.block(updraftW + gap1W + padAT, balcUp, gapMidW, 0.45, false);
      b.sign('GATE A  |  GATE B', updraftW + gap1W + padAT + gapMidW / 2, balcUp + 1.9);

      // SinkPad B on Control Balcony
      const sBX = sAX + padAW + Math.round(gapMidW * TILE);
      b.add(SinkPad, {
        x: sBX, y: balcY, w: padBW, emits: r('pB'), need: Math.max(1, gB), depth: padDepth,
        linger: b.n <= 3 ? 1.0 : 0.55, sinkSpeed: 16, perRider: 4, riseSpeed: 190, until: r('done'),
      });
      b.add(Spikes, { x: sBX + 2, y: balcY + padDepth, w: padBW - 4, off: r('done') });
      b.mark(r('sB'), sBX - balcX + padBW / 2);

      // Solid lip right of SinkPad B + safety guardrail so nobody falls off the balcony into Lane 1's Laser!
      b.block(updraftW + gap1W + padAT + gapMidW + padBT, balcUp, endLipW, 0.45, false);
      b.block(balcW - 0.15, balcUp + 1.0, 0.15, 1.0, false);
      b.block(updraftW + gap1W, balcUp - (padDepth + 22) / TILE, padAT + gapMidW + padBT, 0.12, false);
      // Thin side walls enclosing the SinkPad wells
      b.block(updraftW + gap1W - 0.1, balcUp, 0.1, (padDepth + 22) / TILE, false);
      b.block(updraftW + gap1W + padAT + gapMidW + padBT, balcUp, 0.1, (padDepth + 22) / TILE, false);

      // Ground floor beneath the Control Balcony leads seamlessly into Lane 1!
      b.flat(balcW);

      // --- 2-Lane Express Highway (y = floor) ---
      const lane1Start = b.x;
      b.mark(r('lane1'));
      const lane1W = 3.9, gateW = 0.7, boxW = pushN >= 3 ? 4.3 : 3.7, lane2W = 3.0, bayW = 2.4;

      // Lane 1 (horizontal Laser at floor - 44, stops strictly before Gate A!)
      b.sign('LOWRIDER ONLY', 1.8, 2.4);
      b.add(Laser, { x: lane1Start + 14, y: floor - 44, aim: 'right', range: lane1W * TILE - 22 });
      const crateX = lane1Start + Math.round(1.95 * TILE);
      b.add(Box, { x: crateX, y: floor, w: 60, h: 36, need: pushN, bouncy: true });
      b.mark(r('crate'), crateX - lane1Start);
      b.flat(lane1W);

      // Gate A (separates Lane 1 from Intersection Box)
      const gateAX = b.x;
      b.mark(r('gateA'), (gateW * TILE) / 2);
      b.add(Mover, {
        x: gateAX, y: floor - 104, w: gateW * TILE, h: 104,
        dy: -98, when: r('pA'), look: 'gate', speed: 460, returnSpeed: 460,
      });
      b.block(0, overUp - 0.5, gateW, overUp - 0.5 - 104 / TILE);
      b.flat(gateW);

      // Laser-free Intersection Box + 1.6t Pull-Off Ledge (0.85t = 34px drop-down chute on left behind crate!)
      b.mark(r('box'), (boxW * TILE) / 2);
      b.sign('PULL OVER!', boxW / 2, 3.1);
      b.block(0.85, 1.6, boxW - 1.1, 0.35, true);
      b.flat(boxW);

      // Gate B (separates Intersection Box from Lane 2)
      const gateBX = b.x;
      b.mark(r('gateB'), (gateW * TILE) / 2);
      b.add(Mover, {
        x: gateBX, y: floor - 104, w: gateW * TILE, h: 104,
        dy: -98, when: r('pB'), look: 'gate', speed: 460, returnSpeed: 460,
      });
      b.block(0, overUp - 0.5, gateW, overUp - 0.5 - 104 / TILE);
      b.flat(gateW);

      // Lane 2 (horizontal Laser at floor - 44, stops strictly before East Bounce Bay; RC-Car Evil Levi(s) patrol Lane 1..Lane 2!)
      const lane2Start = b.x;
      const lane2End = lane2Start + lane2W * TILE;
      b.sign('HONK! COMING THRU!', 1.5, 2.5);
      b.add(Laser, { x: lane2End - 30, y: floor - 44, aim: 'left', range: lane2W * TILE - 38 });
      const leviCount = b.n >= 5 ? 2 : 1;
      for (let i = 0; i < leviCount; i++) {
        b.add(EvilLevi, {
          x: lane1Start + 4, to: lane2End - 4, y: floor,
          startX: lane2End - 32 - i * 28, rc: true, speed: 135, lunge: false,
        });
      }
      b.flat(lane2W);

      // East Bounce Bay (laser-free! Contains `parked` BoxLatch well inside the bay!)
      const bayStart = b.x;
      b.mark(r('bay'));
      b.flat(0.65);
      button(b, r('parked'), b.n + 1, { boxes: true, latch: true, w: 72 });
      b.flat(bayW - 0.65 - 72 / TILE);
      const bayEnd = b.x;

      // --- 5.1t Overpass Roof spanning from West Rescue Updraft to East Exit Deck! ---
      const overStartX = balcX + (updraftW + 0.15) * TILE;
      const overBridgeW = (bayStart - overStartX) / TILE;
      b.block((overStartX - bayEnd) / TILE, overUp, overBridgeW, 0.5, false);
      // West Overpass Gate prevents climbing onto the Overpass from West before `done`!
      b.add(Mover, {
        x: overStartX, y: overY - 120, w: 28, h: 120,
        dy: -114, when: r('done'), stay: true, look: 'gate', speed: 400,
      });
      b.block((overStartX - bayEnd) / TILE, 30, 0.7, 30 - overUp - 3.0);
      // One-way hatch across East Bounce Bay so Pushers bounce cleanly up through it onto the Overpass!
      b.block((bayStart - bayEnd) / TILE, overUp, bayW, 0.45, true);

      // East Overpass Exit Deck (y = overY) -> Latch `done` -> Exit Gate (`done & parked`, stay: true) -> step back to floor!
      b.rise(overUp);
      b.sign('SCENIC OVERPASS', 0.4, 2.6);
      b.flat(0.35);
      button(b, r('done'), 1, { latch: true, w: 52 });
      b.flat(1.0);
      gate(b, `${r('done')} & ${r('parked')}`, r('gate'), { stay: true });
      b.flat(1.5).rise(-overUp).flat(2.2);
    },
    *solve(bot, r) {
      const { gA, gB, pushN } = split(bot.n);
      const entryX = bot.at(r('entry'));
      const updraftX = bot.at(r('updraft'));
      const lane1X = bot.at(r('lane1'));
      const crateStart = bot.at(r('crate'));
      const gateAX = bot.at(r('gateA')), boxCx = bot.at(r('box')), gateBX = bot.at(r('gateB'));
      const bayX = bot.at(r('bay')), doneX = bot.at(r('done')), gateX = bot.at(r('gate'));
      const floor = bot.floorAt(r('crate')), balcY = floor - 2.6 * TILE, overY = bot.floorAt(r('done'));
      const ledgeY = floor - 1.6 * TILE;

      const sA = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('pA'))!;
      const sB = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('pB'))!;
      const gateA = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('pA'))!;
      const gateB = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('pB'))!;
      const crate = bot.w.entities.find((e): e is Box => e instanceof Box && Math.abs(e.props.x - crateStart) < 2)!.crate;
      const levis = bot.w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - floor) < 4 && e.props.x >= lane1X && e.props.to <= bayX + 4);

      const parked = () => bot.on(r('parked'));
      const done = () => bot.on(r('done'));
      const pushers = Array.from({ length: pushN }, (_, i) => who(bot, i));
      // Park crate far enough right inside the Box so all `pushN` pushers drop cleanly onto the floor behind it!
      const crateInBox = () => crate.x >= gateAX + 16 + pushN * 28 && crate.right <= gateBX - 8;
      const pushersInBox = () => pushers.every((p) => p.body.x >= gateAX + 14);
      const pushersPerched = () => pushers.every((p) => p.grounded && p.body.bottom <= ledgeY + 4 && p.body.cx > gateAX + 14 && p.body.cx < gateBX - 14);
      const allLevisCaged = () => levis.every((e) => e.x < gateAX - 28);
      const anyLeviCrossing = () => levis.some((e) => e.x >= gateAX - 28 && e.x <= gateBX + 28) || (levis.some((e) => e.x < gateAX - 28) && !allLevisCaged());
      const gateAClosed = () => gateA.slab.bottom >= floor - 8;
      const gateBOpen = () => gateB.slab.bottom <= floor - 46;
      const gateAOpen = () => gateA.slab.bottom <= floor - 46;

      // Line up cleanly at Entry (completely left of the Control Balcony & SinkPads!)
      yield* flatLineUp(bot, entryX - 18, floor);

      const isPusher = bot.role < pushN;

      if (isPusher) {
        const pIdx = bot.role;

        // Phase 1: Walk straight underneath Control Balcony into Lane 1 (0 jumps!) and push crate through Gate A into Intersection Box
        while (!crateInBox() || !pushersInBox()) {
          if (gateAOpen() || crate.right < gateAX - 24) {
            if (bot.b.cx < crate.x - 2) bot.right = true;
            else if (bot.b.cx > crate.x - 10) bot.left = true;
          } else {
            const wait = Math.min(crate.x - 18, gateAX - 46) - pIdx * 28;
            if (Math.abs(wait - bot.b.cx) > 6) bot.steer(Math.sign(wait - bot.b.cx));
          }
          yield;
        }

        // Hop cleanly onto the 1.6t Pull-Off Ledge at strictly separated horizontal slots (>28px apart, staggered so nobody jumps under a teammate!)
        const ledgeCx = boxCx + 0.32 * TILE;
        const perchSpot = ledgeCx + ((pushN - 1) / 2 - pIdx) * 34;
        yield* bot.idle(pIdx * 0.24);
        while (!(allLevisCaged() && gateAClosed())) {
          const d = perchSpot - bot.b.cx;
          if (bot.b.bottom > ledgeY + 4) {
            if (bot.p.grounded) bot.jump = true;
            else if (bot.b.vy < 0) bot.jump = true;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          } else if (Math.abs(d) > 6) {
            bot.steer(Math.sign(d));
          }
          yield;
        }

        // Phase 3: Levis are caged in Lane 1 and Gate A is shut! Stagger drop-off left of Pull-Off Ledge so nobody lands on a teammate's head!
        yield* bot.idle((pushN - 1 - pIdx) * 0.26);
        while (!parked()) {
          if (bot.b.bottom < floor - 6) {
            bot.left = true;
          } else if (bot.b.cx > crate.x - 4) {
            bot.left = true;
          } else if (gateBOpen() || crate.right < gateBX - 20) {
            bot.right = true;
          } else {
            const wait = crate.x - 18 - pIdx * 28;
            if (Math.abs(wait - bot.b.cx) > 6) bot.steer(Math.sign(wait - bot.b.cx));
          }
          yield;
        }

        // Bounce off the parked Lowrider Trampoline Crate onto the 5.1t Overpass Roof (strictly inside laser-free East Bounce Bay!)
        yield* bot.idle(pIdx * 0.24);
        while (!(bot.p.grounded && bot.b.bottom <= overY + 4)) {
          if (bot.b.bottom > overY + 8) {
            if (bot.p.grounded && Math.abs(bot.b.bottom - floor) < 6) {
              if (bot.b.cx < bayX + 16) bot.right = true;
              else if (bot.b.cx < crate.x - 16) bot.right = true;
              else if (bot.b.cx > crate.right + 16) bot.left = true;
              else {
                bot.steer(Math.sign(crate.cx - bot.b.cx));
                bot.jump = true;
              }
            } else {
              if (bot.b.vy < 0) bot.jump = true;
              const aim = bot.b.bottom <= overY + 40 ? doneX : crate.cx;
              const d = aim - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            }
          }
          yield;
        }

        if (!done()) yield* bot.hold(doneX + pIdx * 16, done);
        yield* bot.go(gateX + 64 + pIdx * 16, { through: true });
        return;
      }

      // --- Guards: hop onto the 2.8t Raised Traffic Control Balcony! ---
      const gIdx = bot.role - pushN;
      const isSolo = bot.n <= 3;
      const isGuardB = !isSolo && gIdx < gB;
      const bIdx = gIdx;
      const aIdx = gIdx - gB;
      // Aim straight at pad center (96px pad fits 2 players cleanly with zero head-on swapping or lip-catching!)
      const padASpot = sA.props.x + sA.width / 2;
      const padBSpot = sB.props.x + sB.width / 2;
      const safeLeft = sA.props.x - 18 - Math.max(0, aIdx) * 28;
      const safeMid = (sA.pad.right + sB.props.x) / 2;
      const safeRight = sB.pad.right + 20 + Math.min(36, gIdx * 12);

      /** Step cleanly to a safe balcony spot, hopping out if currently inside a sunken SinkPad well. */
      const holdBalcony = function* (spot: number, until: () => boolean): Script {
        while (!until()) {
          if (bot.p.grounded && bot.b.bottom > balcY + 4) bot.jump = true;
          else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          const d = spot - bot.b.cx;
          if (Math.abs(d) > 6 && !(Math.abs(d) < 14 && Math.abs(bot.b.vx) > 90 && Math.sign(bot.b.vx) === Math.sign(d))) {
            bot.steer(Math.sign(d));
          }
          yield;
        }
      };

      yield* bot.idle(gIdx * 0.25);
      const step1Cx = entryX + 0.75 * TILE;
      while (bot.b.bottom > balcY + 4) {
        if (bot.b.bottom > floor - 1.3 * TILE + 4) {
          yield* walkFlat(bot, entryX - 8, 6);
          yield* bot.hopTo(step1Cx);
        } else {
          yield* walkFlat(bot, step1Cx, 6);
          yield* bot.hopTo(updraftX + 20);
        }
      }

      if (isSolo) {
        // 1) Hold SinkPad A until Pushers + Crate are cleanly inside Intersection Box
        yield* pumpSinkPad(bot, sA, padASpot, safeLeft, () => (crateInBox() && pushersInBox()) || done(), balcY);
        yield* holdBalcony(safeLeft, () => pushersPerched() || done());
        // 2) Traffic switch: step on SinkPad B to release Levi into Box, then SinkPad A to flush into Lane 1, then step off!
        while (!(allLevisCaged() && gateAClosed()) && !done()) {
          if (allLevisCaged()) {
            if (bot.p.grounded && bot.b.bottom > balcY + 4) bot.jump = true;
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
            const d = safeMid - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          } else if (anyLeviCrossing()) {
            yield* pumpSinkPad(bot, sA, padASpot, safeLeft, () => allLevisCaged() || !anyLeviCrossing() || done(), balcY);
          } else {
            yield* pumpSinkPad(bot, sB, padBSpot, safeMid, () => anyLeviCrossing() || allLevisCaged() || done(), balcY);
          }
          yield;
        }
        // 3) Hold SinkPad B so Pushers roll the crate through Gate B into East Bounce Bay (`parked`), then step to safeRight for PACK!
        yield* pumpSinkPad(bot, sB, padBSpot, safeMid, () => parked() || done(), balcY);
        yield* holdBalcony(safeRight, done);
      } else if (isGuardB) {
        // Guard B (4–7p): hop over SinkPad A onto the wide safeMid deck (kept strictly left of SinkPad B so Gate B never opens early!)
        const bSafe = gB >= 2 ? (bIdx === 0 ? sB.props.x - 20 : sB.props.x - 50) : safeMid;
        yield* walkFlat(bot, sA.props.x - 18, 8);
        yield* bot.hopTo(bSafe);
        yield* holdBalcony(bSafe, () => pushersPerched() || done());
        while (!parked() && !done()) {
          const needB = !allLevisCaged() ? levis.some((e) => e.x >= gateBX - 24) : gateAClosed();
          if (needB) {
            yield* pumpSinkPad(bot, sB, padBSpot, bSafe, () => parked() || done() || (!allLevisCaged() && !levis.some((e) => e.x >= gateBX - 24)), balcY);
          } else {
            if (bot.p.grounded && bot.b.bottom > balcY + 4) bot.jump = true;
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
            const d = bSafe - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
        // Crate is parked: step right to safeRight so PACK stays super loose while Pushers hit `done`!
        yield* holdBalcony(safeRight, done);
      } else {
        // Guard A (4–7p): open Gate A for Phase 1, flush Levis into Lane 1 in Phase 2, then step right to safeMid for PACK!
        yield* pumpSinkPad(bot, sA, padASpot, safeLeft, () => (crateInBox() && pushersInBox()) || done(), balcY);
        yield* holdBalcony(safeLeft, () => pushersPerched() || done());
        while (!allLevisCaged() && !done()) {
          if (anyLeviCrossing()) {
            yield* pumpSinkPad(bot, sA, padASpot, safeLeft, () => allLevisCaged() || !anyLeviCrossing() || done(), balcY);
          } else {
            if (bot.p.grounded && bot.b.bottom > balcY + 4) bot.jump = true;
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
            const d = safeLeft - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
        // Levis are caged and Gate A is shut!
        if (gA >= 2) {
          // At 6–7p (need: 2 on SinkPad A), cross SinkPad A ONE AT A TIME (rightmost first!) onto safeMid, then safeRight once parked!
          yield* holdBalcony(safeLeft, () => gateAClosed() || done());
          const partnerA = who(bot, aIdx === 0 ? pushN + gB + 1 : pushN + gB);
          const second = bot.b.cx < partnerA.body.cx || (bot.b.cx === partnerA.body.cx && aIdx === 1);
          if (second) {
            yield* holdBalcony(safeLeft, () => partnerA.body.cx >= sA.pad.right + 10 || done());
          }
          if (!done()) {
            yield* holdBalcony(safeMid + (second ? -12 : 12), () => parked() || done());
          }
          if (!done()) {
            yield* holdBalcony(safeRight, done);
          }
        } else {
          // At 4–5p (need: 1 on SinkPad A), stay left of SinkPad A until `parked`, then step to safeRight for `done`!
          yield* holdBalcony(safeLeft, () => parked() || done());
          if (!done()) {
            yield* holdBalcony(safeRight, done);
          }
        }
      }

      // Phase 4: `done` is latched! Ride West Rescue Updraft onto the 5.0t Overpass Roof and stroll to Exit!
      yield* bot.idle(gIdx * 0.24);
      while (!(bot.p.grounded && bot.b.bottom <= overY + 4 && bot.b.cx >= updraftX + 1.4 * TILE)) {
        if (bot.b.bottom > overY + 6) {
          const d = updraftX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        } else {
          bot.right = true;
        }
        yield;
      }
      yield* bot.go(gateX + 64 + gIdx * 14, { through: true });
    },
  };
};

/**
 * Merge Ahead:
 * Entry 2-step stair (outside Flipper) splits Upper Overpass (`up: 4.2t`, active on Pink `!lane`) and
 * Lower Tunnel (`0t`, active on Teal `lane`). Shared Flipper (`need: n >= 4 ? 2 : 1`) switches BOTH decks'
 * opposing conveyors (+220/-220), Pink/Teal FlipBlock bridges, and Toothed Crushers simultaneously across
 * 2 bays onto MergeU (`floor(n/2)`) & MergeL (`ceil(n/2)`) -> `u & l` opens both Exit Gates!
 */
export const mergeAhead = (): Room => {
  const split = (n: number) => {
    const upperN = Math.floor(n / 2);
    return { upperN, lowerN: n - upperN, flipNeed: n >= 4 ? 2 : 1 };
  };
  return {
    lay(b, r) {
      const { upperN, lowerN, flipNeed } = split(b.n);
      const up = 4.2;
      const floor = b.y;
      const upY = floor - up * TILE;
      const lane = r('lane');
      const islW = b.n >= 6 ? 3.8 : 3.2;
      const convW = 2.2, flipW = 2.2;
      const mergeUW = Math.max(56, upperN * 34 + 12);
      const mergeLW = Math.max(56, lowerN * 34 + 12);
      const mergeDeckW = Math.max(3.2, Math.max(mergeUW, mergeLW) / TILE + 1.0);

      // Staging + 2-step stair OUTSIDE Flipper so climbing onto Upper Overpass never triggers Flipper!
      b.flatPx(crowd(b.n, 0.3));
      b.mark(r('entry'));
      b.sign('MERGE AHEAD', -0.4, 3.0);
      b.block(0.2, 2.1, 1.5, 0.4, true);
      b.block(1.9, up, 1.5, 0.4, true);
      b.flat(3.6);

      const deckStart = b.x;
      b.mark(r('deckStart'));

      for (let i = 0; i < 2; i++) {
        b.mark(r(`isl${i}`), (islW * TILE) / 2);
        if (i === 0) {
          b.sign('PINK = GO', islW / 2, up + 2.2);
          b.sign('TEAL = GO', islW / 2, 2.2);
        } else {
          b.sign('ZIPPER MERGE!', islW / 2, up + 2.2);
        }
        b.block(0, up, islW, 0.5, false);
        b.flat(islW);

        const bayX = b.x;
        b.mark(r(`bay${i}`));
        // Upper Conveyor (+220 on Pink !lane, -220 on Teal lane) + solid 2.8t roof + Toothed Crusher (open on !lane)
        b.add(Conveyor, { x: bayX, y: upY, w: convW * TILE, speed: 220, flip: lane });
        b.block(0, up - 0.6, convW, 0.3, false);
        b.block(0, 30, convW, 30 - (up + 2.8));
        b.add(Mover, {
          x: bayX + 0.7 * TILE, y: upY - 2.8 * TILE, w: 32, h: 2.8 * TILE,
          dy: -2.65 * TILE, when: `!${lane}`, crush: true, look: 'gate', speed: 460, returnSpeed: 320,
        });

        // Lower Conveyor (-220 on Pink !lane, +220 on Teal lane) + Toothed Crusher (open on lane)
        b.add(Conveyor, { x: bayX, y: floor, w: convW * TILE, speed: -220, flip: lane });
        b.block(0, -0.6, convW, 22);
        b.add(Mover, {
          x: bayX + 0.7 * TILE, y: floor - 3.2 * TILE, w: 32, h: 3.2 * TILE,
          dy: -3.05 * TILE, when: lane, crush: true, look: 'gate', speed: 460, returnSpeed: 320,
        });
        b.gap(convW);

        // FlipBlock Bridge half (2.2t) on BOTH decks!
        const fbX = b.x;
        b.add(FlipBlock, { x: fbX, y: upY, w: Math.round(flipW * TILE), h: 20, when: `!${lane}`, tone: 0 });
        b.add(Spikes, { x: fbX + 2, y: upY + 18, w: flipW * TILE - 4 });
        b.block(0, up - 0.95, flipW, 0.2, false);

        b.add(FlipBlock, { x: fbX, y: floor, w: Math.round(flipW * TILE), h: 20, when: lane, tone: 1 });
        b.spikes(flipW);
      }

      // Merge Deck: MergeU (floor(n/2)) & MergeL (ceil(n/2)) -> `u & l` opens both Exit Gates!
      const mergeX = b.x;
      b.sign('MERGE OR DIE!', mergeDeckW / 2, up + 2.4);
      b.block(0, up, mergeDeckW, 0.5, false);
      const uX = mergeX + Math.round((mergeDeckW * TILE - mergeUW) / 2);
      const lX = mergeX + Math.round((mergeDeckW * TILE - mergeLW) / 2);
      b.add(Button, { x: uX, y: upY, w: mergeUW, emits: r('u'), need: upperN, linger: 0.55 });
      b.mark(r('u'), uX - mergeX + mergeUW / 2);
      b.add(Button, { x: lX, y: floor, w: mergeLW, emits: r('l'), need: lowerN, linger: 0.55 });
      b.mark(r('l'), lX - mergeX + mergeLW / 2);
      b.flat(mergeDeckW);

      const flipEnd = b.x;
      b.add(Flipper, { x: deckStart, y: upY - 220, w: flipEnd - deckStart, h: (floor - upY) + 260, need: flipNeed, emits: lane });

      const both = `${r('u')} & ${r('l')}`;
      b.block(0, 30, 0.8, 30 - (up + 3.0));
      b.add(Mover, { x: b.x, y: upY - 120, w: 32, h: 120, dy: -114, when: both, stay: true, look: 'gate', speed: 400 });
      b.block(0, up, 0.8, up - 3.0);
      b.add(Mover, { x: b.x, y: floor - 120, w: 32, h: 120, dy: -114, when: both, stay: true, look: 'gate', speed: 400 });
      b.mark(r('gate'), 16).flat(0.8);

      b.block(0, up, 1.2, 0.45, false);
      b.add(Ice, { x: b.x + 0.5 * TILE, y: floor, w: 1.8 * TILE });
      b.sign('SLICK EXIT!', 1.4, 2.3);
      b.flat(3.2).mark(r('end'), -24);
    },
    *solve(bot, r) {
      const { upperN, lowerN, flipNeed } = split(bot.n);
      const lane = r('lane');
      const entryX = bot.at(r('entry'));
      const isl0 = bot.at(r('isl0')), isl1 = bot.at(r('isl1'));
      const uX = bot.at(r('u')), lX = bot.at(r('l')), gateX = bot.at(r('gate')), endX = bot.at(r('end'));
      const floor = bot.floorAt(r('entry')), upY = floor - 4.2 * TILE;
      const isUpper = bot.role < upperN;
      const uIdx = bot.role;
      const lIdx = bot.role - upperN;
      const gateOpen = () => bot.w.entities.some((e) => e instanceof Mover && e.props.x === gateX - 16 && e.state.gone);

      const flipTo = function* (wantOn: boolean): Script {
        yield* bot.settle();
        yield* bot.sync();
        const needFlip = yield* bot.decide(() => bot.on(lane) !== wantOn);
        if (needFlip) {
          const voter = bot.role === 0 || (flipNeed >= 2 && bot.role === upperN);
          if (voter) yield* bot.hop();
          yield* bot.until(() => bot.on(lane) === wantOn);
          yield* bot.idle(0.32);
        }
        yield* bot.sync();
      };

      yield* flatLineUp(bot, entryX - 20, floor);

      const startSlot = isUpper
        ? isl0 + ((upperN - 1) / 2 - uIdx) * 30
        : isl0 + ((lowerN - 1) / 2 - lIdx) * 30;
      if (isUpper) {
        yield* bot.idle(uIdx * 0.35);
        const step1Cx = entryX + 0.95 * TILE;
        const step2Cx = entryX + 2.65 * TILE;
        while (bot.b.bottom > upY + 4) {
          if (bot.b.bottom > floor - 2.1 * TILE + 4) {
            yield* walkFlat(bot, entryX - 8, 6);
            yield* bot.hopTo(step1Cx);
          } else {
            yield* walkFlat(bot, step1Cx, 6);
            yield* bot.hopTo(step2Cx);
          }
        }
        yield* walkFlat(bot, startSlot, 6);
      } else {
        yield* walkFlat(bot, startSlot, 6);
      }

      // Bay 0
      yield* flipTo(false);
      if (isUpper) yield* walkFlat(bot, isl1 + ((upperN - 1) / 2 - uIdx) * 30, 6);
      yield* flipTo(true);
      if (!isUpper) yield* walkFlat(bot, isl1 + ((lowerN - 1) / 2 - lIdx) * 30, 6);

      // Bay 1
      yield* flipTo(false);
      if (isUpper) yield* walkFlat(bot, uX + ((upperN - 1) / 2 - uIdx) * 30, 6);
      yield* flipTo(true);
      if (!isUpper) yield* walkFlat(bot, lX + ((lowerN - 1) / 2 - lIdx) * 30, 6);

      const holdSpot = isUpper
        ? uX + ((upperN - 1) / 2 - uIdx) * 30
        : lX + ((lowerN - 1) / 2 - lIdx) * 30;
      yield* holdFlat(bot, holdSpot, gateOpen);
      yield* bot.idle(isUpper ? 0.12 + uIdx * 0.06 : 0.48 + lIdx * 0.06);
      yield* bot.go(endX, { through: true });
    },
  };
};

/**
 * Gridlock Escape:
 * Grand finale under a chasing wall of teeth! Pick up the lit Ember (fuse 3.8s at 2–3p, 3.5s at 4–7p)
 * inside a 1.6t entry tunnel -> SinkPad 1 flips wrong-way Conveyor 1 & lifts C1 -> `Mid` latch ->
 * RC-Car Evil Levi #1 Median Plaza -> SinkPad 2 lifts C2 & powers Tailwind Gale (push 275) over a
 * 6.8t sunken RC-Car Evil Levi #2 Trench -> detonate at GOAL (`boom`) -> stay:true Exit Gate!
 */
export const gridlockEscape = (): Room => ({
  lay(b, r) {
    const need = b.n >= 4 ? 2 : 1;
    const runners = b.n - need;
    const padW = Math.max(64, need * 42 + 12);
    const floor = b.y;
    const fuse = b.n <= 3 ? 3.8 : 3.5;

    // 1.6t Entry Tunnel forcing Ember pickup
    b.flat(1.0);
    const bombX = b.x + 1.1 * TILE;
    b.sign('HOT DELIVERY!', 1.1, 2.7);
    b.block(0, 30, 2.2, 30 - 1.6);
    b.mark(r('bomb'), 1.1 * TILE).flat(2.2);

    // Stage 1: SinkPad 1 -> runner queue strip -> wrong-way Conveyor 1 (-275) + Toothed Crusher C1 under 2.8t roof -> Latch `mid`
    b.flat(0.6).mark(r('s1'), padW / 2);
    placeSinkPad(b, padW, r('p1'), { need, depth: 80, linger: 0.75, sinkSpeed: 16, perRider: 4, riseSpeed: 200, until: r('mid') });
    b.flat(Math.max(1.0, runners * 0.72));

    const beltX = b.x;
    b.mark(r('belt'));
    b.sign('RUSH HOUR!', 2.2, 3.6);
    b.add(Conveyor, { x: beltX, y: floor, w: 5.0 * TILE, speed: -275, flip: `${r('p1')} | ${r('mid')}` });
    b.block(0, -0.6, 5.0, 22);
    b.block(0, 30, 5.0, 30 - 2.8);
    b.add(Mover, {
      x: beltX + 2.0 * TILE, y: floor - 2.8 * TILE, w: 36, h: 2.8 * TILE,
      dy: -2.65 * TILE, when: `${r('p1')} | ${r('mid')}`, crush: true, look: 'gate', speed: 460, returnSpeed: 320,
    });
    b.mark(r('c1'), 2.0 * TILE);
    b.gap(5.0);

    b.flat(0.8);
    button(b, r('mid'), 1, { latch: true, w: 52 });
    b.flat(1.0);

    // RC-Car Evil Levi #1 Median Plaza + calm bomb-handoff staging strip before SinkPad 2!
    const plazaX = b.x;
    b.mark(r('plaza'));
    b.sign('ROAD RAGE!', 2.4, 2.8);
    b.add(EvilLevi, { x: plazaX + 4, to: plazaX + 5.2 * TILE - 4, y: floor, rc: true, speed: 120, lunge: false });
    b.flat(5.2).mark(r('plazaEnd')).flat(3.4);

    // Stage 2: SinkPad 2 -> calm runner queue -> Toothed Crusher C2 + Tailwind Gale (push 305) over 6.8t RC-Car Levi #2 Trench -> GOAL (`boom`) -> Exit Gate
    b.mark(r('s2'), padW / 2);
    b.sign('JUMP THE TRAFFIC!', padW / 2 / TILE + 1.0, 2.8);
    placeSinkPad(b, padW, r('p2'), { need, depth: 80, linger: b.n <= 3 ? 0.72 : 0.85, sinkSpeed: 14, perRider: 4, riseSpeed: 200, until: r('boom') });
    const stage2Runway = Math.max(3.4, runners * 0.8 + 1.6);
    b.flat(stage2Runway);

    const trenchX = b.x;
    b.mark(r('trench'));
    // Low ceiling lip (3.7t clearance: normal jump arcs cleanly, throws clipped; seals C2 completely!)
    b.block(-1.5, 30, 8.5, 30 - 3.7);
    b.add(Mover, {
      x: trenchX - 1.4 * TILE, y: floor - 3.7 * TILE, w: 36, h: 3.7 * TILE,
      dy: -3.55 * TILE, when: `${r('p2')} | ${r('boom')}`, crush: true, look: 'gate', speed: 480, returnSpeed: 320,
    });
    b.mark(r('c2'), -1.4 * TILE);
    // Tailwind Gale starts strictly RIGHT of C2 (never overlaps Conveyor 1 or calm runner waiting strip!)
    b.add(Gale, {
      x: trenchX - 1.3 * TILE, y: floor - 3.7 * TILE, w: 8.7 * TILE, h: 3.9 * TILE,
      dir: 1, need: 1, push: 305, when: `${r('p2')} | ${r('boom')}`, tint: '#a5e8ff',
    });
    // 6.8t Sunken RC-Car Evil Levi #2 Trench (2.8t deep so nobody can boop-escape it!)
    b.add(EvilLevi, { x: trenchX + 6, to: trenchX + 6.8 * TILE - 6, y: floor + 2.8 * TILE, rc: true, speed: 130, lunge: false });
    b.block(0, -2.8, 6.8, 20);
    b.gap(6.8).mark(r('land'));

    // Far Bank: GOAL (`boom`) -> stay:true Exit Gate
    b.flat(1.2);
    const goalX = b.x;
    b.mark(r('goal'));
    b.sign('DELIVERED!!', 0.4, 2.8);
    b.add(Ember, { x: bombX, y: floor - 24, fuse, goalX, goalY: floor, emits: r('boom') });
    b.flat(1.4);
    gate(b, r('boom'), r('gate'), { stay: true });
    b.flat(2.2);
  },
  *solve(bot, r) {
    const need = bot.n >= 4 ? 2 : 1;
    const s1 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))!;
    const s2 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p2'))!;
    const c1 = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - bot.at(r('c1'))) < 2)!;
    const c2 = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - bot.at(r('c2'))) < 2)!;
    const bomb = bot.w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === r('boom'))!;

    const beltX = bot.at(r('belt')), midX = bot.at(r('mid')), plazaX = bot.at(r('plaza')), plazaEnd = bot.at(r('plazaEnd')), trenchX = bot.at(r('trench'));
    const landX = bot.at(r('land')), goalX = bot.at(r('goal')), gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('belt'));
    const levi1 = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - floor) < 4 && e.props.x >= plazaX && e.props.to <= plazaEnd + 4)!;
    const isHolder = bot.role >= bot.n - need;
    const hIdx = bot.role - (bot.n - need);
    // Keep 2 Holders 44px apart & 12px strictly clear of both pad walls (hIdx=0 arrives first on right, hIdx=1 second on left!)
    const padSpot = (pad: SinkPad) => need === 1
      ? pad.props.x + pad.width / 2
      : pad.props.x + (hIdx === 0 ? pad.width - 26 : 26);
    const mid = () => bot.on(r('mid'));
    const boom = () => bot.on(r('boom'));
    const holders = Array.from({ length: need }, (_, i) => who(bot, bot.n - need + i));
    const runners = Array.from({ length: bot.n - need }, (_, i) => who(bot, i));
    const holderHasBomb = () => !bomb.state.done && bomb.by !== null && holders.some((p) => p.slot === bomb.by);
    const runnerHasFreshBomb = () => !bomb.state.done && bomb.by !== null && runners.some((p) => p.slot === bomb.by) && bomb.left >= (runners.length >= 2 ? 1.5 : 2.2);
    const readyRunner = () => runners.find((p) => bomb.ready(p.slot, bot.w) && p.body.bottom >= floor - 4) ?? runners.find((p) => bomb.ready(p.slot, bot.w));
    const readyMate = () => bot.w.players.find((p) => bomb.ready(p.slot, bot.w) && p.body.bottom >= floor - 4) ?? bot.w.players.find((p) => bomb.ready(p.slot, bot.w));
    const handoffSpot = s2.props.x - 32;

    // --- Stage 1: Pick up Ember -> SinkPad 1 flips Conveyor 1 + C1 -> Mid ---
    if (isHolder) {
      yield* pumpSinkPad(bot, s1, padSpot(s1), s1.props.x - 22 - hIdx * 28, mid);
      yield* bot.go(midX + 12, { tol: 16, max: 3 });
    } else {
      const waitX = Math.max(s1.pad.right + 18, beltX - 24 - bot.role * 24);
      yield* bot.go(waitX, { tol: 12, max: 3 });
      yield* bot.until(() => (bot.on(`${r('p1')} | ${r('mid')}`) && c1.slab.bottom <= floor - 44) || mid());
      while (!mid() && bot.b.cx < midX + 6) {
        if (bot.on(`${r('p1')} | ${r('mid')}`) && c1.slab.bottom <= floor - 44) bot.right = true;
        else if (bot.b.cx > beltX - 12 && bot.b.cx < c1.slab.x) bot.left = true;
        yield;
      }
      yield* bot.hold(midX + (runners.length - 1 - bot.role) * 22, () => mid() && holders.every((p) => p.body.cx >= midX - 54));
      if (!bomb.state.done && bomb.by === bot.slot && bomb.left < 2.7) {
        const target = readyRunner() ?? readyMate();
        if (target) {
          for (let t = 0; t < 45 && bomb.by === bot.slot && !bomb.state.done; t++) {
            bot.steer(Math.sign(target.body.cx - bot.b.cx));
            yield;
          }
        }
      }
    }

    // --- Median Plaza (RC-Car Levi #1) -> Stage 2 ---
    // Runners cross Plaza first straight onto Stage 2 Runway; Holders follow 0.55s later directly onto SinkPad 2!
    const crossPlaza = function* (): Script {
      while (bot.b.cx < plazaEnd + 18) {
        bot.right = true;
        if (levi1.awake && bot.b.cx >= plazaX - 56) {
          const dx = levi1.x - bot.b.cx;
          const nearLeftWall = levi1.dir < 0 && levi1.x < plazaX + 95;
          const approaching = (levi1.dir < 0 && !nearLeftWall) ? (dx > -16 && dx < 105) : (dx > -12 && dx < 68);
          if (approaching && bot.p.grounded) bot.jump = true;
        }
        if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        yield;
      }
    };

    if (bot.n === 2) {
      // 2p (1 Runner + 1 Holder): cross Plaza together, refresh Ember once left of SinkPad 2, then leap!
      yield* bot.idle(bot.role * 0.12);
      yield* crossPlaza();
      const stageLeft = isHolder ? s2.props.x - 48 : handoffSpot;
      while (!boom() && !runnerHasFreshBomb()) {
        if (bomb.by === bot.slot) {
          const target = readyRunner() ?? readyMate();
          if (target) {
            const dest = Math.max(plazaEnd + 16, Math.min(s2.props.x - 16, target.body.cx));
            bot.steer(Math.sign(dest - bot.b.cx));
          }
        } else {
          const carrier = bomb.by !== null ? bot.w.players[bomb.by] : null;
          if (carrier && bomb.ready(bot.slot, bot.w) && (!isHolder || !readyRunner())) {
            const dest = Math.max(plazaEnd + 16, Math.min(s2.props.x - 16, carrier.body.cx));
            if (Math.abs(dest - bot.b.cx) > 6) bot.steer(Math.sign(dest - bot.b.cx));
          } else if (Math.abs(stageLeft - bot.b.cx) > 8) {
            bot.steer(Math.sign(stageLeft - bot.b.cx));
          }
        }
        yield;
      }
      if (isHolder) {
        yield* holdFlat(bot, stageLeft, () => runners.every((p) => p.body.cx >= s2.pad.right + 12) || boom());
        yield* pumpSinkPad(bot, s2, padSpot(s2), s2.props.x - 22, boom, floor);
        yield* leapWindPit(bot, trenchX, landX + 20, floor);
        yield* bot.go(gateX + 56, { through: true });
      } else {
        const waitLaunch = Math.max(s2.pad.right + 20, c2.props.x - 40);
        yield* bot.go(waitLaunch, { tol: 12, max: 3 });
        const holdersOnS2 = () => holders.every((p) => p.body.cx >= s2.props.x && p.body.cx <= s2.pad.right && p.body.bottom >= floor + 1);
        yield* holdFlat(bot, waitLaunch, () => (holdersOnS2() && bot.on(`${r('p2')} | ${r('boom')}`) && c2.slab.bottom <= floor - 44 && s2.sunk < 0.32) || boom());
        yield* leapWindPit(bot, trenchX, landX + 20, floor);
        if (!boom()) yield* bot.hold(goalX, boom);
        yield* bot.go(gateX + 56, { through: true });
      }
      return;
    }

    // --- 3–7p: Runners lead straight onto Stage 2 Runway (hot-potato right before C2!); Holders follow onto SinkPad 2! ---
    if (isHolder) {
      // Wait briefly so all Runners clear Plaza & SinkPad 2 ahead of us, unless we're holding the bomb!
      for (let t = 0; t < Math.round((0.55 + hIdx * 0.14) * 60) && bomb.by !== bot.slot && !boom(); t++) yield;
      yield* crossPlaza();
      const stageLeft = s2.props.x - 42 - hIdx * 28;
      // Wait for Runners to clear SinkPad 2 (unless we carry the bomb, in which case hand it across right away!)
      let prevX = bot.b.cx, stuck = 0;
      while (!boom() && !runners.every((p) => p.body.cx >= s2.pad.right + 12)) {
        if (bomb.by === bot.slot) {
          const target = readyRunner() ?? readyMate();
          if (target) {
            const dest = Math.min(c2.props.x - 28, target.body.cx);
            bot.steer(Math.sign(dest - bot.b.cx));
            stuck = Math.abs(dest - bot.b.cx) > 20 && Math.abs(bot.b.cx - prevX) < 0.5 ? stuck + 1 : 0;
            if (stuck >= 3 && bot.p.grounded) { bot.jump = true; stuck = 0; }
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          }
        } else {
          const d = stageLeft - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          stuck = 0;
        }
        prevX = bot.b.cx;
        yield;
      }
      while (!boom()) {
        if (bomb.by === bot.slot) {
          const target = readyRunner() ?? readyMate();
          if (target) {
            if (bot.p.grounded && bot.b.bottom > floor + 4) bot.jump = true;
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
            bot.steer(Math.sign(target.body.cx - bot.b.cx));
          }
          yield;
          continue;
        }
        yield* pumpSinkPad(bot, s2, padSpot(s2), s2.props.x - 22 - hIdx * 28, () => boom() || bomb.by === bot.slot, floor);
      }
      yield* bot.idle(0.24 + hIdx * 0.24);
      yield* leapWindPit(bot, trenchX, landX + 20, floor);
      yield* bot.go(gateX + 56, { through: true });
    } else {
      if (bomb.by !== bot.slot) yield* bot.idle(bot.role * 0.10);
      yield* crossPlaza();
      const waitLaunch = Math.max(s2.pad.right + 20, c2.props.x - 44 - bot.role * 22);
      // Leap cleanly OVER SinkPad 2 (and any Holder parked in front!) onto the runway!
      let prevX = bot.b.cx, stuck = 0;
      while (!boom() && bot.b.cx < waitLaunch - 10) {
        bot.right = true;
        stuck = Math.abs(bot.b.cx - prevX) < 0.5 ? stuck + 1 : 0;
        const overS2 = bot.b.cx >= s2.props.x - 16 && bot.b.cx <= s2.pad.right + 4;
        if ((overS2 || bot.b.bottom > floor + 4 || stuck >= 3) && bot.p.grounded) { bot.jump = true; stuck = 0; }
        else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        prevX = bot.b.cx;
        yield;
      }
      const holdersOnS2 = () => holders.every((p) => p.body.cx >= s2.props.x && p.body.cx <= s2.pad.right && p.body.bottom >= floor + 1);
      const canLaunch = () => holdersOnS2() && bot.on(`${r('p2')} | ${r('boom')}`) && c2.slab.bottom <= floor - 44 && s2.sunk < 0.28;
      const isCarrier = () => !boom() && bomb.by === bot.slot;
      const readyRunnerOnRunway = () => runners.find((p) => p.slot !== bot.slot && p.body.cx >= s2.pad.right + 12 && bomb.ready(p.slot, bot.w));
      // Hot-potato on the calm runway right of SinkPad 2 until Holders open C2 + Gale, then ONLY the fresh carrier leaps!
      let launched = false;
      prevX = bot.b.cx; stuck = 0;
      while (!boom()) {
        if (isCarrier()) {
          if (canLaunch() && bomb.left >= 1.6 && bot.b.cx >= c2.props.x - 70) { launched = true; break; }
          const mate = bomb.left < 2.5 ? readyRunnerOnRunway() : null;
          if (mate) {
            const dest = Math.max(s2.pad.right + 18, Math.min(c2.props.x - 28, mate.body.cx));
            bot.steer(Math.sign(dest - bot.b.cx));
            stuck = Math.abs(dest - bot.b.cx) > 20 && Math.abs(bot.b.cx - prevX) < 0.5 ? stuck + 1 : 0;
            if (stuck >= 3 && bot.p.grounded) { bot.jump = true; stuck = 0; }
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          } else {
            const d = Math.max(s2.pad.right + 20, c2.props.x - 38) - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            stuck = Math.abs(d) > 20 && Math.abs(bot.b.cx - prevX) < 0.5 ? stuck + 1 : 0;
            if (stuck >= 3 && bot.p.grounded) { bot.jump = true; stuck = 0; }
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          }
        } else {
          const carrier = bomb.by !== null ? bot.w.players[bomb.by] : null;
          if (carrier && holderHasBomb() && bot.role === runners.length - 1 && bomb.ready(bot.slot, bot.w)) {
            const dest = Math.max(s2.pad.right + 6, carrier.body.cx);
            if (Math.abs(dest - bot.b.cx) > 6) bot.steer(Math.sign(dest - bot.b.cx));
            stuck = 0;
          } else if (carrier && carrier.body.cx >= s2.pad.right + 12 && bomb.left < 2.5 && bomb.ready(bot.slot, bot.w)) {
            const dest = Math.max(s2.pad.right + 18, Math.min(c2.props.x - 28, carrier.body.cx));
            if (Math.abs(dest - bot.b.cx) > 6) bot.steer(Math.sign(dest - bot.b.cx));
            stuck = Math.abs(dest - bot.b.cx) > 20 && Math.abs(bot.b.cx - prevX) < 0.5 ? stuck + 1 : 0;
            if (stuck >= 3 && bot.p.grounded) { bot.jump = true; stuck = 0; }
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          } else {
            const d = waitLaunch - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            stuck = 0;
          }
        }
        prevX = bot.b.cx;
        yield;
      }
      if (launched) {
        yield* leapWindPit(bot, trenchX, landX + 20, floor);
        if (!boom()) yield* bot.hold(goalX, boom);
      } else {
        yield* bot.idle(bot.role * 0.24);
        yield* leapWindPit(bot, trenchX, landX + 20, floor);
      }
      yield* bot.go(gateX + 56 + bot.role * 16, { through: true });
    }
    void holderHasBomb;
  },
});
