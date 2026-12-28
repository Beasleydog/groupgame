import { TICK, TILE } from '../core/constants.ts';
import type { Team } from '../core/player.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Arrival } from '../entities/arrival.ts';
import { Bramble } from '../entities/bramble.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Hat } from '../entities/hat.ts';
import { Ice } from '../entities/ice.ts';
import { Laser } from '../entities/laser.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { TeamBlock } from '../entities/team-block.ts';
import { Watcher } from '../entities/watcher.ts';
import { crowd } from '../level/scale.ts';
import { arrival, button, gate } from './parts.ts';
import type { Room } from './room.ts';

const SINK_DEPTH = 80;

const slotsOf = (n: number, team: Team) =>
  Array.from({ length: n }, (_, i) => i).filter((s) => (s % 2) === team);

/** Place a floor-mounted SinkPad over a spike pit of width `wPx`, advancing `b.x` by `wPx`. */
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

/**
 * Hold a SinkPad at `targetX` by tapping a crisp 1-tick short-hop (~0.23s airtime < linger) whenever
 * it sinks past 36% so it springs flush without dropping the signal.
 */
function* holdSinkPad(bot: Bot, pad: SinkPad, targetX: number, done: () => boolean): Script {
  while (!done()) {
    if (Math.abs(bot.b.cx - targetX) > 7 && bot.p.grounded) {
      bot.steer(Math.sign(targetX - bot.b.cx));
      yield;
      continue;
    }
    if (pad.sunk > 0.36 && bot.p.grounded) {
      bot.jump = true;
      yield;
      while (!bot.p.grounded && !done()) {
        const d = targetX - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
      continue;
    }
    yield;
  }
}

/** Walk briskly right to `targetX`, hopping cleanly if a SinkPad underneath has sunk > 1px. */
function* walkAcrossPads(bot: Bot, targetX: number, floor: number): Script {
  while (bot.b.cx < targetX - 8 || !bot.p.grounded) {
    if (!bot.p.grounded) {
      bot.jump = bot.b.vy < 0;
      const d = targetX - bot.b.cx;
      if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      yield;
      continue;
    }
    if (bot.b.bottom > floor + 1) bot.jump = true;
    const d = targetX - bot.b.cx;
    if (Math.abs(d) > 6) bot.steer(Math.sign(d));
    yield;
  }
}

/** True once Watcher has started ticking. */
const eyeTicking = (eye: Watcher) => eye.active || eye.left < eye.props.shut - 0.05;
/** True when grounded players should freeze before/during red light. */
const redSoon = (eye: Watcher, safe: () => boolean, margin = 0.35) =>
  !safe() && eyeTicking(eye) && (eye.active || eye.left <= margin);
/** True when there is at least `need` seconds of green light left (or Watcher is off/asleep). */
const greenEnough = (eye: Watcher, safe: () => boolean, need: number) =>
  safe() || !eyeTicking(eye) || (!eye.active && eye.left > need);

/**
 * 1. Umbra Leap ({ dark, teams, ride, hold }):
 * Lead Sun caps an upward Orange Sun Laser (`aim: 'up', y: floor - 2, team: 0, off: arch`) while at `n >= 3`
 * the other Suns hold a hydraulic `SinkPad(need: sunCount - 1)` powering `MoonZone(team: 1, gravity: 0.38)`.
 * Moons float up over the `5.6t` divider wall across the `+5.6t` `TeamBlock(1)` roof, latch `arch` (`need: moonCount`),
 * then drop down in front of the horizontal Blue Moon Laser (`team: 1, aim: 'left', off: safe`) to shield Suns
 * through the `2.2t`-ceiling tunnel to `Arrival(safe)`.
 */
export const umbraLeap = (): Room => ({
  lay(b, r) {
    const sunCount = Math.ceil(b.n / 2);
    const moonCount = Math.floor(b.n / 2);
    const hasPad = b.n >= 3;
    const padNeed = Math.max(1, sunCount - 1);
    const padW = Math.max(64, padNeed * 34 + 16);

    b.flat(1.8).flatPx(crowd(b.n, 0));
    const x0 = b.x, floor = b.y;
    b.mark(r('entry'));
    b.flat(1.2);

    if (hasPad) {
      b.mark(r('pad'), padW / 2);
      placeSinkPad(b, padW, r('lunar'), {
        need: padNeed,
        linger: 0.95,
        sinkSpeed: 24,
        perRider: 5,
        riseSpeed: 185,
        until: r('arch'),
      });
      b.flat(2.4);
    } else {
      b.flat(1.8);
    }

    // Upward Orange Sun Laser Cap on floor - 2 (snuffed completely when a Sun stands over it!)
    const laserX = b.x + Math.round(1.3 * TILE);
    b.mark(r('cap'), Math.round(1.3 * TILE));
    b.sign('CAP THE SUN!', 0.2, 3.0);
    b.add(Laser, { x: laserX, y: floor - 2, aim: 'up', team: 0, range: 14 * TILE, off: r('arch') });
    b.flat(2.6);

    // MoonZone lifts Moons over the 5.6t divider wall (stops cleanly before `arch` so drop is snappy)
    const moonLeft = laserX - Math.round(1.5 * TILE);
    b.add(MoonZone, {
      x: moonLeft,
      y: floor - 8.2 * TILE,
      w: 4.3 * TILE,
      h: 8.4 * TILE,
      gravity: 0.38,
      team: 1,
      when: hasPad ? `${r('lunar')} | ${r('arch')}` : undefined,
    });

    // 5.6t Divider Wall with 2.2t-tall `arch` Gate underneath
    const divX = b.x;
    b.mark(r('div'));
    b.block(0, 5.6, 0.8, 5.6 - 2.2);
    b.add(Mover, {
      x: divX,
      y: floor - 2.2 * TILE,
      w: 32,
      h: Math.round(2.2 * TILE),
      dy: -Math.round(2.2 * TILE) + 6,
      when: r('arch'),
      stay: true,
      look: 'gate',
      speed: 380,
    });
    b.flat(0.8);

    // 2.2t-ceiling tunnel (5.0t long) topped by +5.6t TeamBlock(1) roof holding latched `arch` (`need: moonCount`)
    const roofW = Math.max(4.8, moonCount * 1.1 + 2.0);
    const roofX = b.x;
    b.block(0, 2.7, roofW, 0.5); // Solid 2.2t ceiling (bottom at floor - 2.2t)
    b.add(TeamBlock, { x: roofX, y: floor - 5.6 * TILE, w: roofW * TILE, h: 22, team: 1 });
    const archW = Math.max(56, moonCount * 34 + 14);
    const archX = roofX + Math.round(roofW * TILE) - archW - 14;
    b.add(Button, { x: archX, y: floor - 5.6 * TILE, w: archW, emits: r('arch'), need: moonCount, latch: true });
    b.mark(r('arch'), archX - b.x + archW / 2);
    b.flat(roofW);

    // Open drop shaft right after the roof -> Arrival(safe) -> 1.6t pedestal with Horizontal Blue Moon Laser
    b.mark(r('drop'));
    b.sign('SHIELD THE TUNNEL!', -0.4, 3.2);
    b.flat(1.2);
    arrival(b, r('safe'));
    b.flat(0.7);
    const pedX = b.x;
    b.block(0, 1.6, 1.0, 1.6);
    // Range stops right at the divider wall (`divX + 8`) so Suns on left bank aren't sniped before Moons drop!
    b.add(Laser, {
      x: pedX - 4,
      y: floor - 20,
      aim: 'left',
      team: 1,
      range: pedX - 4 - (divX + 8),
      off: r('safe'),
    });
    b.mark(r('ped'), 20).flat(1.0).flat(2.4).mark(r('out'), -20);
    void x0;
  },
  *solve(bot, r) {
    const { n, slot, w } = bot;
    const hasPad = n >= 3;
    const suns = slotsOf(n, 0);
    const moons = slotsOf(n, 1);
    const sun = bot.p.team === 0;
    const sunIdx = suns.indexOf(slot);
    const moonIdx = moons.indexOf(slot);
    const capSunSlot = suns[suns.length - 1];
    const capSun = w.players[capSunSlot];
    const pad = hasPad ? w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('lunar'))! : null;
    const entryX = bot.at(r('entry'));
    const capX = bot.at(r('cap'));
    const divX = bot.at(r('div'));
    const archX = bot.at(r('arch'));
    const dropX = bot.at(r('drop'));
    const outX = bot.at(r('out'));
    const floor = bot.floorAt(r('entry'));
    const roofY = floor - 5.6 * TILE;
    const archGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - divX) < 6)!;
    const safeArr = w.entities.find((e): e is Arrival => e instanceof Arrival && e.props.emits === r('safe'))!;
    const arch = () => bot.on(r('arch'));
    const safe = () => bot.on(r('safe'));

    // Line up cleanly left of SinkPad: capSun first, then Moons, then SinkPad Suns!
    const padSuns = suns.slice(0, -1).reverse();
    const order = [capSunSlot, ...[...moons].reverse(), ...padSuns];
    const lineX = hasPad ? pad!.props.x - 42 : entryX - 24;
    yield* bot.lineUp(lineX, order, 34);

    if (!sun) {
      // Moons: cross SinkPad briskly to takeoff zone left of capSun, stagger FRONT-to-BACK so nobody blocks takeX!
      const frontIdx = moons.length - 1 - moonIdx; // 0 = front-most Moon (jumps first!)
      const aheadMoon = frontIdx > 0 ? w.players[moons[moonIdx + 1]] : null;
      const takeX = capX - 42;
      const minWait = hasPad ? pad!.pad.right + 20 : 0;
      const waitX = Math.max(minWait, takeX - frontIdx * 32);
      const myArchSpot = archX + (moonIdx - (moons.length - 1) / 2) * 30;
      if (hasPad) yield* bot.until(() => capSun.body.x > pad!.pad.right + 4 || arch());
      yield* walkAcrossPads(bot, waitX, floor);
      yield* bot.until(() =>
        arch() || (
          capSun.grounded &&
          Math.abs(capSun.body.cx - capX) < 10 &&
          (!hasPad || bot.on(r('lunar'))) &&
          (!aheadMoon || aheadMoon.body.cx > divX + 8 || aheadMoon.body.bottom < roofY + 12)
        ),
      );

      while (bot.b.bottom > roofY + 4 && !arch()) {
        if (bot.p.grounded && bot.b.bottom >= floor - 4) {
          if (bot.b.cx > capX + 8) {
            // Already right of capSun (in front of divider wall): jump straight up from here!
            if (hasPad && !bot.on(r('lunar'))) { yield; continue; }
            bot.jump = true;
            yield;
            continue;
          }
          const d = takeX - bot.b.cx;
          if (Math.abs(d) > 18) {
            bot.steer(Math.sign(d));
            yield;
            continue;
          }
          if (!capSun.grounded || Math.abs(capSun.body.cx - capX) >= 10 || (hasPad && !bot.on(r('lunar')))) {
            yield;
            continue;
          }
          bot.jump = true;
          bot.right = true;
          yield;
        } else if (bot.p.grounded && bot.b.bottom < floor - 4) {
          // Standing on a teammate's head (e.g. capSun): jump straight up onto the +5.6t roof!
          if (hasPad && !bot.on(r('lunar'))) { yield; continue; }
          bot.jump = true;
          bot.right = true;
          yield;
        } else {
          bot.jump = bot.b.vy < 0;
          // Rise clearly above the 5.6t divider wall before drifting onto the TeamBlock(1) roof!
          if (bot.b.bottom <= roofY - 8) {
            bot.right = bot.b.cx < divX + 64;
          } else {
            const holdX = bot.b.cx > capX + 8 ? divX - 24 : (bot.b.bottom < floor - 72 ? divX - 24 : takeX);
            if (Math.abs(holdX - bot.b.cx) > 6) bot.steer(Math.sign(holdX - bot.b.cx));
          }
          yield;
        }
      }

      // Stand on `arch` latch until all Moons latch it!
      while (!arch()) {
        const d = myArchSpot - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }

      // Drop off the right end of the +5.6t roof down into Arrival(safe) to shield the Horizontal Blue Laser!
      yield* bot.idle(frontIdx * 0.28);
      while (bot.b.bottom < floor - 4 && !safe()) {
        bot.right = bot.b.cx < dropX + 26 + frontIdx * 32;
        yield;
      }
      yield* bot.until(() => bot.p.grounded || safe());
      const shieldSpot = safeArr.props.x + 28 + (suns.length + moonIdx) * 30;
      while (!safe()) {
        const d = shieldSpot - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.idle(0.15);
      yield* bot.go(outX, { through: true });
      return;
    }

    // --- SUNS ---
    if (slot === capSunSlot) {
      // Lead Sun crosses SinkPad briskly and stands directly over upward Orange Laser at `capX` until `arch` latches!
      yield* walkAcrossPads(bot, capX, floor);
      while (!arch()) {
        const d = capX - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
    } else {
      // SinkPad Suns wait until all Moons have cleared the SinkPad, then hold/short-hop SinkPad until `arch`!
      const padNeed = Math.max(1, suns.length - 1);
      const myPadSlot = pad!.props.x + 18 + (padNeed === 1 ? (pad!.width - 36) / 2 : (sunIdx / (padNeed - 1)) * (pad!.width - 36));
      yield* bot.until(() => arch() || (capSun.body.x > pad!.pad.right + 8 && moons.every((s) => w.players[s].body.x > pad!.pad.right + 8)));
      if (!arch()) {
        yield* walkAcrossPads(bot, myPadSlot, floor);
        yield* holdSinkPad(bot, pad!, myPadSlot, arch);
      }
      // Wait for locked SinkPad to rise flush before walking out
      while (bot.b.bottom > floor + 2 && !safe()) yield;
    }

    // Wait outside tunnel until `archGate` is open AND Moons are grounded blocking the Blue Laser!
    const waitOutside = divX - 36 - (suns.length - 1 - sunIdx) * 32;
    const moonsBlocking = () => moons.some((s) => {
      const p = w.players[s];
      return p.grounded && p.body.bottom === floor && p.body.cx >= dropX;
    });
    while (!safe() && !(archGate.slab.bottom < floor - 44 && moonsBlocking())) {
      const d = waitOutside - bot.b.cx;
      if (Math.abs(d) > 8 && bot.p.grounded) bot.steer(Math.sign(d));
      yield;
    }

    // Walk strictly grounded through the 2.2t tunnel into Arrival(safe)!
    const mySafeSpot = safeArr.props.x + 28 + sunIdx * 30;
    while (!safe()) {
      const d = mySafeSpot - bot.b.cx;
      if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      yield;
    }
    yield* bot.idle(0.15 + (suns.length - 1 - sunIdx) * 0.08);
    yield* bot.go(outX, { through: true });
  },
});

