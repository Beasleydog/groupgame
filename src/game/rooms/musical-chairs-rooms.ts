import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { DanceFloor } from '../entities/dance-floor.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Hoist } from '../entities/hoist.ts';
import { Ice } from '../entities/ice.ts';
import { Laser } from '../entities/laser.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { TeamBlock } from '../entities/team-block.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

const SINK_DEPTH = 80;
const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];
const teamRank = (bot: Bot) => {
  const same = bot.mates.filter((p) => p.team === bot.p.team).map((p) => p.slot).reverse();
  return same.indexOf(bot.slot);
};

/** Place a flush hydraulic SinkPad over a spike pit, advancing cursor by `wPx`. */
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

const THIN_ICE_SPLIT: Record<number, number[]> = {
  1: [1],
  2: [1, 1],
  3: [1, 2],
  4: [1, 2, 1],
  5: [2, 1, 2],
  6: [2, 2, 2],
  7: [2, 3, 2],
};

/**
 * 1. Musical Thin Ice ({ count, swap }):
 * Continuous Ice rink (slip: 0.10) with exact scales (2p:[1,1], 3p:[1,2], 4p:[1,2,1], 5p:[2,1,2], 6p:[2,2,2],
 * 7p:[2,3,2]), middle/odd scale elevated +1.6t. Every scale emits `overload` to slam an overhead Toothed Crusher
 * (Mover, crush: true, speed: 260, dy: 120) if too many people slide onto it!
 */
export const musicalThinIce = (): Room => ({
  lay(b, r) {
    const pads = THIN_ICE_SPLIT[b.n] ?? [2, 3, 2];
    const names = pads.map((_, i) => r(`s${i}`));
    const gateWhen = names.join(' & ');

    b.flat(1.6).flatPx(crowd(b.n, 0)).mark(r('entry'));
    b.sign('MUSIC STOPS!', -0.4, 4.0);
    const entryFloor = b.y;

    // Lead-in ice strip before scale 0
    b.add(Ice, { x: b.x, y: b.y, w: 1.5 * TILE, slip: 0.10 }).flat(1.5);

    pads.forEach((need, i) => {
      const raised = i % 2 === 1;
      const wPx = (need + 1) * 34 + 10;
      const padMargin = raised ? 12 : 0;

      if (raised) b.rise(1.6);
      if (raised && i === 1) b.sign('NO CROWDING!', 0.1, 4.9);
      const segStart = b.x;
      const btnX = segStart + padMargin;
      const segW = wPx + padMargin * 2;
      const y = b.y;

      b.add(Ice, { x: segStart, y, w: segW, slip: 0.10 });
      b.add(Button, {
        x: btnX, y, w: wPx,
        emits: names[i], need, exact: true, overload: r(`ov${i}`),
      });
      b.mark(names[i], padMargin + wPx / 2);

      // Overhead Toothed Crusher suspended 120px above the scale floor
      b.add(Mover, {
        x: btnX + 4, y: y - 164, w: wPx - 8, h: 44,
        dy: 120, when: r(`ov${i}`), crush: true, speed: 260, returnSpeed: 220, look: 'gate',
      });
      b.flatPx(segW);

      if (raised) b.rise(-1.6);
      const gapTiles = i < pads.length - 1 ? 1.6 : 1.5;
      b.add(Ice, { x: b.x, y: entryFloor, w: gapTiles * TILE, slip: 0.10 }).flat(gapTiles);
    });

    gate(b, gateWhen, r('gate'), { stay: true });
    b.sign('NICE SEAT!', -0.2, 3.6);
    b.flat(2.2);
  },
  *solve(bot, r) {
    const pads = THIN_ICE_SPLIT[bot.n] ?? [2, 3, 2];
    const entryX = bot.at(r('entry')), gateX = bot.at(r('gate'));
    const gateEnt = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 8)!;
    const done = () => gateEnt.state.gone;

    // Assign front-most roles (lowest `role`) to the rightmost scales so nobody ever crosses an occupied scale!
    let myPad = pads.length - 1;
    let rem = bot.role;
    while (myPad > 0 && rem >= pads[myPad]) {
      rem -= pads[myPad];
      myPad--;
    }
    const need = pads[myPad];
    const seatOnPad = need - 1 - rem; // 0 = leftmost seat on myPad, need-1 = rightmost seat on myPad
    const btn = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r(`s${myPad}`))!;
    const targetX = need === 1
      ? btn.props.x + btn.width / 2
      : btn.props.x + 22 + (seatOnPad / (need - 1)) * (btn.width - 44);
    const targetY = btn.props.y;

    yield* bot.lineUp(entryX - 18);

    // Wait for anyone heading to a scale further right to pass our scale first!
    const aheadCount = pads.slice(myPad + 1).reduce((a, c) => a + c, 0);
    if (aheadCount > 0) {
      const ahead = Array.from({ length: aheadCount }, (_, i) => who(bot, i));
      const myRight = btn.props.x + btn.width + 18;
      yield* bot.hold(entryX - 24 - bot.role * 30, () => done() || ahead.every((p) => p.body.x > myRight));
    }

    yield* bot.idle(rem * 0.18);

    // Skate onto our assigned scale and brake cleanly on Ice (slip: 0.10) without overshooting!
    while (!done()) {
      const d = targetX - bot.b.cx;
      const onHeight = Math.abs(bot.b.bottom - targetY) <= 4;
      if (!onHeight && targetY < bot.b.bottom - 10) {
        // Need to hop up onto the +1.6t raised middle scale
        const takeOff = btn.props.x - 28;
        if (bot.p.grounded && Math.abs(bot.b.cx - takeOff) > 26 && bot.b.cx < btn.props.x) {
          bot.steer(Math.sign(takeOff - bot.b.cx));
        } else if (bot.p.grounded && bot.b.cx < btn.props.x) {
          bot.jump = true;
          bot.right = true;
        } else {
          bot.jump = bot.b.vy < 0;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
      } else if (onHeight && Math.abs(d) <= 12) {
        // Counter-steer gently to arrest Ice slide
        if (Math.abs(bot.b.vx) > 22) bot.steer(-Math.sign(bot.b.vx));
      } else if (Math.abs(d) > 40) {
        yield* bot.go(targetX, { tol: 16, max: 1.5 });
      } else {
        // Fine braking approach on Ice
        if (Math.sign(bot.b.vx) === Math.sign(d) && Math.abs(bot.b.vx) > Math.max(40, Math.abs(d) * 2.2)) {
          bot.steer(-Math.sign(d));
        } else if (Math.abs(d) > 6) {
          bot.steer(Math.sign(d));
        }
      }
      yield;
    }

    yield* bot.idle(0.12 + bot.role * 0.08);
    yield* bot.go(gateX + 56, { through: true });
  },
});

