import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { Echo } from '../entities/echo.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Gale } from '../entities/gale.ts';
import { Ice } from '../entities/ice.ts';
import { Laser } from '../entities/laser.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { Ration } from '../entities/ration.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd, lerpN, share } from '../level/scale.ts';
import { arrival, bridge, button, gate } from './parts.ts';
import type { Ref, Room } from './room.ts';

const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];
const tape = (bot: Bot, r: Ref) =>
  bot.w.entities.find((e): e is Echo => e instanceof Echo && e.props.rec === r('rec'))!;

function placeSinkPad(
  b: Parameters<Room['lay']>[0],
  wPx: number,
  emits: string,
  o: { need?: number; depth?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const x = b.x, y = b.y, depth = o.depth ?? 96;
  b.add(SinkPad, { x, y, w: wPx, emits, depth, ...o });
  b.add(Spikes, { x: x + 2, y: y + depth, w: wPx - 4, off: o.until });
  b.block(0, -(depth + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/** Walk along flat ground without ever jumping (critical under lasers, inside Ration zones, or past Sleeping Evil Levi). */
function* walkTo(bot: Bot, x: number, tol = 5, stop?: () => boolean): Script {
  for (let t = 0; t < 720 && !stop?.(); t++) {
    const d = x - bot.b.cx;
    if (Math.abs(d) <= tol && Math.abs(bot.b.vx) < 40 && bot.p.grounded) return;
    if (!(Math.abs(d) < 14 && Math.abs(bot.b.vx) > 95 && Math.sign(bot.b.vx) === Math.sign(d))) {
      if (Math.abs(d) > 2) bot.steer(Math.sign(d));
    }
    yield;
  }
}

/** Hold a flat ground spot without ever jumping. */
function* holdFlat(bot: Bot, x: number, until: () => boolean, tol = 6): Script {
  while (!until()) {
    const d = x - bot.b.cx;
    if (Math.abs(d) > tol && !(Math.abs(d) < 16 && Math.abs(bot.b.vx) > 90 && Math.sign(bot.b.vx) === Math.sign(d))) {
      bot.steer(Math.sign(d));
    }
    yield;
  }
}

/** Line up cleanly outside `rec` / `Ration` and wait until everyone is grounded on `floor`. */
function* flatLineUp(bot: Bot, x: number, floor: number): Script {
  yield* bot.lineUp(x);
  yield* bot.until(() => bot.w.players.every((p) => !p.present || (p.grounded && p.body.bottom >= floor - 2)));
  yield* bot.sync();
}

/** Front bot taps the compact 1-person `rec` plate while everyone else is already inside the Echo frame. */
function* startTape(bot: Bot, r: Ref, t: Echo): Script {
  const recX = bot.at(r('rec'));
  yield* flatLineUp(bot, recX - 44, bot.floorAt(r('rec')));
  yield* bot.until(() => t.mode !== 'rec');
  yield* bot.sync();
  if (bot.role === 0) {
    yield* walkTo(bot, recX, 6, () => t.mode === 'rec');
  } else {
    yield* bot.until(() => t.mode === 'rec');
  }
}

/** Boop an awake Evil Levi on his fluffy head so he sits dizzy (+2 weight) on the scale. */
function* boopLevi(bot: Bot, levi: EvilLevi, stop: () => boolean): Script {
  while (!levi.daze && !stop()) {
    const d = levi.x - bot.b.cx;
    if (bot.p.grounded) {
      if (Math.abs(d) > 84) {
        bot.steer(Math.sign(d));
      } else {
        bot.jump = true;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      }
    } else {
      bot.jump = bot.b.vy < 0 && bot.b.bottom > levi.props.y - 68;
      if (Math.abs(d) > 4) bot.steer(Math.sign(d));
    }
    yield;
  }
}

/**
 * 1. Double-Booked (`{ echo, hold }`):
 * Compact 1-person `rec` -> Pad A (`k = share(n, 0.6)`) -> Pad B (`k`) -> permanent Gate (`a & b`).
 * Since `2k > n` for all 2–7p, you must film `k` people standing still on Pad A, then stand still on Pad B
 * while your Echoes hold Pad A.
 */
export const doubleBooked = (): Room => ({
  lay(b, r) {
    const k = share(b.n, 0.6);
    const echoX = b.x, y0 = b.y;
    b.flatPx(crowd(b.n, 1.4));
    b.sign('TAKE 1: ACTION!', -0.4, 3.6);
    button(b, r('rec'), 1, { live: true, w: 48 }).flat(1.4);
    b.sign('HOLD MARK A!', -0.2, 3.6);
    button(b, r('a'), k, { stop: true }).flat(2.4);
    b.sign('TAKE 2: MARK B!', -0.3, 3.6);
    button(b, r('b'), k, { stop: true }).flat(1.4);
    b.add(Echo, { x: echoX, y: y0 - 330, w: b.x - echoX, h: 340, seconds: lerpN(b.n, 5.8, 6.8), rec: r('rec') });
    gate(b, `${r('a')} & ${r('b')}`, r('gate'), { stay: true });
    b.sign('PRINT IT!', 0.2, 3.2).flat(2.4);
  },
  *solve(bot, r) {
    const k = share(bot.n, 0.6);
    const t = tape(bot, r);
    const recX = bot.at(r('rec')), aX = bot.at(r('a')), bX = bot.at(r('b')), gateX = bot.at(r('gate'));
    const door = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === gateX - 16)!;
    const open = () => door.state.gone;

    while (!open()) {
      yield* startTape(bot, r, t);
      if (bot.role < k) {
        const spotA = aX + ((k - 1) / 2 - bot.role) * 32;
        yield* holdFlat(bot, spotA, () => t.mode === 'play' || open());
        const spotB = bX + ((k - 1) / 2 - bot.role) * 32;
        yield* holdFlat(bot, spotB, () => open() || t.mode !== 'play');
      } else {
        const waitX = recX + 52 + (bot.role - k) * 30;
        yield* holdFlat(bot, waitX, () => open() || t.mode === 'idle');
      }
      yield;
    }
    yield* bot.idle(0.25 + bot.role * 0.08);
    yield* bot.go(gateX + 64, { through: true });
  },
});

/**
 * 2. Ghost Umbrella (`{ echo, hold }`):
 * A SinkPad shuts off a downward Laser curtain under a 3.3t ceiling while teammates pose directly beneath
 * each nozzle during recording. Because Echoes never trigger SinkPads (only live dynamic riders do!),
 * the SinkPad holders can only cross once their teammates' Echoes block every laser at `y0 - 36`.
 */
export const ghostUmbrella = (): Room => {
  const PITCH = 38;
  const beamCount = (n: number) => (n === 2 ? 1 : n === 3 ? 2 : n <= 5 ? 3 : 4);
  const sinkCount = (n: number) => (n <= 4 ? 1 : 2);
  return {
    lay(b, r) {
      const beams = beamCount(b.n), sinkNeed = sinkCount(b.n);
      const sinkW = sinkNeed === 1 ? 64 : 96;
      const waitGap = Math.max(3.0, (b.n - sinkNeed) * 0.9);
      const curtainW = (beams - 1) * PITCH + 48;
      const echoX = b.x, yTop = b.y;

      b.flatPx(crowd(b.n, 1.3));
      b.sign('STUNT DOUBLE\nREHEARSAL!', -0.5, 3.6);
      button(b, r('rec'), 1, { live: true, w: 48 }).flat(1.2);
      b.sign('KILL LASERS!', -0.2, 3.4);
      b.mark(r('sink'), sinkW / 2);
      placeSinkPad(b, sinkW, r('safe'), {
        need: sinkNeed, depth: 96, sinkSpeed: 12, perRider: 2, riseSpeed: 120, linger: 0.15, until: r('done'),
      });
      // Slight 24px step-down right after SinkPad so crossing teammates never snag on a 3px sunken lip.
      b.risePx(-24);
      const y0 = b.y;
      b.flat(waitGap);

      // 3.3t solid ceiling with downward laser curtain
      const curtainX = b.x;
      b.block(0, 30, curtainW / TILE, 30 - 3.3);
      b.sign('POSE UNDER\nTHE BEAMS!', -0.3, 5.2);
      for (let i = 0; i < beams; i++) {
        const lx = curtainX + 24 + i * PITCH;
        b.add(Laser, { x: lx, y: y0 - 3.3 * TILE + 10, aim: 'down', range: 200, off: `${r('safe')} | ${r('done')}` });
        if (i === 0) b.mark(r('beam0'), 24);
      }
      b.flatPx(curtainW).mark(r('beamEnd')).flat(0.8);
      b.sign('AND... SCENE!', 0.0, 3.4);
      arrival(b, r('done')).flat(1.4);
      b.add(Echo, { x: echoX, y: yTop - 330, w: b.x - echoX, h: 380, seconds: lerpN(b.n, 5.8, 6.8), rec: r('rec') });
    },
    *solve(bot, r) {
      const beams = beamCount(bot.n), sinkNeed = sinkCount(bot.n);
      const t = tape(bot, r);
      const sinkX = bot.at(r('sink')), beam0 = bot.at(r('beam0')), beamEnd = bot.at(r('beamEnd'));
      const doneX = bot.at(r('done')), y0 = bot.floorAt(r('beam0'));
      const done = () => bot.on(r('done'));
      const lasers = bot.w.entities.filter(
        (e): e is Laser => e instanceof Laser && e.props.aim === 'down' && e.props.x >= beam0 - 4 && e.props.x <= beamEnd + 4,
      );
      const allShort = () => lasers.length === beams && lasers.every((l) => l.short(y0 - PLAYER.h));

      const isHolder = bot.role >= bot.n - sinkNeed;
      const isPoseur = bot.role < beams;
      const farX = doneX + ((bot.n - 1) / 2 - bot.role) * 28 + 16;

      yield* startTape(bot, r, t);

      if (isHolder) {
        const hIdx = bot.role - (bot.n - sinkNeed);
        const sinkSpot = sinkX + ((sinkNeed - 1) / 2 - hIdx) * 32;
        const othersPast = () =>
          Array.from({ length: bot.n - sinkNeed }, (_, i) => who(bot, i)).every((p) => p.body.cx > beamEnd + 16);

        // Hold SinkPad down until all non-holders have posed and cleared past the laser curtain.
        yield* holdFlat(bot, sinkSpot, () => done() || (t.mode === 'rec' && t.left < 1.2 && othersPast()) || t.mode === 'play');
        // Hop out of the sunken SinkPad to a safe staging spot well left of Laser 0!
        const waitX = beam0 - 44 - hIdx * 34;
        yield* bot.go(sinkX + 52, { tol: 12, max: 2.5 });
        yield* walkTo(bot, waitX, 6, done);
        while (!done()) {
          yield* holdFlat(bot, waitX, () => done() || (t.mode === 'play' && allShort() && t.left > 1.8));
          if (done()) break;
          // Stroll safely underneath every Ghost Umbrella (zero jumps!).
          yield* walkTo(bot, farX, 6, done);
          yield;
        }
      } else if (isPoseur) {
        const nozzleX = beam0 + (beams - 1 - bot.role) * PITCH;
        const waitX = beam0 - 34 - bot.role * 30;
        yield* bot.go(waitX, { tol: 8, max: 3 });
        yield* holdFlat(bot, waitX, () => bot.on(r('safe')) || done());
        // Pose dead-center beneath our assigned nozzle while recording!
        yield* holdFlat(bot, nozzleX, () => done() || (t.mode === 'rec' && t.left < 1.15) || t.mode === 'play', 3);
        // Step past the laser curtain before the tape rewinds, while SinkPad is still held.
        yield* walkTo(bot, farX, 6, done);
        yield* holdFlat(bot, farX, done);
      } else {
        const waitX = beam0 - 34 - bot.role * 30;
        yield* bot.go(waitX, { tol: 8, max: 3 });
        yield* holdFlat(bot, waitX, () => bot.on(r('safe')) || done());
        yield* walkTo(bot, farX, 6, done);
        yield* holdFlat(bot, farX, done);
      }
      yield* bot.idle(0.2);
    },
  };
};

/**
 * 3. Against the Tape (`{ echo, wind, hold }`):
 * Film `h = share(n, 0.5)` players standing still on the bridge switch `br` (`4.8t` bridge `br | done`),
 * then huddle ALL `n` live players shoulder-to-shoulder through `Gale({ dir: -1, need: n, off: done })` to hit `done`!
 */
export const againstTheTape = (): Room => ({
  lay(b, r) {
    const h = share(b.n, 0.5);
    const gapToBridge = Math.max(2.6, b.n * 0.65);
    const echoX = b.x, y0 = b.y;
    b.flatPx(crowd(b.n, 1.3));
    b.sign('FILM THE\nBRIDGE CREW!', -0.5, 3.6);
    button(b, r('rec'), 1, { live: true, w: 48 }).flat(1.2);
    b.sign('HOLD FOR CAMERA!', -0.3, 3.6);
    button(b, r('br'), h, { stop: true }).flat(gapToBridge);
    const bridgeX = b.x;
    b.mark(r('bridge'));
    b.sign('WIND MACHINE!\nHUDDLE UP!', 0.8, 4.4);
    bridge(b, 4.8, `${r('br')} | ${r('done')}`);
    b.flat(1.5);
    b.sign('CUT!!', 0.0, 3.2);
    button(b, r('done'), 1, { latch: true, w: 56 }).flat(1.8);
    // Gale begins 1.0t past the pit lip so anyone blindly holding right without the bridge falls straight in!
    b.add(Gale, { x: bridgeX + TILE, y: y0 - 260, w: b.x - bridgeX - TILE - 30, h: 270, need: b.n, dir: -1, off: r('done') });
    b.add(Echo, { x: echoX, y: y0 - 330, w: b.x - echoX, h: 340, seconds: lerpN(b.n, 8.0, 9.6), rec: r('rec') });
    b.flat(1.5);
  },
  *solve(bot, r) {
    const h = share(bot.n, 0.5);
    const t = tape(bot, r);
    const brX = bot.at(r('br')), bridgeX = bot.at(r('bridge')), doneX = bot.at(r('done'));
    const done = () => bot.on(r('done'));
    const slab = bot.w.entities.find(
      (e): e is Mover => e instanceof Mover && e.props.look === 'platform' && e.props.when === `${r('br')} | ${r('done')}`,
    )!.slab;
    const bridgeOut = () => slab.x >= bridgeX - 2;

    while (!done()) {
      yield* startTape(bot, r, t);

      if (bot.role >= bot.n - h) {
        const idx = bot.role - (bot.n - h);
        const brSpot = brX + ((h - 1) / 2 - idx) * 32;
        yield* holdFlat(bot, brSpot, () => t.mode === 'play' || done());
      } else {
        const stageX = bridgeX - 28 - bot.role * 30;
        yield* holdFlat(bot, stageX, () => t.mode === 'play' || done());
      }
      if (done()) break;

      yield* bot.lineUp(bridgeX - 26, undefined, 30);
      yield* bot.until(() => done() || (t.mode === 'play' && bot.on(r('br')) && bridgeOut() && t.left > 4.0));
      yield* bot.sync();
      if (done()) break;

      while (!done() && (bridgeOut() || bot.b.cx > bridgeX + 4.8 * TILE)) {
        bot.right = true;
        yield;
      }
      yield;
    }
    yield* bot.idle(0.2);
    yield* bot.go(doneX + 60, { through: true });
  },
});

/**
 * 4. Ghost Elevator (`{ echo, ride, hold, ration }`):
 * A recessed 36px-deep Updraft shaft (`when: fan, speed: 270`) powered by a SinkPad (`need: n <= 4 ? 1 : 2`)
 * beneath a `5.4t` (216px) Upper Deck, guarded by a tight `Ration` jump budget!
 * A 36px step-down right after the SinkPad lets flyers and holders walk smoothly off the SinkPad with 0 jumps.
 * Film the flyers standing still at the bottom (`y1 + 36`, so `echo.y === y1`!) before floating up;
 * then the SinkPad holders step off the dead fan, walk horizontally onto their waiting Echo's head (`0 jumps!`),
 * and ride the kinematic Ghost Elevator up to `arrival(allUp)`!
 */
export const ghostElevator = (): Room => {
  const UP = 5.4 * TILE; // 216px
  const RECESS = PLAYER.h; // 36px -> echo head flush with y1!
  const STEP_DOWN = 36; // lets players walk off the sunken SinkPad with 0 jumps!
  const sinkCount = (n: number) => (n <= 4 ? 1 : 2);
  return {
    lay(b, r) {
      const sinkNeed = sinkCount(b.n);
      const flyers = b.n - sinkNeed;
      const sinkW = sinkNeed === 1 ? 64 : 96;
      const shaftW = Math.max(108, flyers * 34 + 34);
      const echoX = b.x;

      b.flatPx(crowd(b.n, 1.3));
      const lineX = b.mark(r('line')).x;
      b.flat(0.6);
      b.sign('QUIET ON SET!\nSAVE YOUR JUMPS!', -0.6, 3.8);
      button(b, r('rec'), 1, { live: true, w: 48 }).flat(1.0);
      b.mark(r('sink'), sinkW / 2);
      placeSinkPad(b, sinkW, r('fan'), {
        need: sinkNeed, depth: 96, sinkSpeed: 12, perRider: 2, riseSpeed: 120, linger: 0.25, until: r('allUp'),
      });

      // Step down 36px to the shaft staging floor y1 so SinkPad exit needs 0 jumps!
      b.risePx(-STEP_DOWN);
      b.sign('WAIT IN SHAFT\nFOR YOUR GHOST!', 0.4, 3.8);
      b.flat(1.8).mark(r('shaft'));

      // 36px-deep recessed Updraft shaft (yPit = y1 + 36 -> flyer heads flush with y1!)
      const shaftX = b.x;
      b.risePx(-RECESS);
      const yPit = b.y;
      b.add(Updraft, { x: shaftX + 2, y: yPit, w: shaftW - 4, h: UP + RECESS + 64, when: r('fan'), speed: 270 });
      b.flatPx(shaftW);

      // 5.4t Upper Deck above y1 + arrival(allUp) + Zero-G Hollywood Spotlight on clear!
      b.risePx(UP + RECESS).mark(r('deck'));
      const deckX = b.x;
      const yDeck = b.y;
      b.sign('VIP CRANE SHOT!', 0.2, 3.6);
      b.flat(1.4);
      arrival(b, r('allUp')).flat(1.5);
      b.add(MoonZone, {
        x: deckX, y: yDeck - Math.round(4.2 * TILE), w: b.x - deckX, h: Math.round(4.2 * TILE),
        gravity: 0.45, when: r('allUp'),
      });

      b.add(Echo, { x: echoX, y: yDeck - 180, w: b.x - echoX, h: (yPit + 24) - (yDeck - 180), seconds: lerpN(b.n, 6.8, 7.8), rec: r('rec') });
      b.add(Ration, { x: lineX, y: yDeck - 200, w: b.x - lineX, h: (yPit + 32) - (yDeck - 200), jumps: b.n <= 3 ? 2 : 3, off: r('allUp') });
    },
    *solve(bot, r) {
      const sinkNeed = sinkCount(bot.n);
      const flyers = bot.n - sinkNeed;
      const t = tape(bot, r);
      const lineX = bot.at(r('line')), recX = bot.at(r('rec')), sinkX = bot.at(r('sink'));
      const shaftX = bot.at(r('shaft')), deckX = bot.at(r('deck')), allUpX = bot.at(r('allUp'));
      const yTop = bot.floorAt(r('rec')), y1 = bot.floorAt(r('shaft')), yPit = y1 + RECESS, yDeck = y1 - UP;
      const allUp = () => bot.on(r('allUp'));
      const isHolder = bot.role >= flyers;

      yield* flatLineUp(bot, lineX - 24, yTop);
      yield* bot.until(() => t.mode !== 'rec');
      yield* bot.sync();
      if (bot.role === 0) {
        yield* walkTo(bot, recX, 6, () => t.mode === 'rec');
      } else {
        yield* bot.until(() => t.mode === 'rec');
      }

      if (!isHolder) {
        const spotX = shaftX + 16 + (flyers - 1 - bot.role) * 32;
        const deckSpot = allUpX + ((bot.n - 1) / 2 - bot.role) * 28 + 14;
        yield* walkTo(bot, spotX, 4, () => bot.on(r('fan')) || allUp());
        yield* holdFlat(bot, spotX, () => bot.on(r('fan')) || allUp(), 3);
        while ((bot.b.bottom > yDeck + 2 || bot.b.cx < deckX + 12) && !allUp()) {
          if (bot.b.bottom > yDeck - 10) {
            const d = spotX - bot.b.cx;
            if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          } else {
            bot.right = true;
          }
          yield;
        }
        yield* walkTo(bot, deckSpot, 6, allUp);
        yield* holdFlat(bot, deckSpot, allUp);
      } else {
        const hIdx = bot.role - flyers;
        const waitLeft = sinkX - 46 - hIdx * 32;
        const sinkSpot = sinkX + ((sinkNeed - 1) / 2 - hIdx) * 32;
        const stageX = shaftX - 24 - hIdx * 34;
        const deckSpot = allUpX + ((bot.n - 1) / 2 - bot.role) * 28 + 14;

        const flyersInPit = () =>
          Array.from({ length: flyers }, (_, i) => who(bot, i)).every(
            (p) => p.grounded && p.body.bottom >= yPit - 2 && p.body.cx >= shaftX + 6,
          );
        const flyersOnDeck = () =>
          Array.from({ length: flyers }, (_, i) => who(bot, i)).every(
            (p) => p.grounded && p.body.bottom <= yDeck + 4 && p.body.cx >= deckX + 12,
          );

        yield* holdFlat(bot, waitLeft, () => flyersInPit() || allUp());
        // Let flyers wait 1.4s still at yPit so their Echoes dock flush at y1!
        yield* bot.idle(1.4);
        yield* holdFlat(bot, sinkSpot, () => flyersOnDeck() || t.mode === 'play' || allUp());
        // Walk right off SinkPad onto y1 (0 jumps!) and stage at the shaft lip!
        yield* walkTo(bot, stageX, 6, allUp);

        const myFlyerSlot = who(bot, flyers - 1 - (sinkNeed - 1 - hIdx)).slot;
        const myEcho = () => {
          const idx = t.takes.findIndex((tk) => tk.slot === myFlyerSlot);
          return idx >= 0 ? t.figures[idx] : undefined;
        };
        const bridgeEcho = () => {
          const idx = t.takes.findIndex((tk) => tk.slot === who(bot, flyers - 1).slot);
          return idx >= 0 ? t.figures[idx] : undefined;
        };
        const readyToBoard = () => {
          if (t.mode !== 'play') return false;
          const f = myEcho(), b0 = bridgeEcho();
          if (!f?.active || !b0?.active) return false;
          return Math.abs(f.y - y1) <= 2 && Math.abs(b0.y - y1) <= 2 && f.cx >= shaftX + 8 && f.cx <= shaftX + 64;
        };

        while (!allUp()) {
          if (bot.b.bottom <= yDeck + 2 && bot.b.cx >= deckX + 4) {
            yield* walkTo(bot, deckSpot, 6, allUp);
            yield* holdFlat(bot, deckSpot, allUp);
            break;
          }
          yield* holdFlat(bot, stageX, () => readyToBoard() || allUp());
          if (allUp()) break;

          bot.perched = true;
          while (!allUp()) {
            const f = myEcho();
            if (!f?.active) break;
            if (bot.b.bottom <= yDeck + 2 && bot.b.cx >= deckX + 8) {
              bot.perched = false;
              break;
            }
            if (bot.b.bottom > y1 + 8) { bot.perched = false; break; }
            if (bot.b.bottom <= yDeck - 4 && bot.b.cx >= deckX - 18) {
              bot.right = true;
            } else {
              const d = f.cx - bot.b.cx;
              if (Math.abs(d) > 4) bot.steer(Math.sign(d));
            }
            yield;
          }
          yield;
        }
      }
      yield* bot.idle(0.2);
    },
  };
};

/**
 * 5. Party of Nine (`{ echo, count }`):
 * A compact exact-weight scale (`need: 2 * n + 2, stop: true`) patrolled by Evil Levi.
 * Film everyone standing on the scale floor (`y = y0`) while Levi is dizzy, then stand with your Echoes
 * AND boop Evil Levi (+2 weight when sitting dizzy!) on the scale to open the permanent Gate!
 */
export const partyOfNine = (): Room => ({
  lay(b, r) {
    const scaleW = Math.max(200, b.n * 38 + 72);
    const echoX = b.x, y0 = b.y;

    b.flatPx(crowd(b.n, 1.3));
    b.sign('CASTING CALL!\nEVERYBODY IN!', -0.5, 3.6);
    button(b, r('rec'), 1, { live: true, w: 48 }).flat(1.5);
    const scaleX = b.x;
    b.sign(`PARTY OF ${b.n * 2 + 2}!\nBOOP LEVI = +2!`, Math.max(0.2, scaleW / (2 * TILE) - 1.9), 4.4);
    b.add(Button, { x: scaleX, y: y0, w: scaleW, need: b.n * 2 + 2, exact: true, stop: true, emits: r('full') });
    b.mark(r('scaleL')).mark(r('scale'), scaleW / 2).mark(r('scaleR'), scaleW);
    b.flatPx(scaleW);
    b.add(EvilLevi, { x: scaleX + 24, to: scaleX + scaleW - 24, y: y0, startX: scaleX + scaleW * 0.62 });
    b.flat(1.2);
    b.add(Echo, { x: echoX, y: y0 - 330, w: b.x - echoX, h: 340, seconds: lerpN(b.n, 6.2, 7.6), rec: r('rec') });
    gate(b, r('full'), r('gate'), { stay: true });
    b.sign("THAT'S A WRAP!", 0.3, 3.4);
    b.add(Ice, { x: b.x + Math.round(0.4 * TILE), y: y0, w: Math.round(1.8 * TILE) }).flat(2.6);
  },
  *solve(bot, r) {
    const t = tape(bot, r);
    const scaleL = bot.at(r('scaleL')), scaleR = bot.at(r('scaleR')), gateX = bot.at(r('gate'));
    const y0 = bot.floorAt(r('rec'));
    const door = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === gateX - 16)!;
    const levi = bot.w.entities.find(
      (e): e is EvilLevi => e instanceof EvilLevi && e.props.x >= scaleL && e.props.to <= scaleR,
    )!;
    const open = () => door.state.gone;

    yield* startTape(bot, r, t);

    // Reserve dedicated non-overlapping ground slots on the scale: role 0 gets right end, roles 1..n-1 get left..mid!
    const mySpot = bot.role === 0
      ? scaleR - 24
      : scaleL + 22 + (bot.n - 1 - bot.role) * 34;

    if (bot.role === 0) {
      while (!open()) {
        if (!levi.daze) {
          yield* boopLevi(bot, levi, open);
        } else if (bot.p.grounded && bot.b.bottom < y0 - 2) {
          // Never stay perched on a teammate's head (an Echo filmed at y0 - 36 won't count on the scale!).
          bot.right = true;
          yield;
        } else {
          // Stand on the ground on our own spot (or near Levi without overlapping teammates) so Levi stays dazed.
          const targetX = Math.abs(levi.x - mySpot) < 40 ? mySpot : Math.min(scaleR - 22, Math.max(scaleL + 22 + (bot.n - 1) * 34, levi.x));
          const d = targetX - bot.b.cx;
          if (Math.abs(d) > 6 && !(Math.abs(d) < 16 && Math.abs(bot.b.vx) > 90 && Math.sign(bot.b.vx) === Math.sign(d))) {
            bot.steer(Math.sign(d));
          }
          yield;
        }
      }
    } else {
      const waitX = scaleL - 26 - (bot.role - 1) * 28;
      yield* holdFlat(bot, waitX, () => levi.daze > 0 || open());
      while (!open()) {
        if (!levi.daze && Math.abs(bot.b.cx - levi.x) < 62 && bot.p.grounded) {
          bot.jump = true;
          bot.steer(bot.b.cx < levi.x ? -1 : 1);
          yield;
        } else if (bot.p.grounded && bot.b.bottom < y0 - 2) {
          bot.left = true;
          yield;
        } else {
          const d = mySpot - bot.b.cx;
          if (Math.abs(d) > 6 && !(Math.abs(d) < 16 && Math.abs(bot.b.vx) > 90 && Math.sign(bot.b.vx) === Math.sign(d))) {
            bot.steer(Math.sign(d));
          }
          yield;
        }
      }
    }
    yield* bot.idle(0.2 + bot.role * 0.08);
    yield* bot.go(gateX + 64, { through: true });
  },
});

/**
 * 6. Phantom Bounce (`{ echo, crate, hold }`):
 * Heavy Trampoline Crate (`Box({ bouncy: true, need: k })`) bounces `k = share(n, 0.6)` players onto the
 * `5.4t` Left Balcony (`a`) while filming; then push the crate silently (`0 jumps!`) past Sleeping Evil Levi
 * to the `5.4t` Right Balcony (`b`) and bounce onto `b` while your Echoes spring `5.4t` off thin air onto `a`
 * to open the Toothed Crusher Gate (`a & b, stay: true`)!
 */
export const phantomBounce = (): Room => {
  const UP = 5.4;
  return {
    lay(b, r) {
      const k = share(b.n, 0.6);
      const padW = Math.max(56, k * 36 + 16);
      const balcW = Math.max(3.2 * TILE, padW + 32);
      const crateOffset = Math.round(balcW / 2 - 48);
      // Generous runway between `rec` and Left Balcony so all players fit behind crate without ever touching `rec`.
      const recGap = Math.max(3.0 * TILE, b.n * 32 - crateOffset + 72);
      const echoX = b.x, y0 = b.y;

      b.flatPx(crowd(b.n, 1.3));
      b.sign('FINAL TAKE!\nBOUNCE LEFT FIRST!', -0.6, 3.8);
      button(b, r('rec'), 1, { live: true, w: 48 }).flatPx(recGap);

      // Left Balcony (5.4t, one-way) + Pad A + Trampoline Crate
      const balcAX = b.x;
      b.block(0, UP, balcW / TILE, 0.45, true);
      b.sign('TAKE 1: GHOST CREW', 0.1, UP + 3.0);
      const padAX = balcAX + Math.round((balcW - padW) / 2);
      b.add(Button, { x: padAX, y: y0 - UP * TILE, w: padW, emits: r('a'), need: k });
      b.mark(r('a'), padAX - balcAX + padW / 2).mark(r('balcA'));
      const crateX = balcAX + crateOffset;
      b.mark(r('crate'), crateOffset);
      b.add(Box, { x: crateX, y: y0, w: 96, h: 60, bouncy: true, need: k });
      b.flatPx(balcW);

      // Quiet middle corridor patrolled by Sleeping Evil Levi (with safe jump buffers on both ends)
      b.flat(1.5);
      const leviX = b.x, leviSpan = 3.6 * TILE;
      b.sign("SHHH! STAR'S\nNAPPING! PUSH!", 0.1, 3.4);
      b.add(EvilLevi, { x: leviX, to: leviX + leviSpan, y: y0, startX: leviX + leviSpan / 2, sleep: true });
      b.mark(r('levi'), leviSpan / 2).mark(r('leviTo'), leviSpan);
      b.flatPx(leviSpan).flat(2.2);

      // Right Balcony (5.4t, one-way) + Pad B
      const balcBX = b.x;
      b.block(0, UP, balcW / TILE, 0.45, true);
      b.sign('TAKE 2: LIVE CREW', 0.1, UP + 3.0);
      const padBX = balcBX + Math.round((balcW - padW) / 2);
      b.add(Button, { x: padBX, y: y0 - UP * TILE, w: padW, emits: r('b'), need: k });
      b.mark(r('b'), padBX - balcBX + padW / 2).mark(r('balcB'));
      b.flatPx(balcW).flat(0.8);

      b.add(Echo, { x: echoX, y: y0 - 10.6 * TILE, w: b.x - echoX, h: 10.9 * TILE, seconds: lerpN(b.n, 7.6, 11.2), rec: r('rec') });
      gate(b, `${r('a')} & ${r('b')}`, r('gate'), { stay: true, crush: true }).flat(2.4);
    },
    *solve(bot, r) {
      const k = share(bot.n, 0.6);
      const t = tape(bot, r);
      const padA = bot.at(r('a'));
      const crateStart = bot.at(r('crate')), leviTo = bot.at(r('leviTo'));
      const padB = bot.at(r('b')), gateX = bot.at(r('gate'));
      const floor = bot.floorAt(r('rec')), balcY = floor - UP * TILE;
      const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const door = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === gateX - 16)!;
      const open = () => door.state.gone;

      const onA = (p: typeof bot.p) => p.grounded && p.body.bottom <= balcY + 4 && p.body.cx < leviTo - 80;
      const onB = (p: typeof bot.p) => p.grounded && p.body.bottom <= balcY + 4 && p.body.cx > leviTo + 40;

      /** Walk silently up to the left side of the Trampoline Crate, hop onto it, and ride the -940 launch onto the target balcony! */
      const bounceOnto = function* (targetX: number, stop: () => boolean, minJumpX = -Infinity): Script {
        while (bot.b.bottom > balcY + 4 && !stop()) {
          if (bot.p.grounded && bot.b.bottom < floor - 2) {
            // Stepped onto a teammate's head while waiting on the floor: step off immediately!
            bot.left = true;
            yield;
            continue;
          }
          if (bot.p.grounded && bot.b.bottom >= floor - 2) {
            const approach = Math.max(minJumpX, crate.x - 20);
            if (Math.abs(bot.b.cx - approach) > 10 || bot.b.cx < minJumpX) yield* walkTo(bot, approach, 6, stop);
            if (stop()) return;
            if (bot.b.cx < minJumpX) { bot.right = true; yield; continue; }
            bot.jump = true;
            yield;
            for (let ticks = 0; ticks < 38 && bot.b.vy > -750 && !stop(); ticks++) {
              bot.jump = bot.b.vy < 0;
              bot.steer(Math.sign(crate.cx - bot.b.cx));
              yield;
            }
          }
          while ((!bot.p.grounded || bot.b.vy < 0) && !stop()) {
            const d = targetX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
          yield;
        }
      };

      const recSafe = bot.at(r('rec')) + 64;
      /** Push the crate silently on the floor (0 jumps), stepping off any teammate's head without touching `rec`. */
      const silentHeave = function* (done: () => boolean): Script {
        while (!done()) {
          if (bot.p.grounded && bot.b.bottom < floor - 2) {
            bot.steer(bot.b.cx > recSafe ? -1 : 1);
          } else {
            bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
          }
          yield;
        }
      };

      // --- Phase 1: Film `k` players bouncing onto Left Balcony (`a`) ---
      yield* startTape(bot, r, t);

      if (bot.role < k) {
        const spotA = padA + ((k - 1) / 2 - bot.role) * 35;
        const ahead = Array.from({ length: bot.role }, (_, i) => who(bot, i));
        if (bot.role > 0) {
          const waitSpot = crate.x - 26 - bot.role * 30;
          yield* holdFlat(bot, waitSpot, () => ahead.every((p) => onA(p) && Math.abs(p.body.bottom - balcY) <= 2) || t.mode === 'play' || open());
        }
        yield* bounceOnto(spotA, () => t.mode === 'play' || open());
        while (t.mode !== 'play' && !open()) {
          if (bot.p.grounded && bot.b.bottom < balcY - 2) {
            // Never record perched on a teammate's head (Echoes at balcY - 36 won't press Pad A!).
            const d = spotA - bot.b.cx;
            bot.steer(Math.abs(d) > 8 ? Math.sign(d) : (bot.role < k / 2 ? 1 : -1));
          } else {
            const d = spotA - bot.b.cx;
            if (Math.abs(d) > 6 && !(Math.abs(d) < 16 && Math.abs(bot.b.vx) > 90 && Math.sign(bot.b.vx) === Math.sign(d))) {
              bot.steer(Math.sign(d));
            }
          }
          yield;
        }

        // Stagger dropping off the LEFT edge of Left Balcony; steer right once clear of the lip so nobody touches `rec`!
        yield* bot.idle((k - 1 - bot.role) * 0.25);
        const balcLeft = bot.at(r('balcA'));
        while (bot.b.bottom < floor - 2 && !open()) {
          if (bot.b.bottom <= balcY + 6) {
            bot.left = true;
          } else if (bot.p.grounded && bot.b.bottom < floor - 2) {
            bot.steer(bot.b.cx > recSafe ? -1 : 1);
          } else if (bot.b.cx < crate.x - 18) {
            bot.right = true;
          } else if (bot.b.cx > balcLeft - 8) {
            bot.left = true;
          }
          yield;
        }
      } else {
        // Extra players (`n - k`): wait safely right of `rec` during recording, then help heave the crate right!
        const idx = bot.role - k;
        const waitRec = recSafe + 14 + idx * 30;
        yield* holdFlat(bot, waitRec, () => t.mode === 'play' || open());
      }

      // --- Phase 2: All players silently heave the Trampoline Crate past Sleeping Evil Levi to Right Balcony (`b`) ---
      yield* silentHeave(() => crate.cx >= padB - 4 || open());

      // --- Phase 3: Bounce off the crate in actual rightmost-first order (never blocked, never near Sleeping Evil Levi!) ---
      const inFrontOnFloor = () =>
        bot.w.players.some(
          (p) => p !== bot.p && p.present && !onB(p) && p.body.cx < crate.right + 10 && p.body.bottom >= floor - 90 && p.body.cx > bot.b.cx + 2,
        );
      while (inFrontOnFloor() && !open()) {
        // Gently close up behind whoever is ahead without jumping.
        if (bot.p.grounded && bot.b.bottom < floor - 2) bot.left = true;
        else if (bot.b.cx < crate.x - 40) bot.right = true;
        yield;
      }

      if (bot.role < k) {
        const spotB = padB + ((k - 1) / 2 - bot.role) * 34;
        yield* bounceOnto(spotB, open, leviTo + 60);
        yield* holdFlat(bot, spotB, open);
        while (bot.b.bottom < floor - 2) { bot.right = true; yield; }
      } else {
        // Extra players launch over the crate and drop off the right side of Right Balcony to wait by the gate!
        const idx = bot.role - k;
        const waitGate = gateX - 42 - idx * 32;
        yield* bounceOnto(waitGate, () => bot.b.cx >= crate.right + 20 || open(), leviTo + 60);
        while (bot.b.bottom < floor - 2 && !open()) { bot.right = true; yield; }
        yield* holdFlat(bot, waitGate, open);
      }

      yield* bot.idle(0.2 + bot.role * 0.08);
      yield* bot.go(gateX + 64, { through: true });
    },
  };
};
