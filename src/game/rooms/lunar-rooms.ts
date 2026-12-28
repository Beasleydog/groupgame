import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import type { Team } from '../core/player.ts';
import { Arrival } from '../entities/arrival.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { Cracked } from '../entities/cracked.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Grump } from '../entities/grump.ts';
import { Laser } from '../entities/laser.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Plate } from '../entities/snack.ts';
import { Spikes } from '../entities/spikes.ts';
import { TeamBlock } from '../entities/team-block.ts';
import { eatAt } from './carries.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

const SINK_DEPTH = 80;

/** How many players are on team t (0 = Sun, 1 = Moon). */
const teamSize = (n: number, t: Team) => (t === 0 ? Math.ceil(n / 2) : Math.floor(n / 2));

/** Index of this bot within its own team, counted from the front (0 = front-most). */
const teamRank = (bot: Bot) => {
  const same = bot.mates.filter((p) => p.team === bot.p.team).map((p) => p.slot).reverse();
  return same.indexOf(bot.slot);
};

/** Place a hydraulic SinkPad over a spike pit without advancing the outer cursor past the pad. */
function placeSinkPadAt(
  b: Parameters<Room['lay']>[0],
  x: number,
  y: number,
  wPx: number,
  emits: string,
  o: { need?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  b.add(SinkPad, { x, y, w: wPx, emits, depth: SINK_DEPTH, ...o });
  b.add(Spikes, { x: x + 2, y: y + SINK_DEPTH, w: wPx - 4, off: o.until });
  const dx = (x - b.x) / TILE;
  const up = (b.y - (y + SINK_DEPTH + 22)) / TILE;
  b.block(dx, up, wPx / TILE, 22);
}

/**
 * Place a sunken 2.8t Moon Booth under a TeamBlock(0) roof (width 5.0t = 200px) with 1 SinkPad (2-3p)
 * or 2 SinkPads (4-7p) and safe side/center curbs so Moons can juggle pads without sinking into spikes.
 */
function layMoonBooth(
  b: Parameters<Room['lay']>[0],
  r: (name: string) => string,
  boothX: number,
  floor: number,
  two: boolean,
  until: string,
) {
  const boothW = 5.4 * TILE; // 216px
  const boothY = floor + 2.8 * TILE; // +112px below floor
  // TeamBlock(0) roof: Suns walk straight across, Moons fall straight through into the sunken booth.
  b.add(TeamBlock, { x: boothX, y: floor, w: boothW, h: 20, team: 0 });
  const putFloor = (x: number, w: number) => b.block((x - b.x) / TILE, -2.8, w / TILE, 22);

  if (!two) {
    // 78px left curb + 60px SinkPad (powA) + 78px right curb = 216px
    putFloor(boothX, 78);
    placeSinkPadAt(b, boothX + 78, boothY, 60, r('powA'), {
      need: 1, linger: 0.9, sinkSpeed: 28, perRider: 8, riseSpeed: 130, until,
    });
    b.mark(r('powA'), boothX + 108 - b.x);
    putFloor(boothX + 138, 78);
  } else {
    // 36px left + 52px powA1 + 40px middle + 52px powA2 + 36px right = 216px
    putFloor(boothX, 36);
    placeSinkPadAt(b, boothX + 36, boothY, 52, r('powA1'), {
      need: 1, linger: 0.9, sinkSpeed: 28, perRider: 8, riseSpeed: 130, until,
    });
    b.mark(r('powA1'), boothX + 62 - b.x);
    putFloor(boothX + 88, 40);
    placeSinkPadAt(b, boothX + 128, boothY, 52, r('powA2'), {
      need: 1, linger: 0.9, sinkSpeed: 28, perRider: 8, riseSpeed: 130, until,
    });
    b.mark(r('powA2'), boothX + 154 - b.x);
    putFloor(boothX + 180, 36);
  }
}

/** Run up to `edgeX` and perform a MoonZone low-gravity leap onto a high far cliff (`farX`, `farY`). */
function* moonLeap(
  bot: Bot,
  edgeX: number,
  farX: number,
  farY: number,
  floorY: number,
  boothRight: number,
  moonOn: () => boolean,
  stop: () => boolean,
): Script {
  const startX = bot.p.team === 1 ? edgeX - 38 : edgeX - 46;
  while ((bot.b.cx < farX + 16 || bot.b.bottom > farY + 4 || !bot.p.grounded) && !stop()) {
    if (bot.b.cx >= farX + 10 && bot.b.bottom <= farY + 4 && bot.p.grounded) return;
    // Safety recovery if a Moon ever slid back into the booth!
    if (bot.p.team === 1 && bot.b.bottom > floorY + 8) {
      yield* exitMoonBooth(bot, boothRight, edgeX - 28, floorY, moonOn, stop);
      continue;
    }
    if (Math.abs(bot.b.cx - startX) > 10 && bot.p.grounded) yield* bot.walk(startX);
    // Wait until MoonZone is ON and nobody is currently launching from the lip ahead of us!
    const lipClear = () => !bot.mates.some((o) => o !== bot.p && o.body.cx > edgeX - 36 && o.body.cx < edgeX + 110 && o.body.bottom > farY + 40);
    yield* bot.until(() => (moonOn() && lipClear()) || stop());
    if (stop()) return;
    // Short sprint to full speed, then leap just before the lip.
    while (bot.b.cx < edgeX - 10 && !stop()) { bot.right = true; yield; }
    if (stop()) return;
    bot.jump = true; bot.right = true; yield;
    while ((!bot.p.grounded || bot.b.vy < 0) && !stop()) {
      bot.jump = bot.b.vy < 0;
      bot.right = bot.b.cx < farX + 46;
      yield;
    }
    yield;
  }
}

/** Jump up out of the sunken 2.8t Moon Booth through the TeamBlock(0) roof onto the solid launch ledge. */
function* exitMoonBooth(
  bot: Bot,
  boothRight: number,
  launchX: number,
  floorY: number,
  moonOn: () => boolean,
  stop: () => boolean,
): Script {
  while (bot.b.bottom > floorY + 4 && !stop()) {
    yield* bot.until(() => moonOn() || stop());
    if (stop()) return;
    // In MoonZone, jumping straight up+right clears both SinkPads and sails cleanly onto the solid launch ledge!
    bot.jump = true; bot.right = true; yield;
    while ((!bot.p.grounded || bot.b.vy < 0) && !stop()) {
      bot.jump = bot.b.vy < 0;
      const d = launchX - bot.b.cx;
      if (bot.b.bottom <= floorY + 4) {
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      } else if (bot.b.cx < boothRight - 8) {
        bot.right = true;
      }
      yield;
    }
    yield;
  }
}

/**
 * 1. Split Decision ({ teams, hold }):
 * Low 1.6t (64px) ceiling over a 3.5t TeamBlock(0) drop-in floor forces Moons straight down 3.5t into the lower hall
 * (blocking piggybacks, carries, throws, and solo jumps!). Moons dodge Evil Levi to latch `top1`, opening Sun's
 * TeamBlock(0) wall upstairs. Suns dodge a Grump and hold non-latched `bot1`, opening Moon's lower gate into a
 * TeamBlock(1) climb straight up through Sun's TeamBlock(0) bridge to latch `merge` and reunite the crew!
 */
export const splitDecision = (): Room => ({
  lay(b, r) {
    b.flat(1.2);
    const x0 = b.x, floor = b.y, lowY = floor + 3.5 * TILE;
    b.mark(r('start')).sign('Moons: Watch your step!', -0.4, 3.8);
    b.sign('Basement Guard Dog', 3.4, -1.2);
    b.sign('Hold for Moons!', 7.4, 3.4);
    b.sign('Reunion!', 13.0, 3.4);

    // Low 1.6t (64px) ceiling covering -0.5t..3.5t so nobody can piggyback, carry, throw, or jump over the drop-in.
    b.block(-0.5, 30, 4.0, 30 - 1.6);
    // 0..3.5t TeamBlock(0) drop-in floor: solid to Suns, thin air to Moons!
    b.add(TeamBlock, { x: x0, y: floor, w: 3.5 * TILE, h: 20, team: 0 });

    // Solid floor for the lower Moon hall (0..15.2t at y = floor + 3.5t).
    b.block(0, -3.5, 15.2, 22);

    // Solid middle divider deck separating upper Sun hall & lower Moon hall (3.5t..11.5t, thickness 0.5t).
    b.block(3.5, 0, 8.0, 0.5);

    // --- Upper Sun deck (3.5t..11.5t, y = floor) ---
    // TeamBlock(0) wall at 4.6t (off: top1), topped with solid wall up to sky.
    b.block(4.6, 30, 0.7, 30 - 3.2);
    b.add(TeamBlock, { x: x0 + 4.6 * TILE, y: floor - 3.2 * TILE, w: 0.7 * TILE, h: 3.2 * TILE, team: 0, off: r('top1') });
    b.mark(r('wall'), 4.6 * TILE);

    // Grump patrolling upper deck + non-latched bot1 hold button.
    b.add(Grump, { x: x0 + 5.6 * TILE, to: x0 + 9.2 * TILE, y: floor, speed: 54 });
    b.add(Button, { x: x0 + 9.45 * TILE, y: floor, w: 52, emits: r('bot1'), need: 1, linger: 0.7, until: r('merge') });
    b.mark(r('bot1'), 9.45 * TILE + 26);

    // Upper exit gate (when: merge, stay: true) at 10.9t..11.7t.
    b.block(10.9, 30, 0.8, 30 - 3.0);
    b.add(Mover, { x: x0 + 10.9 * TILE, y: floor - 3.0 * TILE, w: 32, h: 3.0 * TILE, dy: -3.0 * TILE + 6, when: r('merge'), stay: true, look: 'gate', speed: 380 });
    b.mark(r('gateHi'), 11.3 * TILE);

    // --- Lower Moon hall (0..11.5t, y = lowY) ---
    b.add(EvilLevi, { x: x0 + 3.4 * TILE, to: x0 + 7.6 * TILE, y: lowY, speed: 62 });
    b.add(Button, { x: x0 + 8.1 * TILE, y: lowY, w: 52, emits: r('top1'), need: 1, latch: true });
    b.mark(r('top1'), 8.1 * TILE + 26);

    // Lower gate slides DOWN into the floor so it never pokes into the upper Sun deck!
    b.add(Mover, {
      x: x0 + 10.3 * TILE, y: floor + 0.5 * TILE, w: 32, h: 3.0 * TILE, dy: 3.0 * TILE - 4,
      when: `${r('bot1')} | ${r('merge')}`, look: 'gate', speed: 420, returnSpeed: 280,
    });
    b.mark(r('gateLo'), 10.7 * TILE);

    // --- Reunion shaft (11.5t..15.2t) ---
    // Upper TeamBlock(0) Sun bridge (Moons jump straight UP through it!).
    b.add(TeamBlock, { x: x0 + 11.7 * TILE, y: floor, w: 3.5 * TILE, h: 20, team: 0 });
    // Mid-height TeamBlock(1) Moon step (1.75t above lowY, 1.75t below floor).
    b.add(TeamBlock, { x: x0 + 12.1 * TILE, y: floor + 1.75 * TILE, w: 2.7 * TILE, h: 20, team: 1 });
    b.mark(r('step'), 12.1 * TILE);

    // Advance cursor across the split cavity to the solid far bank at 15.2t.
    b.gap(15.2);
    b.mark(r('far'));
    b.flat(0.4);
    button(b, r('merge'), 1, { latch: true, w: 52 });
    b.flat(2.4);
  },
  *solve(bot, r) {
    const startX = bot.at(r('start')), wallX = bot.at(r('wall')), bot1X = bot.at(r('bot1'));
    const top1X = bot.at(r('top1')), gateLoX = bot.at(r('gateLo')), stepX = bot.at(r('step'));
    const farX = bot.at(r('far')), mergeX = bot.at(r('merge'));
    const floor = bot.floorAt(r('start')), lowY = floor + 3.5 * TILE, stepY = floor + 1.75 * TILE;
    const rank = teamRank(bot);
    const gateLo = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateLoX) < 8)!;
    const gateHi = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - bot.at(r('gateHi'))) < 8)!;

    yield* bot.lineUp(startX - 24);

    if (bot.p.team === 1) {
      // Moons: drop through TeamBlock(0) into the lower hall!
      while (bot.b.bottom < lowY - 2) { bot.right = true; yield; }
      yield* bot.until(() => bot.p.grounded);
      if (rank === 0) {
        yield* bot.go(top1X, { tol: 6, max: 7 });
        yield* bot.hold(top1X, () => bot.on(r('top1')));
      } else {
        yield* bot.go(top1X - 48 - (rank - 1) * 32, { tol: 12, max: 7 });
      }
      yield* bot.go(gateLoX - 42 - rank * 32, { tol: 10, max: 5 });
      yield* bot.until(() => (bot.on(`${r('bot1')} | ${r('merge')}`) && gateLo.slab.y > lowY - 24) || bot.on(r('merge')));
      yield* bot.idle(rank * 0.25);

      // Climb TeamBlock(1) step straight up through Sun's TeamBlock(0) bridge onto the far bank!
      while (bot.b.bottom > floor + 4 || bot.b.cx < farX + 8) {
        if (bot.b.bottom > stepY + 8) {
          yield* bot.go(stepX - 18, { tol: 8, max: 3 });
          yield* bot.hopTo(stepX + 46);
        } else {
          yield* bot.walk(stepX + 2.2 * TILE);
          yield* bot.hopTo(farX + 24);
        }
        yield;
      }
      if (rank === 0) yield* bot.hold(mergeX, () => bot.on(r('merge')));
      yield* bot.go(mergeX + 52 + rank * 28, { through: true });
      return;
    }

    // Suns: wait at TeamBlock(0) wall until Moons latch top1, then hold bot1 until Moons latch merge!
    yield* bot.go(wallX - 38 - rank * 32, { tol: 10, max: 5 });
    yield* bot.until(() => bot.on(r('top1')));
    if (rank === 0) {
      yield* bot.go(bot1X, { tol: 6, max: 7 });
      yield* bot.hold(bot1X, () => bot.on(r('merge')));
    } else {
      yield* bot.until(() => bot.on(r('merge')));
    }
    yield* bot.until(() => gateHi.state.gone && gateHi.slab.bottom < floor - 44);
    yield* bot.idle(0.15 + rank * 0.14);
    yield* bot.go(mergeX + 56 + rank * 28, { through: true });
  },
});