/**
 * 2. Starlight Ricochet ({ dark, teams, hat, ride, hold }):
 * Lead Sun grabs `Hat('fire')` (`340px` solo lantern in Dark), climbs `TeamBlock(0)` steps to the `+5.4t`
 * `TeamBlock(0)` Sun Skywalk, holds `Pad 1` (`b1 | done`) powering Neon `Bumper 1` over a `13.4t` spike abyss
 * so Moons bounce onto the `+2.4t` `TeamBlock(1)` Mid Moon Island, burns `Bramble`, holds `Pad 2` (`b2 | done`)
 * powering Neon `Bumper 2` so Moons bounce onto the `+3.6t` Far Platform Latch `done` (`need: moonCount`),
 * opening the Skywalk Exit Gate so everyone walks under `hatsOff()`.
 */
export const starlightRicochet = (): Room => ({
  lay(b, r) {
    const moonCount = Math.floor(b.n / 2);
    const PIT = 13.4;

    b.flat(1.8).flatPx(crowd(b.n, 0));
    b.mark(r('entry'));
    b.flat(0.8).mark(r('hat'));
    b.sign('LIGHT THE WAY', -0.4, 3.0);
    b.add(Hat, { x: b.x, y: b.y, kind: 'fire' }).flat(5.2);

    const pitX = b.x, floor = b.y;
    const skyY = floor - 5.4 * TILE;
    const midY = floor - 2.4 * TILE;
    b.mark(r('pit'));
    b.sign('STARLIGHT BOUNCE!', -0.8, 3.2);

    // TeamBlock(0) stairs up to +5.4t Sun Skywalk (non-overlapping horizontally for crisp jumps; Moons pass right through!)
    b.add(TeamBlock, { x: pitX - 3.6 * TILE, y: floor - 1.8 * TILE, w: 1.4 * TILE, h: 20, team: 0 });
    b.add(TeamBlock, { x: pitX - 1.6 * TILE, y: floor - 3.6 * TILE, w: 1.4 * TILE, h: 20, team: 0 });

    // +5.4t TeamBlock(0) Sun Skywalk spanning pitX + 0.4t .. pitX + 14.8t (Exit Gate sits cleanly over Far Platform!)
    b.add(TeamBlock, { x: pitX + 0.4 * TILE, y: skyY, w: 14.4 * TILE, h: 22, team: 0 });

    // Pad 1 (b1) above Bumper 1
    b.add(Button, { x: pitX + 2.0 * TILE, y: skyY, w: 60, emits: r('b1'), need: 1, linger: 1.0, until: r('done') });
    b.mark(r('b1'), 2.0 * TILE + 30);

    // Bramble blocking the Skywalk (sealed overhead so Fire Hat is required!)
    b.sign('BURN IT DOWN!', 4.2, 7.6);
    b.block(5.8, 30, 1.4, 30 - 8.2);
    b.add(Bramble, { x: pitX + 5.8 * TILE, y: skyY, w: 56, h: 112 });
    b.mark(r('bush'), 5.8 * TILE);

    // Pad 2 (b2) right past Bramble — completely clear of Moon's Bumper 2 arc at 9.5t..12.5t!
    b.add(Button, { x: pitX + 7.6 * TILE, y: skyY, w: 60, emits: r('b2'), need: 1, linger: 1.0, until: r('done') });
    b.mark(r('b2'), 7.6 * TILE + 30);

    // Skywalk Exit Gate (`when: done, stay: true`) placed over Far Platform (`14.0t`) so Bumper 2 arc has open sky!
    b.block(14.0, 30, 0.8, 30 - 8.4);
    b.add(Mover, {
      x: pitX + 14.0 * TILE,
      y: skyY - 3.0 * TILE,
      w: 32,
      h: 3.0 * TILE,
      dy: -3.0 * TILE + 6,
      when: r('done'),
      stay: true,
      look: 'gate',
      speed: 380,
    });
    b.mark(r('skyGate'), 14.4 * TILE);

    // 13.4t Spike Abyss
    b.spikes(PIT);

    // Neon Bumper 1 (b1 | done) -> Mid Moon Island (+2.4t, TeamBlock(1), 4.6t..8.5t) -> Neon Bumper 2 (b2 | done)
    b.add(Bumper, {
      x: pitX + 2.55 * TILE,
      y: floor - 1.3 * TILE,
      r: 25,
      power: 780,
      when: `${r('b1')} | ${r('done')}`,
      color: '#ff2ec4',
    });
    b.add(TeamBlock, { x: pitX + 4.6 * TILE, y: midY, w: 3.9 * TILE, h: 22, team: 1 });
    b.mark(r('mid'), (4.6 + 1.95) * TILE - PIT * TILE);

    b.add(Bumper, {
      x: pitX + 10.95 * TILE,
      y: floor - 3.6 * TILE,
      r: 25,
      power: 800,
      when: `${r('b2')} | ${r('done')}`,
      color: '#00e5ff',
    });

    // +3.6t Far Platform with `done` Latch (`need: moonCount, latch: true`), then step cleanly back down to floor
    b.rise(3.6).mark(r('far'));
    b.sign('NICE SHOT!', 0.2, 3.0);
    const doneW = Math.max(56, moonCount * 34 + 14);
    b.flat(0.9);
    button(b, r('done'), moonCount, { latch: true, w: doneW });
    b.flat(1.5).rise(-1.8).flat(2.0).rise(-1.8).flat(2.2).mark(r('out'), -20);
  },
  *solve(bot, r) {
    const { n, slot, w } = bot;
    const suns = slotsOf(n, 0);
    const moons = slotsOf(n, 1);
    const sun = bot.p.team === 0;
    const sunIdx = suns.indexOf(slot);
    const moonIdx = moons.indexOf(slot);
    const leadSunSlot = suns[suns.length - 1];
    const hatX = bot.at(r('hat'));
    const pitX = bot.at(r('pit'));
    const b1X = bot.at(r('b1'));
    const bushX = bot.at(r('bush'));
    const b2X = bot.at(r('b2'));
    const farX = bot.at(r('far'));
    const doneX = bot.at(r('done'));
    const outX = bot.at(r('out'));
    const floor = bot.floorAt(r('pit'));
    const skyY = floor - 5.4 * TILE;
    const midY = floor - 2.4 * TILE;
    const farY = floor - 3.6 * TILE;
    const stand = w.entities.find((e): e is Hat => e instanceof Hat && Math.abs(e.props.x - hatX) < 4)!;
    const bush = w.entities.find((e): e is Bramble => e instanceof Bramble && Math.abs(e.props.x - bushX) < 4)!;
    const skyGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - bot.at(r('skyGate'))) < 8)!;
    const done = () => bot.on(r('done'));
    const allMoonsOnMid = () => moons.every((s) => {
      const p = w.players[s];
      return p.body.cx >= pitX + 4.6 * TILE + 8 && p.body.bottom <= midY + 8;
    });

    yield* bot.lineUp(bot.at(r('entry')) - 16, [leadSunSlot, ...suns.slice(0, -1).reverse(), ...[...moons].reverse()]);

    if (sun) {
      // Lead Sun grabs Hat('fire') first; support Suns wait until Lead Sun reaches the Skywalk before climbing!
      const leadSun = w.players[leadSunSlot];
      if (slot === leadSunSlot) {
        while (bot.p.power !== 'fire' && stand.state.has === 'fire') {
          yield* bot.go(hatX - 16, { max: 4 });
          while (bot.p.facing < 0) { bot.right = true; yield; }
          yield* bot.press();
          yield* bot.idle(0.2);
        }
      } else {
        const sunFrontIdx = suns.length - 1 - sunIdx;
        const aheadSun = w.players[suns[sunIdx + 1]];
        yield* bot.until(() => (leadSun.body.bottom <= skyY + 8 && aheadSun.body.bottom <= skyY + 8) || done());
        yield* bot.idle(sunFrontIdx * 0.15);
      }

      // Climb TeamBlock(0) steps (+1.8t -> +3.6t -> +5.4t Skywalk) with crisp non-bonking hopTo arcs!
      const s1Y = floor - 1.8 * TILE, s2Y = floor - 3.6 * TILE;
      while (bot.b.bottom > skyY + 4 && !done()) {
        if (bot.b.bottom > s1Y + 6) {
          yield* bot.walk(pitX - 4.45 * TILE);
          yield* bot.hopTo(pitX - 2.9 * TILE);
        } else if (bot.b.bottom > s2Y + 6) {
          yield* bot.walk(pitX - 2.55 * TILE);
          yield* bot.hopTo(pitX - 0.9 * TILE);
        } else {
          yield* bot.walk(pitX - 0.55 * TILE);
          yield* bot.hopTo(pitX + 1.1 * TILE);
        }
        yield;
      }

      if (slot === leadSunSlot) {
        // Phase 1: hold Pad 1 until all Moons reach Mid Moon Island!
        yield* bot.walk(b1X);
        while (!allMoonsOnMid() && !done()) {
          const d = b1X - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        // Phase 2: walk to Bramble and burn it with Fire Hat!
        if (!bush.state.gone) {
          yield* bot.walk(bushX - 42);
          while (!bush.state.lit && !bush.state.gone) {
            while (bot.p.facing < 0) { bot.right = true; yield; }
            yield* bot.press();
            yield* bot.idle(0.45);
          }
          yield* bot.until(() => bush.state.gone);
        }
        // Phase 3: hold Pad 2 until Moons latch `done`!
        yield* bot.walk(b2X);
        while (!done()) {
          const d = b2X - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
      } else {
        // Support Suns stay on Skywalk clear of Moon's Bumper 2 jump arc!
        const p1Wait = pitX + 1.1 * TILE + sunIdx * 24;
        const p2Wait = pitX + 5.6 * TILE + sunIdx * 24;
        while (!done()) {
          const dest = bush.state.gone ? p2Wait : p1Wait;
          const d = dest - bot.b.cx;
          if (Math.abs(d) > 10 && bot.p.grounded) bot.steer(Math.sign(d));
          yield;
        }
      }

      // Skywalk Exit Gate is open! Drop onto +3.6t Far Platform and walk out!
      yield* bot.until(() => skyGate.state.gone && skyGate.slab.bottom < skyY - 44);
      yield* bot.idle(0.1 + (suns.length - 1 - sunIdx) * 0.12);
      while (bot.b.cx < pitX + 15.2 * TILE) { bot.right = true; yield; }
      yield* bot.until(() => bot.p.grounded);
      yield* bot.go(outX, { through: true });
      return;
    }

    // --- MOONS ---
    // Stagger FRONT-to-BACK with a full running start so every Bumper arc hits squarely on the top-right!
    const moonFrontIdx = moons.length - 1 - moonIdx;
    const aheadMoon = moonFrontIdx > 0 ? w.players[moons[moonIdx + 1]] : null;
    const runStart1 = pitX - 1.7 * TILE;
    const waitEdge = runStart1 - moonFrontIdx * 34;
    yield* bot.walk(waitEdge);
    yield* bot.until(() => (bot.on(r('b1')) && (!aheadMoon || aheadMoon.body.cx > pitX + 4.6 * TILE)) || done());

    // Bounce 1: Running start -> Pit Edge -> Neon Bumper 1 -> Mid Moon Island (+2.4t)
    const midSpot = pitX + 5.2 * TILE + moonIdx * 32;
    while ((bot.b.cx < pitX + 4.6 * TILE + 8 || bot.b.bottom > midY + 6 || !bot.p.grounded) && !done()) {
      if (bot.p.grounded && bot.b.bottom >= floor - 6 && bot.b.cx < pitX) {
        if (!bot.on(r('b1'))) {
          const d = runStart1 - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          yield;
          continue;
        }
        // Full-speed sprint to pit lip before jumping!
        while (bot.b.cx < pitX - 14 && !done()) { bot.right = true; yield; }
        if (done()) break;
        bot.jump = true;
        bot.right = true;
        yield;
      } else {
        bot.jump = bot.b.vy < 0;
        const targetX = bot.b.cx < pitX + 2.65 * TILE ? pitX + 2.75 * TILE : midSpot;
        const d = targetX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
    }

    // Wait on Mid Moon Island until Pad 2 powers Neon Bumper 2!
    const runStart2 = pitX + 6.4 * TILE;
    while ((!bot.on(r('b2')) || (aheadMoon && aheadMoon.body.cx < farX + 8)) && !done()) {
      const d = midSpot - bot.b.cx;
      if (Math.abs(d) > 8 && bot.p.grounded) bot.steer(Math.sign(d));
      yield;
    }

    // Bounce 2: Running start on Mid Moon Island -> Neon Bumper 2 -> +3.6t Far Platform Latch `done`
    const myDoneSpot = doneX + (moonIdx - (moons.length - 1) / 2) * 30;
    while ((bot.b.cx < farX + 10 || bot.b.bottom > farY + 6 || !bot.p.grounded) && !done()) {
      if (bot.p.grounded && bot.b.cx < pitX + 8.6 * TILE) {
        if (!bot.on(r('b2'))) {
          const d = runStart2 - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          yield;
          continue;
        }
        // Step back slightly if right on the lip so we always have full sprint velocity!
        if (bot.b.cx > pitX + 7.2 * TILE) {
          yield* bot.walk(runStart2);
        }
        while (bot.b.cx < pitX + 8.05 * TILE && !done()) { bot.right = true; yield; }
        if (done()) break;
        bot.jump = true;
        bot.right = true;
        yield;
      } else {
        bot.jump = bot.b.vy < 0;
        const targetX = bot.b.cx < pitX + 11.05 * TILE ? pitX + 11.15 * TILE : myDoneSpot;
        const d = targetX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
    }

    while (!done()) {
      const d = myDoneSpot - bot.b.cx;
      if (Math.abs(d) > 6 && bot.p.grounded) bot.steer(Math.sign(d));
      yield;
    }
    yield* bot.idle(0.2 + moonIdx * 0.1);
    yield* bot.go(outX, { through: true });
  },
});

/**
 * 3. Eclipse Phalanx ({ dark, teams, eye }):
 * Low `2.3t` (`92px`) ceiling tunnel! Sort Sun-front / Moon-back before `Arrival(in)` (snaps Rear Blue Moon
 * Laser ON: `off: !in | safe`) -> `6.5t+` `Ice(slip: 0.22)` with `stop: true, need: n` `mid` latch opening
 * Mid Gate (unleashing Front Orange Sun Laser!) -> Sleeping `EvilLevi` + `Watcher(shut: 2.2, open: 1.0, off: safe)`
 * -> `Arrival(safe)`.
 */
export const eclipsePhalanx = (): Room => ({
  lay(b, r) {
    b.uses('teams');
    const midW = Math.max(84, b.n * 32 + 12);
    const iceTiles = Math.max(6.5, Math.ceil((midW / TILE + 1.8) * 2) / 2);

    b.flat(2.0).flatPx(crowd(b.n, 1));
    const x0 = b.x, floor = b.y;
    b.mark(r('entry'));
    b.sign('SUN FRONT! MOON BACK!', -2.8, 3.4);

    // Left vertical lip wall sealing tunnel top (3.0t..30t) so nobody can climb over the tunnel
    b.block(-0.5, 30, 0.5, 30 - 2.3);

    // Arrival(in): snaps Rear Blue Moon Laser ON once everyone enters the tunnel!
    b.flat(0.6);
    arrival(b, r('in'));
    b.flat(0.6);

    // Slippery Ice(slip: 0.22) with `mid` latch (`stop: true, need: n, latch: true`)
    const iceX = b.x;
    const iceW = Math.round(iceTiles * TILE);
    b.mark(r('ice'));
    b.flatPx(iceW - midW - 16);
    button(b, r('mid'), b.n, { stop: true, latch: true, w: midW });
    b.flatPx(16);
    b.add(Ice, { x: iceX, y: floor, w: iceW, slip: 0.22 });

    // Mid Gate (`h = 2.3t` = 92px, blocks Front Orange Sun Laser until `mid` latches!)
    const midGateX = b.x;
    b.add(Mover, {
      x: midGateX,
      y: floor - Math.round(2.3 * TILE),
      w: 32,
      h: Math.round(2.3 * TILE),
      dy: -Math.round(2.3 * TILE) + 6,
      when: r('mid'),
      stay: true,
      look: 'gate',
      speed: 380,
    });
    b.mark(r('midGate'), 16).flat(0.8);

    // Watcher zone starts right past Mid Gate (on crisp normal friction floor, covering Sleeping Levi + Arrival(safe))
    const watchX = b.x;
    b.flat(1.2);
    const leviX = b.x;
    b.sign('SHHH... RED LIGHT!', 0.8, 4.2);
    b.add(EvilLevi, {
      x: leviX,
      to: leviX + 5.2 * TILE,
      y: floor,
      startX: leviX + 2.6 * TILE,
      speed: 88,
      sleep: true,
      lunge: true,
    });
    b.flat(5.2).flat(0.8);
    arrival(b, r('safe'));
    const tunnelEnd = b.x;

    // Low 2.3t (92px) ceiling beam (thickness 0.7t -> top at 3.0t so Watcher eye hangs cleanly in open sky at -7.95t!)
    b.block((x0 - b.x) / TILE, 3.0, (tunnelEnd - x0) / TILE, 0.7);
    b.block(0, 30, 0.5, 30 - 2.3);

    // Watcher (shut: 2.2, open: 1.0, off: safe)
    const wTop = floor - 700;
    b.add(Watcher, { x: watchX, y: wTop, w: tunnelEnd - watchX, h: floor - wTop, shut: 2.2, open: 1.0, off: r('safe') });

    // Open space + 1.5t pedestal mounting Front Orange Sun Laser (aim: 'left', team: 0, off: safe)
    b.flat(1.2);
    const pedX = b.x;
    b.block(0, 1.5, 1.0, 1.5);
    b.add(Laser, { x: pedX - 4, y: floor - 20, aim: 'left', team: 0, range: pedX - x0 + 40, off: r('safe') });
    // Rear Blue Moon Laser (aim: 'right', team: 1, off: !in | safe) mounted at tunnel entrance `x0`
    b.add(Laser, { x: x0, y: floor - 20, aim: 'right', team: 1, range: pedX - x0 + 40, off: `!${r('in')} | ${r('safe')}` });

    b.flat(1.0).flat(2.4).mark(r('out'), -20);
  },
  *solve(bot, r) {
    const { n, slot, w } = bot;
    const suns = slotsOf(n, 0);
    const moons = slotsOf(n, 1);
    const entryX = bot.at(r('entry'));
    const midGateX = bot.at(r('midGate'));
    const outX = bot.at(r('out'));
    const floor = bot.floorAt(r('entry'));
    const midPad = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('mid'))!;
    const midGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - midGateX) < 8)!;
    const eye = w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.off === r('safe'))!;
    const safeArr = w.entities.find((e): e is Arrival => e instanceof Arrival && e.props.emits === r('safe'))!;
    const mid = () => bot.on(r('mid'));
    const safe = () => bot.on(r('safe'));

    // Exact phalanx order: ALL Suns in front (blocking Front Orange Laser), ALL Moons in back (blocking Rear Blue Laser)!
    const order = [...[...suns].reverse(), ...[...moons].reverse()];
    const place = order.indexOf(slot);
    const aheadSlot = place > 0 ? order[place - 1] : null;
    const ahead = aheadSlot !== null ? w.players[aheadSlot] : null;

    yield* bot.lineUp(entryX - 24, order, 34);
    yield* bot.sync();

    // Phase 1: Walk strictly grounded through `in` onto Ice `mid` latch (`stop: true, need: n`), keeping strict order!
    const midSpot = midPad.props.x + midPad.width - 18 - place * 31;
    while (!mid()) {
      const d = midSpot - bot.b.cx;
      const roomAhead = !ahead || ahead.body.cx - bot.b.cx >= 30;
      if (d > 14 && roomAhead) {
        if (!(d < 34 && bot.b.vx > 110)) bot.right = true;
      } else if (d < -10) {
        if (!(d > -26 && bot.b.vx < -90)) bot.left = true;
      }
      // Once close to target, release input (`dir === 0`) so `stop: true` registers cleanly!
      yield;
    }

    // Wait for Mid Gate to lift completely before advancing into the Front Orange Laser + Watcher zone
    yield* bot.until(() => midGate.slab.bottom < floor - 44);
    yield* bot.sync();

    // Phase 2: March strictly grounded (NEVER jump!) past Sleeping EvilLevi under Watcher into Arrival(safe)!
    const safeSpot = safeArr.props.x + 28 + (n - 1 - place) * 32;
    while (!safe()) {
      if (redSoon(eye, safe, 0.36)) {
        yield;
        continue;
      }
      const d = safeSpot - bot.b.cx;
      const roomAhead = !ahead || ahead.body.cx - bot.b.cx >= 31;
      if (d > 6 && roomAhead) bot.right = true;
      yield;
    }

    // Both lasers & Watcher are OFF! Hop over the 1.5t pedestal and exit!
    yield* bot.idle(0.15 + place * 0.08);
    yield* bot.go(outX, { through: true });
  },
});