/**
 * 2. Hot Seats ({ hold, ride, teams, swap }):
 * Bay 1 SinkPad(s) (1 at 2–3p, 2 at 4–7p, linger: 0.9, until: done) power Updraft 0 over 5.2t Wall 1 topped by
 * Sun-blocking TeamBlock(0) -> Moon drops into Bay 2 and pumps Bay 2 SinkPad(s) dropping Sun Wall, powering
 * Updraft 0, and lifting Bay 3 Toothed Crusher behind Moon-blocking TeamBlock(1) so Suns cross & latch `done`!
 */
export const hotSeats = (): Room => ({
  lay(b, r) {
    const two = b.n >= 4;
    const bay2Pow = two ? `${r('u1a')} & ${r('u1b')} | ${r('done')}` : `${r('u1')} | ${r('done')}`;
    const updraftWhen = two
      ? `${r('u0a')} & ${r('u0b')} | ${r('u1a')} & ${r('u1b')} | ${r('done')}`
      : `${r('u0')} | ${r('u1')} | ${r('done')}`;

    b.flat(1.2).flatPx(crowd(b.n, 0)).mark(r('entry'));
    b.sign('HOT SEATS!', -0.2, 4.0);
    const floor = b.y;

    // --- BAY 1: SinkPad(s) + Updraft 0 ---
    if (!two) {
      b.flat(0.8);
      b.mark(r('u0'), 30);
      placeSinkPad(b, 60, r('u0'), { need: 1, linger: 0.9, sinkSpeed: 26, perRider: 10, riseSpeed: 155, until: r('done') });
      b.flat(1.0);
    } else {
      b.flat(0.6);
      b.mark(r('u0a'), 26);
      placeSinkPad(b, 52, r('u0a'), { need: 1, linger: 0.9, sinkSpeed: 26, perRider: 10, riseSpeed: 155, until: r('done') });
      b.flat(0.7);
      b.mark(r('u0b'), 26);
      placeSinkPad(b, 52, r('u0b'), { need: 1, linger: 0.9, sinkSpeed: 26, perRider: 10, riseSpeed: 155, until: r('done') });
      b.flat(1.0);
    }

    const fanX = b.x;
    b.add(Updraft, { x: fanX, y: floor, w: 2.0 * TILE, h: 6.8 * TILE, when: updraftWhen, speed: 360 });
    b.mark(r('fan'), TILE).flat(2.0);

    // --- WALL 1: 5.2t solid wall + 3.0t Sun-blocking TeamBlock(0) + solid ceiling above ---
    b.mark(r('wall1'));
    b.sign('WRONG SEAT!', -1.1, 6.2);
    b.block(0, 5.2, 0.9, 5.2);
    b.add(TeamBlock, { x: b.x, y: floor - 8.2 * TILE, w: 0.9 * TILE, h: 3.0 * TILE, team: 0, off: bay2Pow });
    b.block(0, 30, 0.9, 30 - 8.2);
    b.flat(0.9);

    // --- BAY 2: Moon SinkPad(s) ---
    b.mark(r('bay2'));
    b.sign('VIP BOOTH', 0.4, 4.0);
    b.flat(1.3);
    if (!two) {
      b.mark(r('u1'), 30);
      placeSinkPad(b, 60, r('u1'), { need: 1, linger: 0.9, sinkSpeed: 26, perRider: 10, riseSpeed: 155, until: r('done') });
      b.flat(1.1);
    } else {
      b.mark(r('u1a'), 26);
      placeSinkPad(b, 52, r('u1a'), { need: 1, linger: 0.9, sinkSpeed: 26, perRider: 10, riseSpeed: 155, until: r('done') });
      b.flat(0.7);
      b.mark(r('u1b'), 26);
      placeSinkPad(b, 52, r('u1b'), { need: 1, linger: 0.9, sinkSpeed: 26, perRider: 10, riseSpeed: 155, until: r('done') });
      b.flat(1.0);
    }

    // --- BAY 3 DOORWAY: Moon-blocking TeamBlock(1) + Toothed Crusher under solid wall ---
    b.mark(r('door'));
    b.block(0, 30, 2.0, 30 - 3.0);
    b.add(TeamBlock, { x: b.x, y: floor - 3.0 * TILE, w: 0.6 * TILE, h: 3.0 * TILE, team: 1, off: r('done') });
    b.add(Mover, {
      x: b.x + 0.8 * TILE, y: floor - 3.0 * TILE, w: 1.2 * TILE, h: 3.0 * TILE,
      dy: -114, when: bay2Pow, crush: true, speed: 440, returnSpeed: 640, look: 'gate',
    });
    b.flat(2.0);

    // --- BAY 3: Latch `done` ---
    b.flat(0.8);
    b.sign('SEAT TAKEN!', -0.2, 3.8);
    button(b, r('done'), two ? 2 : 1, { latch: true, w: two ? 92 : 52 });
    b.flat(2.2).mark(r('end'), -24);
  },
  *solve(bot, r) {
    const two = bot.n >= 4, { w } = bot;
    const entryX = bot.at(r('entry')), fanX = bot.at(r('fan'));
    const bay2X = bot.at(r('bay2')), doorX = bot.at(r('door')), doneX = bot.at(r('done')), endX = bot.at(r('end'));
    const floor = bot.floorAt(r('entry'));
    const wallTop = floor - 5.2 * TILE;
    const rank = teamRank(bot);
    const sun = bot.p.team === 0;
    const bay2Expr = two ? `${r('u1a')} & ${r('u1b')} | ${r('done')}` : `${r('u1')} | ${r('done')}`;
    const updraftExpr = two
      ? `${r('u0a')} & ${r('u0b')} | ${r('u1a')} & ${r('u1b')} | ${r('done')}`
      : `${r('u0')} | ${r('u1')} | ${r('done')}`;
    const done = () => bot.on(r('done'));
    const crusher = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - (doorX + 0.8 * TILE)) < 4)!.slab;
    const findPad = (sig: string) => w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === sig)!;

    /** Pump a single SinkPad continuously while stepping onto `safeX` before it gets deep. */
    const pumpPad = function* (pad: SinkPad, safeX: number, stop: () => boolean): Script {
      let resting = false;
      while (!stop()) {
        if (pad.sunk > 0.48) resting = true;
        if (resting && pad.sunk < 0.08) resting = false;
        const dest = resting ? safeX : pad.pad.cx;
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (resting && bot.b.bottom > pad.props.y + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }
      if (bot.b.bottom > pad.props.y + 2) yield* bot.hopTo(safeX);
    };

    /** Ride Updraft 0 smoothly over 5.2t Wall 1 into Bay 2! */
    const rideOverWall1 = function* (landX: number, waitReady: () => boolean): Script {
      const curbX = fanX - TILE - 20; // Safe solid curb right before Updraft 0!
      while (bot.b.cx < bay2X + 12) {
        if (bot.b.cx < curbX - 6 && bot.b.bottom >= floor - 6) {
          // Cross Bay 1 SinkPads briskly, hopping if a pad is sunken so we never snag its pit lip!
          bot.right = true;
          if (bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
          continue;
        }
        if (!waitReady()) {
          const d = curbX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          if (bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
          continue;
        }
        if (bot.b.bottom <= wallTop - 6) {
          bot.right = true;
        } else {
          const d = fanX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        }
        yield;
      }
      while (!bot.p.grounded) {
        if (bot.b.cx < landX) bot.right = true;
        yield;
      }
    };

    // Line up cleanly before Bay 1: Moons in front so they hop straight onto Updraft 0, Suns behind to pump Bay 1!
    const moons = bot.mates.filter((p) => p.team === 1).map((p) => p.slot).reverse();
    const suns = bot.mates.filter((p) => p.team === 0).map((p) => p.slot).reverse();
    yield* bot.lineUp(entryX - 18, [...moons, ...suns]);

    if (!sun) {
      // --- MOONS ---
      const needMoons = two ? 2 : 1;
      if (rank < needMoons) {
        // Ride Updraft 0 over Wall 1 (passing straight through TeamBlock(0)!) into Bay 2!
        yield* bot.idle(rank * 0.35);
        yield* rideOverWall1(bay2X + 26, () => bot.on(updraftExpr));
        // Pump our Bay 2 SinkPad until Suns latch `done`!
        const myPad = two ? findPad(rank === 0 ? r('u1b') : r('u1a')) : findPad(r('u1'));
        const safeX = two
          ? (rank === 0 ? myPad.props.x - 14 : myPad.props.x - 22)
          : myPad.props.x - 24;
        yield* bot.go(myPad.pad.cx, { tol: 8, max: 3 });
        yield* pumpPad(myPad, safeX, done);
      } else {
        // Spare Moon (6–7p): waits safely on entry bank until `done`, then rides Updraft 0 across!
        yield* bot.hold(entryX - 24 - rank * 26, done);
        yield* rideOverWall1(bay2X + 24, () => bot.on(updraftExpr));
      }
      yield* bot.idle(0.15 + rank * 0.1);
      yield* bot.go(endX - rank * 22, { through: true });
      return;
    }

    // --- SUNS ---
    const needPads = two ? 2 : 1;
    const myBay1Pad = rank < needPads ? findPad(two ? (rank === 0 ? r('u0b') : r('u0a')) : r('u0')) : null;

    if (myBay1Pad) {
      // Wait for front Moons to clear past Bay 1 SinkPads, then pump Bay 1 until Moons power Bay 2!
      const moonCrew = moons.slice(0, needPads).map((s) => w.players[s]);
      yield* bot.hold(entryX - 24 - rank * 28, () => bot.on(bay2Expr) || moonCrew.every((p) => p.body.x > myBay1Pad.pad.right + 4));
      if (!bot.on(bay2Expr)) {
        const safeX = two
          ? (rank === 0 ? myBay1Pad.props.x + myBay1Pad.width + 16 : myBay1Pad.props.x - 20)
          : myBay1Pad.props.x - 22;
        yield* bot.go(myBay1Pad.pad.cx, { tol: 8, max: 3 });
        yield* pumpPad(myBay1Pad, safeX, () => bot.on(bay2Expr));
      }
      // Now Bay 2 is powered (Sun Wall dropped & Updraft 0 is ON): ride Updraft 0 -> Bay 2 -> through Crusher -> latch `done`!
      yield* bot.idle(rank * 0.45);
      yield* rideOverWall1(bay2X + 26, () => bot.on(bay2Expr));
      const doneBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('done'))!;
      const doneSpot = !two ? doneX : doneBtn.props.x + doneBtn.width - 20 - rank * (doneBtn.width - 40);
      while (!done()) {
        // Sprint through Bay 2 (hopping cleanly over sunken SinkPads or pumping Moons) and under the lifted Crusher!
        if (bot.b.cx < doorX + 10 && crusher.bottom > floor - 52) {
          const waitX = doorX - 28;
          if (Math.abs(bot.b.cx - waitX) > 10) bot.steer(Math.sign(waitX - bot.b.cx));
          yield;
          continue;
        }
        const d = doneSpot - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        if (!bot.p.grounded && bot.b.vy < 0) {
          bot.jump = true;
        } else if (bot.b.cx < doorX - 12 && (bot.b.bottom > floor + 2 || (bot.p.grounded && d > 20 && bot.b.vx < 35))) {
          bot.jump = true;
        }
        yield;
      }
      yield* bot.idle(0.15 + rank * 0.08);
      yield* bot.go(endX - rank * 22, { through: true });
    } else {
      // Extra Suns (3p, 5–7p): wait cleanly left of Bay 1 SinkPads until `done` latches, then ride Updraft 0 across!
      yield* bot.hold(entryX - 24 - rank * 28, done);
      yield* bot.idle((rank - needPads) * 0.4);
      yield* rideOverWall1(bay2X + 24, () => bot.on(updraftExpr));
      yield* bot.go(endX - rank * 22, { through: true });
    }
  },
});