/**
 * 2. Lunar Launch ({ teams, hold, ride }):
 * A 3.4t ceiling roofs a TeamBlock(0) trapdoor over a sunken 2.8t Moon Booth holding 1 (2-3p) or 2 (4-7p)
 * hydraulic SinkPads. Moons power the MoonZone low-gravity bubble so Suns leap a 7.0t spike chasm onto a 4.6t
 * high cliff and hold the TeamBlock(0) `powB` shelf, letting Moons leap out of the booth and cross to Arrival!
 */
export const lunarLaunch = (): Room => ({
  lay(b, r) {
    const two = b.n >= 4;
    const moonWhen = two ? `${r('powA1')} | ${r('powA2')} | ${r('powB')}` : `${r('powA')} | ${r('powB')}`;

    b.flat(1.2);
    const x0 = b.x, floor = b.y;
    b.mark(r('start')).sign('LUNAR LAUNCH\nMoons power the sky!', -0.4, 4.8);
    b.sign('Moon Booth', 1.8, 4.8);
    b.sign('LOW GRAVITY!', 9.8, 6.4);

    // 3.4t solid ceiling over 0..6.5t (stops cleanly before the 6.5t..8.1t open-sky launch ledge).
    b.block(0, 30, 6.5, 30 - 3.4);
    b.flat(1.1);

    // Sunken 2.8t Moon Booth under TeamBlock(0) roof (1.1t..6.5t, width 5.4t = 216px).
    const boothX = x0 + 1.1 * TILE;
    layMoonBooth(b, r, boothX, floor, two, r('done'));
    b.mark(r('booth'), 0).gap(5.4);

    // Solid launch ledge (6.5t..8.1t) with open sky overhead for the lunar leap.
    b.flat(1.6).mark(r('edge'));

    // 7.0t spike chasm (8.1t..15.1t).
    b.spikes(7.0);

    // MoonZone spans from inside the Moon Booth all the way across the chasm onto the far cliff.
    b.add(MoonZone, {
      x: x0 + 0.9 * TILE, y: floor - 9.2 * TILE, w: 15.6 * TILE, h: 12.2 * TILE,
      gravity: 0.38, when: moonWhen,
    });

    // Rise 4.6t onto the far cliff (14.8t..20.4t).
    b.rise(4.6).mark(r('far'));
    const farX = b.x, cliffY = b.y;
    // Orbiting Cosmic Star Bumpers high in the MoonZone + a forgiving lunar catch bumper below the far cliff lip!
    b.add(Bumper, { x: x0 + 10.2 * TILE, y: floor - 7.8 * TILE, r: 20, power: 700, when: moonWhen, color: '#ffd43b' });
    b.add(Bumper, { x: x0 + 13.0 * TILE, y: floor - 8.4 * TILE, r: 20, power: 700, when: moonWhen, color: '#4dabf7' });
    b.add(Bumper, { x: farX - 0.65 * TILE, y: cliffY + 1.6 * TILE, r: 18, power: 680, when: moonWhen, color: '#4dabf7' });
    b.sign('Sun Relay!', 1.2, 3.8);

    // TeamBlock(0) shelf at -6.1t (1.5t above cliff) holding non-latched powB.
    b.add(TeamBlock, { x: farX + 1.2 * TILE, y: cliffY - 1.5 * TILE, w: 2.6 * TILE, h: 20, team: 0 });
    b.add(Button, { x: farX + 1.8 * TILE, y: cliffY - 1.5 * TILE, w: 56, emits: r('powB'), need: 1, linger: 0.9, until: r('done') });
    b.mark(r('powB'), 1.8 * TILE + 28);

    // Arrival(done) once everybody lands on the far cliff!
    b.add(Arrival, { x: farX + 0.5 * TILE, emits: r('done') });
    b.flat(5.2).mark(r('end'), -32);
  },
  *solve(bot, r) {
    const two = bot.n >= 4;
    const startX = bot.at(r('start')), boothX = bot.at(r('booth')), boothRight = boothX + 5.4 * TILE;
    const edgeX = bot.at(r('edge')), farX = bot.at(r('far')), powBX = bot.at(r('powB')), endX = bot.at(r('end'));
    const floor = bot.floorAt(r('start')), cliffY = bot.floorAt(r('far')), shelfY = cliffY - 1.5 * TILE;
    const moonExpr = two ? `${r('powA1')} | ${r('powA2')} | ${r('powB')}` : `${r('powA')} | ${r('powB')}`;
    const moonOn = () => bot.on(moonExpr);
    const done = () => bot.on(r('done'));
    const rank = teamRank(bot);
    const moons = bot.mates.filter((p) => p.team === 1).reverse();
    const suns = bot.mates.filter((p) => p.team === 0).reverse();
    // Front: Lead Sun, Middle: Moons, Back: Extra Suns — zero path crossing!
    yield* bot.lineUp(startX - 24, [suns[0].slot, ...moons.map((p) => p.slot), ...suns.slice(1).map((p) => p.slot)]);
    yield* bot.settle(); yield* bot.sync();

    if (bot.p.team === 1) {
      // Moons: drop into sunken Moon Booth!
      while (bot.b.bottom < floor + 2.5 * TILE) { bot.right = true; yield; }
      yield* bot.until(() => bot.p.grounded);
      const boothY = floor + 2.8 * TILE;

      if (!two) {
        const pad = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('powA'))!;
        let resting = false;
        while (!bot.on(r('powB')) && !done()) {
          if (pad.sunk > 0.62) resting = true;
          if (resting && pad.sunk < 0.14) resting = false;
          const dest = resting ? boothRight - 22 : pad.pad.cx;
          const d = dest - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (resting && bot.b.bottom > boothY + 4) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
      } else {
        const p1 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('powA1'))!;
        const p2 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('powA2'))!;
        const midX = boothX + 108;
        const leftX = boothX + 18;
        const rightX = boothRight - 18;
        if (rank === 0) {
          let resting = false;
          while (!bot.on(r('powB')) && !done()) {
            if (p2.sunk > 0.56) resting = true;
            if (resting && p2.sunk < 0.12) resting = false;
            const dest = resting ? rightX : p2.pad.cx;
            const d = dest - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            if (resting && bot.b.bottom > boothY + 4) bot.jump = bot.p.grounded || bot.b.vy < 0;
            yield;
          }
        } else if (rank === 1) {
          while (!bot.on(r('powB')) && !done()) {
            const needCover = p2.sunk > 0.42 || !bot.on(r('powA2'));
            const dest = needCover && p1.sunk < 0.65 ? p1.pad.cx : midX;
            const d = dest - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            if (dest === midX && bot.b.bottom > boothY + 4) bot.jump = bot.p.grounded || bot.b.vy < 0;
            yield;
          }
        } else {
          // 3rd Moon (6-7p) rests safely on left curb until powB lights up!
          while (!bot.on(r('powB')) && !done()) {
            const d = leftX - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            if (bot.b.bottom > boothY + 4) bot.jump = bot.p.grounded || bot.b.vy < 0;
            yield;
          }
        }
      }

      // Step off any SinkPad onto our safe curb while waiting for Suns & earlier Moons to launch!
      const safeCurb = !two ? boothRight - 22 : rank === 0 ? boothRight - 18 : rank === 1 ? boothX + 108 : boothX + 18;
      const myTurn = () => (suns.every((s) => s.body.cx > edgeX + 60) && (rank === 0 || moons[rank - 1].body.cx > edgeX + 60)) || done();
      while (!myTurn()) {
        const d = safeCurb - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (bot.b.bottom > boothY + 4) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }
      yield* exitMoonBooth(bot, boothRight, edgeX - 28, floor, moonOn, done);
      yield* moonLeap(bot, edgeX, farX, cliffY, floor, boothRight, moonOn, done);
      yield* bot.go(endX - rank * 26, { tol: 12, max: 3 });
      yield* bot.until(done);
      yield* bot.idle(0.2);
      return;
    }

    // Suns: Lead Sun leaps first and lights up powB, then extra Suns follow cleanly one by one!
    const safePower = () => {
      if (bot.on(r('powB'))) return true;
      if (!two) {
        const pad = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('powA'))!;
        return bot.on(r('powA')) && pad.sunk < 0.52;
      }
      return moonOn();
    };
    if (rank === 0) {
      yield* bot.go(edgeX - 54, { tol: 10, max: 5 });
    } else {
      // Wait well left of the launch ledge until Lead Sun lights up powB, so nobody ever jumps ahead of Lead Sun!
      yield* bot.go(startX - 18 - (rank - 1) * 32, { tol: 10, max: 5 });
      yield* bot.until(() => bot.on(r('powB')) || done());
      if (rank > 1) yield* bot.until(() => suns[rank - 1].body.cx > edgeX + 60 || done());
      yield* bot.go(edgeX - 54, { tol: 10, max: 5 });
    }
    yield* moonLeap(bot, edgeX, farX, cliffY, floor, boothRight, rank === 0 ? safePower : moonOn, done);

    if (rank === 0) {
      // Lead Sun hops onto the 1.5t TeamBlock(0) shelf and holds powB until Arrival(done)!
      while (!done()) {
        if (bot.b.bottom > shelfY + 6) {
          yield* bot.go(farX + 26, { tol: 8, max: 2 });
          yield* bot.hopTo(powBX);
        } else {
          const d = powBX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
        yield;
      }
      yield* bot.go(endX, { tol: 12, max: 3 });
    } else {
      yield* bot.go(endX - 18 - rank * 26, { tol: 12, max: 4 });
      yield* bot.until(done);
    }
    yield* bot.idle(0.2);
  },
});