/**
 * 4. Midnight Kennels ({ dark, teams, ride }):
 * `MoonZone(team: 1, gravity: 0.38)` lifts Moons onto a `+5.4t` Mezzanine (swept by 2 Blue Moon Lasers,
 * Normal `EvilLevi`, `SkyPad` `need: moonCount + 2`) while Suns take the Ground Arena (swept by 2 Orange Sun
 * Lasers, RC-Car `EvilLevi`, `GroundPad` `need: sunCount + 2`) -> simultaneous boop `bot & top` opens both
 * `stay: true` gates!
 */
export const midnightKennels = (): Room => ({
  lay(b, r) {
    b.uses('teams');
    const sunCount = Math.ceil(b.n / 2);
    const moonCount = Math.floor(b.n / 2);
    const gndPadW = Math.max(112, sunCount * 32 + 34);
    const skyPadW = Math.max(112, moonCount * 32 + 34);
    const arenaW = Math.max(8.8, Math.ceil((gndPadW / TILE + 5.0) * 2) / 2);

    b.flat(1.8).flatPx(crowd(b.n, 0));
    const x0 = b.x, floor = b.y;
    const mezY = floor - 5.4 * TILE;
    b.mark(r('entry'));
    b.sign('MOONS UP! SUNS DOWN!', -0.6, 3.4);

    // MoonZone lifts Moons from floor onto the +5.4t Mezzanine (stops just past left lip so booping is crisp 1.0g!)
    b.add(MoonZone, {
      x: x0,
      y: floor - 8.2 * TILE,
      w: 3.3 * TILE,
      h: 8.4 * TILE,
      gravity: 0.38,
      team: 1,
    });
    b.flat(2.8);

    const arenaX = b.x;
    b.mark(r('arena'));
    b.sign('BOOP TOGETHER!', 1.2, 3.2);
    b.sign('BOOP TOGETHER!', 1.2, 8.6);

    // +5.4t Mezzanine solid deck (thickness 0.6t -> bottom at floor - 4.8t leaving 192px Ground Arena below)
    b.block(0, 5.4, arenaW, 0.6);

    // 2 Blue Moon Lasers sweeping Mezzanine (harmless to Moons, deadly to Suns!)
    b.add(Laser, { x: arenaX + 1.8 * TILE, y: mezY - 4.4 * TILE, aim: 'down', team: 1, range: 4.4 * TILE });
    b.add(Laser, { x: arenaX + (arenaW - 0.9) * TILE, y: mezY - 4.4 * TILE, aim: 'down', team: 1, range: 4.4 * TILE });

    // Mezzanine SkyPad (`need: moonCount + 2`) + Normal EvilLevi
    const skyPadX = arenaX + Math.round((arenaW * TILE - skyPadW) * 0.62);
    b.add(Button, { x: skyPadX, y: mezY, w: skyPadW, emits: r('top'), need: moonCount + 2, linger: 0.9 });
    b.mark(r('top'), skyPadX - arenaX + skyPadW / 2);
    b.add(EvilLevi, {
      x: skyPadX - 20,
      to: skyPadX + skyPadW + 20,
      y: mezY,
      startX: skyPadX + skyPadW * 0.72,
      rc: false,
      speed: 74,
      lunge: false,
    });

    // 2 Orange Sun Lasers sweeping Ground Arena (harmless to Suns, deadly to Moons!)
    b.add(Laser, { x: arenaX + 1.8 * TILE, y: floor - 4.8 * TILE + 6, aim: 'down', team: 0, range: 4.8 * TILE });
    b.add(Laser, { x: arenaX + (arenaW - 0.9) * TILE, y: floor - 4.8 * TILE + 6, aim: 'down', team: 0, range: 4.8 * TILE });

    // Ground Arena GroundPad (`need: sunCount + 2`) + RC-Car EvilLevi
    const gndPadX = arenaX + Math.round((arenaW * TILE - gndPadW) * 0.62);
    b.add(Button, { x: gndPadX, y: floor, w: gndPadW, emits: r('bot'), need: sunCount + 2, linger: 0.9 });
    b.mark(r('bot'), gndPadX - arenaX + gndPadW / 2);
    b.add(EvilLevi, {
      x: gndPadX - 20,
      to: gndPadX + gndPadW + 20,
      y: floor,
      startX: gndPadX + gndPadW * 0.72,
      rc: true,
      speed: 96,
      lunge: false,
    });

    b.flat(arenaW);

    // Simultaneous `bot & top` opens BOTH stay:true gates!
    const both = `${r('bot')} & ${r('top')}`;
    const gateX = b.x;
    // Lower Ground Gate slides COMPLETELY FLUSH into the floor (+2px below floor) so it never blocks or pokes up!
    b.block(0, 4.8, 0.8, 4.8 - 3.0);
    b.add(Mover, {
      x: gateX,
      y: floor - 3.0 * TILE,
      w: 32,
      h: 3.0 * TILE,
      dy: 3.0 * TILE + 2,
      when: both,
      stay: true,
      look: 'gate',
      speed: 380,
    });
    // Upper Mezzanine Gate (sealed up to sky)
    b.block(0, 30, 0.8, 30 - 8.4);
    b.add(Mover, {
      x: gateX,
      y: mezY - 3.0 * TILE,
      w: 32,
      h: 3.0 * TILE,
      dy: -3.0 * TILE + 6,
      when: both,
      stay: true,
      look: 'gate',
      speed: 380,
    });
    b.mark(r('gate'), 16).flat(0.8);
    b.sign('GOOD BOY!', 0.2, 3.2);
    b.flat(3.6).mark(r('out'), -20);
  },
  *solve(bot, r) {
    const { n, slot, w } = bot;
    const suns = slotsOf(n, 0);
    const moons = slotsOf(n, 1);
    const sun = bot.p.team === 0;
    const myTeam = sun ? suns : moons;
    const idx = myTeam.indexOf(slot);
    const isBooper = idx === myTeam.length - 1;
    const entryX = bot.at(r('entry'));
    const arenaX = bot.at(r('arena'));
    const gateX = bot.at(r('gate'));
    const outX = bot.at(r('out'));
    const floor = bot.floorAt(r('entry'));
    const mezY = floor - 5.4 * TILE;
    const myY = sun ? floor : mezY;
    const myPad = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r(sun ? 'bot' : 'top'))!;
    const myDog = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - myY) < 4 && e.props.x >= arenaX && e.props.x <= gateX)!;
    const myGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 8 && Math.abs((e.props.y + e.props.h) - myY) < 8)!;
    const opened = () => myGate.state.gone;
    const satOn = () => myDog.daze > 0 && myDog.x > myPad.props.x + 4 && myDog.x < myPad.props.x + myPad.width - 4;
    const edgeGap = () => Math.abs(myDog.x - bot.b.cx) - (myDog.w / 2 + bot.b.w / 2);

    // Line up Suns in front (entering Ground Arena), Moons behind (lifting off cleanly in MoonZone left of arenaX!)
    yield* bot.lineUp(entryX - 24, [...[...suns].reverse(), ...[...moons].reverse()], 34);

    if (!sun) {
      // Moons float straight up inside MoonZone (strictly left of arenaX!) onto the +5.4t Mezzanine, front-to-back!
      const moonFrontIdx = moons.length - 1 - idx;
      const aheadMoon = moonFrontIdx > 0 ? w.players[moons[idx + 1]] : null;
      const takeX = arenaX - 26;
      const waitX = takeX - moonFrontIdx * 34;
      yield* bot.walk(waitX);
      yield* bot.until(() => !aheadMoon || aheadMoon.body.bottom <= mezY + 4 || opened());
      while ((bot.b.bottom > mezY + 4 || bot.b.cx < arenaX + 16) && !opened()) {
        if (bot.p.grounded && bot.b.bottom >= floor - 4) {
          const d = takeX - bot.b.cx;
          if (Math.abs(d) > 8) { bot.steer(Math.sign(d)); yield; continue; }
          bot.jump = true;
          yield;
        } else {
          bot.jump = bot.b.vy < 0;
          if (bot.b.bottom <= mezY - 10) {
            const d = (arenaX + 36) - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          } else {
            const d = takeX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
      }
    } else {
      // Suns walk straight right into Ground Arena (left of RC-Levi patrol!)
      yield* bot.walk(arenaX + 18);
    }

    // Both teams independently boop their Evil Levi onto their pad and HOLD beside him until `bot & top` opens both gates!
    const padX = myPad.props.x, padRight = padX + myPad.width, padMid = padX + myPad.width / 2;
    const leftRefuge = Math.max(arenaX + 18, myDog.props.x - 42);
    const myPadSlot = myTeam.length <= 1
      ? Math.max(padX + 18, Math.min(padRight - 18, padMid))
      : padX + 18 + (idx / (myTeam.length - 1)) * (myPad.width - 36);

    while (!opened()) {
      if (!bot.p.grounded) {
        bot.jump = bot.b.vy < 0;
        if (isBooper && myDog.awake && (bot.b.vy > 50 || bot.b.bottom <= myY - 44)) {
          const aimX = myDog.x + myDog.dir * (myDog.props.rc ? 16 : 12);
          if (aimX > padX + 10 && aimX < padRight - 10) {
            const d = aimX - bot.b.cx;
            if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          }
        } else if (myDog.awake && edgeGap() < 48) {
          bot.steer(bot.b.cx >= myDog.x ? 1 : -1);
        } else if (satOn()) {
          const dest = myTeam.length === 1 ? Math.max(padX + 18, Math.min(padRight - 18, myDog.x)) : myPadSlot;
          const d = dest - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
        yield;
        continue;
      }

      if (satOn()) {
        // Ordered non-crossing slots across the pad keep Evil Levi dizzy indefinitely (`< 44px` from a player)!
        const dest = myTeam.length === 1 ? Math.max(padX + 18, Math.min(padRight - 18, myDog.x)) : myPadSlot;
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
        continue;
      }

      if (isBooper) {
        if (myDog.daze > 0) {
          const away = myDog.x >= padMid ? leftRefuge : padRight + 40;
          const d = away - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        } else {
          const lead = myDog.props.rc ? 42 : 30;
          const predX = myDog.x + myDog.dir * lead;
          const overPad = predX > padX + 14 && predX < padRight - 14;
          const dx = myDog.x - bot.b.cx;
          const closing = Math.sign(dx) === -myDog.dir || Math.sign(dx) === Math.sign(bot.b.vx);
          if (edgeGap() < (closing ? 92 : 50)) {
            bot.jump = true;
            if (!overPad) bot.steer(dx >= 0 ? -1 : 1);
          } else if (overPad && Math.abs(predX - bot.b.cx) < 76) {
            bot.jump = true;
          } else {
            const d = padMid - bot.b.cx;
            if (Math.abs(d) > 10) bot.steer(Math.sign(d));
          }
        }
      } else {
        // Support teammates wait safely at left refuge until Booper sits Evil Levi on the pad!
        const waitX = Math.max(arenaX + 16, leftRefuge - (myTeam.length - 2 - idx) * 26);
        const d = waitX - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
      }
      yield;
    }

    // Both gates are permanently open! Wait until our gate clears, then hop past awake Evil Levi if needed and exit!
    yield* bot.until(() => (sun ? myGate.slab.y >= floor - 2 : myGate.slab.bottom < myY - 44));
    yield* bot.idle(0.05 + (myTeam.length - 1 - idx) * 0.1);
    while (bot.b.cx < gateX + 42) {
      if (bot.p.grounded && myDog.awake && myDog.x > bot.b.cx - 12 && edgeGap() < (myDog.dir < 0 ? 92 : 52)) {
        bot.jump = true;
      } else if (!bot.p.grounded) {
        bot.jump = bot.b.vy < 0;
      }
      bot.right = true;
      yield;
    }
    yield* bot.until(() => bot.b.bottom >= floor - 4 && bot.p.grounded);
    yield* bot.go(outX, { through: true });
  },
});