/**
 * 3. Seat Stealer ({ count, swap }):
 * +2t-high Ice Counterweight Balcony patrolled by EvilLevi (RC at 4–7p) feeding Hoist (STEP = 108px,
 * floor = n <= 3 ? 3 : 4, floors = floor + 1, auto: up). Boop Levi dizzy (+2) alongside 1 (2–3p) or 2 (4–7p)
 * balcony helpers to hit exact floor 3/4 without frying riders in the `y_ledge - 56` Laser -> riders latch `up`!
 */
export const seatStealer = (): Room => {
  const STEP = 108;
  const helpers = (n: number) => (n <= 3 ? 1 : 2);
  const targetFloor = (n: number) => (n <= 3 ? 3 : 4);
  return {
    lay(b, r) {
      const n = b.n, h = helpers(n), fl = targetFloor(n), riders = n - h;
      const rc = n >= 4;
      const plateW = rc ? 5.6 * TILE : 4.6 * TILE;
      const deckW = crowd(Math.max(h, riders), 0.9);
      const upPx = fl * STEP;

      b.flat(1.6).flatPx(crowd(n, 0)).mark(r('entry'));
      const floor = b.y;
      const plateX = b.x;
      const plateY = floor - 2 * TILE;

      // +2t-high Ice Counterweight Balcony (solid 24px slab leaves 56px walkable clearance underneath!)
      b.sign('BOOP THE HOST!', 0.4, 5.2);
      b.add(Ice, { x: plateX, y: plateY, w: plateW, slip: 0.10 });
      b.add(EvilLevi, {
        x: plateX + 10, to: plateX + plateW - 10, y: plateY,
        startX: plateX + plateW * 0.58, rc, speed: rc ? 104 : 62, lunge: true,
      });
      b.mark(r('plate'), plateW / 2).flatPx(plateW);

      // Small 1.4t boarding step between Balcony and Hoist so riders can easily board the floor-1 deck (108px)
      b.flat(0.9).block(0, 1.4, 1.1, 1.4).mark(r('step'), 0.55 * TILE).flat(1.1).flat(0.2);

      // Hoist shaft
      b.add(Hoist, {
        x: b.x, y: floor + 1, w: deckW, step: STEP,
        plateX, plateW, plateY, floors: fl + 1, floor: fl, auto: r('up'), need: h,
      });
      b.mark(r('deck'), deckW / 2).x += Math.round(deckW) + 4;

      // High ledge at exact y_ledge = floor - fl * STEP with Laser at y_ledge - 56!
      b.risePx(upPx);
      b.block(0, 31.4, 1.0, 30);
      b.add(Laser, { x: b.x - 8, y: b.y - 56, aim: 'left', range: deckW });
      b.mark(r('ledge'));
      b.sign('DUCK THE LASER!', 0.4, 3.6);
      b.flat(2.4);
      button(b, r('up'), h, { latch: true, w: h === 2 ? 92 : 52 }).flat(2.2).mark(r('end'), -20);
    },
    *solve(bot, r) {
      const h = helpers(bot.n), fl = targetFloor(bot.n), riders = bot.n - h, { w } = bot;
      const entryX = bot.at(r('entry')), plateCx = bot.at(r('plate')), stepX = bot.at(r('step'));
      const deckCx = bot.at(r('deck')), ledgeX = bot.at(r('ledge')), upX = bot.at(r('up')), endX = bot.at(r('end'));
      const floor = bot.floorAt(r('entry')), plateY = floor - 2 * TILE, yLedge = floor - fl * STEP;
      const hoist = w.entities.find((e): e is Hoist => e instanceof Hoist && e.props.auto === r('up'))!;
      const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - plateY) < 4)!;
      const upBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('up'))!;
      const up = () => bot.on(r('up'));
      const plateLeft = hoist.props.plateX;
      const plateRight = plateLeft + hoist.props.plateW;
      const riderList = Array.from({ length: riders }, (_, i) => who(bot, i));

      yield* bot.lineUp(entryX - 16);

      if (bot.role < riders) {
        // --- RIDERS ---
        const rIdx = bot.role;
        const deckSpot = riders === 1
          ? deckCx
          : hoist.deck.x + hoist.deck.w - 22 - (rIdx / (riders - 1)) * (hoist.deck.w - 44);
        const upSpot = h === 1
          ? upX
          : upBtn.props.x + upBtn.width - 20 - Math.min(rIdx, h - 1) * (upBtn.width - 40);

        yield* bot.idle(rIdx * 0.22);
        // Walk under the +2t Ice Balcony to the 1.4t boarding step, then hop onto Hoist.deck!
        while (!(bot.p.grounded && Math.abs(bot.b.bottom - hoist.deck.y) <= 4 && bot.b.cx > hoist.deck.x + 8 && bot.b.cx < hoist.deck.right - 8)) {
          if (bot.b.cx < stepX - 48) {
            // Walk strictly under balcony (no jumping!)
            bot.right = true;
          } else if (bot.b.bottom > floor - 48 && bot.b.cx < stepX + 16) {
            // Hop onto the 1.4t boarding step
            if (bot.p.grounded) { bot.jump = true; bot.right = true; }
            else { bot.jump = bot.b.vy < 0; bot.steer(Math.sign(stepX - bot.b.cx)); }
          } else if (bot.b.cx < hoist.deck.x + 12) {
            // Hop from boarding step onto Hoist.deck (at floor 1)
            if (bot.p.grounded) { bot.jump = true; bot.right = true; }
            else { bot.jump = bot.b.vy < 0; bot.right = true; }
          } else {
            const d = deckSpot - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }

        // Wait calmly on Hoist.deck until helpers lift us to exact yLedge — NEVER jump under the Laser!
        while (hoist.deck.y > yLedge + 3) {
          const d = deckSpot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }

        // Walk cleanly right off Hoist.deck onto the ledge and latch `up` (ZERO jumping!)
        while (!up()) {
          const d = upSpot - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          yield;
        }
        // Clear the deck edge so helpers have room when auto-lift arrives
        while (bot.b.cx < endX - rIdx * 18) { bot.right = true; yield; }
        return;
      }

      // --- BALCONY HELPERS (1 at 2–3p, 2 at 4–7p) ---
      const hIdx = bot.role - riders; // 0 = Booper, 1 = Second Helper (4–7p)
      const waitX = entryX - 24 - bot.role * 32;
      const ridersAboard = () => riderList.every((p) => p.grounded && Math.abs(p.body.bottom - hoist.deck.y) <= 4 && p.body.cx > hoist.deck.x + 6 && p.body.cx < hoist.deck.right - 6);

      // Wait safely left of the balcony until all riders are aboard Hoist.deck!
      yield* bot.hold(waitX, () => up() || ridersAboard());

      /** Jump from the left ground onto the +2t Ice Balcony safely and land near `aimX`. */
      const climbBalcony = function* (aimX: number): Script {
        while (!(bot.p.grounded && Math.abs(bot.b.bottom - plateY) <= 4) && !up()) {
          const takeX = plateLeft - 24;
          if (bot.p.grounded && bot.b.bottom >= floor - 6) {
            if (Math.abs(bot.b.cx - takeX) > 14) bot.steer(Math.sign(takeX - bot.b.cx));
            else { bot.jump = true; bot.right = true; }
          } else {
            bot.jump = bot.b.vy < 0;
            if (bot.b.bottom <= plateY + 14) {
              const d = aimX - bot.b.cx;
              if (Math.sign(bot.b.vx) === Math.sign(d) && Math.abs(bot.b.vx) > Math.max(40, Math.abs(d) * 2.5)) {
                bot.steer(-Math.sign(d));
              } else if (Math.abs(d) > 6) {
                bot.steer(Math.sign(d));
              }
            } else {
              bot.right = true;
            }
          }
          yield;
        }
      };

      if (hIdx === 0) {
        // Helper 0: climb onto +2t Ice Balcony and boop EvilLevi dizzy (+2) until `up` latches!
        while (!up()) {
          if (bot.b.bottom > plateY + 10) {
            // Wait until Levi is moving right (away from left edge) or well to the right before climbing up!
            const safeToClimb = !levi.awake || (levi.dir > 0 && levi.x > plateLeft + 84) || levi.x > plateRight - 44;
            if (!safeToClimb) {
              const d = (plateLeft - 26) - bot.b.cx;
              if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              yield;
              continue;
            }
            yield* climbBalcony(plateLeft + 24);
            continue;
          }
          if (levi.daze < 1.1) {
            // Boop EvilLevi's head! Account for Ice slide + Levi lunge speed so we ALWAYS hit him while falling (vy > 60)!
            const dx = levi.x - bot.b.cx;
            const dirTo = Math.sign(dx || 1);
            const leviSpd = levi.props.rc ? 138 : 104;
            const relClosing = (bot.b.vx - levi.dir * leviSpd) * dirTo;
            const ttc = relClosing > 20 ? Math.abs(dx) / relClosing : 99;
            const tooClose = Math.abs(dx) < (levi.props.rc ? 155 : 130) || ttc < 0.50;
            if (bot.p.grounded) {
              if (tooClose) {
                bot.jump = true;
                bot.steer(-dirTo);
              } else {
                bot.steer(dirTo);
              }
            } else {
              bot.jump = bot.b.vy < 0;
              if (bot.b.vy < 90 && Math.abs(dx) < 90) {
                // Rising or near apex: keep clear so we drop cleanly onto his head with vy > 60!
                bot.steer(-dirTo);
              } else if (Math.abs(dx) > 4) {
                bot.steer(dirTo);
              }
            }
          } else {
            // Levi is dizzy (+2)! Hold cleanly on the Ice Balcony without falling off!
            const parkX = Math.max(plateLeft + 32, Math.min(plateRight - 32, plateCx + 24));
            const d = parkX - bot.b.cx;
            if (Math.abs(d) <= 18) {
              if (Math.abs(bot.b.vx) > 22) bot.steer(-Math.sign(bot.b.vx));
            } else {
              bot.steer(Math.sign(d));
            }
          }
          yield;
        }
      } else {
        // Helper 1 (4–7p): wait until Helper 0 boops RC Levi dizzy, then climb onto the left end of the Ice Balcony!
        while (!up()) {
          if (bot.b.bottom > plateY + 10) {
            if (levi.daze < 1.4) {
              const d = waitX - bot.b.cx;
              if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              yield;
              continue;
            }
            yield* climbBalcony(plateLeft + 34);
            continue;
          }
          if (levi.daze < 0.35 && levi.awake && Math.abs(levi.x - bot.b.cx) < 64) {
            // Hop safely over Levi if he wakes up right beside us
            if (bot.p.grounded) { bot.jump = true; bot.left = true; }
            else { bot.jump = bot.b.vy < 0; bot.left = true; }
            yield;
            continue;
          }
          const parkX = plateLeft + 34;
          const d = parkX - bot.b.cx;
          if (Math.abs(d) <= 14) {
            if (Math.abs(bot.b.vx) > 22) bot.steer(-Math.sign(bot.b.vx));
          } else {
            bot.steer(Math.sign(d));
          }
          yield;
        }
      }

      // `up` is latched! Drop off the right side of the balcony -> wait for auto-Hoist at floor -> ride up & walk off!
      while (bot.b.bottom < floor - 4 && bot.b.cx < plateRight + 24) {
        bot.right = true;
        yield;
      }
      yield* bot.until(() => Math.abs(hoist.deck.y - floor) <= 4);
      yield* bot.idle(hIdx * 0.25);
      const myDeckSpot = h === 1 ? deckCx : deckCx + (hIdx === 0 ? 18 : -18);
      while (!(bot.p.grounded && Math.abs(bot.b.bottom - hoist.deck.y) <= 4 && bot.b.cx > hoist.deck.x + 8 && bot.b.cx < hoist.deck.right - 8)) {
        if (bot.b.cx < stepX - 48 && bot.b.bottom > floor - 10) {
          bot.right = true;
        } else if (bot.b.bottom > floor - 48 && bot.b.cx < stepX + 16) {
          if (bot.p.grounded) { bot.jump = true; bot.right = true; }
          else { bot.jump = bot.b.vy < 0; bot.right = true; }
        } else {
          const d = myDeckSpot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
        yield;
      }
      // Ride auto-Hoist to yLedge, then WALK (never jump!) straight onto the ledge!
      while (hoist.deck.y > yLedge + 3) {
        const d = myDeckSpot - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      while (bot.b.cx < ledgeX + 36) { bot.right = true; yield; }
      yield* bot.go(endX, { through: true });
    },
  };
};