/**
 * 3. Solar Flare ({ teams, snack, hold, ride }):
 * Sun stands on a 1.4t TeamBlock(0) shelf (`pow`) to power a MoonZone so Moon(s) float up onto a 4.2t TeamBlock(1)
 * Moon Catwalk and stand over 1 (2-3p) or 2 (4-7p) 14px laser slits, blocking Blue Moon Lasers aimed down across the
 * Sun Bridge! Then Sun eats a Chili pepper, rockets across the TeamBlock(0) Sun Bridge blasting Evil Levi out of
 * the way, zips under the Moon-blocked laser(s), smashes the Cracked wall, and latches `open` to slide a solid
 * bridge out over the spikes for Moons!
 */
export const solarFlare = (): Room => ({
  lay(b, r) {
    const two = b.n >= 4;
    const pitW = two ? 9.0 : 7.6;

    b.flat(1.2);
    const x0 = b.x, floor = b.y;
    b.mark(r('start')).sign('SOLAR FLARE\nSun powers • Moon shields', -0.4, 4.8);
    b.sign('HOT! Smash wall ->', 1.6, 2.6);

    // 1.4t TeamBlock(0) Sun shelf holding non-latched `pow` (until: open).
    b.add(TeamBlock, { x: x0 + 0.2 * TILE, y: floor - 1.4 * TILE, w: 2.0 * TILE, h: 20, team: 0 });
    b.add(Button, { x: x0 + 0.5 * TILE, y: floor - 1.4 * TILE, w: 56, emits: r('pow'), need: 1, linger: 0.7, until: r('open') });
    b.mark(r('pow'), 0.5 * TILE + 28);

    // Chili pepper plate on the entry floor!
    b.add(Plate, { x: x0 + 2.5 * TILE, y: floor, kind: 'chili', seconds: 10 });
    b.mark(r('chili'), 2.5 * TILE);

    b.flat(3.4);
    const pitX = b.x, wallX = pitX + pitW * TILE;
    b.mark(r('pit'));

    // MoonZone covers entry bank takeoff + entire 4.2t Moon Catwalk.
    b.add(MoonZone, {
      x: x0 + 1.8 * TILE, y: floor - 7.8 * TILE, w: (1.6 + pitW) * TILE, h: 8.0 * TILE,
      gravity: 0.38, when: `${r('pow')} | ${r('open')}`,
    });

    // Spike pit under TeamBlock(0) Sun Bridge + solid Mover rescue bridge (when: open, stay: true).
    b.spikes(pitW);
    b.add(TeamBlock, { x: pitX, y: floor, w: pitW * TILE, h: 22, team: 0 });
    b.add(Mover, {
      x: wallX, y: floor, w: pitW * TILE, h: 22, dx: -pitW * TILE,
      when: r('open'), stay: true, look: 'platform', speed: 620,
    });
    b.add(EvilLevi, { x: pitX + 0.6 * TILE, to: pitX + 4.0 * TILE, y: floor, speed: 64 });
    b.sign('Block the beams!', -pitW + 3.2, 6.2);
    b.add(Bumper, { x: pitX + 2.0 * TILE, y: floor - 7.2 * TILE, r: 18, power: 680, when: `${r('pow')} | ${r('open')}`, color: '#ff922b' });

    // 4.2t TeamBlock(1) Moon Catwalk with 1 (2-3p) or 2 (4-7p) 14px slits under Blue Moon Laser(s)!
    const catY = floor - 4.2 * TILE;
    const catStart = pitX + 0.2 * TILE;
    const catEnd = wallX - 0.3 * TILE;
    const slits = two ? [pitX + 4.4 * TILE, pitX + 6.8 * TILE] : [pitX + 4.8 * TILE];
    let cur = catStart;
    for (let i = 0; i < slits.length; i++) {
      const lx = slits[i];
      b.add(TeamBlock, { x: cur, y: catY, w: lx - 7 - cur, h: 20, team: 1 });
      b.add(Laser, { x: lx, y: floor - 6.8 * TILE, aim: 'down', team: 1, off: r('open') });
      b.mark(r(`slit${i}`), lx - b.x);
      cur = lx + 7;
    }
    b.add(TeamBlock, { x: cur, y: catY, w: catEnd - cur, h: 20, team: 1 });

    // Cracked wall (h: 3.0t) under solid upper wall (3.0t..30t), then latched `open`.
    b.mark(r('wall'));
    b.block(0, 30, 1.2, 30 - 3.0);
    b.add(Cracked, { x: wallX, y: floor, w: 1.2 * TILE, h: 3.0 * TILE });
    b.flat(2.4);
    button(b, r('open'), 1, { latch: true, w: 56 });
    b.flat(2.8).mark(r('end'), -32);
  },
  *solve(bot, r) {
    const two = bot.n >= 4;
    const startX = bot.at(r('start')), powX = bot.at(r('pow')), chiliX = bot.at(r('chili'));
    const pitX = bot.at(r('pit')), openX = bot.at(r('open')), endX = bot.at(r('end'));
    const floor = bot.floorAt(r('start')), shelfY = floor - 1.4 * TILE, catY = floor - 4.2 * TILE;
    const slitCount = two ? 2 : 1;
    const slits = Array.from({ length: slitCount }, (_, i) => bot.at(r(`slit${i}`)));
    const lasers = slits.map((lx) => bot.w.entities.find((e): e is Laser => e instanceof Laser && Math.abs(e.props.x - lx) < 2)!);
    const bridge = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('open'))!;
    const open = () => bot.on(r('open'));
    const rank = teamRank(bot);

    yield* bot.lineUp(startX - 24);

    if (bot.p.team === 1) {
      if (rank < slitCount) {
        // Assign front-most Moon (rank 0) to the FARTHEST RIGHT slit so Moons never cross paths on the Catwalk!
        const mySlit = slits[slitCount - 1 - rank];
        const takeX = pitX - 38;
        const moons = bot.mates.filter((p) => p.team === 1).reverse();
        // Stage rear Moon well clear of takeX (at startX - 10) until front Moon is already on the Catwalk!
        const waitX = rank === 0 ? takeX : startX - 10 - (rank - 1) * 32;
        yield* bot.go(waitX, { tol: 8, max: 4 });
        yield* bot.until(() => (bot.on(r('pow')) && (rank === 0 || (moons[0].body.bottom <= catY + 4 && moons[0].body.cx > slits[0] + 28))) || open());
        while (bot.b.bottom > catY + 4 && !open()) {
          if (Math.abs(bot.b.cx - takeX) > 10 && bot.p.grounded) yield* bot.go(takeX, { tol: 6, max: 2 });
          yield* bot.until(() => bot.on(r('pow')) || open());
          if (open()) break;
          bot.jump = true; yield;
          while ((!bot.p.grounded || bot.b.vy < 0) && !open()) {
            bot.jump = bot.b.vy < 0;
            if (bot.b.bottom <= catY) {
              const aim = pitX + 44;
              if (Math.abs(aim - bot.b.cx) > 6) bot.steer(Math.sign(aim - bot.b.cx));
            } else {
              // Stay clear left of the solid TeamBlock(1) catwalk underside until above catY!
              const holdX = pitX - 34;
              if (Math.abs(holdX - bot.b.cx) > 6) bot.steer(Math.sign(holdX - bot.b.cx));
            }
            yield;
          }
          yield;
        }
        // Walk cleanly over our 14px laser slit and block the Blue Laser until `open` latches!
        while (!open()) {
          const d = mySlit - bot.b.cx;
          if (Math.abs(d) > 3) bot.steer(Math.sign(d));
          yield;
        }
        // Wait for solid rescue bridge to cover the spikes, then drop off the catwalk and cross cleanly!
        yield* bot.until(() => bridge.slab.x <= pitX + 10);
        while (bot.b.bottom < floor - 4) { bot.left = true; yield; }
        yield* bot.until(() => bot.p.grounded);
        yield* bot.idle(0.15 + rank * 0.12);
        const goalX = endX - rank * 24;
        while (bot.b.cx < goalX - 10) {
          if (bot.b.bottom <= catY + 8 && bot.p.grounded) {
            while (bot.b.bottom < floor - 4) { bot.left = true; yield; }
            yield* bot.until(() => bot.p.grounded);
            continue;
          }
          yield* bot.go(goalX, { through: true, max: 3 });
          yield;
        }
      } else {
        // Extra Moon (6-7p): waits safely on entry bank until solid rescue bridge slides out!
        yield* bot.go(startX - 24 - rank * 24, { tol: 10, max: 3 });
        yield* bot.until(() => open() && bridge.slab.x <= pitX + 10);
        yield* bot.idle(0.2 + rank * 0.12);
        const goalX = endX - rank * 24;
        while (bot.b.cx < goalX - 10) {
          if (bot.b.bottom <= catY + 8 && bot.p.grounded) {
            while (bot.b.bottom < floor - 4) { bot.left = true; yield; }
            yield* bot.until(() => bot.p.grounded);
            continue;
          }
          yield* bot.go(goalX, { through: true, max: 3 });
          yield;
        }
      }
      return;
    }

    // Suns: Lead Sun powers `pow` until all required Moons are blocking the Blue Laser(s), then eats Chili and rockets through!
    if (rank === 0) {
      while (!open()) {
        // Phase A: hold 1.4t Sun shelf until all Blue Lasers are blocked by Moons on the 4.2t Catwalk.
        const lasersBlocked = () => lasers.every((l) => l.short(floor - 30));
        if (!lasersBlocked()) {
          if (bot.b.bottom > shelfY + 6) {
            yield* bot.go(startX - 8, { tol: 8, max: 2 });
            yield* bot.hopTo(powX);
          } else {
            const d = powX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
          continue;
        }
        // Phase B: step cleanly off the right edge of the shelf onto the entry floor (clear of Evil Levi!), eat Chili, and charge!
        if (bot.b.bottom < floor - 6) {
          while (bot.b.bottom < floor - 4) {
            if (bot.b.cx < powX + 46) bot.right = true;
            else if (bot.b.vx > 30) bot.left = true;
            yield;
          }
          yield* bot.until(() => bot.p.grounded);
        }
        yield* eatAt(bot, chiliX);
        while (!open() && bot.p.snack?.kind === 'chili') {
          bot.right = true;
          yield;
        }
        yield;
      }
      // Pace safely on flat far floor until Chili wears off so we never sprint into the next room!
      while (bot.p.snack) {
        if (bot.b.cx > endX) bot.left = true;
        else if (bot.b.cx < openX + 16) bot.right = true;
        else bot.steer(bot.p.facing);
        yield;
      }
      yield* bot.go(endX, { tol: 12, max: 3 });
    } else {
      yield* bot.go(startX - 24 - rank * 28, { tol: 10, max: 4 });
      yield* bot.until(() => open() && bridge.slab.x <= pitX + 10);
      yield* bot.idle(0.2 + rank * 0.12);
      yield* bot.go(endX - 16 - rank * 24, { through: true });
    }
  },
});

