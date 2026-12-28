import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Ball } from '../entities/ball.ts';
import { Box } from '../entities/box.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { Drum } from '../entities/drum.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Hoop } from '../entities/hoop.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd } from '../level/scale.ts';
import { heave } from './crates.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

const R = 22, RING = 104, SINK_DEPTH = 80;
const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

function placeSinkPad(
  b: Parameters<Room['lay']>[0],
  wPx: number,
  emits: string,
  o: { need?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const x = b.x, y = b.y;
  b.add(SinkPad, { x, y, w: wPx, emits, depth: SINK_DEPTH, ...o });
  b.add(Spikes, { x: x + 2, y: y + SINK_DEPTH, w: wPx - 4, off: o.until });
  b.block(0, -(SINK_DEPTH + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/** Float up an updraft shaft at `shaftCx` until feet are above `targetY`, then steer onto `landX`. */
function* rideShaft(bot: Bot, shaftCx: number, targetY: number, landX: number, stop: () => boolean): Script {
  while (bot.b.bottom > targetY + 2 && !stop()) {
    const d = shaftCx - bot.b.cx;
    if (Math.abs(d) > 6) bot.steer(Math.sign(d));
    yield;
  }
  while ((!bot.p.grounded || bot.b.bottom > targetY + 4) && !stop()) {
    const d = landX - bot.b.cx;
    if (Math.abs(d) > 5) bot.steer(Math.sign(d));
    yield;
  }
}

/**
 * Sky Leapfrog: two-stage leapfrog air shafts. Half the crew stands on Ground Pad A to open Hatch 1 and power
 * Fan 1, lifting the other half onto the 5.5t Mid Deck. From Mid Deck Pad B they open Hatch 2 and power Fan 2
 * past a solid divider wall so the ground crew rides all the way to the 8.4t Penthouse to hit the Master Latch!
 */
export const skyLeapfrog = (): Room => {
  const low = (n: number) => Math.floor(n / 2);
  const high = (n: number) => Math.ceil(n / 2);
  return {
    lay(b, r) {
      const aNeed = low(b.n), bNeed = high(b.n);
      const padAW = Math.max(56, aNeed * 34 + 12);
      const padBW = Math.max(56, bNeed * 34 + 12);
      b.flat(0.6);
      const x0 = b.x, floor = b.y;

      // Ground Pad A (0.2t .. 3.4t)
      const padAX = x0 + Math.round(1.8 * TILE - padAW / 2);
      b.add(Button, { x: padAX, y: floor, w: padAW, emits: r('a'), need: aNeed, linger: 0.45, until: r('open') });
      b.mark(r('a'), padAX - x0 + padAW / 2).sign('Up you go!', 0.4, 3.4);

      // Left shaft wall above ground headroom (2.4t .. 30t) so nobody can stack onto Mid Deck from outside
      b.block(3.4, 30, 0.5, 30 - 2.4);

      // Shaft 1 + Fan 1 (3.9t .. 5.9t) + sliding Hatch 1 at 5.5t
      const shaft1X = x0 + Math.round(3.9 * TILE), shaftW = 2.0 * TILE;
      b.add(Updraft, { x: shaft1X, y: floor, w: shaftW, h: 6.4 * TILE, when: `${r('a')} & !${r('open')}` });
      b.add(Mover, { x: shaft1X, y: floor - 5.5 * TILE, w: shaftW, h: 18, dx: shaftW, when: `${r('a')} | ${r('open')}`, speed: 700, returnSpeed: 500, look: 'gate' });
      b.mark(r('s1'), Math.round(4.9 * TILE));

      // 5.5t Solid Mid Deck (5.9t .. 9.9t) + Pad B
      b.block(5.9, 5.5, 4.0, 0.45).sign('Mid Deck', 6.4, 7.6);
      const padBX = x0 + Math.round(7.9 * TILE - padBW / 2);
      b.add(Button, { x: padBX, y: floor - 5.5 * TILE, w: padBW, emits: r('b'), need: bNeed, linger: 0.45, until: r('open') });
      b.mark(r('b'), padBX - x0 + padBW / 2);

      // Solid divider wall separating Mid Deck from Shaft 2 & Penthouse (2.4t .. 30t)
      b.block(9.9, 30, 0.5, 30 - 2.4);

      // Shaft 2 + Fan 2 (10.4t .. 12.4t) + sliding Hatch 2 at 8.4t
      const shaft2X = x0 + Math.round(10.4 * TILE);
      b.add(Updraft, { x: shaft2X, y: floor, w: shaftW, h: 9.4 * TILE, when: `${r('b')} & !${r('open')}` });
      b.add(Mover, { x: shaft2X, y: floor - 8.4 * TILE, w: shaftW, h: 18, dx: shaftW, when: `${r('b')} | ${r('open')}`, speed: 700, returnSpeed: 500, look: 'gate' });
      b.mark(r('s2'), Math.round(11.4 * TILE));

      // 8.4t Penthouse (12.4t .. 14.4t) + Master Latch
      b.block(12.4, 8.4, 2.0, 0.45).sign('Penthouse!', 12.1, 10.6);
      const openX = x0 + Math.round(13.4 * TILE) - 26;
      b.add(Button, { x: openX, y: floor - 8.4 * TILE, w: 52, emits: r('open'), need: 1, latch: true });
      b.mark(r('open'), openX - x0 + 26);

      b.flat(14.4);
      gate(b, r('open'), r('gate'), { stay: true }).flat(2);
    },
    *solve(bot, r) {
      const aNeed = low(bot.n), bNeed = high(bot.n);
      const padA = bot.at(r('a')), padB = bot.at(r('b')), s1 = bot.at(r('s1')), s2 = bot.at(r('s2'));
      const openX = bot.at(r('open')), gateX = bot.at(r('gate')), floor = bot.floorAt(r('a'));
      const midY = floor - 5.5 * TILE, pentY = floor - 8.4 * TILE;
      const open = () => bot.on(r('open'));
      const hatch1 = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - (s1 - TILE)) < 4)!.slab;
      const hatch2 = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - (s2 - TILE)) < 4)!.slab;

      yield* bot.lineUp(s1 - 56);

      if (bot.role < bNeed) {
        // Group B (front `high` players): ride Fan 1 up onto Mid Deck and hold Pad B until Master Latch triggers!
        const bIdx = bot.role; // 0 = rightmost slot on Pad B
        const spotB = padB + ((bNeed - 1) / 2 - bIdx) * 32;
        yield* bot.go(s1 - 56 - bIdx * 28, { max: 2 });
        yield* bot.until(() => (bot.on(r('a')) && hatch1.x >= s1 + TILE - 10) || open());
        yield* bot.idle(bIdx * 0.14);
        yield* rideShaft(bot, s1, midY, spotB, open);
        while (!open()) {
          if (bot.b.bottom > midY + 12) yield* rideShaft(bot, s1, midY, spotB, open);
          const d = spotB - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        // Drop back down through open Shaft 1 and stroll through the Exit Gate!
        while (bot.b.bottom < floor - 4) {
          const d = s1 - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.idle(0.15 + bIdx * 0.08);
        yield* bot.go(gateX + 56, { through: true });
      } else {
        // Group A (rear `low` players): hold Pad A until all of Group B is on Pad B, then ride Fan 2 to Penthouse!
        const aIdx = bot.role - bNeed;
        const spotA = padA + ((aNeed - 1) / 2 - aIdx) * 32;
        const midCrew = Array.from({ length: bNeed }, (_, i) => who(bot, i));
        const bReady = () => bot.on(r('b')) && midCrew.every((p) => p.grounded && p.body.bottom <= midY + 4 && p.body.cx >= s1 + TILE);
        yield* bot.hold(spotA, () => bReady() || open());
        if (!open()) {
          yield* bot.until(() => (bot.on(r('b')) && hatch2.x >= s2 + TILE - 10) || open());
          yield* bot.idle(aIdx * 0.14);
          yield* rideShaft(bot, s2, pentY, openX, open);
          while (!open()) {
            if (bot.b.bottom > pentY + 12) yield* rideShaft(bot, s2, pentY, openX, open);
            const d = openX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
        }
        // Drop back down through open Shaft 2 and walk out!
        while (bot.b.bottom < floor - 4) {
          const d = s2 - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.idle(0.15 + aIdx * 0.08);
        yield* bot.go(gateX + 56, { through: true });
      }
    },
  };
};

/**
 * Sky Alley-Oop: hydraulic SinkPads power Updraft fans that bend a kicked beach ball skyward over a 5t Barrier Wall
 * into elevated hoops! At 4–7p, Shot 1 (Fan 1 ONLY) scores Hoop 1, and Shot 2 (Fan 1 + Fan 2 together!) double-boosts
 * the ball clean over Hoop 1 into Hoop 2!
 */
export const skyAlleyOop = (): Room => ({
  lay(b, r) {
    const two = b.n >= 4;
    const n0 = two ? Math.floor((b.n - 1) / 2) : b.n - 1;
    const n1 = two ? Math.ceil((b.n - 1) / 2) : 0;
    const won = two ? `${r('in1')} & ${r('in2')}` : r('in1');
    const pad0W = Math.max(56, n0 * 32 + 12);
    const pad1W = Math.max(56, n1 * 32 + 12);

    b.flatPx(Math.max(48, crowd(n0, 0.4))).sign(two ? 'Double wind!' : 'Curve it!', 0.2, 3.8);
    b.mark(r('s0'), pad0W / 2);
    placeSinkPad(b, pad0W, r('s0'), { need: n0, linger: 0.75, sinkSpeed: 28, perRider: 7, riseSpeed: 140, until: won });
    if (two) {
      b.flat(0.6);
      b.mark(r('s1'), pad1W / 2);
      placeSinkPad(b, pad1W, r('s1'), { need: n1, linger: 0.75, sinkSpeed: 28, perRider: 7, riseSpeed: 140, until: won });
      b.flat(Math.max(2.0, n1 * 0.85 + 1.3));
    } else {
      b.flat(1.8);
    }

    const ballX = b.x, floor = b.y;
    b.mark(r('ball')).add(Ball, { x: ballX, y: floor });

    // Fan 1 curves the ball up over the 5.0t Barrier Wall into Hoop 1
    b.add(Updraft, { x: ballX + 2.6 * TILE, y: floor, w: 2.2 * TILE, h: 7.5 * TILE, when: r('s0') });

    // 5.0t Barrier Wall: bottom 3.0t is a stay:true pass-through gate, top 2.0t is solid wall
    b.block(5.4, 5.0, 0.8, 2.0).sign('ALLEY-OOP!', 4.2, 6.8);
    b.add(Mover, { x: ballX + 5.4 * TILE, y: floor - 120, w: 32, h: 120, dy: -114, when: won, stay: true, look: 'gate', speed: 380 });
    b.mark(r('barrier'), 5.8 * TILE);

    // Hoop 1 (scored with Fan 1 ONLY!)
    const h1Cx = ballX + 10.2 * TILE;
    b.add(Hoop, { x: h1Cx - RING / 2, y: floor - 5.95 * TILE, w: RING, board: 32, emits: r('in1'), floor });
    b.sign('SWISH!', two ? 11.2 : 9.4, 8.2);

    if (two) {
      // Fan 2 double-boosts the ball clean over Hoop 1 into Hoop 2!
      b.add(Updraft, { x: ballX + 8.2 * TILE, y: floor, w: 2.2 * TILE, h: 8.5 * TILE, when: r('s1') });
      const h2Cx = ballX + 13.3 * TILE;
      b.add(Hoop, { x: h2Cx - RING / 2, y: floor - 5.95 * TILE, w: RING, board: 48, emits: r('in2'), floor });
      b.flat(15.2);
    } else {
      b.flat(12.0);
    }
    // Full-height Exit Gate seals the far end so nobody can float over the 5.0t Barrier Wall to skip the hoops
    gate(b, won, r('gate'), { stay: true }).flat(2.5);
  },
  *solve(bot, r) {
    const two = bot.n >= 4;
    const n0 = two ? Math.floor((bot.n - 1) / 2) : bot.n - 1;
    const n1 = two ? Math.ceil((bot.n - 1) / 2) : 0;
    const ballX = bot.at(r('ball')), gateX = bot.at(r('gate')), floor = bot.floorAt(r('ball'));
    const ball = bot.w.entities.find((e): e is Ball => e instanceof Ball && Math.abs(e.props.x - ballX) < 2)!;
    const s0 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('s0'))!;
    const s1 = two ? bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('s1'))! : null;
    const in1 = () => bot.on(r('in1'));
    const won = () => (two ? bot.on(`${r('in1')} & ${r('in2')}`) : in1());
    const kickX = ballX - R - PLAYER.w / 2 - 6;
    const kicker = who(bot, 0);
    const kickerReady = () => kicker.grounded && Math.abs(kicker.body.cx - kickX) < 10 && Math.abs(kicker.body.vx) < 10 && ball.resting;

    yield* bot.lineUp(s0.props.x - 16);

    if (bot.role === 0) {
      // Kicker: walk past SinkPads to ball tee and kick when the right fan(s) are live!
      yield* bot.go(kickX, { tol: 4, max: 4 });
      while (!won()) {
        if (Math.abs(bot.b.cx - kickX) > 6) yield* bot.go(kickX, { tol: 4, max: 2 });
        if (bot.p.facing < 0) { bot.right = true; yield; continue; }
        const fansReady = !in1()
          ? bot.on(r('s0')) && (!two || !bot.on(r('s1')))
          : bot.on(`${r('s0')} & ${r('s1')}`);
        if (ball.resting && bot.p.grounded && Math.abs(bot.b.vx) < 6 && fansReady) {
          yield* bot.press();
          yield* bot.idle(1.8);
        }
        yield;
      }
      yield* bot.idle(0.35);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    if (two && bot.role <= n1) {
      // Fan 2 crew (roles 1..n1): park safely RIGHT of s1 during Shot 1, then step onto s1 for Shot 2!
      const idx = bot.role - 1;
      const safeX = s1!.pad.right + 20 + (n1 - 1 - idx) * 28;
      const padSlot = s1!.props.x + 18 + (n1 === 1 ? (s1!.width - 36) / 2 : ((n1 - 1 - idx) / (n1 - 1)) * (s1!.width - 36));
      yield* bot.idle(idx * 0.1);
      yield* bot.go(safeX, { tol: 8, max: 4 });
      yield* bot.hold(safeX, () => in1() || won());
      let resting = false;
      while (!won()) {
        if (s1!.sunk > 0.68) resting = true;
        if (resting && s1!.sunk < 0.14) resting = false;
        const wantOn = !resting && (kickerReady() || ball.flying);
        const dest = wantOn ? padSlot : safeX;
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (!wantOn && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }
      yield* bot.idle(0.35 + idx * 0.08);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    // Fan 1 crew (roles 1+n1 .. n-1): wait safely LEFT of s0, step onto s0 to power Fan 1 for Shot 1 & Shot 2!
    const idx = bot.role - 1 - n1;
    const safeX = s0.props.x - 22 - idx * 28;
    const padSlot = s0.props.x + 18 + (n0 === 1 ? (s0.width - 36) / 2 : ((n0 - 1 - idx) / (n0 - 1)) * (s0.width - 36));
    const frontClear = () => Array.from({ length: 1 + n1 }, (_, i) => who(bot, i)).every((p) => p.body.x > s0.pad.right + 4);
    yield* bot.hold(safeX, () => frontClear() || won());
    let resting = false;
    while (!won()) {
      if (s0.sunk > 0.68) resting = true;
      if (resting && s0.sunk < 0.14) resting = false;
      const wantOn = !resting && (kickerReady() || ball.flying);
      const dest = wantOn ? padSlot : safeX;
      const d = dest - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (!wantOn && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
      yield;
    }
    if (bot.b.bottom > floor + 2) yield* bot.hopTo(safeX);
    yield* bot.idle(0.35 + idx * 0.08);
    yield* bot.go(gateX + 56, { through: true });
  },
});

/**
 * Top Dog: Trampoline Crate + Evil Levi sky penthouses!
 * 2–3p: silently push a Trampoline Crate past a Sleeping Evil Levi under a 5.5t Sky Penthouse, bounce up, and boop
 * the penthouse Evil Levi onto the need: n+1 pad (a sitting dizzy Levi counts as 2!).
 * 4–7p: split L = ceil(n/2) onto Left Penthouse (Normal Levi) and R = n-L who push the Trampoline Crate under
 * Right Penthouse (RC-Car Levi) and boop BOTH Levis onto their pads simultaneously!
 */
export const topDog = (): Room => {
  const leftTeam = (n: number) => Math.ceil(n / 2);
  const rightTeam = (n: number) => n - leftTeam(n);
  return {
    lay(b, r) {
      const two = b.n >= 4, up = 5.5;
      if (!two) {
        b.flatPx(crowd(b.n, 0.6)).flat(0.6).sign('Tiptoe push!', 0.2, 3.6);
        b.mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 92, h: 60, need: b.n, bouncy: true }).flat(2.4);
        // Sleeping Evil Levi (5.0t zone): pushing silently is safe; jumping nearby wakes him!
        const sleepX = b.x;
        b.add(EvilLevi, { x: sleepX, to: sleepX + 5.0 * TILE, y: b.y, sleep: true, speed: 74 });
        b.mark(r('sleepTo'), 5.0 * TILE).flat(5.0);
        // >= 56px buffer (1.6t = 64px) right of Sleeping Levi's `to` before Sky Penthouse bounce zone!
        b.flat(1.6);
        const pentX = b.x, pentW = 5.6, padW = 4.2 * TILE;
        b.block(0, up, pentW, 0.45, true).sign('Boop the boss!', 1.2, up + 2.5);
        const padX = pentX + Math.round((pentW * TILE - padW) / 2);
        b.add(Button, { x: padX, y: b.y - up * TILE, w: padW, emits: r('p0'), need: b.n + 1, linger: 0.45 });
        b.mark(r('p0'), padX - pentX + padW / 2);
        b.add(EvilLevi, { x: pentX + 16, to: pentX + pentW * TILE - 16, y: b.y - up * TILE, speed: 68, lunge: false });
        b.flat(pentW + 1.5);
        gate(b, r('p0'), r('gate'), { stay: true }).flat(2.5);
        return;
      }

      const L = leftTeam(b.n), R = rightTeam(b.n);
      b.flat(2.2);
      // Left Penthouse (w = 5.2t) with Normal Evil Levi + Pad L (need: L + 1)
      const leftX = b.x, leftW = 5.2, padLW = 4.0 * TILE;
      b.block(0, up, leftW, 0.45, true).sign('Left penthouse!', 0.8, up + 2.5);
      const padLX = leftX + Math.round((leftW * TILE - padLW) / 2);
      b.add(Button, { x: padLX, y: b.y - up * TILE, w: padLW, emits: r('p0'), need: L + 1, linger: 0.5 });
      b.mark(r('p0'), padLX - leftX + padLW / 2);
      b.add(EvilLevi, { x: leftX + 14, to: leftX + leftW * TILE - 14, y: b.y - up * TILE, speed: 66, lunge: false });
      b.mark(r('crate'), 1.3 * TILE).add(Box, { x: leftX + Math.round(1.3 * TILE), y: b.y, w: 92, h: 60, need: R, bouncy: true });
      b.flat(leftW);

      // Solid divider wall separating Left & Right Penthouses (-5.5t..-30t)
      b.block(0, 30, 0.6, 30 - (up - 0.45)).flat(0.6);

      // Right Penthouse (w = 5.6t) with RC-Car Evil Levi + Pad R (need: R + 1)
      const rightX = b.x, rightW = 5.6, padRW = 4.4 * TILE;
      b.block(0, up, rightW, 0.45, true).sign('VIP RC Dog!', 1.2, up + 2.5);
      const padRX = rightX + Math.round((rightW * TILE - padRW) / 2);
      b.add(Button, { x: padRX, y: b.y - up * TILE, w: padRW, emits: r('p1'), need: R + 1, linger: 0.5 });
      b.mark(r('p1'), padRX - rightX + padRW / 2);
      b.add(EvilLevi, { x: rightX + 16, to: rightX + rightW * TILE - 16, y: b.y - up * TILE, speed: 112, rc: true, lunge: false });
      b.flat(rightW + 1.5);
      gate(b, `${r('p0')} & ${r('p1')}`, r('gate'), { stay: true }).flat(2.5);
    },
    *solve(bot, r) {
      const two = bot.n >= 4, crateStart = bot.at(r('crate')), gateX = bot.at(r('gate'));
      const floor = bot.floorAt(r('crate')), pentY = floor - 5.5 * TILE;
      const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const gateSlab = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 8)!;
      const done = () => gateSlab.state.gone;

      const bounceTo = function* (targetX: number, levi: EvilLevi, padCenter: number, waitSafe?: () => boolean): Script {
        while (bot.b.bottom > pentY + 4 && !done()) {
          if (waitSafe) yield* bot.until(() => waitSafe() || done());
          if (done()) return;
          if (bot.p.grounded && bot.b.bottom >= floor - 44) {
            const approach = crate.x - 22;
            if (Math.abs(bot.b.cx - approach) > 16) yield* bot.go(approach, { tol: 10, max: 1.5 });
            // Approach from the left so launch carries us into the RIGHT half: wait until awake Levi is heading into the LEFT half!
            while (levi.awake && !(levi.x < crate.cx - 12 && levi.dir < 0) && !done()) yield;
            if (done()) return;
            bot.jump = true; yield;
            for (let t = 0; t < 35 && bot.b.vy > -750 && !done(); t++) {
              bot.jump = bot.b.vy < 0;
              bot.steer(Math.sign(crate.cx - bot.b.cx));
              yield;
            }
            while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
              const aim = levi.awake ? padCenter + 64 : targetX;
              if (Math.abs(bot.b.cx - aim) > 6) bot.steer(Math.sign(aim - bot.b.cx));
              yield;
            }
            continue;
          }
          while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
            const aim = levi.awake ? padCenter + 64 : targetX;
            if (Math.abs(bot.b.cx - aim) > 6) bot.steer(Math.sign(aim - bot.b.cx));
            yield;
          }
          yield;
        }
      };

      /** Boop Evil Levi onto the pad and hold our spot safely until `done()`. */
      const holdPenthouse = function* (levi: EvilLevi, padCenter: number, padHalfW: number, spotX: number, isBooper: boolean): Script {
        const margin = levi.props.rc ? 96 : 68;
        const speed = levi.props.speed ?? (levi.props.rc ? 112 : 66);
        while (!done()) {
          if (bot.b.bottom > pentY + 8) { yield* bounceTo(spotX, levi, padCenter, isBooper ? undefined : () => levi.daze > 0.8); continue; }
          if (levi.awake) {
            const dist = Math.abs(levi.x - bot.b.cx);
            if (bot.p.grounded) {
              if (dist < margin) {
                bot.jump = true;
              } else {
                const restX = isBooper ? padCenter : spotX;
                const d = restX - bot.b.cx;
                if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              }
            } else {
              bot.jump = bot.b.vy < 0;
              const onPad = Math.abs(levi.x - padCenter) < padHalfW - 12;
              const aim = isBooper && onPad
                ? levi.x + levi.dir * speed * (bot.b.vy < 0 ? 0.25 : 0.08)
                : (dist < 44 ? bot.b.cx + Math.sign(bot.b.cx - levi.x || 1) * 40 : spotX);
              const d = aim - bot.b.cx;
              if (Math.abs(d) > 5 && !(Math.abs(d) < 28 && Math.sign(bot.b.vx) === Math.sign(d) && Math.abs(bot.b.vx) > 110)) {
                bot.steer(Math.sign(d));
              }
            }
          } else {
            const d = spotX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
      };

      yield* bot.lineUp(crateStart - 36);

      if (!two) {
        const pad0 = bot.at(r('p0'));
        const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === pentY)!;
        // Silently push Trampoline Crate past Sleeping Levi to center of Sky Penthouse!
        yield* heave(bot, crateStart, (c) => c.cx >= pad0 - 4 || done());
        yield* bot.sync();
        const spot = pad0 + ((bot.n - 1) / 2 - bot.role) * 32;
        if (bot.role === 0) {
          yield* bounceTo(pad0, levi, pad0);
          yield* holdPenthouse(levi, pad0, 2.1 * TILE, spot, true);
        } else {
          // Wait on floor just under Sky Penthouse until Booper dazes Evil Levi!
          yield* bot.go(crate.x - 24 - bot.role * 28, { tol: 10, max: 2 });
          yield* bounceTo(spot, levi, pad0, () => levi.daze > 0.8);
          yield* holdPenthouse(levi, pad0, 2.1 * TILE, spot, false);
        }
        // Drop off right side of Sky Penthouse (well past Sleeping Levi!) and walk out!
        while (bot.b.bottom < floor - 4) { bot.right = true; yield; }
        yield* bot.idle(0.15 + bot.role * 0.08);
        yield* bot.go(gateX + 56, { through: true });
        return;
      }

      // 4–7p: L players bounce onto Left Penthouse, R players push crate to Right Penthouse and bounce up!
      const L = leftTeam(bot.n), R = rightTeam(bot.n);
      const pad0 = bot.at(r('p0')), pad1 = bot.at(r('p1'));
      const leviL = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === pentY && e.x < pad0 + 120)!;
      const leviR = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === pentY && e.x > pad1 - 120)!;
      const leftCrew = Array.from({ length: L }, (_, i) => who(bot, i));

      if (bot.role < L) {
        const idx = bot.role;
        const spotL = pad0 + ((L - 1) / 2 - idx) * 30;
        if (idx === 0) {
          yield* bounceTo(pad0, leviL, pad0);
        } else {
          yield* bot.go(crateStart - 50 - (idx - 1) * 30, { tol: 10, max: 2 });
          yield* bounceTo(spotL, leviL, pad0, () => leviL.daze > 0.8);
        }
        yield* holdPenthouse(leviL, pad0, 2.0 * TILE, spotL, idx === 0);
        while (bot.b.bottom < floor - 4) { bot.left = true; yield; }
        yield* bot.idle(0.15 + idx * 0.08);
        // Left crew has L >= R pushers: push the Trampoline Crate cleanly through the open Exit Gate without bouncing!
        yield* heave(bot, crateStart, (c) => c.x >= gateX + 16);
        yield* bot.go(crate.right + 44, { through: true });
        yield* bot.sync();
      } else {
        const idx = bot.role - L;
        const spotR = pad1 + ((R - 1) / 2 - idx) * 30;
        // Wait cleanly behind Left team until all L left-penthouse players are safely upstairs!
        yield* bot.hold(crateStart - 50 - (L - 1 + idx) * 32, () => leftCrew.every((p) => p.body.bottom <= pentY + 4) || done());
        yield* heave(bot, crateStart, (c) => c.cx >= pad1 - 4 || done());
        if (idx === 0) {
          yield* bounceTo(pad1, leviR, pad1);
        } else {
          yield* bot.go(crate.x - 58 - idx * 28, { tol: 10, max: 2 });
          yield* bounceTo(spotR, leviR, pad1, () => leviR.daze > 0.8);
        }
        yield* holdPenthouse(leviR, pad1, 2.2 * TILE, spotR, idx === 0);
        while (bot.b.bottom < floor - 4) { bot.right = true; yield; }
        yield* bot.idle(0.15 + idx * 0.08);
        yield* bot.go(gateX + 196 + idx * 30, { tol: 10, max: 5 });
        yield* bot.sync();
      }
    },
  };
};