const LOUNGE_SPLIT: Record<number, [number, number, number]> = {
  3: [1, 1, 1],
  4: [2, 1, 1],
  5: [2, 2, 1],
  6: [2, 2, 2],
  7: [2, 3, 2],
};

/**
 * 4. Lunar Lounge ({ count, ride, teams, swap }):
 * Ground Chair 0 (exact, need: g0, emits: c0, overload: ov0) powers MoonZone (gravity: 0.36, when: c0).
 * At 2p: 1 Floating Chair 1 (+5.0t). At 3–7p: Sun Floating Chair 1 (TeamBlock(0), +4.8t, need: s) &
 * Moon Floating Chair 2 (TeamBlock(1), +5.4t, need: m) with exact splits 3p:[1,1,1]..7p:[2,3,2].
 * Every chair has a centered Neon Bumper (when: ov_i, power: 720) that snaps solid & pinballs everyone if overloaded!
 */
export const lunarLounge = (): Room => ({
  lay(b, r) {
    const twoP = b.n <= 2;
    const [g0, s, m] = twoP ? [1, 1, 0] : (LOUNGE_SPLIT[b.n] ?? [2, 3, 2]);
    const W = twoP ? 10.5 : 14.8;
    const gateWhen = twoP ? `${r('c0')} & ${r('c1')}` : `${r('c0')} & ${r('c1')} & ${r('c2')}`;

    b.flat(1.4).flatPx(crowd(b.n, 0)).mark(r('entry'));
    b.sign('LUNAR LOUNGE', -0.4, 4.2);
    const x0 = b.x, floor = b.y;

    // MoonZone spans the entire lounge floor up to +9.0t overhead, powered by exact Ground Chair 0!
    b.add(MoonZone, {
      x: x0, y: floor - 9.0 * TILE, w: W * TILE, h: 9.2 * TILE,
      gravity: 0.36, when: r('c0'),
    });

    const btnW = (need: number) => (need + 1) * 34 + 10;

    if (twoP) {
      const w0 = btnW(1), c0X = x0 + Math.round(2.6 * TILE - w0 / 2);
      b.add(Button, { x: c0X, y: floor, w: w0, emits: r('c0'), need: 1, exact: true, overload: r('ov0') });
      b.add(Bumper, { x: c0X + w0 / 2, y: floor - 24, r: 22, power: 720, when: r('ov0'), color: '#ffd43b' });
      b.mark(r('c0'), c0X - x0 + w0 / 2);

      const w1 = btnW(1), p1W = w1 + 28, p1X = x0 + Math.round(7.4 * TILE - p1W / 2), c1Y = floor - 5.0 * TILE;
      b.block((p1X - x0) / TILE, 5.0, p1W / TILE, 0.5, true);
      b.add(Button, { x: p1X + 14, y: c1Y, w: w1, emits: r('c1'), need: 1, exact: true, overload: r('ov1') });
      b.add(Bumper, { x: p1X + p1W / 2, y: c1Y - 24, r: 22, power: 720, when: r('ov1'), color: '#ff2ec4' });
      b.mark(r('c1'), p1X - x0 + p1W / 2);
      b.sign('TOP SEAT!', (p1X - x0) / TILE, 7.4);
    } else {
      // Ground Chair 0 centered at x0 + 7.4t
      const w0 = btnW(g0), c0X = x0 + Math.round(7.4 * TILE - w0 / 2);
      b.add(Button, { x: c0X, y: floor, w: w0, emits: r('c0'), need: g0, exact: true, overload: r('ov0') });
      b.add(Bumper, { x: c0X + w0 / 2, y: floor - 24, r: 22, power: 720, when: r('ov0'), color: '#ffd43b' });
      b.mark(r('c0'), c0X - x0 + w0 / 2);
      b.sign('VIP SEATING', (c0X - x0) / TILE - 0.3, 3.1);

      // Sun Floating Chair 1 (TeamBlock(0), +4.8t) on the left side
      const w1 = btnW(s), p1W = w1 + 24, p1X = x0 + Math.round(0.7 * TILE), c1Y = floor - 4.8 * TILE;
      b.add(TeamBlock, { x: p1X, y: c1Y, w: p1W, h: 22, team: 0 });
      b.add(Button, { x: p1X + 12, y: c1Y, w: w1, emits: r('c1'), need: s, exact: true, overload: r('ov1') });
      b.add(Bumper, { x: p1X + p1W / 2, y: c1Y - 24, r: 22, power: 720, when: r('ov1'), color: '#ff8a00' });
      b.mark(r('c1'), p1X - x0 + p1W / 2);
      b.sign('SUN DECK', (p1X - x0) / TILE, 7.2);

      // Moon Floating Chair 2 (TeamBlock(1), +5.4t) on the right side
      const w2 = btnW(m), p2W = w2 + 24, p2X = x0 + Math.round(14.1 * TILE - p2W), c2Y = floor - 5.4 * TILE;
      b.add(TeamBlock, { x: p2X, y: c2Y, w: p2W, h: 22, team: 1 });
      b.add(Button, { x: p2X + 12, y: c2Y, w: w2, emits: r('c2'), need: m, exact: true, overload: r('ov2') });
      b.add(Bumper, { x: p2X + p2W / 2, y: c2Y - 24, r: 22, power: 720, when: r('ov2'), color: '#00e5ff' });
      b.mark(r('c2'), p2X - x0 + p2W / 2);
      b.sign('MOON DECK', (p2X - x0) / TILE, 7.8);
    }

    b.flat(W);
    gate(b, gateWhen, r('gate'), { stay: true });
    b.sign('FIVE STARS!', -0.2, 3.6);
    b.flat(2.2);
  },
  *solve(bot, r) {
    const twoP = bot.n <= 2, { w } = bot;
    const [g0, s, m] = twoP ? [1, 1, 0] : (LOUNGE_SPLIT[bot.n] ?? [2, 3, 2]);
    const x0 = bot.at(r('entry')), gateX = bot.at(r('gate')), floor = bot.floorAt(r('entry'));
    const gateEnt = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 8)!;
    const done = () => gateEnt.state.gone;
    const btn0 = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('c0'))!;
    const btn1 = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('c1'))!;
    const btn2 = twoP ? null : w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('c2'))!;

    const groundSlots = Array.from({ length: g0 }, (_, i) => i);
    const moonFlyers = twoP ? [1] : bot.mates.filter((p) => p.slot >= g0 && p.team === 1).map((p) => p.slot).reverse();
    const sunFlyers = twoP ? [] : bot.mates.filter((p) => p.slot >= g0 && p.team === 0).map((p) => p.slot).reverse();

    // Line up: Moon flyers in front (cross Ground Chair 0 while it's empty!), Ground sitters middle, Sun flyers rear!
    yield* bot.lineUp(x0 - 18, [...moonFlyers, ...groundSlots.slice().reverse(), ...sunFlyers]);

    /** Leap cleanly from `takeOffX` in MoonZone up onto floating chair `btn` at `seatSpot`! */
    const floatToChair = function* (btn: Button, takeOffX: number, seatSpot: number): Script {
      const chairY = btn.props.y;
      while (!done()) {
        if (bot.b.bottom <= chairY + 4 && bot.b.cx >= btn.props.x - 10 && bot.b.cx <= btn.props.x + btn.width + 10 && bot.p.grounded) {
          const d = seatSpot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
          continue;
        }
        if (bot.p.grounded && bot.b.bottom >= floor - 6) {
          if (Math.abs(bot.b.cx - takeOffX) > 14) {
            bot.steer(Math.sign(takeOffX - bot.b.cx));
            yield;
            continue;
          }
          if (!bot.on(r('c0'))) { yield; continue; }
          bot.jump = true;
          yield;
          while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
            bot.jump = bot.b.vy < 0;
            // Rise straight up in the clear lane until feet clear chairY, then drift horizontally onto seatSpot!
            const aim = bot.b.bottom <= chairY + 6 ? seatSpot : takeOffX;
            const d = aim - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
        } else {
          // Airborne (e.g., mid-fall): steer back toward clear takeoff lane
          const aim = bot.b.bottom <= chairY + 6 ? seatSpot : takeOffX;
          const d = aim - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
      }
    };

    if (bot.slot < g0) {
      // Ground Chair 0 sitters: wait until Moon flyers have cleared past Ground Chair 0, then hold exact spot!
      const flyersRight = moonFlyers.map((slot) => w.players[slot]);
      yield* bot.hold(x0 - 22 - bot.slot * 28, () => done() || flyersRight.every((p) => p.body.x > btn0.props.x + btn0.width + 10));
      const gSpot = g0 === 1
        ? btn0.props.x + btn0.width / 2
        : btn0.props.x + 24 + (bot.slot / (g0 - 1)) * (btn0.width - 48);
      yield* bot.hold(gSpot, done);
      yield* bot.idle(0.15 + bot.slot * 0.08);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    if (twoP) {
      // 2p Floating Chair 1 (+5.0t)
      const takeOffX = btn1.props.x - 36;
      yield* bot.go(takeOffX, { tol: 10, max: 4 });
      yield* floatToChair(btn1, takeOffX, btn1.props.x + btn1.width / 2);
      while (bot.b.bottom < floor - 6) { bot.right = true; yield; }
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    if (bot.p.team === 0) {
      // Sun Floating Chair 1 (+4.8t, TeamBlock(0))
      const idx = sunFlyers.indexOf(bot.slot);
      const seatSpot = s === 1
        ? btn1.props.x + btn1.width / 2
        : btn1.props.x + 22 + ((s - 1 - idx) / (s - 1)) * (btn1.width - 44);
      const takeOffX = btn1.props.x + btn1.width + 32;
      // Wait for ground sitters to pass into Ground Chair 0, and previous Sun flyer to land on Sun Chair 1!
      const grounders = groundSlots.map((slot) => w.players[slot]);
      const prevSun = idx > 0 ? w.players[sunFlyers[idx - 1]] : null;
      yield* bot.hold(x0 - 20 - idx * 28, () => done() || (grounders.every((p) => p.body.x > takeOffX + 18) && (!prevSun || (prevSun.grounded && prevSun.body.bottom <= btn1.props.y + 6))));
      yield* floatToChair(btn1, takeOffX, seatSpot);
      while (bot.b.bottom < floor - 6) { bot.right = true; yield; }
      yield* bot.idle(0.15 + idx * 0.08);
      yield* bot.go(gateX + 56, { through: true });
    } else {
      // Moon Floating Chair 2 (+5.4t, TeamBlock(1))
      const idx = moonFlyers.indexOf(bot.slot);
      const seatSpot = m === 1
        ? btn2!.props.x + btn2!.width / 2
        : btn2!.props.x + 22 + ((m - 1 - idx) / (m - 1)) * (btn2!.width - 44);
      const takeOffX = btn2!.props.x - 36;
      const waitX = takeOffX + idx * 44;
      const prevMoon = idx > 0 ? w.players[moonFlyers[idx - 1]] : null;
      yield* bot.go(waitX, { tol: 10, max: 5 });
      if (prevMoon) {
        yield* bot.hold(waitX, () => done() || (prevMoon.grounded && prevMoon.body.bottom <= btn2!.props.y + 6));
      }
      yield* floatToChair(btn2!, takeOffX, seatSpot);
      while (bot.b.bottom < floor - 6) { bot.left = true; yield; }
      yield* bot.idle(0.15 + idx * 0.08);
      yield* bot.go(gateX + 56, { through: true });
    }
  },
});