/**
 * 4. Head Swap ({ teams, ride, stack }):
 * Continuous 3.8t (152px) solid ceiling over a static MoonZone (g: 0.38):
 * Near bank -> 1.9t gap -> 3.8t Sun Island -> 1.9t gap -> 3.8t solid Swap Rock -> 1.9t gap -> 3.8t Moon Island
 * -> 1.9t gap -> Far bank. Low ceiling + 7.6t leg span block solo jumps and throws; loaded low-gravity jumps
 * glide smoothly across every 1.9t gap! Sun carries Moon leg 1, swap heads on Swap Rock, Moon carries Sun leg 2
 * (and at odd n, a Moon shuttles back across Moon Island to fetch the spare Sun!).
 */
export const headSwap = (): Room => ({
  lay(b, r) {
    b.uses('stack');
    const pairs = teamSize(b.n, 1);
    b.flat(2.0).flatPx(pairs * 58 + 56).mark(r('edge'));
    const edge = b.x, floor = b.y;
    b.sign('HEAD SWAP!\nSun carries Moon ->', -3.0, 3.0);

    // Continuous 3.8t (152px) solid ceiling across the crossing & staging banks!
    b.block(-2.2, 30, 23.4, 30 - 3.8);

    // Static MoonZone (g: 0.38) covers Near bank launch through Far bank landing.
    b.add(MoonZone, {
      x: edge - 1.5 * TILE, y: floor - 3.8 * TILE, w: 22.0 * TILE, h: 4.4 * TILE,
      gravity: 0.38,
    });

    // Gap 1 (1.9t) -> 3.8t Sun Island -> Gap 2 (1.9t)
    b.gap(1.9);
    b.sign('Suns Only!', 0.6, 2.8);
    b.add(TeamBlock, { x: b.x, y: floor, w: 3.8 * TILE, h: 26, team: 0 }).mark(r('sunIsl')).gap(3.8);
    b.gap(1.9);

    // 3.8t Solid Swap Rock
    b.mark(r('rock')).sign('SWITCH HATS!\nMoon carries Sun ->', 0.1, 2.8).flat(3.8);

    // Gap 3 (1.9t) -> 3.8t Moon Island -> Gap 4 (1.9t)
    b.gap(1.9);
    b.sign('Moons Only!', 0.6, 2.8);
    b.add(TeamBlock, { x: b.x, y: floor, w: 3.8 * TILE, h: 26, team: 1 }).mark(r('moonIsl')).gap(3.8);
    b.gap(1.9);

    // Far bank + celebratory high cosmic star bumper
    b.mark(r('far')).sign('Best piggyback ever!', 0.8, 2.8);
    b.add(Bumper, { x: b.x + 3.2 * TILE, y: floor - 3.6 * TILE, r: 18, power: 660, color: '#ffd43b' });
    b.flat(3.6).flatPx(b.n * 38).mark(r('end'), -32);
  },
  *solve(bot, r) {
    const edge = bot.at(r('edge')), sunIsl = bot.at(r('sunIsl')), rock = bot.at(r('rock'));
    const moonIsl = bot.at(r('moonIsl')), far = bot.at(r('far')), end = bot.at(r('end'));
    const floor = bot.floorAt(r('edge'));
    const { n, slot, w } = bot;
    const odd = n % 2 === 1;
    const M = teamSize(n, 1);

    // Pair from front (pairIdx = 0) to back (pairIdx = M - 1); at odd n, slot 0 is the Spare Sun!
    const pairs: { sun: number; moon: number }[] = [];
    for (let k = 0; k < M; k++) {
      const moonSlot = odd ? (M - k) * 2 - 1 : (M - 1 - k) * 2 + 1;
      const sunSlot = odd ? moonSlot + 1 : moonSlot - 1;
      pairs.push({ sun: sunSlot, moon: moonSlot });
    }
    const isSpare = odd && slot === 0;
    const pairIdx = pairs.findIndex((p) => p.sun === slot || p.moon === slot);
    const pair = pairIdx >= 0 ? pairs[pairIdx] : null;
    const sunP = (k: number) => w.players[pairs[k].sun];
    const moonP = (k: number) => w.players[pairs[k].moon];
    const onIsland = (p: typeof bot.p, x0: number, x1: number) =>
      p.grounded && Math.abs(p.body.bottom - floor) <= 2 && p.body.cx >= x0 + 6 && p.body.cx <= x1 - 6;
    const riding = (rider: typeof bot.p, carrier: typeof bot.p) =>
      rider.grounded && Math.abs(rider.body.bottom - carrier.body.y) <= 2 && Math.abs(rider.body.cx - carrier.body.cx) < 16;

    /** Carrier (with or without a rider on head) hops a 1.9t gap cleanly in MoonZone to land near `landX`. */
    const hopGap = function* (takeoffX: number, landX: number, dir: 1 | -1): Script {
      while (dir > 0 ? bot.b.cx < landX - 42 : bot.b.cx > landX + 42) {
        // Walk smoothly to takeoff point
        while (dir > 0 ? bot.b.cx < takeoffX - 4 : bot.b.cx > takeoffX + 4) {
          bot.steer(dir);
          yield;
        }
        // Jump across the 1.9t gap and steer cleanly onto landX!
        bot.jump = true; bot.steer(dir); yield;
        while (!bot.p.grounded || bot.b.vy < 0) {
          bot.jump = bot.b.vy < 0;
          const d = landX - bot.b.cx;
          if (Math.abs(d) > 6 && !(Math.abs(d) < 36 && Math.sign(bot.b.vx) === Math.sign(d) && Math.abs(bot.b.vx) > 130)) {
            bot.steer(Math.sign(d));
          }
          yield;
        }
        yield* bot.walk(landX);
      }
    };

    /** Dismount gently off `carrier`'s head onto `side` (+1 = right, -1 = left) without overshooting in MoonZone! */
    const dismount = function* (carrier: typeof bot.p, side: 1 | -1): Script {
      bot.perched = false;
      while (bot.b.bottom < floor - 2 || !bot.p.grounded) {
        const dist = (bot.b.cx - carrier.body.cx) * side;
        if (dist < 30 || (bot.p.grounded && bot.b.bottom < floor - 2)) bot.steer(side);
        else if (Math.abs(bot.b.vx) > 40) bot.steer(-side);
        yield;
      }
    };

    // Order pairs neatly on Near Bank: Pair 0 front, ..., Spare Sun back (sun behind moon or vice-versa).
    const order: number[] = [];
    for (const p of pairs) order.push(p.moon, p.sun);
    if (odd) order.push(0);
    yield* bot.lineUp(edge - 34, order, 46);
    yield* bot.settle(); yield* bot.sync();

    // Everyone crosses in clean pipelined order so PACK (795px) is NEVER strained!
    const allLeftNear = () => w.players.every((p) => p.body.cx > sunIsl + 8);
    const pairOnFar = (k: number) => sunP(k).body.cx > far + 16 && moonP(k).body.cx > far + 16 && sunP(k).grounded && moonP(k).grounded;
    const pairPastRock = (k: number) => sunP(k).body.cx > moonIsl + 8 && moonP(k).body.cx > moonIsl + 8;
    const pairPastSun = (k: number) => sunP(k).body.cx > rock + 8 && moonP(k).body.cx > rock + 8;

    if (isSpare) {
      // Spare Sun (slot 0, odd n): wait for last pair to step onto Sun Island, then follow onto Sun Island -> Swap Rock!
      const shuttleMoon = moonP(M - 1);
      yield* bot.until(() => pairPastSun(M - 1) || sunP(M - 1).body.cx > sunIsl + 90);
      yield* hopGap(edge - 12, sunIsl + 46, 1);
      yield* bot.until(() => pairPastRock(M - 1));
      yield* hopGap(sunIsl + 3.8 * TILE - 12, rock + 46, 1);
      // Wait on Swap Rock for shuttling Moon (pair M-1's Moon) to return!
      yield* bot.until(() => onIsland(shuttleMoon, rock, rock + 3.8 * TILE) && Math.abs(shuttleMoon.body.cx - (rock + 104)) < 16);
      yield* bot.mount(shuttleMoon.slot, -1);
      bot.perched = true;
      yield* bot.until(() => bot.b.cx > far + 36 && Math.abs(shuttleMoon.body.vx) < 10);
      yield* dismount(shuttleMoon, 1);
      yield* bot.go(end - 24, { tol: 12, max: 3 });
      yield* bot.sync();
      return;
    }

    const amSun = bot.p.team === 0;
    const mate = w.players[amSun ? pair!.moon : pair!.sun];
    const farSpot = (s: number) => far + 108 + (n - 1 - order.indexOf(s)) * 34;

    // Wait for earlier pair to clear Sun Island before mounting & starting Leg 1.
    if (pairIdx > 0) yield* bot.until(() => pairPastSun(pairIdx - 1));

    // --- Leg 1: Sun carries Moon across Sun Island to Swap Rock! ---
    if (amSun) {
      yield* bot.walk(edge - 56);
      yield* bot.until(() => riding(mate, bot.p));
      yield* bot.idle(0.12);
      // Hop Gap 1 onto Sun Island!
      yield* hopGap(edge - 12, sunIsl + 100, 1);
      // Wait for previous pair to vacate Swap Rock!
      if (pairIdx > 0) yield* bot.until(() => pairPastRock(pairIdx - 1));
      // Hop Gap 2 onto Swap Rock!
      yield* hopGap(sunIsl + 3.8 * TILE - 12, rock + 46, 1);
      // Wait for Moon to dismount right onto Swap Rock!
      yield* bot.until(() => onIsland(mate, rock, rock + 3.8 * TILE) && mate.body.cx > bot.b.cx + 24);
      // Now mount Moon's head for Leg 2!
      yield* bot.mount(mate.slot, -1);
      bot.perched = true;
      // Ride Moon across Moon Island to Far Bank!
      yield* bot.until(() => bot.b.cx > far + 34 && Math.abs(mate.body.vx) < 10);
      yield* dismount(mate, 1);
      yield* bot.go(farSpot(slot), { tol: 10, max: 3 });
      yield* bot.sync();
    } else {
      // Moon: mount Sun on Near Bank, ride to Swap Rock!
      yield* bot.until(() => Math.abs(mate.body.cx - (edge - 56)) < 10 && Math.abs(mate.body.vx) < 10 && mate.grounded);
      yield* bot.mount(mate.slot, 1);
      bot.perched = true;
      yield* bot.until(() => onIsland(mate, rock, rock + 3.8 * TILE) && Math.abs(mate.body.vx) < 10);
      // Dismount onto right half of Swap Rock so Sun can mount our head!
      yield* dismount(mate, 1);
      yield* bot.walk(rock + 106);
      yield* bot.until(() => riding(mate, bot.p));
      yield* bot.idle(0.12);
      // Hop Gap 3 onto Moon Island!
      if (pairIdx > 0) yield* bot.until(() => pairOnFar(pairIdx - 1));
      yield* hopGap(rock + 3.8 * TILE - 12, moonIsl + 86, 1);
      // Wait until everyone has left Near Bank before hopping onto Far Bank (keeps spread << PACK)!
      yield* bot.until(allLeftNear);
      // Hop Gap 4 onto Far Bank!
      yield* hopGap(moonIsl + 3.8 * TILE - 12, far + 48, 1);
      yield* bot.until(() => onIsland(mate, far, end + 80) && mate.body.cx > bot.b.cx + 22);

      // At odd n, the rear-most Moon (pair M-1) shuttles BACK across Moon Island to fetch Spare Sun 0!
      if (odd && pairIdx === M - 1) {
        const spare = w.players[0];
        yield* bot.until(() => onIsland(spare, rock, rock + 3.8 * TILE));
        yield* hopGap(far + 14, moonIsl + 72, -1);
        yield* hopGap(moonIsl + 12, rock + 104, -1);
        yield* bot.until(() => riding(spare, bot.p));
        yield* bot.idle(0.12);
        yield* hopGap(rock + 3.8 * TILE - 12, moonIsl + 86, 1);
        yield* hopGap(moonIsl + 3.8 * TILE - 12, far + 48, 1);
        yield* bot.until(() => spare.body.cx > bot.b.cx + 20 && spare.grounded);
      }

      yield* bot.go(farSpot(slot), { tol: 10, max: 3 });
      yield* bot.sync();
    }
  },
});