/**
 * Cloud Nine (Act 1 Grand Finale):
 * 1) Everyone bounces together on a Ground Drum onto the 4.2t West Deck (under a 7.4t overhang).
 * 2) Hold the West Deck Pad (`linger: 0.8`) to power the Floating Sky Vent over a 7.2t safe open-bottom chasm,
 *    and throw 1 flyer (2–3p) or 2 flyers (4–7p) into the Sky Vent to glide up onto the 6.4t East Penthouse!
 * 3) At 4–7p, the 2 flyers 1-step stack under the 8.8t ceiling lip onto the 9.4t Crown Shelf to hit Master Latch `open`!
 * 4) `open` extends the Sky Bridge, locks the Sky Vent & Ground Rescue Updraft ON, and the level exits up in the sky!
 */
export const cloudNine = (): Room => ({
  lay(b, r) {
    const two = b.n >= 4;
    const padNeed = two ? b.n - 2 : b.n - 1;
    const drumW = crowd(b.n, 2.0);
    const padW = Math.max(56, padNeed * 34 + 12);
    const westDeckTiles = Math.max((drumW + 16) / TILE + 2.4, padW / TILE + 3.0);

    b.uses('throw');
    if (two) b.uses('stack');

    b.flat(1.2);
    const deckStart = b.x, floor = b.y;
    const deckW = Math.round(westDeckTiles * TILE);
    const edge = deckStart + deckW;

    // Ground Drum (need: n, lift: 244) + Ground Rescue Updraft right beside it (when: open)
    b.sign('Jump together!', 0.2, 3.0);
    b.add(Drum, { x: deckStart, y: floor, w: drumW, need: b.n, lift: 244 }).mark(r('drum'), drumW / 2);
    const rescueX = deckStart + drumW + 8;
    b.add(Updraft, { x: rescueX, y: floor, w: 2.0 * TILE, h: 5.2 * TILE, when: r('open') });
    b.mark(r('rescue'), rescueX - deckStart + TILE);

    // One-way 4.2t West Deck + 7.4t low ceiling overhang stopping cleanly at `edge`
    b.block(0, 4.2, deckW / TILE, 0.45, true);
    b.block(-0.6, 30, deckW / TILE + 0.6, 30 - 7.4);

    // West Deck Pad positioned 1.2t left of `edge` so a holder can step to edge, throw, and step back within linger!
    const padX = edge - Math.round(1.2 * TILE) - padW;
    b.add(Button, { x: padX, y: floor - 4.2 * TILE, w: padW, emits: r('pad'), need: padNeed, linger: 0.8, until: r('open') });
    b.mark(r('pad'), padX - deckStart + padW / 2);

    b.x += Math.round(drumW);
    b.flatPx(deckW - Math.round(drumW)).mark(r('edge')).sign('Trust fall\nupwards!', -2.2, 6.7);

    // 7.2t safe open-bottom chasm (floor continues below so falling drops safely back to Drum/Rescue!)
    // Retracted Sky Bridge tucks inside the East Penthouse cliff wall so it never obstructs Drum bounces!
    b.add(Mover, { x: edge + 7.2 * TILE, y: floor - 4.2 * TILE, w: 4.4 * TILE, h: 18, dx: -7.2 * TILE, when: r('open'), stay: true, look: 'platform', speed: 560 });
    // Floating Sky Vent over 4.4t..6.6t lifts flyers cleanly onto 6.4t East Penthouse (top at -8.2t, under -8.8t lip!)
    b.add(Updraft, { x: edge + 4.4 * TILE, y: floor - 4.3 * TILE, w: 2.2 * TILE, h: 3.9 * TILE, when: `${r('pad')} | ${r('open')}` });
    b.mark(r('vent'), 5.5 * TILE);
    b.flat(7.2);

    // Permanently rise to 6.4t East Penthouse so checkpoint() & exit() sit up in the sky!
    b.rise(6.4).mark(r('pent'));
    // Mario Wonder Finale Celebration: once Master Latch triggers, Cloud Nine bursts alive with low-G stardust & high sky-firework bumpers!
    const pentTop = b.y;
    b.add(MoonZone, { x: b.x + 1.0 * TILE, y: pentTop - 6.0 * TILE, w: 5.4 * TILE, h: 6.0 * TILE, gravity: 0.42, when: r('open') });
    b.add(Bumper, { x: b.x + 3.2 * TILE, y: pentTop - 5.2 * TILE, r: 22, power: 700, when: r('open'), color: '#ffd166' });
    b.add(Bumper, { x: b.x + 4.8 * TILE, y: pentTop - 4.5 * TILE, r: 22, power: 700, when: r('open'), color: '#4cc9f0' });
    if (!two) {
      b.sign('CLOUD NINE!', 1.2, 4.4).flat(1.8);
      button(b, r('open'), 1, { latch: true }).flat(2.0);
    } else {
      // Ceiling lip (dx = 0..1.8t from pent, bottom at +2.4t above pent = -8.8t) blocks direct flight to Crown Shelf!
      b.block(0, 30, 1.8, 30 - 2.4);
      // One-way 9.4t Crown Shelf (+3.0t above East Penthouse -> requires 1-step stack!)
      b.block(1.8, 3.0, 2.8, 0.45, true).sign('CLOUD NINE!', 1.9, 6.2);
      b.add(Button, { x: b.x + Math.round(2.7 * TILE), y: b.y - 3.0 * TILE, w: 52, emits: r('open'), need: 1, latch: true });
      b.mark(r('open'), Math.round(2.7 * TILE) + 26);
      b.flat(5.0);
    }
  },
  *solve(bot, r) {
    const two = bot.n >= 4;
    const padNeed = two ? bot.n - 2 : bot.n - 1;
    const drumX = bot.at(r('drum')), rescueX = bot.at(r('rescue')), padX = bot.at(r('pad'));
    const edge = bot.at(r('edge')), ventX = bot.at(r('vent')), pentX = bot.at(r('pent')), openX = bot.at(r('open'));
    const floor = bot.floorAt(r('drum')), deckY = floor - 4.2 * TILE, pentY = floor - 6.4 * TILE, crownY = pentY - 3.0 * TILE;
    const padBtn = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('pad'))!;
    const bridge = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.y - deckY) < 4)!.slab;
    const open = () => bot.on(r('open'));
    const onPent = (p: typeof bot.p) => p.grounded && p.body.bottom <= pentY + 4 && p.body.cx >= pentX + 6;
    const onDeck = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - deckY) <= 4 && p.body.cx <= edge + 4;

    // Helper: glide across the Floating Sky Vent onto East Penthouse (if on West Deck or floor)
    const crossToPenthouse = function* (destX: number): Script {
      while (bot.b.cx < pentX + 16 || bot.b.bottom > pentY + 6) {
        if (bot.b.bottom > deckY + 12) {
          // Dropped to floor: ride Ground Rescue Updraft back onto West Deck!
          yield* rideShaft(bot, rescueX, deckY, edge - 60, () => false);
          continue;
        }
        // Walk across extended Sky Bridge into Floating Sky Vent
        if (bot.b.cx < edge + 4.4 * TILE) {
          bot.right = true;
          yield;
          continue;
        }
        // Inside Sky Vent: float above pentY then glide right onto East Penthouse!
        if (bot.b.bottom > pentY - 8) {
          const d = ventX - bot.b.cx;
          if (Math.abs(d) > 10) bot.steer(Math.sign(d));
        } else {
          bot.right = true;
        }
        yield;
      }
      yield* bot.go(destX, { tol: 12, max: 3 });
    };

    // Helper: throw `flyer` standing near `edge - 24` across the chasm into Floating Sky Vent
    const doThrow = function* (flyer: typeof bot.p, returnX: number): Script {
      yield* bot.go(edge - 56, { tol: 5, max: 2 });
      yield* bot.until(() => (flyer.grounded && Math.abs(flyer.body.cx - (edge - 24)) < 12 && Math.abs(flyer.body.vx) < 12) || onPent(flyer) || open());
      if (onPent(flyer) || open()) return;
      bot.right = true; yield; yield* bot.idle(0.06);
      while (!bot.p.holding && !onPent(flyer) && !open()) yield* bot.press();
      while (bot.b.cx < edge - 8 && !open()) { bot.right = true; yield; }
      if (bot.p.holding) yield* bot.press();
      // Immediately step back onto Pad so `linger: 0.8` keeps Floating Sky Vent continuously ON!
      yield* bot.walk(returnX);
    };

    // Phase 1: Synchronized Ground Drum bounce onto 4.2t West Deck!
    yield* bot.lineUp(drumX + (bot.n - 1) * 16);
    while (!(yield* bot.agree(() => bot.mates.every((p) => p.body.bottom <= deckY + 4)))) {
      if (bot.b.bottom < floor - TILE) {
        // Drop off West Deck back down to Drum if someone missed
        while (bot.b.bottom < floor - TILE) { bot.right = true; yield; }
        yield* bot.go(drumX, { tol: 20, max: 3 });
      }
      yield* bot.settle(); yield* bot.sync();
      yield* bot.walk(bot.spread(r('drum')));
      yield* bot.settle(); yield* bot.sync();
      yield* bot.hop();
      yield* bot.idle(0.32);
      yield* bot.settle();
    }

    // Phase 2: Throw 1 flyer (2–3p) or 2 flyers (4–7p) across into Floating Sky Vent -> East Penthouse!
    // Holder pad slot helper (idx 0 = rightmost slot on Pad so they never cross anyone!)
    const padSlot = (idx: number) =>
      padNeed === 1 ? padX : padBtn.props.x + padBtn.width - 18 - (idx / (padNeed - 1)) * (padBtn.width - 36);

    if (!two) {
      const flyer = who(bot, 0);
      if (bot.role === 0) {
        // Flyer: get thrown from edge, ride Floating Sky Vent onto East Penthouse, hit Master Latch!
        while (!open()) {
          if (bot.b.bottom > deckY + 12) {
            // Shouldn't happen, recover safely
            yield* bot.go(drumX, { max: 2 });
            yield; continue;
          }
          if (!onPent(bot.p)) {
            if (bot.p.grounded && onDeck(bot.p)) {
              yield* bot.walk(edge - 24);
              yield* bot.until(() => bot.p.heldBy !== null || open());
              yield* bot.until(() => bot.p.heldBy === null || open());
              while (!bot.p.grounded && !open()) { bot.right = true; yield; }
            }
          } else {
            yield* bot.go(openX, { tol: 6, max: 3 });
          }
          yield;
        }
      } else if (bot.role === 1) {
        // Thrower-Holder: stand on Pad until ready, grab & throw Flyer, immediately step back onto Pad within linger!
        const mySpot = padSlot(0);
        yield* bot.walk(mySpot);
        yield* bot.until(() => bot.on(r('pad')) && flyer.grounded && Math.abs(flyer.body.cx - (edge - 24)) < 12);
        yield* doThrow(flyer, mySpot);
        yield* bot.hold(mySpot, open);
      } else {
        // Extra holder (3p) holds left slot on Pad until open!
        yield* bot.hold(padSlot(bot.role - 1), open);
      }
    } else {
      // 4–7p: role 0 = Flyer 1 (Base on Penthouse), role 1 = Thrower 1 then Flyer 2 (Climber to Crown Shelf), roles 2..n-1 = Pad Holders!
      const flyer1 = who(bot, 0), flyer2 = who(bot, 1);
      const stackBaseX = pentX + 2.3 * TILE;

      if (bot.role === 0) {
        // Flyer 1: get thrown by role 1 -> land on East Penthouse -> stand at stackBaseX as Base!
        yield* bot.walk(edge - 24);
        yield* bot.until(() => bot.p.heldBy !== null || open());
        yield* bot.until(() => bot.p.heldBy === null || open());
        while (!bot.p.grounded && !open()) { bot.right = true; yield; }
        yield* bot.go(stackBaseX, { tol: 4, max: 3 });
        yield* bot.hold(stackBaseX, open);
      } else if (bot.role === 1) {
        // Thrower 1 -> Flyer 2: throw Flyer 1 first while Pad is held, then get thrown by role 2, then stack onto Crown Shelf!
        yield* bot.go(edge - 56, { tol: 5, max: 2 });
        yield* bot.until(() => bot.on(r('pad')) && flyer1.grounded && Math.abs(flyer1.body.cx - (edge - 24)) < 12);
        yield* doThrow(flyer1, edge - 24);
        yield* bot.until(() => onPent(flyer1) || open());
        // Now stand at edge - 24 for role 2 to throw us across!
        yield* bot.walk(edge - 24);
        yield* bot.until(() => bot.p.heldBy !== null || open());
        yield* bot.until(() => bot.p.heldBy === null || open());
        while (!bot.p.grounded && !open()) { bot.right = true; yield; }
        // On East Penthouse: mount Flyer 1 at stackBaseX and jump up onto 9.4t Crown Shelf!
        yield* bot.go(stackBaseX - 36, { tol: 8, max: 3 });
        yield* bot.until(() => (Math.abs(flyer1.body.cx - stackBaseX) < 12 && flyer1.grounded) || open());
        while (!open()) {
          if (bot.b.bottom <= crownY + 4) {
            yield* bot.go(openX, { tol: 6, max: 3 });
            break;
          }
          yield* bot.mount(flyer1.slot);
          if (bot.b.bottom <= pentY - 34) {
            yield* bot.hopTo(openX);
          }
          yield;
        }
      } else if (bot.role === 2) {
        // Rightmost Pad Holder: hold Pad for Throw 1, then step forward to throw role 1, step right back onto Pad within linger!
        const mySpot = padSlot(0);
        yield* bot.hold(mySpot, () => (onPent(flyer1) && flyer2.grounded && Math.abs(flyer2.body.cx - (edge - 24)) < 12) || open());
        if (!open()) yield* doThrow(flyer2, mySpot);
        yield* bot.hold(mySpot, open);
      } else {
        // Remaining Pad Holders hold Pad steadily until Master Latch opens!
        yield* bot.hold(padSlot(bot.role - 2), open);
      }
    }

    // Phase 3: Master Latch is open! Sky Bridge extends & Floating Sky Vent stays ON permanently!
    if (bot.b.cx < pentX + 12 || bot.b.bottom > pentY + 6) {
      yield* bot.until(() => bridge.x <= edge + 6);
      yield* bot.idle(bot.role * 0.14);
      yield* crossToPenthouse(pentX + 3.8 * TILE);
    } else {
      // Already on East Penthouse or Crown Shelf: step down to exit end of Penthouse
      yield* bot.go(pentX + 4.4 * TILE, { tol: 12, max: 3 });
    }
    yield* bot.idle(0.25);
  },
});