/**
 * 5. Last Call ({ chase, dance, ride, swap } when wrapped in chase):
 * flat(6) -> 6.5t Ice Bouncer Alley (low Bumper 1 at y - 20 to hop over, high Bumper 2 at y - 90 to duck under)
 * -> 2.2t solid braking pad -> Silent Ice DanceFloor (rounds: 2, secret: false) with 1 (2–3p) or 2 (4–7p: Normal + RC)
 * Sleeping Evil Levis + Gate-wall Bumper (when: !done) -> stay: true Exit Gate!
 */
export const lastCall = (): Room => ({
  lay(b, r) {
    const two = b.n >= 4;
    const danceW = (two ? 10.0 : 7.0) * TILE;

    b.flat(6.0).mark(r('alley'));
    b.sign('LAST CALL!', -2.2, 3.8);
    b.sign('HOP! THEN DUCK!', 0.6, 4.4);
    const alleyX = b.x, floor = b.y;

    // 6.5t Ice Bouncer Alley: Low Bumper 1 (y - 20) to hop over, High Bumper 2 (y - 90) to glide under!
    b.add(Ice, { x: alleyX, y: floor, w: 6.5 * TILE, slip: 0.10 });
    b.add(Bumper, { x: alleyX + 1.5 * TILE, y: floor - 20, r: 18, power: 680, color: '#ff2ec4' });
    b.mark(r('bump1'), 1.5 * TILE);
    b.add(Bumper, { x: alleyX + 5.0 * TILE, y: floor - 90, r: 20, power: 680, color: '#00e5ff' });
    b.mark(r('bump2'), 5.0 * TILE);
    b.flat(6.5);

    // 2.2t solid braking pad (high traction!) so everyone kills ice speed before tiptoeing onto the Silent DanceFloor
    b.mark(r('brake')).flat(2.2);

    // Silent Ice DanceFloor (rounds: 2, secret: false) + Sleeping Evil Levi(s)
    const danceX = b.x;
    b.add(Ice, { x: danceX, y: floor, w: danceW, slip: 0.10 });
    b.add(DanceFloor, { x: danceX, y: floor, w: danceW, rounds: 2, secret: false, emits: r('done') });
    b.mark(r('dance'), danceW / 2);

    if (!two) {
      b.add(EvilLevi, {
        x: danceX + 1.2 * TILE, to: danceX + danceW - 1.2 * TILE, y: floor,
        startX: danceX + danceW * 0.55, sleep: true, speed: 68,
      });
    } else {
      b.add(EvilLevi, {
        x: danceX + 1.2 * TILE, to: danceX + 4.8 * TILE, y: floor,
        startX: danceX + 2.8 * TILE, sleep: true, speed: 68,
      });
      b.add(EvilLevi, {
        x: danceX + 5.2 * TILE, to: danceX + danceW - 1.2 * TILE, y: floor,
        startX: danceX + 7.4 * TILE, rc: true, sleep: true, speed: 110,
      });
    }
    b.flatPx(danceW);

    // Gate-wall Bumper (when: !done) punts over-sliders back onto the Ice DanceFloor until the dance finishes!
    b.flat(0.9);
    b.add(Bumper, { x: b.x - 12, y: floor - 24, r: 18, power: 680, when: `!${r('done')}`, color: '#ffd43b' });
    gate(b, r('done'), r('gate'), { stay: true });
    b.sign('ENCORE!', 0.4, 3.4);
    b.flat(2.2);
  },
  *solve(bot, r) {
    const { w } = bot;
    const bump1X = bot.at(r('bump1')), brakeX = bot.at(r('brake')), gateX = bot.at(r('gate'));
    const club = w.entities.find((e): e is DanceFloor => e instanceof DanceFloor && e.props.emits === r('done'))!;
    const danceX = club.props.x, danceW = club.props.w, floor = club.props.y;
    const done = () => bot.on(r('done'));

    // Stagger lightly at entry so nobody collides while hopping Low Bumper 1!
    yield* bot.idle(bot.role * 0.14);

    // Phase 1: Skate through the 6.5t Ice Bouncer Alley — short-hop Low Bumper 1, glide smoothly under High Bumper 2!
    let clearedLow = false;
    while (bot.b.cx < brakeX + 28) {
      if (!clearedLow && bot.b.cx > bump1X + 26) clearedLow = true;
      if (!clearedLow) {
        const dx = bump1X - bot.b.cx;
        if (bot.p.grounded && dx > 14 && dx < 54) {
          bot.jump = true;
          bot.right = true;
        } else if (!bot.p.grounded) {
          // Cut jump slightly early once we're safely over Low Bumper 1 (top = floor - 38) so we land well before High Bumper 2!
          bot.jump = bot.b.vy < 0 && bot.b.bottom > floor - 52;
          bot.right = true;
        } else {
          bot.right = true;
        }
      } else {
        // Stay grounded gliding cleanly UNDER High Bumper 2 (y - 90) onto the solid braking pad!
        bot.right = true;
      }
      yield;
    }

    // Phase 2: Brake cleanly on the solid 2.2t braking pad so we never blast into the Gate-wall Bumper!
    while (Math.abs(bot.b.vx) > 95 && bot.b.cx < danceX - 8) {
      bot.left = true;
      yield;
    }

    // Phase 3: Tiptoe onto the Silent Ice DanceFloor (NEVER JUMP!) -> pack dynamically by arrival order -> dance!
    const safeRight = danceX + danceW - 76;
    const spacing = Math.min(44, Math.floor((danceW - 110) / Math.max(1, bot.n - 1)));

    while (!done()) {
      const ahead = w.players.filter((p) => p !== bot.p && p.present && p.body.cx > bot.b.cx).length;
      const mySpot = Math.max(danceX + 34, safeRight - ahead * spacing);
      const stopX = bot.b.cx + bot.b.vx * 0.26;
      const slidingOutRight = bot.b.cx > danceX + danceW - 28 && bot.b.vx > 20;
      const slidingOutLeft = bot.b.cx < danceX + 20 && bot.b.vx < -20;
      if (bot.b.cx < danceX + 16 || (bot.b.cx < mySpot - 16 && stopX < mySpot)) {
        bot.right = true;
      } else if (bot.b.cx > danceX + danceW - 10 || slidingOutRight) {
        bot.left = true;
      } else if (slidingOutLeft) {
        bot.right = true;
      } else {
        // Safely in our arrival-ordered lane on the DanceFloor: hands off movement so emote is NEVER cancelled!
        if (!club.state.done && bot.p.emote?.id !== club.wants) bot.p.react(w, club.wants);
      }
      yield;
    }

    // Gate is permanently open & Gate-wall Bumper is OFF: tiptoe cleanly out past the Exit Gate!
    yield* bot.idle(0.12 + bot.role * 0.06);
    while (bot.b.cx < gateX + 56) {
      bot.right = true;
      yield;
    }
  },
});