/**
 * 5. Total Eclipse ({ teams, hold, ride }):
 * Act 5 Opener Finale combining Lunar Launch + Cross-Team Laser Awnings!
 * Phase 1: Moon Booth SinkPads power a MoonZone across a 6.6t spike chasm up onto a 4.4t High Vault patrolled by
 * RC-Car Evil Levi, with a TeamBlock(0) `powB` shelf at -6.6t (2.2t above Vault) so Suns relay MoonZone back to Moons.
 * Phase 2 (Earth gravity, solid ceiling -10.0t):
 *   1) Moon climbs the 2.0t TeamBlock(1) Moon Awning to block Blue Laser 1 through its 14px slit -> Sun passes!
 *   2) A TeamBlock(0) wall (`off: done`) blocks Sun from `done`, so Sun climbs the 2.0t TeamBlock(0) Sun Awning
 *      to block Orange Laser 2 through its 14px slit -> Moon passes straight under Orange Laser 2 and through
 *      the TeamBlock(0) wall to latch `done`, shutting off both lasers and opening the Exit Gate!
 */
export const totalEclipse = (): Room => ({
  lay(b, r) {
    const two = b.n >= 4;
    const moonWhen = two ? `${r('powA1')} | ${r('powA2')} | ${r('powB')}` : `${r('powA')} | ${r('powB')}`;

    b.flat(1.2);
    const x0 = b.x, floor = b.y;
    b.mark(r('start')).sign('TOTAL ECLIPSE\nAll together now!', -0.4, 4.8);

    // --- Phase 1: Moon Booth + 6.6t Spike Chasm -> 4.4t High Vault ---
    b.block(0, 30, 6.0, 30 - 3.4);
    b.flat(0.6);
    const boothX = x0 + 0.6 * TILE;
    layMoonBooth(b, r, boothX, floor, two, r('done'));
    b.mark(r('booth'), 0).gap(5.4);

    // Solid launch ledge (6.0t..7.6t) + 6.6t spike chasm (7.6t..14.2t)
    b.flat(1.6).mark(r('edge'));
    b.spikes(6.6);

    // MoonZone ends cleanly on the High Vault landing zone so Phase 2 is pure Earth gravity!
    b.add(MoonZone, {
      x: x0 + 0.4 * TILE, y: floor - 9.4 * TILE, w: 15.3 * TILE, h: 12.4 * TILE,
      gravity: 0.38, when: moonWhen,
    });

    // Rise 4.4t onto the High Vault!
    b.rise(4.4).mark(r('vault'));
    const vaultX = b.x, vaultY = b.y;
    // Orbiting Sun & Moon star bumpers high over the eclipse chasm + a lunar catch bumper below the High Vault lip!
    b.add(Bumper, { x: x0 + 9.4 * TILE, y: floor - 7.8 * TILE, r: 20, power: 700, when: moonWhen, color: '#ffd43b' });
    b.add(Bumper, { x: x0 + 12.2 * TILE, y: floor - 8.4 * TILE, r: 20, power: 700, when: moonWhen, color: '#4dabf7' });
    b.add(Bumper, { x: vaultX - 0.65 * TILE, y: vaultY + 1.6 * TILE, r: 18, power: 680, when: moonWhen, color: '#4dabf7' });
    b.sign('Watch the RC Dog!', 2.4, 3.8);

    // Safe 2.0t landing apron, then RC-Car Evil Levi patrolling [2.0t..6.0t] + TeamBlock(0) powB shelf at -6.6t (+2.2t).
    b.add(EvilLevi, { x: vaultX + 2.0 * TILE, to: vaultX + 6.0 * TILE, y: vaultY, rc: true, speed: 116 });
    b.add(TeamBlock, { x: vaultX + 1.2 * TILE, y: vaultY - 2.2 * TILE, w: 2.6 * TILE, h: 20, team: 0 });
    b.add(Button, { x: vaultX + 1.8 * TILE, y: vaultY - 2.2 * TILE, w: 56, emits: r('powB'), need: 1, linger: 0.9, until: r('done') });
    b.mark(r('powB'), 1.8 * TILE + 28);

    b.flat(6.6).mark(r('p2'));
    const p2X = b.x;

    // --- Phase 2: Earth-gravity Eclipse Gauntlet under continuous -10.0t ceiling (+5.6t above vaultY) ---
    b.block(-0.4, 30, 12.4, 30 - 5.6);
    b.sign('1. Moon blocks Blue', 0.3, 4.4);
    b.sign('2. Sun blocks Gold', 4.5, 4.4);
    b.sign('ECLIPSE COMPLETE!', 8.0, 3.6);

    // Awning 1: 2.0t TeamBlock(1) Moon Awning with 14px slit under Blue Moon Laser(team: 1, off: done)
    const lx1 = p2X + 2.2 * TILE;
    b.add(TeamBlock, { x: p2X + 0.6 * TILE, y: vaultY - 2.0 * TILE, w: lx1 - 7 - (p2X + 0.6 * TILE), h: 20, team: 1 });
    b.add(TeamBlock, { x: lx1 + 7, y: vaultY - 2.0 * TILE, w: p2X + 3.8 * TILE - (lx1 + 7), h: 20, team: 1 });
    b.add(Laser, { x: lx1, y: vaultY - 5.2 * TILE, aim: 'down', team: 1, off: r('done') });
    b.mark(r('lx1'), lx1 - p2X);

    // Awning 2: 2.0t TeamBlock(0) Sun Awning with 14px slit under Orange Sun Laser(team: 0, off: done)
    const lx2 = p2X + 6.4 * TILE;
    b.add(TeamBlock, { x: p2X + 4.8 * TILE, y: vaultY - 2.0 * TILE, w: lx2 - 7 - (p2X + 4.8 * TILE), h: 20, team: 0 });
    b.add(TeamBlock, { x: lx2 + 7, y: vaultY - 2.0 * TILE, w: p2X + 8.0 * TILE - (lx2 + 7), h: 20, team: 0 });
    b.add(Laser, { x: lx2, y: vaultY - 5.2 * TILE, aim: 'down', team: 0, off: r('done') });
    b.mark(r('lx2'), lx2 - p2X);

    // TeamBlock(0) wall (`off: done`) prevents Suns from solo-walking past Orange Laser 2 to hit `done`!
    b.add(TeamBlock, { x: p2X + 8.4 * TILE, y: vaultY - 5.6 * TILE, w: 0.7 * TILE, h: 5.6 * TILE, team: 0, off: r('done') });
    b.mark(r('sunWall'), 8.4 * TILE);

    b.flat(9.5);
    button(b, r('done'), 1, { latch: true, w: 56 });
    b.flat(1.0);
    gate(b, r('done'), r('gate'), { stay: true });
    b.add(Bumper, { x: b.x + 1.2 * TILE, y: vaultY - 3.2 * TILE, r: 18, power: 660, color: '#ffd43b' });
    b.flat(2.4).mark(r('end'), -32);
  },
  *solve(bot, r) {
    const two = bot.n >= 4;
    const startX = bot.at(r('start')), boothX = bot.at(r('booth')), boothRight = boothX + 5.4 * TILE;
    const edgeX = bot.at(r('edge')), vaultX = bot.at(r('vault')), powBX = bot.at(r('powB'));
    const p2X = bot.at(r('p2')), lx1 = bot.at(r('lx1')), lx2 = bot.at(r('lx2'));
    const doneX = bot.at(r('done')), gateX = bot.at(r('gate')), endX = bot.at(r('end'));
    const floor = bot.floorAt(r('start')), vaultY = bot.floorAt(r('vault')), shelfY = vaultY - 2.2 * TILE;
    const awnY = vaultY - 2.0 * TILE;
    const moonExpr = two ? `${r('powA1')} | ${r('powA2')} | ${r('powB')}` : `${r('powA')} | ${r('powB')}`;
    const moonOn = () => bot.on(moonExpr);
    const done = () => bot.on(r('done'));
    const rank = teamRank(bot);
    const moons = bot.mates.filter((p) => p.team === 1).reverse();
    const suns = bot.mates.filter((p) => p.team === 0).reverse();
    const everyoneUp = () => bot.mates.every((p) => p.body.cx >= vaultX + 8 && p.body.bottom <= vaultY + 4);
    const laser1 = bot.w.entities.find((e): e is Laser => e instanceof Laser && Math.abs(e.props.x - lx1) < 2)!;
    const laser2 = bot.w.entities.find((e): e is Laser => e instanceof Laser && Math.abs(e.props.x - lx2) < 2)!;
    const exitGate = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 8)!;

    // Front: Lead Sun, Middle: Moons, Back: Extra Suns — zero path crossing!
    yield* bot.lineUp(startX - 24, [suns[0].slot, ...moons.map((p) => p.slot), ...suns.slice(1).map((p) => p.slot)]);
    yield* bot.settle(); yield* bot.sync();

    // ======================== PHASE 1: LUNAR LAUNCH TO HIGH VAULT ========================
    if (bot.p.team === 1) {
      while (bot.b.bottom < floor + 2.5 * TILE) { bot.right = true; yield; }
      yield* bot.until(() => bot.p.grounded);
      const boothY = floor + 2.8 * TILE;

      if (!two) {
        const pad = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('powA'))!;
        let resting = false;
        while (!bot.on(r('powB')) && !done()) {
          if (pad.sunk > 0.62) resting = true;
          if (resting && pad.sunk < 0.14) resting = false;
          const dest = resting ? boothRight - 22 : pad.pad.cx;
          const d = dest - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (resting && bot.b.bottom > boothY + 4) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
      } else {
        const p1 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('powA1'))!;
        const p2 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('powA2'))!;
        const midX = boothX + 108, leftX = boothX + 18, rightX = boothRight - 18;
        if (rank === 0) {
          let resting = false;
          while (!bot.on(r('powB')) && !done()) {
            if (p2.sunk > 0.56) resting = true;
            if (resting && p2.sunk < 0.12) resting = false;
            const dest = resting ? rightX : p2.pad.cx;
            const d = dest - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            if (resting && bot.b.bottom > boothY + 4) bot.jump = bot.p.grounded || bot.b.vy < 0;
            yield;
          }
        } else if (rank === 1) {
          while (!bot.on(r('powB')) && !done()) {
            const needCover = p2.sunk > 0.42 || !bot.on(r('powA2'));
            const dest = needCover && p1.sunk < 0.65 ? p1.pad.cx : midX;
            const d = dest - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            if (dest === midX && bot.b.bottom > boothY + 4) bot.jump = bot.p.grounded || bot.b.vy < 0;
            yield;
          }
        } else {
          while (!bot.on(r('powB')) && !done()) {
            const d = leftX - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            if (bot.b.bottom > boothY + 4) bot.jump = bot.p.grounded || bot.b.vy < 0;
            yield;
          }
        }
      }

      // Step off any SinkPad onto our safe curb while waiting for Suns & earlier Moons to launch!
      const safeCurb = !two ? boothRight - 22 : rank === 0 ? boothRight - 18 : rank === 1 ? boothX + 108 : boothX + 18;
      const myTurn = () => (suns.every((s) => s.body.cx > edgeX + 60) && (rank === 0 || moons[rank - 1].body.cx > edgeX + 60)) || done();
      while (!myTurn()) {
        const d = safeCurb - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (bot.b.bottom > boothY + 4) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }
      yield* exitMoonBooth(bot, boothRight, edgeX - 28, floor, moonOn, done);
      yield* moonLeap(bot, edgeX, vaultX, vaultY, floor, boothRight, moonOn, done);
    } else {
      const safePower = () => {
        if (bot.on(r('powB'))) return true;
        if (!two) {
          const pad = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('powA'))!;
          return bot.on(r('powA')) && pad.sunk < 0.52;
        }
        return moonOn();
      };
      if (rank === 0) {
        // Lead Sun leaps onto the High Vault landing apron, then jumps cleanly onto the 2.2t TeamBlock(0) powB shelf!
        yield* bot.go(edgeX - 54, { tol: 10, max: 5 });
        yield* moonLeap(bot, edgeX, vaultX, vaultY, floor, boothRight, safePower, done);
        while (!everyoneUp() && !done()) {
          if (bot.b.bottom > shelfY + 6) {
            // Stand clear left of the TeamBlock(0) shelf (vaultX + 1.2t), jump UP above shelfY, then steer onto powBX!
            const jumpFrom = vaultX + 20;
            if (Math.abs(bot.b.cx - jumpFrom) > 10 && bot.p.grounded) yield* bot.go(jumpFrom, { tol: 6, max: 3 });
            bot.jump = true; yield;
            while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
              bot.jump = bot.b.vy < 0;
              if (bot.b.bottom <= shelfY) {
                if (Math.abs(powBX - bot.b.cx) > 6) bot.steer(Math.sign(powBX - bot.b.cx));
              } else if (Math.abs(jumpFrom - bot.b.cx) > 6) {
                bot.steer(Math.sign(jumpFrom - bot.b.cx));
              }
              yield;
            }
          } else {
            const d = powBX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
        // Drop down past the shelf onto the High Vault floor.
        while (bot.b.bottom < vaultY - 4) { bot.right = true; yield; }
        yield* bot.until(() => bot.p.grounded);
      } else {
        // Extra Suns wait well left of the launch ledge until Lead Sun lights up powB, then leap cleanly in turn!
        yield* bot.go(startX - 18 - (rank - 1) * 32, { tol: 10, max: 5 });
        yield* bot.until(() => bot.on(r('powB')) || done());
        if (rank > 1) yield* bot.until(() => suns[rank - 1].body.cx > edgeX + 60 || done());
        yield* bot.go(edgeX - 54, { tol: 10, max: 5 });
        yield* moonLeap(bot, edgeX, vaultX, vaultY, floor, boothRight, moonOn, done);
      }
    }

    // ======================== PHASE 2: ECLIPSE AWNING GAUNTLET ========================
    const hopOntoAwning = function* (jumpFrom: number, targetX: number): Script {
      if (Math.abs(bot.b.cx - jumpFrom) > 10 && bot.p.grounded) yield* bot.go(jumpFrom, { tol: 6, max: 3 });
      bot.jump = true; yield;
      while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
        bot.jump = bot.b.vy < 0;
        if (bot.b.bottom <= awnY) {
          if (Math.abs(targetX - bot.b.cx) > 6) bot.steer(Math.sign(targetX - bot.b.cx));
        } else if (Math.abs(jumpFrom - bot.b.cx) > 6) {
          bot.steer(Math.sign(jumpFrom - bot.b.cx));
        }
        yield;
      }
    };

    if (bot.p.team === 1 && rank === 0) {
      // Lead Moon: cross High Vault past RC Levi, jump cleanly onto 2.0t Moon Awning 1, block Blue Laser 1!
      yield* bot.go(p2X - 4, { tol: 8, max: 7 });
      while (!laser2.short(vaultY - 30) && !done()) {
        if (bot.b.bottom > awnY + 6) {
          yield* hopOntoAwning(p2X - 4, lx1);
        } else {
          const d = lx1 - bot.b.cx;
          if (Math.abs(d) > 3) bot.steer(Math.sign(d));
        }
        yield;
      }
      // Lead Sun is now blocking Orange Laser 2! Hop down off Moon Awning 1 and rush straight to `done`!
      while (bot.b.bottom < vaultY - 4 && !done()) { bot.right = true; yield; }
      yield* bot.until(() => bot.p.grounded || done());
      while (!done()) {
        if (bot.b.cx < lx2 - 18 && !laser2.short(vaultY - 30)) { yield; continue; }
        yield* bot.walk(doneX);
        yield;
      }
      yield* bot.until(() => exitGate.state.gone && exitGate.slab.bottom < vaultY - 44);
      yield* bot.go(endX, { through: true });
      return;
    }

    if (bot.p.team === 0 && rank === 0) {
      // Lead Sun: wait clear left of Moon Awning 1 until Lead Moon blocks Blue Laser 1, then hop onto 2.0t Sun Awning 2!
      yield* bot.go(p2X - 44, { tol: 8, max: 7 });
      yield* bot.until(() => laser1.short(vaultY - 30) || done());
      yield* bot.walk(p2X + 4.1 * TILE);
      while (!done()) {
        if (bot.b.bottom > awnY + 6) {
          yield* hopOntoAwning(p2X + 4.1 * TILE, lx2);
        } else {
          const d = lx2 - bot.b.cx;
          if (Math.abs(d) > 3) bot.steer(Math.sign(d));
        }
        yield;
      }
      while (bot.b.bottom < vaultY - 4) { bot.right = true; yield; }
      yield* bot.until(() => bot.p.grounded);
      yield* bot.until(() => exitGate.state.gone && exitGate.slab.bottom < vaultY - 44);
      yield* bot.go(endX, { through: true });
      return;
    }

    // All other Suns & Moons: cross High Vault and stage clear left of Lead Sun until `done` opens!
    yield* bot.go(p2X - 80 - bot.slot * 20, { tol: 16, max: 8 });
    yield* bot.until(() => done() && exitGate.state.gone && exitGate.slab.bottom < vaultY - 44);
    yield* bot.idle(0.15 + bot.role * 0.1);
    yield* bot.go(endX, { through: true });
  },
});
