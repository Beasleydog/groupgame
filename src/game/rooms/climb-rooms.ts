import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import type { Team } from '../core/player.ts';
import { Box } from '../entities/box.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { Drum } from '../entities/drum.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { FakeExit } from '../entities/fake-exit.ts';
import { Laser } from '../entities/laser.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { Sign } from '../entities/sign.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { TeamBlock } from '../entities/team-block.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

const SINK_DEPTH = 80;
const teamSize = (n: number, t: Team) => (t === 0 ? Math.ceil(n / 2) : Math.floor(n / 2));
const teamIdx = (bot: Bot) => Math.floor(bot.slot / 2);
const teamSpot = (cx: number, idx: number, count: number, gap = 30) => cx + (idx - (count - 1) / 2) * gap;

function placeSinkPad(
  b: Parameters<Room['lay']>[0],
  x: number,
  y: number,
  wPx: number,
  emits: string,
  o: { need?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  b.add(SinkPad, { x, y, w: wPx, emits, depth: SINK_DEPTH, ...o });
  b.add(Spikes, { x: x + 2, y: y + SINK_DEPTH, w: wPx - 4, off: o.until });
  b.block((x - b.x) / TILE, (b.y - (y + SINK_DEPTH)) / TILE, wPx / TILE, 22);
}

/** Float up an updraft shaft at `shaftCx` until feet clear `targetY`, then steer cleanly onto `landX`. */
function* rideShaft(bot: Bot, shaftCx: number, targetY: number, landX: number, stop: () => boolean): Script {
  while (bot.b.bottom > targetY - 6 && !stop()) {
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
 * Eclipse Chimney (+12.1t): Two-stage switchback air chimney!
 * Stage 1 (+5.8t): Suns hop onto Sun Perch (+2.0t), press f1 & body-block the Orange Laser shooting through a 24px
 * slit in the split TeamBlock(0) wall so Moons ride Updraft 1 up to Mid-Deck and latch s1.
 * Stage 2 (+6.3t above Mid-Deck): Exact mirror — Moons hold Moon Perch & shield the Blue Laser through the split
 * TeamBlock(1) slit while Suns ride Updraft 2 up to Upper Ridge and latch s2!
 */
export const eclipseChimney = (): Room => ({
  lay(b, r) {
    const sunN = teamSize(b.n, 0), moonN = teamSize(b.n, 1);
    const f1W = Math.max(56, sunN * 32 + 12);
    const s1W = Math.max(56, moonN * 32 + 12);
    const f2W = Math.max(56, moonN * 32 + 12);
    const s2W = Math.max(56, sunN * 32 + 12);

    b.flat(1.0);
    const x0 = b.x, floor = b.y;
    const midY = floor - Math.round(5.8 * TILE);
    const topY = floor - Math.round(12.1 * TILE);

    // --- Stage 1: Sun Perch (+2.0t) -> Orange Laser -> Split TeamBlock(0) -> Shaft 1 -> Mid-Deck (+5.8t) ---
    b.add(Sign, { x: x0 + 1.1 * TILE, y: floor - 3.8 * TILE, text: 'SUNS BLOCK ORANGE!' });
    b.block(0.2, 3.0, 0.5, 1.0); // Laser mount turret (80px headroom underneath)
    b.block(0.7, 2.0, 4.6, 0.45, true); // One-way Sun Perch
    const f1Cx = x0 + Math.round(3.0 * TILE);
    b.add(Button, { x: Math.round(f1Cx - f1W / 2), y: floor - 80, w: f1W, emits: r('f1'), need: sunN, linger: 0.25, until: r('s1') });
    b.mark(r('f1'), f1Cx - x0);
    b.add(Laser, { x: x0 + Math.round(0.7 * TILE) + 6, y: floor - 98, aim: 'right', team: 0, range: Math.round(7.6 * TILE), off: r('s1') });

    // Split TeamBlock(0, off: s1) wall with a 24px laser slit centered at floor - 98 ([floor - 110, floor - 86])
    const wall1X = x0 + Math.round(5.6 * TILE);
    b.add(TeamBlock, { x: wall1X, y: floor - 86, w: 24, h: 86, team: 0, off: r('s1') });
    b.add(TeamBlock, { x: wall1X, y: midY, w: 24, h: floor - 110 - midY, team: 0, off: r('s1') });

    // Shaft 1 (6.2t .. 8.2t) + one-way Mid-Deck cap
    const shaft1X = x0 + Math.round(6.2 * TILE);
    b.add(Updraft, { x: shaft1X, y: floor, w: 2 * TILE, h: Math.round(6.6 * TILE), when: `${r('f1')} | ${r('s1')}` });
    b.mark(r('shaft1'), Math.round(7.2 * TILE));
    b.block(6.2, 5.8, 2.0, 0.45, true);

    // Solid Mid-Deck slab over Sun Perch & wall + left outer wall enclosing Stage 2 Shaft
    b.block(0.8, 5.8, 5.4, 0.45);
    b.block(0.8, 30, 0.6, 30 - 5.8);

    // Rise ground cleanly at 8.2t up to Mid-Deck (+5.8t)
    b.flat(8.2).rise(5.8);
    // Cursor is now at (x0 + 8.2*TILE, midY)
    const s1Cx = x0 + Math.round(10.8 * TILE);
    b.add(Button, { x: Math.round(s1Cx - s1W / 2), y: midY, w: s1W, emits: r('s1'), need: moonN, latch: true });
    b.mark(r('s1'), s1Cx - b.x);

    // --- Stage 2: Moon Perch (+7.8t) -> Blue Laser -> Split TeamBlock(1) -> Shaft 2 -> Upper Ridge (+12.1t) ---
    // Moon Perch sits cleanly RIGHT of Shaft 1 (x = 8.4t .. 13.0t, zero overlap with Updraft 1!)
    b.add(Sign, { x: x0 + 8.6 * TILE, y: midY - 3.8 * TILE, text: 'NOW MOONS BLOCK BLUE!' });
    b.block(0.2, 2.0, 4.6, 0.45, true);
    b.block(4.8, 3.0, 0.5, 1.0); // Blue laser mount turret (80px headroom underneath)
    const f2Cx = x0 + Math.round(10.7 * TILE);
    b.add(Button, { x: Math.round(f2Cx - f2W / 2), y: midY - 80, w: f2W, emits: r('f2'), need: moonN, linger: 0.25, until: r('s2') });
    b.mark(r('f2'), f2Cx - b.x);
    b.add(Laser, { x: x0 + Math.round(13.0 * TILE) - 6, y: midY - 98, aim: 'left', team: 1, range: Math.round(11.6 * TILE), off: r('s2') });

    // Split TeamBlock(1, off: s2) wall at x = 3.7t with a 24px laser slit centered at midY - 98
    const wall2X = x0 + Math.round(3.7 * TILE);
    b.add(TeamBlock, { x: wall2X, y: midY - 86, w: 24, h: 86, team: 1, off: r('s2') });
    b.add(TeamBlock, { x: wall2X, y: topY, w: 24, h: midY - 110 - topY, team: 1, off: r('s2') });

    // Shaft 2 (1.4t .. 3.4t) + one-way Upper Ridge cap
    const shaft2X = x0 + Math.round(1.4 * TILE);
    b.add(Updraft, { x: shaft2X, y: midY, w: 2 * TILE, h: Math.round(7.1 * TILE), when: `${r('f2')} | ${r('s2')}` });
    b.mark(r('shaft2'), Math.round(2.4 * TILE) - Math.round(8.2 * TILE));
    b.block(-6.8, 6.3, 2.0, 0.45, true);

    // Solid Upper Ridge deck (3.4t .. 14.0t) + Button(s2)
    b.block(-4.8, 6.3, 10.6, 0.45);
    const s2Cx = x0 + Math.round(6.2 * TILE);
    b.add(Button, { x: Math.round(s2Cx - s2W / 2), y: topY, w: s2W, emits: r('s2'), need: sunN, latch: true });
    b.mark(r('s2'), s2Cx - b.x);

    // Finish Mid-Deck flat to 14.0t, then rise +6.3t (+12.1t total) to Upper Ridge exit gate!
    b.flat(5.8).rise(6.3);
    b.add(Sign, { x: b.x - 3.8 * TILE, y: topY - 2.4 * TILE, text: 'ALTITUDE: 1,200 FT' });
    gate(b, r('s2'), r('gate'), { stay: true }).flat(2.0);
  },
  *solve(bot, r) {
    const sun = bot.p.team === 0;
    const sunN = teamSize(bot.n, 0), moonN = teamSize(bot.n, 1);
    const idx = teamIdx(bot);
    const f1X = bot.at(r('f1')), s1X = bot.at(r('s1')), shaft1X = bot.at(r('shaft1'));
    const f2X = bot.at(r('f2')), s2X = bot.at(r('s2')), shaft2X = bot.at(r('shaft2'));
    const gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('shaft1'));
    const midY = floor - Math.round(5.8 * TILE);
    const topY = floor - Math.round(12.1 * TILE);
    const x0 = shaft1X - Math.round(7.2 * TILE);

    const s1 = () => bot.on(r('s1'));
    const s2 = () => bot.on(r('s2'));

    yield* bot.lineUp(x0 - 20);

    if (sun) {
      // Stage 1: Hop onto Sun Perch (+2.0t), press f1 & shield Orange Laser until Moons latch s1!
      const spotF1 = teamSpot(f1X, idx, sunN, 28);
      yield* bot.walk(spotF1);
      while (bot.b.bottom > floor - 76 && !s1()) {
        yield* bot.hopTo(spotF1);
      }
      while (!s1()) {
        if (bot.b.bottom > floor - 76) yield* bot.hopTo(spotF1);
        const d = spotF1 - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        yield;
      }

      // Drop off Sun Perch whoever is physically rightmost first -> mathematically impossible to deadlock!
      const suns = bot.w.players.filter((p) => p.team === 0);
      yield* bot.until(() =>
        suns.every((p) => p === bot.p || p.body.bottom < midY - 60 || (p.body.bottom <= midY + 4 && p.body.cx < shaft1X - 44) || p.body.cx < bot.b.cx - 2 || (Math.abs(p.body.cx - bot.b.cx) <= 2 && p.slot < bot.slot)),
      );
      while (bot.b.cx < shaft1X - 18) { bot.right = true; yield; }
      yield* rideShaft(bot, shaft1X, midY, shaft1X - 48, () => false);

      // Stage 2: Walk LEFT along Mid-Deck (no jumping under Blue Laser!) through TeamBlock(1) into Shaft 2!
      const rankFromRight = sunN - 1 - idx;
      const waitX = x0 + Math.round(2.4 * TILE) + rankFromRight * 28;
      yield* bot.walk(waitX);
      yield* bot.until(() => bot.on(r('f2')) || s2());
      // Whoever is physically leftmost on Mid-Deck enters Shaft 2 first!
      yield* bot.until(() =>
        s2() || suns.every((p) => p === bot.p || p.body.bottom <= topY + 8 || p.body.bottom > midY + 12 || p.body.cx > bot.b.cx + 2 || (Math.abs(p.body.cx - bot.b.cx) <= 2 && p.slot < bot.slot)),
      );
      const spotS2 = teamSpot(s2X, idx, sunN, 28);
      yield* rideShaft(bot, shaft2X, topY, spotS2, s2);
      while (!s2()) {
        if (bot.b.bottom > topY + 12) yield* rideShaft(bot, shaft2X, topY, spotS2, s2);
        const d = spotS2 - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.idle(0.2 + rankFromRight * 0.1);
      yield* bot.go(gateX + 56, { through: true });
    } else {
      // Stage 1: Walk smoothly along ground floor (under Orange Laser) to wait beside TeamBlock(0)
      // Whoever is physically rightmost enters Shaft 1 first!
      const moons = bot.w.players.filter((p) => p.team === 1);
      const rankFromRight = moonN - 1 - idx;
      const wait1X = x0 + Math.round(5.0 * TILE) - rankFromRight * 30;
      yield* bot.walk(wait1X);
      yield* bot.until(() => bot.on(r('f1')) || s1());
      yield* bot.until(() =>
        s1() || moons.every((p) => p === bot.p || p.body.bottom <= midY + 4 || p.body.cx < bot.b.cx - 2 || (Math.abs(p.body.cx - bot.b.cx) <= 2 && p.slot < bot.slot)),
      );
      const spotS1 = teamSpot(s1X, idx, moonN, 30);
      while (bot.b.cx < shaft1X - 16 && !s1()) { bot.right = true; yield; }
      yield* rideShaft(bot, shaft1X, midY, spotS1, s1);
      while (!s1()) {
        if (bot.b.bottom > midY + 12) yield* rideShaft(bot, shaft1X, midY, spotS1, s1);
        const d = spotS1 - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }

      // Stage 2: Hop straight up onto Moon Perch (+2.0t above Mid-Deck, clear of Shaft 1!) & shield Blue Laser!
      const spotF2 = teamSpot(f2X, idx, moonN, 30);
      yield* bot.walk(spotF2);
      while (bot.b.bottom > midY - 76 && !s2()) {
        yield* bot.hopTo(spotF2);
      }
      while (!s2()) {
        if (bot.b.bottom > midY - 76) yield* bot.hopTo(spotF2);
        const d = spotF2 - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        yield;
      }

      // Drop off Moon Perch whoever is physically leftmost first into Shaft 2 -> Upper Ridge!
      yield* bot.until(() =>
        moons.every((p) => p === bot.p || p.body.bottom <= topY + 8 || p.body.cx > bot.b.cx + 2 || (Math.abs(p.body.cx - bot.b.cx) <= 2 && p.slot > bot.slot)),
      );
      while (bot.b.cx > shaft2X + 18) { bot.left = true; yield; }
      yield* rideShaft(bot, shaft2X, topY, shaft2X + 64, () => false);
      yield* bot.idle(0.15 + idx * 0.1);
      yield* bot.go(gateX + 56, { through: true });
    }
  },
});

/**
 * Bounce and Sink (+5.5t):
 * Phase 1: Moons drop through a flush TeamBlock(0) bridge into the Left Moon-only Booth and juggle SinkPad M
 * (need: moonCount, linger: 0.85) to open Hatch S above the Zone 1 Trampoline Crate so Suns bounce up onto the
 * +5.5t West Loft and latch sunDone (opening Center Gate).
 * Phase 2: Suns drop down into the Right Sun-only Booth (behind TeamBlock(1)) and juggle SinkPad S while Moons
 * push the Trampoline Crate through Center Gate into Zone 2 and bounce through Hatch M onto the +5.5t East Cliff
 * to latch done — locking Hatch M open so Suns bounce up too!
 */
export const bounceAndSink = (): Room => ({
  lay(b, r) {
    const sunN = teamSize(b.n, 0), moonN = teamSize(b.n, 1);
    const padMW = Math.max(56, moonN * 32 + 12);
    const padSW = Math.max(56, sunN * 32 + 12);
    const sunDoneW = Math.max(56, sunN * 34 + 24);
    const doneW = Math.max(56, moonN * 34 + 24);

    b.flat(0.8);
    const x0 = b.x, floor = b.y;
    const loftY = floor - Math.round(5.5 * TILE);
    const pitY = floor + 48; // 1.2t recessed Moon Booth so Moons easily hop 48px back up to floor

    // --- Left Moon-only Booth under flush TeamBlock(0, off: sunDone) bridge ---
    b.add(Sign, { x: x0 + 1.0 * TILE, y: floor - 2.5 * TILE, text: 'MOON BASEMENT' });
    const boothLeftSafe = 2.4 * TILE;
    const boothRightSafe = 1.4 * TILE;
    const boothW = Math.round(boothLeftSafe + padMW + boothRightSafe);
    // Left safe pit floor + SinkPad M + Right safe pit floor
    b.block(0, -1.2, boothLeftSafe / TILE, 22);
    const padMX = x0 + Math.round(boothLeftSafe);
    placeSinkPad(b, padMX, pitY, padMW, r('m'), { need: moonN, linger: 0.85, sinkSpeed: 28, perRider: 7, riseSpeed: 150, until: r('sunDone') });
    b.mark(r('m'), padMX - x0 + padMW / 2);
    b.block((boothLeftSafe + padMW) / TILE, -1.2, boothRightSafe / TILE, 22);
    // Flush Sun-only ceiling/floor over Moon Booth
    b.add(TeamBlock, { x: x0, y: floor, w: boothW, h: 24, team: 0, off: r('sunDone') });
    b.gap(boothW / TILE);

    // --- Zone 1 (Trampoline Crate + Hatch S + West Loft at +5.5t) ---
    const z1X = b.x;
    b.mark(r('z1'));
    const z1W = 6.2 * TILE;
    // West Loft spans from x0 + 0.4t right up to Hatch S (at z1X + 2.6t, leaving 2.6t landing & push zone on y=floor!)
    const hatchSX = z1X + Math.round(2.6 * TILE);
    const hatchSW = Math.round(3.0 * TILE);
    const westLoftX = x0 + Math.round(0.4 * TILE);
    const westLoftW = hatchSX - westLoftX;
    b.block((westLoftX - z1X) / TILE, 5.5 + 3.0, 0.5, 3.0); // Left backstop on West Loft
    b.block((westLoftX - z1X) / TILE, 5.5, westLoftW / TILE, 0.45);
    b.add(Sign, { x: westLoftX + 1.4 * TILE, y: loftY - 2.4 * TILE, text: 'BOUNCE & SINK!' });
    const sunDoneCx = westLoftX + Math.round(westLoftW / 2) + 10;
    b.add(Button, { x: Math.round(sunDoneCx - sunDoneW / 2), y: loftY, w: sunDoneW, emits: r('sunDone'), need: sunN, latch: true });
    b.mark(r('sunDone'), sunDoneCx - z1X);

    // Hatch S retracts LEFT into West Loft slab
    b.add(Mover, { x: hatchSX, y: loftY, w: hatchSW, h: 18, dx: -hatchSW, when: `${r('m')} | ${r('sunDone')}`, speed: 750, returnSpeed: 500, look: 'gate' });
    b.mark(r('hatchS'), hatchSX - z1X + hatchSW / 2);

    // Zone 1 Trampoline Crate (flush on floor, directly under Hatch S, with clear drop lane on its right)
    const crateX = hatchSX + 4;
    b.add(Box, { x: crateX, y: floor, w: 92, h: 60, need: moonN, bouncy: true });
    b.mark(r('crate'), crateX - z1X);

    b.flatPx(z1W);

    // --- Center Divider Wall + Center Gate (when: sunDone, stay: true) ---
    const centerGateX = b.x;
    b.block(0, 30, 0.8, 30 - 3.0); // Solid wall from 3.0t (120px) all the way up to 30t
    b.add(Mover, { x: centerGateX, y: floor - 120, w: 32, h: 120, dy: -114, when: r('sunDone'), stay: true, look: 'gate', speed: 420 });
    b.mark(r('centerGate'), 16).flat(0.8);

    // --- Zone 2 (flush floor + Hatch M flush against East Cliff!) ---
    const z2X = b.x;
    const z2W = 3.6 * TILE;
    const hatchMW = Math.round(3.0 * TILE);
    const hatchMX = z2X + Math.round(z2W) - hatchMW;
    b.add(Mover, { x: hatchMX, y: loftY, w: hatchMW, h: 18, dx: hatchMW, when: `${r('s')} | ${r('done')}`, speed: 750, returnSpeed: 500, look: 'gate' });
    b.mark(r('hatchM'), hatchMX - z2X + hatchMW / 2);
    b.flatPx(z2W);

    // --- Right Sun-only Booth (under East Cliff at +5.5t) behind TeamBlock(1, off: done) ---
    const eastX = b.x;
    b.mark(r('east'));
    // Vertical TeamBlock(1) wall blocks Moons & acts as crate bumper stop right under Hatch M!
    b.add(TeamBlock, { x: eastX, y: loftY + 18, w: 24, h: floor - (loftY + 18), team: 1, off: r('done') });

    const sunLeftSafe = 2.1 * TILE;
    const sunRightSafe = 2.0 * TILE;
    const eastW = Math.round(sunLeftSafe + padSW + sunRightSafe);

    // Solid East Cliff ceiling/deck directly above Right Sun-only Booth
    b.add(Sign, { x: eastX + 1.2 * TILE, y: floor - 2.4 * TILE, text: 'SUN BASEMENT' });
    b.block(0, 5.5, eastW / TILE, 0.45);
    const doneCx = eastX + Math.round(eastW / 2);
    b.add(Button, { x: Math.round(doneCx - doneW / 2), y: loftY, w: doneW, emits: r('done'), need: moonN, latch: true });
    b.mark(r('done'), doneCx - eastX);

    // Ground inside Right Sun-only Booth: Left Safe + SinkPad S + Right Safe
    b.flatPx(sunLeftSafe);
    const padSX = b.x;
    placeSinkPad(b, padSX, floor, padSW, r('s'), { need: sunN, linger: 0.85, sinkSpeed: 28, perRider: 7, riseSpeed: 150, until: r('done') });
    b.mark(r('s'), padSW / 2);
    b.gap(padSW / TILE);
    b.flatPx(sunRightSafe);

    // Rise terrain to +5.5t East Cliff + sealed Exit Gate
    b.rise(5.5);
    b.add(Sign, { x: b.x - 4.4 * TILE, y: loftY - 2.5 * TILE, text: 'ALTITUDE: 2,400 FT' });
    gate(b, r('done'), r('gate'), { stay: true }).flat(2.0);
  },
  *solve(bot, r) {
    const sun = bot.p.team === 0;
    const sunN = teamSize(bot.n, 0), moonN = teamSize(bot.n, 1);
    const idx = teamIdx(bot);
    const crateStart = bot.at(r('crate'));
    const sunDoneX = bot.at(r('sunDone')), doneX = bot.at(r('done'));
    const hatchSCx = bot.at(r('hatchS')), hatchMCx = bot.at(r('hatchM'));
    const eastX = bot.at(r('east')), gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('crate')), loftY = floor - Math.round(5.5 * TILE), pitY = floor + 48;
    const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
    const sinkM = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('m'))!;
    const sinkS = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('s'))!;
    const hatchS = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + e.props.w / 2 - hatchSCx) < 4)!.slab;
    const hatchM = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + e.props.w / 2 - hatchMCx) < 4)!.slab;

    const sunDone = () => bot.on(r('sunDone'));
    const done = () => bot.on(r('done'));
    const suns = bot.w.players.filter((p) => p.team === 0);
    const moons = bot.w.players.filter((p) => p.team === 1);
    const boothStartX = sinkM.props.x - Math.round(2.4 * TILE);

    const bounceUp = function* (hatchCx: number, targetX: number, fromLeft: boolean, stop: () => boolean): Script {
      const dir = Math.sign(targetX - hatchCx) || 1;
      const launchLane = hatchCx + dir * 32; // hug target-side edge of the 120px open hatch for a crisp 1-bounce land!
      while (bot.b.bottom > loftY + 4 && !stop()) {
        if (bot.p.grounded && bot.b.bottom >= floor - 44) {
          const approach = fromLeft ? crate.x - 20 : crate.right + 20;
          if (Math.abs(bot.b.cx - approach) > 14) yield* bot.go(approach, { tol: 10, max: 1.5 });
          bot.jump = true; yield;
          for (let t = 0; t < 35 && bot.b.vy > -750 && !stop(); t++) {
            bot.jump = bot.b.vy < 0;
            bot.steer(Math.sign(crate.cx - bot.b.cx));
            yield;
          }
          // Rise cleanly along the target-side lane of the open hatch, then peel onto targetX as feet clear loftY!
          while ((!bot.p.grounded || bot.b.vy < 0) && !stop()) {
            const aim = bot.b.bottom > loftY + 24 ? launchLane : targetX;
            const d = aim - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
          continue;
        }
        while ((!bot.p.grounded || bot.b.vy < 0) && !stop()) {
          const aim = bot.b.bottom > loftY + 24 ? launchLane : targetX;
          const d = aim - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        yield;
      }
    };

    yield* bot.lineUp(boothStartX - 24);

    if (sun) {
      // Phase 1: Walk across flush TeamBlock(0) bridge to Zone 1, bounce through Hatch S onto West Loft (idx 0..sunN-1 in order)!
      const waitZ1 = crate.x - 24 - idx * 24;
      yield* bot.go(waitZ1, { tol: 10, max: 4 });
      const spotSun = teamSpot(sunDoneX, idx, sunN, 28);
      const prevSun = idx > 0 ? bot.w.players[(idx - 1) * 2] : null;
      if (prevSun) yield* bot.until(() => prevSun.body.bottom <= loftY + 8 || sunDone());
      yield* bot.until(() => (bot.on(r('m')) && hatchS.right <= hatchSCx - 1.3 * TILE) || sunDone());
      while (!sunDone()) {
        if (bot.b.bottom > loftY + 8) {
          yield* bot.until(() => (bot.on(r('m')) && hatchS.right <= hatchSCx - 1.3 * TILE) || sunDone());
          if (!sunDone()) yield* bounceUp(hatchSCx, spotSun, true, sunDone);
        } else {
          const d = spotSun - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
      }

      // Phase 2: Drop off right side of West Loft cleanly past the crate into Right Sun-only Booth & juggle SinkPad S!
      yield* bot.idle(idx * 0.22);
      while (bot.b.bottom < floor - 4 || bot.b.cx < crate.right + 28) {
        bot.right = true;
        yield;
      }
      // Split rest zones cleanly on left & right sides inside the Sun-only Booth so nobody bumps Zone 2!
      const leftHalf = Math.ceil(sunN / 2);
      const restLeft = idx < leftHalf;
      const safeX = restLeft
        ? sinkS.props.x - 20 - (leftHalf - 1 - idx) * 26
        : sinkS.pad.right + 20 + (idx - leftHalf) * 26;
      const padSlot = sinkS.props.x + 18 + (sunN === 1 ? (sinkS.width - 36) / 2 : (idx / (sunN - 1)) * (sinkS.width - 36));
      yield* bot.go(safeX, { tol: 8, max: 5 });

      // Wait until Moons have pushed the Trampoline Crate into Zone 2, then juggle SinkPad S until done!
      yield* bot.until(() => crate.right >= eastX - 24 || done());
      let resting = false;
      while (!done()) {
        if (sinkS.sunk > 0.65) resting = true;
        if (resting && sinkS.sunk < 0.14) resting = false;
        const dest = resting ? safeX : padSlot;
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (resting && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }

      // Phase 3: done is latched! Hop out of Sun-only Booth into Zone 2, bounce up through Hatch M onto East Cliff!
      if (bot.b.bottom > floor + 2) yield* bot.hopTo(safeX);
      yield* bot.idle(0.15 + idx * 0.18);
      yield* bounceUp(hatchMCx, doneX, false, () => false);
      yield* bot.go(gateX + 56, { through: true });
    } else {
      // Phase 1: Drop through TeamBlock(0) into Moon-only Booth, juggle SinkPad M until sunDone!
      const safeX = sinkM.props.x - 20 - (moonN - 1 - idx) * 26;
      const padSlot = sinkM.props.x + 18 + (moonN === 1 ? (sinkM.width - 36) / 2 : (idx / (moonN - 1)) * (sinkM.width - 36));
      yield* bot.walk(safeX);
      yield* bot.until(() => suns.some((p) => p.body.cx >= crate.x - 90) || sunDone());
      let resting = false;
      while (!sunDone()) {
        if (sinkM.sunk > 0.65) resting = true;
        if (resting && sinkM.sunk < 0.14) resting = false;
        const dest = resting ? safeX : padSlot;
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (resting && bot.b.bottom > pitY + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }

      // Phase 2: Hop out of Moon Booth onto floor (physically rightmost Moon first!), wait for Suns to enter Sun Booth, then push Crate!
      const z1X = bot.at(r('z1'));
      const exitBooth = function* (): Script {
        while (bot.b.bottom > floor + 4 || bot.b.cx < z1X + 16 || !bot.p.grounded) {
          if (bot.b.bottom > floor + 4) {
            yield* bot.walk(z1X - 42);
            bot.jump = true; bot.right = true; yield;
            while (!bot.p.grounded || bot.b.vy < 0) {
              bot.jump = bot.b.vy < 0;
              bot.right = true;
              yield;
            }
          } else {
            bot.right = true;
            yield;
          }
        }
      };
      if (bot.b.bottom > pitY + 2) yield* bot.hopTo(safeX);
      yield* bot.until(() =>
        moons.every((p) => p === bot.p || (p.body.bottom <= floor + 4 && p.body.cx >= z1X + 16) || p.body.cx < bot.b.cx - 2 || (Math.abs(p.body.cx - bot.b.cx) <= 2 && p.slot < bot.slot)),
      );
      yield* exitBooth();
      yield* bot.go(crate.x - 18 - (moonN - 1 - idx) * 28, { tol: 10, max: 4 });
      yield* bot.until(() => suns.every((p) => p.body.bottom >= floor - 16 && p.body.cx >= eastX + 8) || done());
      while (crate.right < eastX - 16 && !done()) {
        if (bot.b.bottom > floor + 4) yield* exitBooth();
        else { bot.steer(bot.b.right < crate.x + 4 ? 1 : -1); yield; }
      }

      // Bounce off Trampoline Crate through Hatch M onto East Cliff (RIGHTMOST slot idx = moonN - 1 first so nobody blocks!)
      const spotDone = teamSpot(doneX, idx, moonN, 30);
      const nextRightMoon = idx < moonN - 1 ? bot.w.players[(idx + 1) * 2 + 1] : null;
      if (nextRightMoon) yield* bot.until(() => nextRightMoon.body.bottom <= loftY + 8 || done());
      yield* bot.until(() => (bot.on(r('s')) && hatchM.x >= hatchMCx + 1.3 * TILE) || done());
      while (!done()) {
        if (bot.b.bottom > loftY + 8) {
          yield* bot.until(() => (bot.on(r('s')) && hatchM.x >= hatchMCx + 1.3 * TILE) || done());
          if (!done()) yield* bounceUp(hatchMCx, spotDone, true, done);
        } else {
          const d = spotDone - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
      }
      // Step clear of landing zone on East Cliff and walk out once Moons are up
      yield* bot.idle(0.2 + idx * 0.1);
      yield* bot.until(() => moons.every((p) => p.body.bottom <= loftY + 8));
      yield* bot.go(gateX + 56, { through: true });
    }
  },
});

/**
 * Moonbrella Skywalk:
 * A 10.5t Sun Skywalk (TeamBlock(0)) under 3 downward Blue Moon Lasers (team: 1, off: clear) over a 5.5t-deep Canyon
 * patrolled by RC-Car EvilLevi (with a permanent Escape Updraft on the left end so fallen Moons always recover).
 * Moon rides on Sun's head (Sun = floor, Moon = umbrella!) to hit the Far Latch (need: 2 * floor(n/2)) and turn off
 * the lasers + open the Exit Gate so any spare odd Sun can cross safely!
 */
export const moonbrellaSkywalk = (): Room => ({
  lay(b, r) {
    const pairs = Math.floor(b.n / 2);
    const latchNeed = 2 * pairs;
    const latchW = Math.max(84, pairs * 46 + 24);
    b.uses('stack');

    // Staging bank wide enough for pairs spaced at 52px + spare odd Sun
    b.flat(1.8).flatPx(b.n * 54 + 40).mark(r('edge'));
    const edge = b.x, floor = b.y;

    // 10.5t Sun Skywalk (solid to Sun, ghost to Moon) wrapped in a Cosmic Lunar Canopy!
    b.add(Sign, { x: edge - 3.6 * TILE, y: floor - 2.6 * TILE, text: 'MOONBRELLA REQUIRED!' });
    b.add(Sign, { x: edge + 3.2 * TILE, y: floor - 4.5 * TILE, text: 'COSMIC SKYWALK' });
    b.add(MoonZone, { x: edge, y: floor - 6.2 * TILE, w: Math.round(10.5 * TILE), h: Math.round(4.4 * TILE), gravity: 0.40 });
    b.add(TeamBlock, { x: edge, y: floor, w: Math.round(10.5 * TILE), h: 26, team: 0 });
    // 3 downward Blue Moon Lasers (harmless & blocked by Moon, deadly to Sun!)
    for (const dx of [2.0, 5.25, 8.5]) {
      b.add(Laser, { x: edge + Math.round(dx * TILE), y: floor - 6 * TILE, aim: 'down', team: 1, off: r('clear') });
    }

    // 5.5t-deep Canyon floor underneath with permanent Escape Updraft (left) + RC-Car EvilLevi (patrol)
    b.block(0, -5.5, 10.5, 22);
    b.add(Updraft, { x: edge, y: floor + Math.round(5.5 * TILE), w: 2 * TILE, h: Math.round(6.6 * TILE) });
    b.add(EvilLevi, { x: edge + Math.round(2.3 * TILE), to: edge + Math.round(10.3 * TILE), y: floor + Math.round(5.5 * TILE), rc: true, speed: 120 });

    b.gap(10.5).mark(r('far')).flat(0.6);
    b.add(Sign, { x: b.x + 0.2 * TILE, y: floor - 2.6 * TILE, text: 'LASERS OFF!' });
    button(b, r('clear'), latchNeed, { latch: true, w: latchW }).flat(0.8);
    gate(b, r('clear'), r('gate'), { stay: true }).flat(2.2);
  },
  *solve(bot, r) {
    const { n, slot } = bot;
    const pairs = Math.floor(n / 2);
    const sun = bot.p.team === 0;
    const spare = sun && slot === n - 1 && n % 2 === 1;
    const edge = bot.at(r('edge')), clearX = bot.at(r('clear')), gateX = bot.at(r('gate'));
    const clear = () => bot.on(r('clear'));

    // Line up pairs in front (Moon just ahead of their partner Sun), spare odd Sun at the back
    const order: number[] = [];
    for (let k = pairs - 1; k >= 0; k--) order.push(2 * k + 1, 2 * k);
    if (n % 2 === 1) order.push(n - 1);

    yield* bot.lineUp(edge - 40, order, 52);
    yield* bot.settle(); yield* bot.sync();

    if (!sun) {
      yield* bot.mount(slot - 1, 1);
      bot.perched = true;
    } else {
      yield* bot.idle(0.1);
    }
    yield* bot.sync();

    if (spare) {
      // Spare odd Sun steps right up to the safe left edge (well before Laser 1) so PACK stays loose!
      yield* bot.idle(0.45);
      yield* bot.walk(edge - 24);
      yield* bot.until(clear);
      yield* bot.idle(0.2);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    if (sun) {
      const pairRank = pairs - 1 - Math.floor(slot / 2); // 0 = frontmost pair
      const spot = clearX + ((pairs - 1) / 2 - pairRank) * 42;
      yield* bot.idle(pairRank * 0.28);
      yield* bot.walk(spot);
      while (!clear()) {
        const d = spot - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      // Wait for Moon umbrella to hop off or move forward, then exit!
      yield* bot.until(() => bot.w.physics.ridersOf(bot.b).length === 0);
      yield* bot.idle(0.15 + pairRank * 0.1);
      yield* bot.go(gateX + 56, { through: true });
    } else {
      bot.perched = true;
      yield* bot.until(clear);
      bot.perched = false;
      yield* bot.idle(0.1);
      yield* bot.go(gateX + 56, { through: true });
    }
  },
});

/**
 * Doghouse Scales (+5.4t): Compact 15.8t two-story alpine kennel!
 * Ground Floor (0t): Exact Pad A (need: sunCount + 2, exact: true) patrolled by Normal EvilLevi.
 * Second Floor (+3.8t, reached by TeamBlock(1) Moon stairs): TeamBlock(1) deck carrying Exact Pad B
 * (need: moonCount + 2, exact: true) patrolled by RC-Car EvilLevi (lunge: false).
 * Both floors boop their Levi dizzy simultaneously -> stay: true Cliff Gate & Cliff Stairs slide out up to +5.4t!
 */
export const doghouseScales = (): Room => ({
  lay(b, r) {
    const sunN = teamSize(b.n, 0), moonN = teamSize(b.n, 1);
    const both = `${r('pA')} & ${r('pB')}`;
    const x0 = b.x, floor = b.y;
    const secY = floor - Math.round(3.8 * TILE);

    // Moon stairs (TeamBlock(1)) at +1.9t (76px) leading up to +3.8t Second Floor
    b.add(Sign, { x: x0 + 0.5 * TILE, y: floor - 3.2 * TILE, text: 'BEWARE OF DOGS (X2)' });
    b.add(TeamBlock, { x: x0 + Math.round(1.8 * TILE), y: floor - Math.round(1.9 * TILE), w: 2 * TILE, h: 22, team: 1 });
    b.mark(r('step1'), Math.round(2.8 * TILE));

    // Second Floor (+3.8t): TeamBlock(1) deck + Exact Pad B + RC-Car EvilLevi
    const deckX = x0 + Math.round(4.2 * TILE), deckW = Math.round(7.2 * TILE);
    b.add(Sign, { x: deckX + 1.2 * TILE, y: secY - 2.4 * TILE, text: 'PENTHOUSE KENNEL' });
    b.add(TeamBlock, { x: deckX, y: secY, w: deckW, h: 24, team: 1 });
    const padX = x0 + Math.round(5.1 * TILE), padW = Math.round(5.4 * TILE);
    b.add(Button, { x: padX, y: secY, w: padW, emits: r('pB'), need: moonN + 2, exact: true, linger: 0.85 });
    b.mark(r('pB'), Math.round(7.8 * TILE));
    b.add(EvilLevi, { x: x0 + Math.round(4.4 * TILE), to: x0 + Math.round(11.2 * TILE), y: secY, rc: true, speed: 106, lunge: false });

    // Ground Floor (0t): Exact Pad A + Normal EvilLevi
    b.add(Sign, { x: padX + 0.7 * TILE, y: floor - 2.2 * TILE, text: 'BOOP TO WEIGH!' });
    b.add(Button, { x: padX, y: floor, w: padW, emits: r('pA'), need: sunN + 2, exact: true, linger: 0.85 });
    b.mark(r('pA'), Math.round(7.8 * TILE));
    b.add(EvilLevi, { x: x0 + Math.round(4.4 * TILE), to: x0 + Math.round(11.2 * TILE), y: floor, speed: 68, lunge: false });

    // Compact 15.8t kennel floor
    b.flat(15.8);

    // Retracted stay: true Cliff Stairs tucked inside the +5.4t cliff wall
    b.add(Mover, { x: b.x, y: floor - Math.round(1.8 * TILE), w: 2 * TILE, h: 22, dx: -Math.round(3.8 * TILE), when: both, stay: true, look: 'platform', speed: 460 });
    b.add(Mover, { x: b.x, y: floor - Math.round(3.6 * TILE), w: 2 * TILE, h: 22, dx: -Math.round(2.0 * TILE), when: both, stay: true, look: 'platform', speed: 460 });
    b.mark(r('cliff'));

    // Rise +5.4t + stay: true Cliff Gate
    b.rise(5.4);
    b.add(Sign, { x: b.x + 0.4 * TILE, y: floor - Math.round(5.4 * TILE) - 2.4 * TILE, text: 'GOOD BOY!' });
    gate(b, both, r('gate'), { stay: true }).flat(2.0);
  },
  *solve(bot, r) {
    const sun = bot.p.team === 0;
    const sunN = teamSize(bot.n, 0), moonN = teamSize(bot.n, 1);
    const idx = teamIdx(bot);
    const step1X = bot.at(r('step1')), padCx = bot.at(r('pA')), cliffX = bot.at(r('cliff')), gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('pA')), secY = floor - Math.round(3.8 * TILE), topY = floor - Math.round(5.4 * TILE);
    const x0 = padCx - Math.round(7.8 * TILE);
    const padHalfW = Math.round(2.7 * TILE);
    const leviA = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && Math.abs(e.props.x - (x0 + Math.round(4.4 * TILE))) < 8)!;
    const leviB = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === secY && Math.abs(e.props.x - (x0 + Math.round(4.4 * TILE))) < 8)!;
    const gateSlab = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 8)!;
    const stair1 = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.y - (floor - Math.round(1.8 * TILE))) < 4)!.slab;
    const stair2 = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.y - (floor - Math.round(3.6 * TILE))) < 4)!.slab;
    const done = () => gateSlab.state.gone;

    /** Boop Levi onto the Exact Pad and hold our spot safely until `done()`. */
    const holdKennel = function* (levi: EvilLevi, levelY: number, spotX: number, isBooper: boolean): Script {
      const margin = levi.props.rc ? 96 : 68;
      const speed = levi.props.speed ?? (levi.props.rc ? 106 : 68);
      while (!done()) {
        if (levi.awake) {
          const dist = Math.abs(levi.x - bot.b.cx);
          if (bot.p.grounded && Math.abs(bot.b.bottom - levelY) <= 4) {
            if (dist < margin) {
              bot.jump = true;
            } else {
              const restX = isBooper ? padCx : spotX;
              const d = restX - bot.b.cx;
              if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            }
          } else {
            bot.jump = bot.b.vy < 0;
            const onPad = Math.abs(levi.x - padCx) < padHalfW - 14;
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

    yield* bot.lineUp(x0 - 20);

    if (sun) {
      const spotA = teamSpot(padCx, idx, sunN, 30);
      if (idx === 0) {
        // Booper approaches Pad A directly and boops Normal EvilLevi onto Pad A
        yield* bot.go(x0 + Math.round(3.6 * TILE), { tol: 10, max: 3 });
        while (leviA.awake && leviA.x < x0 + Math.round(6.6 * TILE) && !done()) yield;
        yield* bot.go(padCx, { tol: 16, max: 2 });
        yield* holdKennel(leviA, floor, spotA, true);
      } else {
        // Sun helpers wait safely left of Levi A's zone until Booper dazes Levi A, then join Pad A!
        yield* bot.go(x0 + Math.round(3.4 * TILE) - idx * 28, { tol: 10, max: 3 });
        yield* bot.until(() => leviA.daze > 0.8 || done());
        if (!done()) {
          yield* bot.go(spotA, { tol: 12, max: 2 });
          yield* holdKennel(leviA, floor, spotA, false);
        }
      }

      // Done! Wait for Cliff Stairs to extend, climb Stair 1 -> Stair 2 -> +5.4t Cliff one Sun at a time (rightmost first)!
      yield* bot.until(() => stair1.x <= cliffX - Math.round(3.7 * TILE));
      const nextRightSun = idx < sunN - 1 ? bot.w.players[(idx + 1) * 2] : null;
      if (nextRightSun) yield* bot.until(() => nextRightSun.body.bottom <= topY + 8 && nextRightSun.body.cx >= cliffX + 16);
      while (bot.b.bottom > topY + 4) {
        if (bot.b.bottom > floor - Math.round(1.6 * TILE)) {
          // Step cleanly LEFT of Stair 1 before jumping so we never bonk its underside!
          yield* bot.go(stair1.x - 26, { tol: 10, max: 3 });
          bot.jump = true; yield;
          while (!bot.p.grounded || bot.b.vy < 0) {
            bot.jump = bot.b.vy < 0;
            if (bot.b.bottom <= stair1.y) {
              const d = stair1.cx - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            }
            yield;
          }
        } else if (bot.b.bottom > floor - Math.round(3.4 * TILE)) {
          yield* bot.walk(stair1.x + 28);
          bot.jump = true; yield;
          while (!bot.p.grounded || bot.b.vy < 0) {
            bot.jump = bot.b.vy < 0;
            if (bot.b.bottom <= stair2.y) {
              const d = stair2.cx - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            }
            yield;
          }
        } else {
          yield* bot.hopTo(cliffX + 28);
        }
      }
      yield* bot.go(gateX + 56, { through: true });
    } else {
      const spotB = teamSpot(padCx, idx, moonN, 30);
      // Climb Moon Stairs (Step 1 at +1.9t -> Second Floor at +3.8t), always jumping from outside Step 1's left edge!
      const climbStep1 = function* (): Script {
        while (bot.b.bottom > floor - Math.round(1.8 * TILE) && !done()) {
          yield* bot.go(x0 + Math.round(1.1 * TILE), { tol: 8, max: 2 });
          bot.jump = true; yield;
          while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
            bot.jump = bot.b.vy < 0;
            // Wait until rising clear of Step 1's underside before steering right onto Step 1!
            if (bot.b.bottom <= floor - Math.round(1.9 * TILE)) {
              const d = step1X + 12 - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            }
            yield;
          }
        }
      };
      const climbDeck = function* (): Script {
        yield* bot.walk(step1X + 24);
        bot.jump = true; yield;
        while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
          bot.jump = bot.b.vy < 0;
          if (bot.b.bottom <= secY) {
            const d = x0 + Math.round(5.0 * TILE) - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
      };

      yield* bot.idle(idx * 0.25);
      yield* climbStep1();

      if (idx === 0) {
        // Moon Booper jumps onto Second Floor when RC-Car EvilLevi is heading away to the right!
        while (bot.b.bottom > secY + 4 && !done()) {
          if (bot.b.bottom > floor - Math.round(1.7 * TILE)) { yield* climbStep1(); continue; }
          yield* bot.walk(step1X + 24);
          while (leviB.awake && !(leviB.x > padCx + 24 && leviB.dir > 0) && !done()) yield;
          if (!done()) yield* climbDeck();
        }
        yield* holdKennel(leviB, secY, spotB, true);
      } else {
        // Moon helpers hold safely on Step 1 until Booper dazes RC-Car EvilLevi, then hop onto Second Floor!
        while (!done()) {
          if (bot.b.bottom > floor - Math.round(1.7 * TILE)) {
            yield* climbStep1();
          } else if (bot.b.bottom > secY + 8) {
            yield* bot.walk(step1X + 24);
            yield* bot.until(() => leviB.daze > 0.8 || done());
            if (!done()) yield* climbDeck();
          } else {
            yield* holdKennel(leviB, secY, spotB, false);
          }
          yield;
        }
      }

      // Done! Wait for Cliff Stairs to extend, hop across to Stair 2 -> +5.4t Cliff -> Exit Gate!
      yield* bot.until(() => stair2.x <= cliffX - Math.round(1.9 * TILE));
      yield* bot.idle(idx * 0.18);
      if (bot.b.bottom <= secY + 8) {
        yield* bot.go(x0 + Math.round(11.0 * TILE), { tol: 10, max: 3 });
        while (bot.b.bottom > topY + 4) {
          if (bot.b.cx < stair2.x - 4) yield* bot.hopTo(stair2.cx);
          else if (bot.b.bottom > floor - Math.round(1.6 * TILE)) yield* bot.hopTo(stair1.cx);
          else if (bot.b.bottom > floor - Math.round(3.4 * TILE)) yield* bot.hopTo(stair2.cx);
          else yield* bot.hopTo(cliffX + 28);
        }
      } else {
        while (bot.b.bottom > topY + 4) {
          if (bot.b.bottom > floor - Math.round(1.6 * TILE)) {
            yield* bot.go(stair1.x - 26, { tol: 10, max: 3 });
            bot.jump = true; yield;
            while (!bot.p.grounded || bot.b.vy < 0) {
              bot.jump = bot.b.vy < 0;
              if (bot.b.bottom <= stair1.y) {
                const d = stair1.cx - bot.b.cx;
                if (Math.abs(d) > 6) bot.steer(Math.sign(d));
              }
              yield;
            }
          } else if (bot.b.bottom > floor - Math.round(3.4 * TILE)) {
            yield* bot.walk(stair1.x + 28);
            bot.jump = true; yield;
            while (!bot.p.grounded || bot.b.vy < 0) {
              bot.jump = bot.b.vy < 0;
              if (bot.b.bottom <= stair2.y) {
                const d = stair2.cx - bot.b.cx;
                if (Math.abs(d) > 6) bot.steer(Math.sign(d));
              }
              yield;
            }
          } else {
            yield* bot.hopTo(cliffX + 28);
          }
        }
      }
      yield* bot.go(gateX + 56, { through: true });
    }
  },
});

/**
 * False Summit (+13.8t Grand Finale):
 * Act A: Synchronized Drum (+5.5t) onto an 11t False Summit Plaza featuring a FakeExit at +7.5t that hilariously
 * blasts the leader back onto the safe plaza.
 * Act B: Center Grand Summit Drum (lift: 8.3*TILE + 68 = 400px) flanked by West Sun Cloud (TeamBlock(0), sunTop)
 * and East Moon Cloud (TeamBlock(1), moonTop)! Sync bounce so Suns peel left and Moons peel right; sunTop & moonTop
 * turns on a 2.2t Victory Updraft skylight + slides a solid Mover Victory Bridge flush across from East Cliff +
 * opens the Summit Gate to exit()!
 */
export const falseSummit = (): Room => ({
  lay(b, r) {
    const sunN = teamSize(b.n, 0), moonN = teamSize(b.n, 1);
    const victory = `${r('sunTop')} & ${r('moonTop')}`;

    // --- Act A: Lower Drum (+5.5t) -> 11t False Summit Plaza with FakeExit at +7.5t ---
    b.flat(1.2);
    const drumAW = crowd(b.n, 2.0);
    const floor = b.y;
    b.add(Drum, { x: b.x, y: floor, w: drumAW, need: b.n, lift: Math.round(5.5 * TILE + 64) }).mark(r('drumA'), drumAW / 2);
    b.block(0, 5.5, drumAW / TILE, 0.45, true);
    b.x += Math.round(drumAW);
    b.rise(5.5);
    const plazaY = b.y;
    b.mark(r('plaza'));

    // 11t False Summit Plaza with classic Mario Wonder FakeExit prank & punchline!
    const plazaX = b.x;
    b.add(Sign, { x: plazaX + 0.6 * TILE, y: plazaY - 2.6 * TILE, text: '...NOPE! KEEP CLIMBING!' });
    b.add(Sign, { x: plazaX + 4.3 * TILE, y: plazaY - 2.6 * TILE, text: 'DEFINITELY THE SUMMIT!' });
    b.add(FakeExit, { x: b.x + Math.round(7.5 * TILE), y: plazaY }).mark(r('fake'), Math.round(7.5 * TILE));
    b.flat(11.0);

    // --- Act B: Grand Summit Drum (+8.3t) + West Sun Cloud + East Moon Cloud ---
    const actBX = b.x;
    const cloudY = plazaY - Math.round(8.3 * TILE);
    const westW = Math.max(3.6, (sunN * 32 + 32) / TILE);
    const eastW = Math.max(3.6, (moonN * 32 + 32) / TILE);
    const gap = 1.2;
    const drumBW = b.n * 32 + 24;
    const sunPadW = Math.max(56, sunN * 32 + 12);
    const moonPadW = Math.max(56, moonN * 32 + 12);

    // West Backstop + West Sun Cloud (TeamBlock(0)) + sunTop latch
    b.block(0, 8.3 + 3.0, 0.5, 3.0);
    const westCloudX = actBX + Math.round(0.5 * TILE);
    const westCloudW = Math.round(westW * TILE);
    b.add(TeamBlock, { x: westCloudX, y: cloudY, w: westCloudW, h: 24, team: 0 });
    const sunTopCx = westCloudX + Math.round(westCloudW / 2);
    b.add(Sign, { x: westCloudX + 0.4 * TILE, y: cloudY - 2.4 * TILE, text: 'SUN PEAK!' });
    b.add(Button, { x: Math.round(sunTopCx - sunPadW / 2), y: cloudY, w: sunPadW, emits: r('sunTop'), need: sunN, latch: true });
    b.mark(r('sunTop'), sunTopCx - actBX);

    const westEnd = westCloudX + westCloudW;
    // 2.2t Victory Updraft skylight directly east of West Sun Cloud (lifts anyone on plaza up to cloudY!)
    const skylightW = Math.round(2.2 * TILE);
    b.add(Updraft, { x: westEnd, y: plazaY, w: skylightW, h: Math.round(9.3 * TILE), when: victory });
    b.mark(r('updraft'), westEnd - actBX + skylightW / 2);

    // Center Grand Summit Drum (lift: 8.3*TILE + 68 = 400px)
    const drumBX = westEnd + Math.round(gap * TILE);
    b.add(Sign, { x: drumBX - 0.6 * TILE, y: plazaY - 3.6 * TILE, text: 'SUN LEFT / MOON RIGHT!' });
    b.add(Drum, { x: drumBX, y: plazaY, w: drumBW, need: b.n, lift: Math.round(8.3 * TILE + 68) });
    b.mark(r('drumB'), drumBX - actBX + drumBW / 2);

    // East Moon Cloud (TeamBlock(1)) + moonTop latch
    const eastCloudX = drumBX + drumBW + Math.round(gap * TILE);
    const eastCloudW = Math.round(eastW * TILE);
    b.add(TeamBlock, { x: eastCloudX, y: cloudY, w: eastCloudW, h: 24, team: 1 });
    const moonTopCx = eastCloudX + Math.round(eastCloudW / 2);
    b.add(Sign, { x: eastCloudX + 0.4 * TILE, y: cloudY - 2.4 * TILE, text: 'MOON PEAK!' });
    b.add(Button, { x: Math.round(moonTopCx - moonPadW / 2), y: cloudY, w: moonPadW, emits: r('moonTop'), need: moonN, latch: true });
    b.mark(r('moonTop'), moonTopCx - actBX);

    // Advance plaza floor to East Cliff
    const eastCliffX = eastCloudX + eastCloudW;
    b.flatPx(eastCliffX - actBX);

    // Solid Mover Victory Bridge slides flush at cloudY from East Cliff across East Moon Cloud to skylight edge!
    const bridgeTargetX = westEnd + skylightW;
    const bridgeW = eastCliffX - bridgeTargetX;
    b.add(Mover, { x: eastCliffX, y: cloudY, w: bridgeW, h: 22, dx: -bridgeW, when: victory, stay: true, slick: true, look: 'platform', speed: 560 });
    b.mark(r('bridgeEnd'), bridgeTargetX - eastCliffX);

    // Cosmic True Summit Celebration MoonZone + golden celebratory star bumper when both peaks latch!
    b.add(MoonZone, { x: eastCliffX, y: cloudY - 5.5 * TILE, w: 4.6 * TILE, h: 5.5 * TILE, gravity: 0.44, when: victory });
    b.add(Bumper, { x: eastCliffX + 3.0 * TILE, y: cloudY - 3.6 * TILE, r: 20, power: 680, color: '#ffd43b', when: victory });

    // Rise permanently +8.3t (+13.8t total) onto Summit Cliff + Summit Gate to exit()!
    b.rise(8.3).mark(r('summit')).flat(2.4);
    b.add(Sign, { x: eastCliffX + 0.3 * TILE, y: cloudY - 2.6 * TILE, text: 'THE REAL SUMMIT!' });
    gate(b, victory, r('gate'), { stay: true }).flat(2.2);
  },
  *solve(bot, r) {
    const sun = bot.p.team === 0;
    const sunN = teamSize(bot.n, 0), moonN = teamSize(bot.n, 1);
    const idx = teamIdx(bot);
    const drumAX = bot.at(r('drumA')), drumBX = bot.at(r('drumB'));
    const sunTopX = bot.at(r('sunTop')), moonTopX = bot.at(r('moonTop'));
    const updraftX = bot.at(r('updraft')), bridgeEndX = bot.at(r('bridgeEnd')), gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('drumA'));
    const plazaY = floor - Math.round(5.5 * TILE);
    const cloudY = plazaY - Math.round(8.3 * TILE);
    const drumBW = bot.n * 32 + 24;
    const drumBLeft = drumBX - drumBW / 2, drumBRight = drumBX + drumBW / 2;
    const westEnd = updraftX - Math.round(1.1 * TILE);
    const eastCloudX = drumBRight + Math.round(1.2 * TILE);
    const bridge = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.y - cloudY) < 4 && e.props.dx !== undefined && e.props.dx < 0)!.slab;
    const victory = () => bot.on(`${r('sunTop')} & ${r('moonTop')}`);

    // --- Act A: Sync bounce on Drum A up to False Summit Plaza ---
    yield* bot.lineUp(drumAX + (bot.n - 1) * 16);
    while (!(yield* bot.agree(() => bot.mates.every((p) => p.body.bottom <= plazaY + 4)))) {
      if (bot.b.bottom < floor - TILE) {
        while (bot.b.bottom < floor - TILE) { bot.left = true; yield; }
        yield* bot.go(drumAX, { tol: 20, max: 3 });
      }
      yield* bot.settle(); yield* bot.sync();
      yield* bot.walk(bot.spread(r('drumA')));
      yield* bot.settle(); yield* bot.sync();
      yield* bot.hop();
      yield* bot.idle(0.32);
      yield* bot.settle();
    }

    // Walk across False Summit Plaza (leader triggers FakeExit, bounces back safely, then everyone lines up at Drum B!)
    const moons = Array.from({ length: moonN }, (_, i) => 2 * i + 1).reverse();
    const suns = Array.from({ length: sunN }, (_, i) => 2 * i).reverse();
    const drumOrder = [...moons, ...suns]; // Moons on RIGHT half of Drum B, Suns on LEFT half!
    yield* bot.lineUp(drumBRight - 18, drumOrder, 30);

    const myDrumX = sun
      ? drumBLeft + 20 + idx * 30
      : drumBRight - 20 - (moonN - 1 - idx) * 30;
    const myCloudX = sun
      ? teamSpot(sunTopX, idx, sunN, 28)
      : teamSpot(moonTopX, idx, moonN, 30);

    // --- Act B: Sync bounce on Grand Summit Drum -> Suns peel LEFT, Moons peel RIGHT! ---
    while (!(yield* bot.agree(victory))) {
      // If anyone is up on a cloud while victory isn't latched, drop back to Drum B for unified bounce
      if (bot.b.bottom < plazaY - TILE) {
        while (bot.b.bottom < plazaY - TILE && !victory()) {
          bot.steer(Math.sign(drumBX - bot.b.cx));
          yield;
        }
      }
      yield* bot.settle(); yield* bot.sync();
      yield* bot.walk(myDrumX);
      yield* bot.settle(); yield* bot.sync();
      yield* bot.hop();

      // Wait for Drum B launch (vy <= -900)
      for (let t = 0; t < 28 && bot.b.vy > -900 && !victory(); t++) yield;
      if (bot.b.vy <= -900) {
        while ((!bot.p.grounded || bot.b.vy < 0) && !victory()) {
          if (sun) {
            // Peel left, staying clear of West Sun Cloud's underside until feet rise above cloudY!
            if (bot.b.bottom > cloudY && bot.b.cx < westEnd + 22) {
              bot.steer(1);
            } else {
              const d = myCloudX - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            }
          } else {
            // Peel right, staying clear of East Moon Cloud's underside until feet rise above cloudY!
            if (bot.b.bottom > cloudY && bot.b.cx > eastCloudX - 22) {
              bot.steer(-1);
            } else {
              const d = myCloudX - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            }
          }
          yield;
        }
        // Hold our cloud latch briefly while the opposite team lands!
        if (bot.b.bottom <= cloudY + 4) {
          for (let t = 0; t < 75 && !victory(); t++) {
            const d = myCloudX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
        }
      }
      yield* bot.settle();
    }

    // --- Victory! Wait for Victory Bridge, glide across skylight if on West Sun Cloud (or ride Updraft if on plaza)! ---
    yield* bot.until(() => bridge.x <= bridgeEndX + 8);
    if (bot.b.bottom > cloudY + 24) {
      yield* bot.go(updraftX, { tol: 14, max: 3 });
      yield* rideShaft(bot, updraftX, cloudY, bridgeEndX + 48, () => false);
    } else if (sun) {
      yield* bot.idle(idx * 0.18);
      // Cross the 2.2t Victory Updraft skylight smoothly onto the solid Victory Bridge!
      while (bot.b.cx < bridgeEndX + 28) {
        if (bot.b.bottom > cloudY + 20) {
          yield* rideShaft(bot, updraftX, cloudY, bridgeEndX + 48, () => false);
        } else {
          bot.right = true;
          yield;
        }
      }
    } else {
      yield* bot.idle(idx * 0.14);
    }
    yield* bot.go(gateX + 56, { through: true });
  },
});