/**
 * 5. Eclipse Finale ({ dark, teams, ride, hold, eye }):
 * Stage 1: Left Bank SinkPad(s) (2 juggled at 2p; 1 wide `need: sunCount - 1` + upward Orange Sun Laser cap at 3–7p)
 * power `MoonZone(team: 1, gravity: 0.46)` + Neon `Bumper` (`-3.6t`) vaulting Moons onto the `+6.8t` Observatory
 * Latch `bridge` (`need: moonCount`) -> slides out Solar Bridge & opens Drop Gate across a `+4.8t` `TeamBlock(1)`
 * Moon Catwalk into the Moon Shield Alcove (`moonShield`, `need: moonCount`, blocking Horizontal Blue Moon Laser &
 * lifting Courtyard Gate)!
 * Stage 2: Solar Courtyard (`Watcher(shut: 2.6, open: 1.0, off: clear)`, `SolarAltar` `need: sunCount + 2, latch: true`,
 * RC-Car `EvilLevi`, Vertical Sun Laser Fence separating Moon Alcove) -> Suns boop RC-Levi onto `SolarAltar` ->
 * `clear` kills all lasers & Watcher and opens Final Eclipse Gate!
 */
export const eclipseFinale = (): Room => ({
  lay(b, r) {
    const twoP = b.n === 2;
    const sunCount = Math.ceil(b.n / 2);
    const moonCount = Math.floor(b.n / 2);
    const padNeed = Math.max(1, sunCount - 1);
    const padW = twoP ? 56 : Math.max(64, padNeed * 34 + 16);
    const lunarExpr = twoP ? `${r('p0')} | ${r('p1')} | ${r('bridge')}` : `${r('p0')} | ${r('bridge')}`;
    const PIT = 4.4;

    b.flat(1.8).flatPx(crowd(b.n, 0));
    const floor = b.y;
    b.mark(r('entry'));
    b.sign('TOTAL ECLIPSE!', -0.4, 3.4);
    b.flat(1.2);

    // Stage 1 Left Bank: 2 juggled SinkPads at 2p; 1 wide SinkPad (`need: sunCount - 1`) + upward Sun Laser Cap at 3–7p
    if (twoP) {
      b.mark(r('p0'), padW / 2);
      placeSinkPad(b, padW, r('p0'), {
        need: 1,
        linger: 0.95,
        sinkSpeed: 28,
        riseSpeed: 165,
        until: r('bridge'),
      });
      b.flat(0.5);
      b.mark(r('p1'), padW / 2);
      placeSinkPad(b, padW, r('p1'), {
        need: 1,
        linger: 0.95,
        sinkSpeed: 28,
        riseSpeed: 165,
        until: r('bridge'),
      });
      b.flat(2.4);
    } else {
      b.mark(r('p0'), padW / 2);
      placeSinkPad(b, padW, r('p0'), {
        need: padNeed,
        linger: 0.95,
        sinkSpeed: 24,
        perRider: 5,
        riseSpeed: 185,
        until: r('bridge'),
      });
      b.flat(2.4);
      const capX = b.x + Math.round(0.9 * TILE);
      b.mark(r('cap'), Math.round(0.9 * TILE));
      b.add(Laser, { x: capX, y: floor - 2, aim: 'up', team: 0, range: 14 * TILE, off: r('bridge') });
      b.flat(1.9);
    }

    const pitX = b.x;
    b.mark(r('pit'));
    b.sign('TO THE OBSERVATORY!', -1.4, 3.8);

    // MoonZone (team: 1, gravity: 0.46 -> solo jump peaks at 5.75t < 6.8t!) + Neon Bumper (-3.6t)
    b.add(MoonZone, {
      x: pitX - 2.2 * TILE,
      y: floor - 9.2 * TILE,
      w: (PIT + 2.6) * TILE,
      h: 9.4 * TILE,
      gravity: 0.46,
      team: 1,
      when: lunarExpr,
    });
    b.add(Bumper, {
      x: pitX + 1.65 * TILE,
      y: floor - 3.6 * TILE,
      r: 26,
      power: 760,
      when: lunarExpr,
      color: '#ff2ec4',
    });

    // 4.4t Spike Pit + Solar Bridge (`Mover`, slides out when `bridge` latches!)
    b.add(Mover, {
      x: pitX + PIT * TILE,
      y: floor,
      w: PIT * TILE,
      h: 22,
      dx: -PIT * TILE,
      when: r('bridge'),
      stay: true,
      speed: 580,
      slick: true,
      look: 'platform',
    });
    b.spikes(PIT);

    const bankX = b.x;
    const obsX = pitX + Math.round(3.6 * TILE);
    const obsW = Math.max(4.4, moonCount * 1.1 + 1.8);
    const obsY = floor - 6.8 * TILE;
    const bridgeW = Math.max(56, moonCount * 34 + 14);
    const bridgeBtnX = obsX + Math.round(0.6 * TILE);

    // +6.8t Observatory platform + Observatory Latch `bridge` (`need: moonCount`) + Drop Gate (`when: bridge, stay: true`)
    b.block((obsX - bankX) / TILE, 6.8, obsW, 0.5);
    b.add(Button, { x: bridgeBtnX, y: obsY, w: bridgeW, emits: r('bridge'), need: moonCount, latch: true });
    b.mark(r('bridge'), bridgeBtnX - bankX + bridgeW / 2);
    const dropGateX = obsX + Math.round((obsW - 0.8) * TILE);
    b.block((dropGateX - bankX) / TILE, 30, 0.8, 30 - 9.8);
    b.add(Mover, {
      x: dropGateX,
      y: obsY - 3.0 * TILE,
      w: 32,
      h: 3.0 * TILE,
      dy: -3.0 * TILE + 6,
      when: r('bridge'),
      stay: true,
      look: 'gate',
      speed: 380,
    });
    b.mark(r('dropGate'), dropGateX - bankX + 16);

    // Courtyard Entry + Courtyard Gate (`when: moonShield | clear`, blocks Blue Laser until Moons land in Alcove!)
    b.flat(1.2);
    const courtGateX = b.x;
    b.block(0, 6.3, 0.8, 6.3 - 3.0);
    b.add(Mover, {
      x: courtGateX,
      y: floor - 3.0 * TILE,
      w: 32,
      h: 3.0 * TILE,
      dy: -3.0 * TILE + 6,
      when: `${r('moonShield')} | ${r('clear')}`,
      look: 'gate',
      speed: 380,
      returnSpeed: 280,
    });
    b.mark(r('courtGate'), 16).flat(0.8);

    // Stage 2: Solar Courtyard (Watcher + RC-Car EvilLevi + SolarAltar `need: sunCount + 2, latch: true`)
    const courtX = b.x;
    const altarW = Math.max(112, sunCount * 32 + 34);
    const courtW = Math.max(8.2, Math.ceil((altarW / TILE + 4.4) * 2) / 2);
    b.mark(r('court'));
    b.sign('SOLAR ALTAR', 0.6, 3.2);

    const altarX = courtX + Math.round((courtW * TILE - altarW) * 0.56);
    b.add(Button, { x: altarX, y: floor, w: altarW, emits: r('clear'), need: sunCount + 2, latch: true });
    b.mark(r('clear'), altarX - courtX + altarW / 2);
    b.add(EvilLevi, {
      x: altarX - 24,
      to: altarX + altarW + 24,
      y: floor,
      startX: altarX + altarW * 0.6,
      rc: true,
      speed: 96,
      lunge: false,
    });

    // Watcher covers Solar Courtyard floor up to 4.4t (below +4.8t Moon Catwalk; eye draws cleanly at floor - 318px!)
    b.add(Watcher, {
      x: courtX,
      y: floor - 4.4 * TILE,
      w: courtW * TILE,
      h: 4.4 * TILE,
      shut: 2.6,
      open: 1.0,
      off: r('clear'),
    });

    // +4.8t TeamBlock(1) Moon Catwalk from Observatory right edge across Solar Courtyard to Moon Shield Alcove
    const catStart = obsX + Math.round(obsW * TILE);
    const catEnd = courtX + Math.round(courtW * TILE);
    b.add(TeamBlock, {
      x: catStart,
      y: floor - 4.8 * TILE,
      w: Math.max(40, catEnd - catStart),
      h: 20,
      team: 1,
    });

    b.flat(courtW);

    // Vertical Sun Laser Fence separating Solar Courtyard from Moon Shield Alcove (deadly to Moons, harmless to Suns!)
    const fenceX = b.x + 4;
    b.mark(r('fence'), 4);
    b.add(Laser, {
      x: fenceX,
      y: floor - 4.8 * TILE + 20,
      aim: 'down',
      team: 0,
      range: 4.8 * TILE,
      off: r('clear'),
    });

    // Moon Shield Alcove: `moonShield` (`need: moonCount`, blocks Horizontal Blue Moon Laser & lifts Courtyard Gate!)
    const shieldW = Math.max(56, moonCount * 32 + 12);
    const alcoveW = Math.max(2.6, Math.ceil((shieldW / TILE + 1.0) * 2) / 2);
    const shieldX = b.x + Math.round((alcoveW * TILE - shieldW) / 2);
    b.add(Button, {
      x: shieldX,
      y: floor,
      w: shieldW,
      emits: r('moonShield'),
      need: moonCount,
      linger: 0.7,
      until: r('clear'),
    });
    b.mark(r('moonShield'), shieldX - b.x + shieldW / 2);
    b.sign('HOLD THE SHIELD!', -0.3, 3.2);
    b.flat(alcoveW);

    // Horizontal Blue Moon Laser firing LEFT from Final Eclipse Gate across Moon Shield Alcove & Solar Courtyard
    const finalGateX = b.x;
    b.add(Laser, {
      x: finalGateX - 4,
      y: floor - 20,
      aim: 'left',
      team: 1,
      range: finalGateX - courtGateX + 20,
      off: r('clear'),
    });
    gate(b, r('clear'), r('finalGate'), { stay: true });
    b.sign('DAWN BREAKS!', 0.2, 3.2);
    b.flat(2.4).mark(r('out'), -20);
  },
  *solve(bot, r) {
    const { n, slot, w } = bot;
    const twoP = n === 2;
    const suns = slotsOf(n, 0);
    const moons = slotsOf(n, 1);
    const sun = bot.p.team === 0;
    const sunIdx = suns.indexOf(slot);
    const moonIdx = moons.indexOf(slot);
    const leadSunSlot = suns[suns.length - 1];
    const leadSun = w.players[leadSunSlot];

    const pitX = bot.at(r('pit'));
    const bridgeX = bot.at(r('bridge'));
    const dropGateX = bot.at(r('dropGate'));
    const courtGateX = bot.at(r('courtGate'));
    const courtX = bot.at(r('court'));
    const clearX = bot.at(r('clear'));
    const fenceX = bot.at(r('fence'));
    const shieldX = bot.at(r('moonShield'));
    const finalGateX = bot.at(r('finalGate'));
    const outX = bot.at(r('out'));
    const floor = bot.floorAt(r('entry'));
    const obsY = floor - 6.8 * TILE;

    const pad0 = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p0'))!;
    const pad1 = twoP ? w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))! : null;
    const solarBridge = w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('bridge') && e.props.look === 'platform')!;
    const dropGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - dropGateX) < 8)!;
    const courtGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - courtGateX) < 8)!;
    const finalGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - finalGateX) < 8)!;
    const altar = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('clear'))!;
    const dog = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - floor) < 4 && e.props.x >= courtX && e.props.x <= fenceX)!;
    const eye = w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.off === r('clear'))!;

    const bridged = () => bot.on(r('bridge'));
    const cleared = () => bot.on(r('clear'));
    const lunarOn = () => bot.on(twoP ? `${r('p0')} | ${r('p1')} | ${r('bridge')}` : `${r('p0')} | ${r('bridge')}`);

    // Stage 1 lineup cleanly left of SinkPad(s)
    const order = twoP
      ? [moons[0], suns[0]]
      : [leadSunSlot, ...[...moons].reverse(), ...suns.slice(0, -1).reverse()];
    yield* bot.lineUp(pad0.props.x - 42, order, 34);

    if (!sun) {
      // --- MOONS ---
      // Stagger FRONT-to-BACK so rear Moons never block front Moon at takeX!
      const moonFrontIdx = moons.length - 1 - moonIdx;
      const aheadMoon = moonFrontIdx > 0 ? w.players[moons[moonIdx + 1]] : null;
      const capX = twoP ? pitX - 40 : bot.at(r('cap'));
      const takeX = capX - 42;
      const minWait = twoP ? pad1!.pad.right + 16 : pad0.pad.right + 20;
      const waitX = Math.max(minWait, takeX - moonFrontIdx * 32);
      const padSunsReady = () => twoP
        ? w.players[suns[0]].body.cx >= pad0.props.x - 4
        : suns.slice(0, -1).every((s) => w.players[s].body.cx >= pad0.props.x - 4);
      if (!twoP) yield* bot.until(() => leadSun.body.x > pad0.pad.right + 4 || bridged());
      yield* walkAcrossPads(bot, waitX, floor);
      yield* bot.until(() =>
        bridged() || (
          lunarOn() &&
          padSunsReady() &&
          (twoP || (leadSun.grounded && Math.abs(leadSun.body.cx - capX) < 10)) &&
          (!aheadMoon || (aheadMoon.body.bottom <= obsY + 8 && aheadMoon.body.cx >= pitX + 3.6 * TILE))
        ),
      );

      // Vault via MoonZone(0.46) + Neon Bumper (-3.6t) onto +6.8t Observatory!
      const bumpX = pitX + 1.65 * TILE;
      let hitBumper = false;
      while ((bot.b.bottom > obsY + 6 || bot.b.cx < pitX + 3.6 * TILE) && !bridged()) {
        if (bot.p.grounded && bot.b.bottom >= floor - 6) {
          hitBumper = false;
          if (bot.b.cx >= pitX + 4.0 * TILE) {
            // If we ever landed on far bank below Observatory, hop back onto the Bumper from the right!
            const d = (pitX + 4.7 * TILE) - bot.b.cx;
            if (Math.abs(d) > 10) { bot.steer(Math.sign(d)); yield; continue; }
            if (!lunarOn()) { yield; continue; }
            bot.jump = true; bot.left = true; yield;
            continue;
          }
          const d = takeX - bot.b.cx;
          if (Math.abs(d) > 8) { bot.steer(Math.sign(d)); yield; continue; }
          if (Math.abs(bot.b.vx) > 20 || !lunarOn() || (!twoP && (!leadSun.grounded || Math.abs(leadSun.body.cx - capX) >= 10))) {
            yield;
            continue;
          }
          bot.jump = true;
          bot.right = true;
          yield;
        } else {
          if (bot.b.bottom < floor - 5.2 * TILE && bot.b.vy < -320) hitBumper = true;
          if (hitBumper) {
            bot.jump = bot.b.vy < 0;
            const d = bridgeX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          } else {
            // Hold jump up to -4.8t then drop squarely onto the top-right of Bumper (bumpX + 6, -3.6t)!
            bot.jump = bot.b.vy < 0 && bot.b.bottom > floor - 4.8 * TILE;
            const d = (bumpX + 6) - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
      }

      // Latch `bridge` (`need: moonCount`)!
      const myBridgeSpot = bridgeX + (moonIdx - (moons.length - 1) / 2) * 30;
      while (!bridged()) {
        const d = myBridgeSpot - bot.b.cx;
        if (Math.abs(d) > 6 && bot.p.grounded) bot.steer(Math.sign(d));
        yield;
      }

      // Wait for Drop Gate to open, then cross +4.8t Moon Catwalk and drop into Moon Shield Alcove staggered!
      yield* bot.until(() => dropGate.slab.bottom < obsY - 44);
      yield* bot.idle(moonFrontIdx * 0.25);
      const myShieldSpot = shieldX + (moonIdx - (moons.length - 1) / 2) * 32;
      while (bot.b.bottom < floor - 4 && !cleared()) {
        const target = bot.b.cx < fenceX + 26 ? fenceX + 42 : myShieldSpot;
        const d = target - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.until(() => bot.p.grounded || cleared());

      // Stand grounded on `moonShield` blocking Horizontal Blue Moon Laser & lifting Courtyard Gate until `clear`!
      while (!cleared()) {
        if (bot.b.bottom < floor - 4 && bot.p.grounded) {
          // Step off a teammate's head cleanly onto the alcove floor!
          bot.steer(bot.b.cx > shieldX ? -1 : 1);
          yield;
          continue;
        }
        const d = myShieldSpot - bot.b.cx;
        if (Math.abs(d) > 6 && bot.p.grounded) bot.steer(Math.sign(d));
        yield;
      }

      // Final Eclipse Gate opens -> exit!
      yield* bot.until(() => finalGate.slab.bottom < floor - 44);
      yield* bot.idle(0.15 + moonIdx * 0.1);
      yield* bot.go(outX, { through: true });
      return;
    }

    // --- SUNS ---
    if (twoP) {
      // 2p: lone Sun waits for Moon to clear both SinkPads, then juggles p0 <-> p1 until `bridge` latches!
      yield* bot.until(() => bridged() || moons.every((s) => w.players[s].body.x > pad1!.pad.right + 8));
      let cur = 0;
      const pads = [pad0, pad1!];
      while (!bridged()) {
        const p = pads[cur];
        if (p.sunk > 0.48 && bot.p.grounded) {
          cur = 1 - cur;
          yield* bot.hopTo(pads[cur].pad.cx);
          continue;
        }
        const d = p.pad.cx - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      while (bot.b.bottom > floor + 2 && !cleared()) yield;
    } else if (slot === leadSunSlot) {
      // 3-7p Lead Sun: crosses SinkPad briskly and caps upward Orange Sun Laser until `bridge` latches!
      const capX = bot.at(r('cap'));
      yield* walkAcrossPads(bot, capX, floor);
      while (!bridged()) {
        const d = capX - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
    } else {
      // 3-7p SinkPad Suns: wait for Lead Sun & Moons to clear SinkPad, then hold/short-hop SinkPad until `bridge` latches!
      const padNeed = Math.max(1, suns.length - 1);
      const myPadSlot = pad0.props.x + 18 + (padNeed === 1 ? (pad0.width - 36) / 2 : (sunIdx / (padNeed - 1)) * (pad0.width - 36));
      yield* bot.until(() => bridged() || (leadSun.body.x > pad0.pad.right + 8 && moons.every((s) => w.players[s].body.x > pad0.pad.right + 8)));
      if (!bridged()) {
        yield* walkAcrossPads(bot, myPadSlot, floor);
        yield* holdSinkPad(bot, pad0, myPadSlot, bridged);
      }
      while (bot.b.bottom > floor + 2 && !cleared()) yield;
    }

    // Transition: immediately cross Solar Bridge to wait right outside Courtyard Gate (keeps PACK tight!)
    yield* bot.until(() => solarBridge.slab.x <= pitX + 8);
    const waitOutside = courtGateX - 36 - (suns.length - 1 - sunIdx) * 30;
    const moonsBlocking = () => moons.some((s) => {
      const p = w.players[s];
      return p.grounded && p.body.bottom === floor && p.body.cx > fenceX + 12;
    });
    while (!cleared() && !(courtGate.slab.bottom < floor - 44 && moonsBlocking())) {
      const d = waitOutside - bot.b.cx;
      if (Math.abs(d) > 8 && bot.p.grounded) bot.steer(Math.sign(d));
      yield;
    }

    // Stage 2: Solar Courtyard — boop RC-Car EvilLevi onto SolarAltar under Watcher(2.6s green / 1.0s red)!
    const isBooper = slot === leadSunSlot;
    const padX = altar.props.x, padRight = padX + altar.width, padMid = clearX;
    const leftRefuge = Math.max(courtX + 18, dog.props.x - 42);
    const myAltarSlot = padX + 20 + (suns.length <= 1 ? (altar.width - 40) / 2 : (sunIdx / (suns.length - 1)) * (altar.width - 40));
    const satOn = () => dog.daze > 0 && dog.x > padX + 4 && dog.x < padRight - 4;
    const edgeGap = () => Math.abs(dog.x - bot.b.cx) - (dog.w / 2 + bot.b.w / 2);
    const inPatrol = () => bot.b.cx > dog.props.x - 38 && bot.b.cx < dog.props.to + 38;

    while (!cleared()) {
      if (!bot.p.grounded) {
        bot.jump = bot.b.vy < 0;
        if (isBooper && dog.awake && (bot.b.vy > 50 || bot.b.bottom <= floor - 44)) {
          const aimX = dog.x + dog.dir * 16;
          if (aimX > padX + 10 && aimX < padRight - 10) {
            const d = aimX - bot.b.cx;
            if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          }
        } else if (dog.awake && edgeGap() < 48) {
          bot.steer(bot.b.cx >= dog.x ? 1 : -1);
        } else if (satOn()) {
          const d = myAltarSlot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
        yield;
        continue;
      }

      if (redSoon(eye, cleared, 0.35) && (!dog.awake || !inPatrol())) {
        yield;
        continue;
      }

      if (satOn()) {
        const d = myAltarSlot - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
        continue;
      }

      const retreatSpot = Math.max(courtX + 18, leftRefuge - (suns.length - 1 - sunIdx) * 26);
      if (!greenEnough(eye, cleared, 1.3)) {
        if (inPatrol()) {
          bot.steer(bot.b.cx >= dog.x ? 1 : -1);
        } else if (!redSoon(eye, cleared, 0.35)) {
          const d = retreatSpot - bot.b.cx;
          if (Math.abs(d) > 8 && bot.b.cx > courtX + 6) bot.steer(Math.sign(d));
        }
        yield;
        continue;
      }

      if (isBooper) {
        if (dog.daze > 0) {
          const away = dog.x >= padMid ? leftRefuge : padRight + 40;
          const d = away - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        } else {
          const predX = dog.x + dog.dir * 44;
          const overPad = predX > padX + 14 && predX < padRight - 14;
          const dx = dog.x - bot.b.cx;
          const closing = Math.sign(dx) === -dog.dir || Math.sign(dx) === Math.sign(bot.b.vx);
          if (edgeGap() < (closing ? 96 : 52)) {
            bot.jump = true;
            if (!overPad) bot.steer(dx >= 0 ? -1 : 1);
          } else if (overPad && Math.abs(predX - bot.b.cx) < 76) {
            bot.jump = true;
          } else {
            const d = padMid - bot.b.cx;
            if (Math.abs(d) > 10) bot.steer(Math.sign(d));
          }
        }
      } else {
        // Support Suns enter Solar Courtyard and wait safely at left refuge until RC-Levi sits on SolarAltar!
        const d = retreatSpot - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
      }
      yield;
    }

    // `clear` latched! Lasers & Watcher are OFF, Final Eclipse Gate opens -> walk out!
    yield* bot.until(() => finalGate.slab.bottom < floor - 44);
    yield* bot.idle(0.15 + (suns.length - 1 - sunIdx) * 0.1);
    while (bot.b.cx < finalGateX + 42) {
      if (bot.p.grounded && dog.awake && dog.x > bot.b.cx - 8 && edgeGap() < (dog.dir < 0 ? 82 : 46)) {
        bot.jump = true;
      } else if (!bot.p.grounded) {
        bot.jump = bot.b.vy < 0;
      }
      bot.right = true;
      yield;
    }
    yield* bot.go(outX, { through: true });
    void TICK;
  },
});
