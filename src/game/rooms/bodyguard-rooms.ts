import { TILE } from '../core/constants.ts';
import type { Team } from '../core/player.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { Escort } from '../entities/escort.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Ice } from '../entities/ice.ts';
import { Laser } from '../entities/laser.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { Shy } from '../entities/shy.ts';
import { Sign } from '../entities/sign.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { TeamBlock } from '../entities/team-block.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd } from '../level/scale.ts';
import { heave } from './crates.ts';
import { arrival, button, gate } from './parts.ts';
import type { Room } from './room.ts';

const DEPTH = 80;

/** Place one SinkPad mounted over a spike pit of width `wPx`. Advances `b.x` by `wPx`. */
function placeSinkPad(
  b: Parameters<Room['lay']>[0],
  wPx: number,
  emits: string,
  o: { need?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const x = b.x, y = b.y;
  b.add(SinkPad, { x, y, w: wPx, emits, depth: DEPTH, ...o });
  b.add(Spikes, { x: x + 2, y: y + DEPTH, w: wPx - 4, off: o.until });
  b.block(0, -(DEPTH + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/**
 * Bot helper: hold a SinkPad by tapping a crisp short-hop whenever it sinks past 36% so the pad springs
 * right back to flush while `linger` keeps the signal uninterrupted.
 */
function* holdSinkPad(bot: Bot, pad: SinkPad, done: () => boolean): Script {
  const cx = pad.pad.cx;
  while (!done()) {
    if (Math.abs(bot.b.cx - cx) > 8 && bot.p.grounded) {
      bot.steer(Math.sign(cx - bot.b.cx));
      yield;
      continue;
    }
    if (pad.sunk > 0.36 && bot.p.grounded) {
      // Single-tick short hop: releases next tick (vy *= 0.45 -> ~0.23s air time < linger!).
      bot.jump = true;
      yield;
      while (!bot.p.grounded && !done()) {
        const d = cx - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
      continue;
    }
    yield;
  }
}

/** Team helpers (team 0 = Sun, team 1 = Moon). */
const slotsOf = (n: number, team: Team) => Array.from({ length: n }, (_, i) => i).filter((s) => (s % 2) === team);

/**
 * Crossfire (Multi #1 — { teams, hold }):
 * Chamber 1 introduces the Blue Moon Laser (`team: 1`)! Sun(s) juggle SinkPad(s) (1 at 2–3p, 2 at 4–7p) to lift
 * `midGate`, while Moon(s) stand grounded shielding the Blue Laser and march across to latch `mid` (`need: floor(n/2)`).
 * Chamber 2 immediately flips to an Orange Sun Laser (`team: 0`) + Evil Levi (`rc: true` at 4–7p) over a 9.2t floor
 * with a 2.2t Safe Perch for Moons while Sun boops Levi dizzy and escorts everyone to `arrival(b, r('end'))`.
 */
export const crossfire = (): Room => ({
  lay(b, r) {
    b.uses('teams');
    const twoPads = b.n >= 4;
    const moons = Math.floor(b.n / 2);
    const startX = b.x;

    // Chamber 1: Staging + SinkPad(s) + Shield Zone + midGate + mid button + Blue Moon Laser pedestal
    b.add(Sign, { x: startX + 1.4 * TILE, y: b.y - 2.8 * TILE, text: 'CODE BLUE: MOONS FRONT!' });
    b.flat(2).flatPx(crowd(b.n, 1));
    if (!twoPads) {
      placeSinkPad(b, 60, r('p0'), { linger: 0.9, sinkSpeed: 28, perRider: 6, riseSpeed: 195, until: r('mid') });
    } else {
      placeSinkPad(b, 58, r('p0'), { linger: 0.85, sinkSpeed: 28, perRider: 6, riseSpeed: 195, until: r('mid') });
      b.flat(1.4);
      placeSinkPad(b, 58, r('p1'), { linger: 0.85, sinkSpeed: 28, perRider: 6, riseSpeed: 195, until: r('mid') });
    }
    const shieldW = b.n >= 6 ? 3.4 : twoPads ? 2.6 : 1.8;
    b.flat(shieldW).mark(r('shield'), -shieldW * TILE / 2);
    const midExpr = twoPads ? `${r('p0')} & ${r('p1')} | ${r('mid')}` : `${r('p0')} | ${r('mid')}`;
    gate(b, midExpr, r('midGate'), { returnSpeed: 400 });
    b.flat(1.6);
    button(b, r('mid'), moons, { latch: true, w: Math.max(56, moons * 36 + 16) });
    b.flat(0.6).mark(r('ped'));
    // 1.5t pedestal separates Chamber 1 & Chamber 2 and mounts the Blue Moon Laser (team: 1)
    b.block(0, 1.5, 1, 1.5);
    b.add(Laser, { x: b.x - 4, y: b.y - 20, aim: 'left', team: 1, range: b.x - startX + 80, off: r('mid') });
    b.flat(1);

    // Chamber 2: 2.2t Safe Perch (solid 18px shelf -> 70px headroom underneath, zero accidental clip-through from below!)
    const c2x = b.x;
    const perchW = b.n >= 6 ? 3.4 : 2.6;
    b.add(Sign, { x: c2x + 1.4 * TILE, y: b.y - 4.0 * TILE, text: 'VIP PERCH' });
    b.add(Sign, { x: c2x + 4.4 * TILE, y: b.y - 2.8 * TILE, text: 'GET DOWN MR. PRESIDENT!' });
    b.block(1.1, 2.2, perchW, 0.45, false).mark(r('perch'), (1.1 + perchW / 2) * TILE);
    b.mark(r('c2'));
    b.add(EvilLevi, {
      x: c2x + 0.4 * TILE,
      to: c2x + 9.2 * TILE,
      y: b.y,
      rc: b.n >= 4,
      lunge: false,
      speed: b.n >= 4 ? 105 : 74,
    });
    b.flat(9.2);
    arrival(b, r('end'));
    b.flat(0.8);
    b.block(0, 1.5, 1, 1.5);
    b.add(Laser, { x: b.x - 4, y: b.y - 20, aim: 'left', team: 0, range: b.x - c2x + 40, off: r('end') });
    b.add(Sign, { x: b.x + 0.5 * TILE, y: b.y - 2.6 * TILE, text: 'SECTOR CLEAR!' });
    b.flat(2.5);
  },

  *solve(bot, r) {
    const { n, slot, w } = bot;
    const twoPads = n >= 4;
    const sun = bot.p.team === 0;
    const suns = slotsOf(n, 0);
    const moons = slotsOf(n, 1);
    const sunIdx = suns.indexOf(slot);
    const moonIdx = moons.indexOf(slot);
    const pad0 = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p0'))!;
    const pad1 = twoPads ? w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))! : null;
    const shieldX = bot.at(r('shield'));
    const midGateX = bot.at(r('midGate'));
    const midX = bot.at(r('mid'));
    const pedX = bot.at(r('ped'));
    const perchX = bot.at(r('perch'));
    const c2X = bot.at(r('c2'));
    const endX = bot.at(r('end'));
    const floor = bot.floorAt(r('c2'));
    const midGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - midGateX) < 8)!;
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.x - (c2X + 0.4 * TILE)) < 12)!;

    // Order: Moons in front (closest to midGate so they shield Suns), Suns behind!
    const order = [...[...moons].reverse(), ...[...suns].reverse()];
    yield* bot.lineUp(pad0.props.x - 24, order);

    // --- Chamber 1: Moons shield Blue Moon Laser; Suns juggle SinkPad(s) ---
    const midDone = () => bot.on(r('mid'));
    const padRight = twoPads ? pad1!.pad.right : pad0.pad.right;
    const moonsShielding = () => moons.every((s) => {
      const p = w.players[s];
      return p.grounded && p.body.bottom === floor && p.body.cx > padRight + 8;
    });

    if (!sun) {
      // Stagger Moons so nobody bumps mid-jump, leaping cleanly OVER SinkPad(s) into the solid shield zone!
      const moonOrder = moons.length - 1 - moonIdx; // frontmost Moon jumps first!
      const waitSpot = shieldX + (moonIdx - (moons.length - 1) / 2) * 30;
      yield* bot.idle(moonOrder * 0.55);
      while (bot.b.cx < pad0.pad.right + 16 && !midDone()) {
        if (bot.b.cx < pad0.props.x - 10) yield* bot.go(pad0.props.x - 16, { tol: 6, max: 2 });
        yield* bot.hopTo(pad0.pad.right + 24);
      }
      if (twoPads && pad1) {
        while (bot.b.cx < pad1.pad.right + 16 && !midDone()) {
          if (bot.b.cx < pad1.props.x - 10) yield* bot.go(pad1.props.x - 16, { tol: 6, max: 2 });
          yield* bot.hopTo(pad1.pad.right + 28);
        }
      }
      yield* bot.walk(waitSpot);
      yield* bot.until(() => midDone() || midGate.slab.bottom < floor - 48);
      // Now strictly grounded on flat floor across midGate onto `mid` so Blue Laser stays 100% blocked!
      const midSpot = midX + (moonIdx - (moons.length - 1) / 2) * 32;
      yield* bot.walk(midSpot);
      yield* bot.until(midDone);
    } else if (sunIdx === suns.length - 1 || (twoPads && sunIdx === suns.length - 2)) {
      // Frontmost Sun(s) hold pad1 (right) and pad0 (left) so nobody ever crosses past extra Suns!
      const myPad = twoPads ? (sunIdx === suns.length - 1 ? pad1! : pad0) : pad0;
      // Wait until ALL Moons are grounded in the shield zone (and pad(s) are flush) before lifting midGate!
      yield* bot.until(() => midDone() || (moonsShielding() && pad0.sunk < 0.12 && (!pad1 || pad1.sunk < 0.12)));
      if (!midDone()) {
        yield* bot.go(myPad.pad.cx, { tol: 6, max: 3 });
        yield* holdSinkPad(bot, myPad, midDone);
      }
    } else {
      // Rear extra Suns (at 3p, 5p, 7p) wait safely behind pad0 until `mid` latches!
      const extraRank = (suns.length - 1 - (twoPads ? 2 : 1)) - sunIdx;
      yield* bot.hold(pad0.props.x - 36 - extraRank * 34, midDone);
    }

    yield* bot.idle(0.15);

    // --- Chamber 2: Moons climb to 2.2t Safe Perch; Lead Sun boops EvilLevi dizzy and shields everyone to `end` ---
    const endDone = () => bot.on(r('end'));
    const perchY = floor - 2.2 * TILE;
    const perchEntry = c2X + 1.1 * TILE + 22;
    const leadSun = w.players[suns[suns.length - 1]];
    // Arrival spots ordered back-to-front so early arrivers (Lead Sun, Moons) go furthest right and never block late Suns!
    const otherSuns = suns.slice(0, -1);
    const arriveOrder = [...otherSuns, ...moons, leadSun.slot];
    const myEndSpot = bot.spread(r('end'), arriveOrder.indexOf(slot), n);
    const shieldSpot = bot.spread(r('end'), n - 1, n);

    if (!sun) {
      // Climb onto 1.5t pedestal -> short hop onto left edge of 2.2t Safe Perch -> walk along perch!
      const moonOrder = moons.length - 1 - moonIdx;
      const myPerch = perchX + (moonIdx - (moons.length - 1) / 2) * 30;
      yield* bot.idle(moonOrder * 0.35);
      yield* bot.go(pedX - 24, { tol: 6, max: 4 });
      while (bot.b.bottom > floor - 56 && !endDone()) {
        if (bot.p.grounded) yield* bot.hopTo(pedX + 20);
        yield;
      }
      while (bot.b.bottom > perchY + 4 && !endDone()) {
        if (bot.p.grounded) yield* bot.hopTo(perchEntry);
        yield;
      }
      yield* bot.walk(myPerch);
      // Wait on Safe Perch until Lead Sun is grounded past Levi AND Levi is freshly booped dizzy!
      const safeToCross = () => endDone() || (
        levi.daze > 2.0 &&
        leadSun.grounded &&
        leadSun.body.bottom === floor &&
        leadSun.body.cx >= endX - 60
      );
      while (!safeToCross()) {
        if (Math.abs(bot.b.cx - myPerch) > 10 && bot.p.grounded) bot.steer(Math.sign(myPerch - bot.b.cx));
        yield;
      }
      // Drop off Safe Perch right edge and walk strictly grounded straight into `arrival(end)`!
      while (bot.b.bottom < floor - 1 && !endDone()) { bot.right = true; yield; }
      yield* bot.walk(myEndSpot);
      yield* bot.until(endDone);
    } else if (slot === leadSun.slot) {
      // Wait until all Moons are GROUNDED on the 2.2t Safe Perch so nobody collides on the pedestal!
      const openFloorMin = c2X + (1.1 + (n >= 6 ? 3.4 : 2.6) + 0.5) * TILE;
      yield* bot.go(pedX - 24, { tol: 6, max: 5 });
      yield* bot.until(() => endDone() || moons.every((s) => w.players[s].grounded && w.players[s].body.bottom <= perchY + 4 && w.players[s].body.cx >= c2X + 1.1 * TILE));
      while (bot.b.bottom > floor - 56 && bot.b.cx < c2X && !endDone()) {
        if (bot.p.grounded) yield* bot.hopTo(pedX + 14);
        yield;
      }
      // Drop directly onto Chamber 2 floor underneath the Safe Perch; if ever on Safe Perch, jump right over Moons to open floor!
      while (bot.b.cx < openFloorMin || bot.b.bottom < floor - 1) {
        if (bot.b.bottom <= perchY + 4 && bot.p.grounded) bot.jump = true;
        bot.right = true;
        yield;
      }
      while (!endDone()) {
        if (bot.b.bottom <= perchY + 4) {
          if (bot.p.grounded) bot.jump = true;
          bot.right = true;
          yield;
          continue;
        }
        if (levi.daze > 2.0) {
          yield* bot.walk(shieldSpot);
          while (!endDone() && (levi.daze > 0.6 || moons.every((s) => w.players[s].body.cx > levi.x + 28))) {
            if (Math.abs(bot.b.cx - shieldSpot) > 10 && bot.p.grounded) bot.steer(Math.sign(shieldSpot - bot.b.cx));
            yield;
          }
          continue;
        }
        if (levi.daze > 0) {
          const waitX = Math.max(openFloorMin + 20, Math.min(c2X + 8.5 * TILE, levi.x + 90));
          if (Math.abs(bot.b.cx - waitX) > 14 && bot.p.grounded) bot.steer(Math.sign(waitX - bot.b.cx));
          yield;
          continue;
        }
        // Only engage/boop Evil Levi out in open sky (past Safe Perch!) so boop bounce never lands on Safe Perch!
        if (levi.x < openFloorMin - 10) {
          const waitX = openFloorMin + 40;
          if (Math.abs(bot.b.cx - waitX) > 12 && bot.p.grounded) bot.steer(Math.sign(waitX - bot.b.cx));
          yield;
          continue;
        }
        const d = levi.x - bot.b.cx;
        if (Math.abs(d) > 85 && bot.p.grounded) {
          bot.steer(Math.sign(d));
          yield;
          continue;
        }
        if (bot.p.grounded && Math.abs(d) < 76 && (Math.sign(d) === -levi.dir || Math.abs(d) < 36)) {
          const lead = levi.props.rc ? 26 : 18;
          yield* bot.hopTo(Math.max(openFloorMin + 10, levi.x + levi.dir * lead));
          continue;
        }
        yield;
      }
    } else {
      // Other Suns: wait well left of pedestal so Lead Sun has a clear takeoff, then cross once Levi is dizzy!
      yield* bot.go(pedX - 68 - sunIdx * 34, { tol: 10, max: 5 });
      yield* bot.until(() => endDone() || (levi.daze > 1.8 && leadSun.grounded && leadSun.body.cx >= endX - 60));
      yield* bot.go(pedX - 24, { tol: 8, max: 3 });
      while (bot.b.bottom > floor - 56 && bot.b.cx < c2X && !endDone()) {
        if (bot.p.grounded) yield* bot.hopTo(pedX + 20);
        yield;
      }
      while (bot.b.cx < c2X + 20 || bot.b.bottom < floor - 1) { bot.right = true; yield; }
      yield* bot.walk(myEndSpot);
      yield* bot.until(endDone);
    }

    yield* bot.idle(0.15);
    yield* bot.go(endX + 180 + slot * 16, { tol: 12, max: 5 });
  },
});

/**
 * Armored Convoy (Multi #3 — { crate, teams }):
 * Push a heavy Trampoline Crate as a riot shield against Levi's Tennis Ball Launcher + Low Orange Sun Laser (`y - 20`).
 * A High Orange Sun Laser (`y - 152`) blocks Moons from bouncing onto the 5.6t Loft early, while Suns sail right
 * through it onto the Loft to boop RC-Car Evil Levi dizzy onto `Button(emits: r('off'), need: ceil(n/2) + 2, latch: true)`.
 * Once latched, both lasers shut off and Moons bounce up to exit!
 */
export const armoredConvoy = (): Room => ({
  lay(b, r) {
    b.uses('teams');
    const suns = Math.ceil(b.n / 2);
    const pushNeed = Math.max(1, Math.floor(b.n / 2));
    const padW = Math.max(96, suns * 36 + 56);
    const loftW = Math.ceil((padW / TILE + 4.2) * 2) / 2; // 6.5t (2p) .. 9.5t (7p)
    const up = 5.6;
    const startX = b.x;

    // Staging + Trampoline Crate + push runway
    b.flat(2).flatPx(crowd(b.n, 1));
    b.add(Sign, { x: b.x - 0.5 * TILE, y: b.y - 2.8 * TILE, text: 'ARMORED LIMO — PUSH!' });
    b.mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 88, h: 60, need: pushNeed, bouncy: true });
    b.flat(7.2);

    // Loft zone above the right end of the lower floor (one-way platform at 5.6t)
    const loftX = b.x;
    b.mark(r('loft'));
    b.add(Sign, { x: loftX + 1.2 * TILE, y: b.y - (up + 2.5) * TILE, text: 'VILLAIN ON THE ROOF!' });
    b.block(0, up, loftW, 0.45, true);
    const padX = loftX + (loftW * TILE - padW) / 2;
    b.add(Button, { x: padX, y: b.y - up * TILE, w: padW, emits: r('off'), need: suns + 2, latch: true });
    b.mark(r('off'), padX - loftX + padW / 2);
    b.add(EvilLevi, {
      x: loftX + 0.5 * TILE,
      to: loftX + (loftW - 0.5) * TILE,
      y: b.y - up * TILE,
      rc: true,
      lunge: false,
      speed: 96,
    });
    b.flat(loftW);

    // Right cliff wall: LeviLauncher + Low Orange Laser (y - 20) + High Orange Laser (y - 152)
    const cliffX = b.x;
    b.add(LeviLauncher, { x: cliffX - 48, y: b.y, dir: -1, range: cliffX - startX + 80, every: 2.3, speed: 220, lob: 160 });
    b.add(Laser, { x: cliffX - 49, y: b.y - 20, aim: 'left', team: 0, range: cliffX - startX + 80, off: r('off') });
    b.add(Laser, { x: cliffX - 4, y: b.y - 152, aim: 'left', team: 0, range: cliffX - startX + 80, off: r('off') });

    // Rise onto 5.6t exit ledge with permanent gate, then slow-motion action-movie escape steps!
    b.rise(up).flat(1.2);
    gate(b, r('off'), r('gate'), { stay: true });
    b.add(Sign, { x: b.x + 0.4 * TILE, y: b.y - 2.6 * TILE, text: 'ACTION-MOVIE SLOW-MO!' });
    b.add(MoonZone, { x: b.x + 0.6 * TILE, y: b.y - 2.0 * TILE, w: 5.8 * TILE, h: (up + 2.0) * TILE, gravity: 0.46, when: r('off') });
    b.flat(1.2).rise(-2.8).flat(2).rise(-2.8).flat(2.5);
  },

  *solve(bot, r) {
    const { n, slot, w } = bot;
    const sun = bot.p.team === 0;
    const suns = slotsOf(n, 0);
    const moons = slotsOf(n, 1);
    const sunIdx = suns.indexOf(slot);
    const moonIdx = moons.indexOf(slot);
    const crateStart = bot.at(r('crate'));
    const loftX = bot.at(r('loft'));
    const padX = bot.at(r('off'));
    const gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('crate'));
    const loftY = floor - 5.6 * TILE;
    const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - loftY) < 6)!;
    const done = () => bot.on(r('off'));

    // Line up with Suns in front (closest to crate so they bounce right up without passing Moons!)
    const order = [...[...suns].reverse(), ...[...moons].reverse()];
    yield* bot.lineUp(crateStart - 24, order);
    const targetCrateX = loftX + 1.3 * TILE;
    yield* heave(bot, crateStart, (c) => c.cx >= targetCrateX || done());
    yield* bot.sync();

    /** Check if RC-Car Evil Levi is safely away from `targetX` for a ~0.65s Trampoline launch. */
    const landingClear = (targetX: number) =>
      !levi.awake ||
      (levi.dir > 0 && levi.x > targetX + 42) ||
      (levi.dir < 0 && levi.x > targetX + 125);

    /** Jump safely straight up over approaching RC-Car Evil Levi. */
    const dodgeLevi = function* (): Script {
      if (!levi.awake || !bot.p.grounded) return;
      const d = levi.x - bot.b.cx;
      const closing = d * levi.dir < 0;
      const margin = closing ? 72 : 44;
      if (Math.abs(d) < margin) {
        bot.jump = true;
        yield;
        while (!bot.p.grounded && !done()) { bot.jump = bot.b.vy < 0; yield; }
      }
    };

    /** Bounce off Trampoline Crate onto `targetX` atop the 5.6t Loft. */
    const bounceToLoft = function* (targetX: number, watchLevi: boolean): Script {
      while (bot.b.bottom > loftY + 4) {
        if (bot.p.grounded && bot.b.bottom === floor) {
          const approach = crate.x - 22;
          if (Math.abs(bot.b.cx - approach) > 12) yield* bot.go(approach, { tol: 8, max: 2 });
          if (watchLevi) {
            while (!landingClear(targetX) && !done()) yield;
          }
          bot.jump = true;
          yield;
          for (let t = 0; t < 36 && bot.b.vy > -760; t++) {
            bot.jump = bot.b.vy < 0;
            bot.steer(Math.sign(crate.cx - bot.b.cx));
            yield;
          }
        }
        while (!bot.p.grounded || bot.b.vy < 0) {
          const d = targetX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        yield;
      }
    };

    if (!sun) {
      // Moons step slightly back behind the Trampoline Crate (leaving launch space clear for Suns!) until `off` latches!
      const shelterX = crate.x - 62 - moonIdx * 34;
      while (!done()) {
        if (Math.abs(bot.b.cx - shelterX) > 10 && bot.p.grounded) bot.steer(Math.sign(shelterX - bot.b.cx));
        yield;
      }
      // Lasers are OFF! Stagger Moons bouncing up onto the 5.6t Loft and walking right to exit!
      yield* bot.idle(0.2 + moonIdx * 0.5);
      yield* bounceToLoft(loftX + 1.4 * TILE, false);
      yield* bot.go(gateX + 160 + slot * 16, { tol: 12, max: 8 });
      return;
    }

    // Suns stagger onto the 5.6t Loft through the harmless High Orange Laser!
    const launchOrder = suns.length - 1 - sunIdx; // frontmost Sun launches first!
    yield* bot.idle(launchOrder * 0.55);
    const landX = loftX + 1.0 * TILE;
    yield* bounceToLoft(landX, true);

    const isBooper = sunIdx === suns.length - 1;
    const allSunsUp = () => suns.every((s) => w.players[s].body.bottom <= loftY + 4);
    const padEnt = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('off'))!;
    const leviOnPad = () => Math.abs(levi.x - padX) < padEnt.width / 2 - 8;
    const clearOfLevi = () => (levi.x >= padX ? loftX + 26 : padEnt.props.x + padEnt.width + 58);

    if (!isBooper) {
      // Support Suns stand on the Loft Button beside where Evil Levi will be booped (jumping over awake Levi!).
      const holdX = padX + (sunIdx - (suns.length - 1) / 2) * 30;
      while (!done()) {
        if (bot.b.bottom > loftY + 4) { yield* bounceToLoft(landX, true); continue; }
        yield* dodgeLevi();
        if (levi.daze > 0 && !leviOnPad()) {
          const away = clearOfLevi();
          if (Math.abs(bot.b.cx - away) > 12 && bot.p.grounded) bot.steer(Math.sign(away - bot.b.cx));
          yield;
          continue;
        }
        if (Math.abs(bot.b.cx - holdX) > 10 && bot.p.grounded) bot.steer(Math.sign(holdX - bot.b.cx));
        yield;
      }
    } else {
      // Booper Sun: wait for all Suns up, then boop RC-Car Evil Levi right onto the Button and land on the Button too!
      const waitSpot = Math.min(padEnt.props.x + padEnt.width + 32, padX + 72);
      const myPadSpot = padX + (sunIdx - (suns.length - 1) / 2) * 30;
      while (!done()) {
        if (bot.b.bottom > loftY + 4) { yield* bounceToLoft(landX, true); continue; }
        if (levi.daze > 0 && leviOnPad()) {
          if (Math.abs(bot.b.cx - myPadSpot) > 10 && bot.p.grounded) bot.steer(Math.sign(myPadSpot - bot.b.cx));
          yield;
          continue;
        }
        if (levi.daze > 0) {
          const away = clearOfLevi();
          if (Math.abs(bot.b.cx - away) > 12 && bot.p.grounded) bot.steer(Math.sign(away - bot.b.cx));
          yield;
          continue;
        }
        if (!allSunsUp()) {
          yield* dodgeLevi();
          if (Math.abs(bot.b.cx - waitSpot) > 14 && bot.p.grounded) bot.steer(Math.sign(waitSpot - bot.b.cx));
          yield;
          continue;
        }
        if (Math.abs(bot.b.cx - waitSpot) > 14 && bot.p.grounded) {
          yield* dodgeLevi();
          if (bot.p.grounded) bot.steer(Math.sign(waitSpot - bot.b.cx));
          yield;
          continue;
        }
        // Time the stomp right when RC-Car Evil Levi crosses the Button center!
        const lead = 34;
        if (
          levi.awake &&
          ((levi.dir > 0 && levi.x > padX - lead - 16 && levi.x < padX - lead + 14) ||
            (levi.dir < 0 && levi.x > padX + lead - 14 && levi.x < padX + lead + 16))
        ) {
          yield* bot.hopTo(padX);
        } else {
          yield* dodgeLevi();
        }
        yield;
      }
    }

    yield* bot.idle(0.2);
    yield* bot.go(gateX + 160 + slot * 16, { tol: 12, max: 8 });
  },
});

/**
 * Rearguard Detail (Multi #4 — { throw, hold, teams }):
 * A Shy ghost chases from the left while SinkPad(s) (1 with `linger: 4.0` at 2–3p; 2 with `linger: 0.45` at 4–7p)
 * lift `MidGate`, exposing a horizontal Orange Sun Laser (`y - 20, team: 0, off: done`) + 1.5t buffer + Sleeping
 * Evil Levi (5t zone, safely outside SinkPad jump wake radius!) + latched `done` + Retractable Laser Wall (`Mover`
 * sinks flush into the floor on `done`!) so the backward-facing Carrier+Looker pair walks 100% flat without jumping!
 */
export const rearguardDetail = (): Room => ({
  lay(b, r) {
    b.uses('throw').uses('teams');
    const twoPads = b.n >= 4;
    const startX = b.x;

    // Staging bank before Shy wakes
    b.flat(2).flatPx(crowd(b.n, 1));
    const wakeX = b.x - 16;
    b.mark(r('wake'), -16);
    b.add(Sign, { x: wakeX - 2.6 * TILE, y: b.y - 2.8 * TILE, text: 'EYES IN THE BACK!' });
    b.add(Sign, { x: b.x + 0.3 * TILE, y: b.y - 2.6 * TILE, text: twoPads ? 'BOTH AGENTS ON PADS!' : 'HOLD THE GATE!' });

    // SinkPad(s) well outside Sleeping Levi's wake radius!
    // Narrow 52px pad with gentle 12px/s initial sink lets Carrier+Looker stride straight across (<1.5px dip < 2px lip!)
    if (!twoPads) {
      placeSinkPad(b, 52, r('p0'), { linger: 4.0, sinkSpeed: 12, perRider: 0, riseSpeed: 180, until: r('done') });
    } else {
      placeSinkPad(b, 52, r('p0'), { linger: 0.45, sinkSpeed: 14, perRider: 0, riseSpeed: 220, until: r('done') });
      b.flat(1.3);
      placeSinkPad(b, 52, r('p1'), { linger: 0.45, sinkSpeed: 14, perRider: 0, riseSpeed: 220, until: r('done') });
    }

    // Carrier staging zone + MidGate
    b.flat(1.6).mark(r('stage'), -28);
    const gateExpr = twoPads ? `${r('p0')} & ${r('p1')} | ${r('done')}` : `${r('p0')} | ${r('done')}`;
    gate(b, gateExpr, r('midGate'), { speed: 420, returnSpeed: 380 });

    // 1.5t buffer + 5t Sleeping Evil Levi zone (100% flat!)
    b.flat(1.5);
    const leviX = b.x;
    b.mark(r('levi'));
    b.add(Sign, { x: leviX + 0.6 * TILE, y: b.y - 2.6 * TILE, text: "SHHH... DON'T WAKE LEVI!" });
    b.add(EvilLevi, { x: leviX, to: leviX + 5 * TILE, y: b.y, sleep: true });
    b.flat(5.0).flat(0.2);

    // Latched `done` button + Retractable Laser Wall (sinks flush into floor on `done`!)
    button(b, r('done'), 1, { latch: true, w: 56 });
    b.flat(0.4).mark(r('wall'));
    b.add(Sign, { x: b.x - 0.5 * TILE, y: b.y - 4.0 * TILE, text: 'HOLD THE LINE!' });
    const wallH = 120;
    b.add(Mover, { x: b.x, y: b.y - wallH, w: 40, h: wallH, dy: wallH, when: r('done'), stay: true, look: 'wall', speed: 210 });
    b.add(Laser, { x: b.x - 4, y: b.y - 20, aim: 'left', team: 0, range: b.x - startX + 80, off: r('done') });
    b.flat(1.0);
    const endAt = b.x + 6;
    b.mark(r('end'), 6);
    b.add(Shy, { x: wakeX - 150, startAt: wakeX, endAt, y: b.y, speed: 440, sight: 900 });
    b.flat(2.5).flatPx(crowd(b.n, 1));
  },

  *solve(bot, r) {
    const { n, slot, w } = bot;
    const twoPads = n >= 4;
    const suns = slotsOf(n, 0);
    const moons = slotsOf(n, 1);
    const wakeX = bot.at(r('wake'));
    const stageX = bot.at(r('stage'));
    const midGateX = bot.at(r('midGate'));
    const doneX = bot.at(r('done'));
    const wallX = bot.at(r('wall'));
    const endX = bot.at(r('end'));
    const floor = bot.floorAt(r('done'));
    const pad0 = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p0'))!;
    const pad1 = twoPads ? w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))! : null;
    const midGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - midGateX) < 8)!;
    const retWall = w.entities.find((e): e is Mover => e instanceof Mover && e.props.look === 'wall' && Math.abs(e.props.x - wallX) < 6)!;

    // Pick Carrier (frontmost Sun) & Looker (frontmost Moon)
    const carrierSlot = suns[suns.length - 1];
    const lookerSlot = moons[moons.length - 1];
    const others = Array.from({ length: n }, (_, i) => i).filter((s) => s !== carrierSlot && s !== lookerSlot);
    const holder1Slot = twoPads ? (others.find((s) => s % 2 === 0) ?? others[others.length - 1]) : -1;
    const holder0Slot = twoPads ? others.find((s) => s !== holder1Slot)! : -1;
    const extraSlots = others.filter((s) => s !== holder0Slot && s !== holder1Slot);

    const carrier = w.players[carrierSlot];
    const looker = w.players[lookerSlot];
    const done = () => bot.on(r('done'));
    const wallFlush = () => retWall.slab.y >= floor - 2;
    const allPastEnd = () => w.players.every((p) => !p.present || p.body.x > endX);

    // Line up BEFORE `wakeX` with Looker immediately in front of Carrier so Carrier scoops Looker facing LEFT!
    const order = [lookerSlot, carrierSlot, ...(twoPads ? [holder1Slot, holder0Slot] : []), ...extraSlots];
    yield* bot.lineUp(wakeX - 18, order, 36);

    if (slot === lookerSlot) {
      while (bot.p.facing > 0) { bot.left = true; yield; }
    }
    yield* bot.sync();

    if (slot === carrierSlot) {
      // Scoop backward-facing Looker onto head!
      while (bot.p.facing < 0) { bot.right = true; yield; }
      while (!bot.p.holding) {
        if (looker.body.x - bot.b.right > 6) { bot.right = true; yield; }
        else yield* bot.press();
      }
      yield* bot.sync();

      // Stride straight across SinkPad(s) onto solid ground at `stageX` (shielding Orange Laser at y = 0!)
      yield* bot.walk(stageX);
      yield* bot.until(() => midGate.slab.bottom < floor - 76);
      // Walk 100% FLAT (ZERO jumps!) through Sleeping Levi zone onto `done`!
      const carrierEnd = endX + (n - 1) * 34 + 28;
      yield* bot.walk(doneX);
      yield* bot.until(() => done() && wallFlush());
      yield* bot.walk(carrierEnd);
      yield* bot.until(allPastEnd);
      yield* bot.until(() => !bot.p.holding);
    } else if (slot === lookerSlot) {
      yield* bot.until(() => bot.p.heldBy !== null);
      yield* bot.sync();
      yield* bot.until(() => (allPastEnd() && bot.b.cx > endX + 24) || !bot.p.heldBy);
      while (bot.p.heldBy) { bot.jump = w.ticks % 6 < 3; yield; }
      while (!bot.p.grounded) { bot.right = true; yield; }
    } else if (slot === holder0Slot || slot === holder1Slot) {
      yield* bot.until(() => !!carrier.holding);
      yield* bot.sync();
      const myPad = slot === holder0Slot ? pad0 : pad1!;
      // Wait until Carrier is firmly grounded at `stageX` shielding the Orange Laser before opening MidGate!
      yield* bot.until(() => done() || (carrier.body.cx >= stageX - 12 && carrier.grounded && carrier.body.bottom === floor));
      if (!done()) {
        // Use `go` to reach our SinkPad (hops cleanly over pad0 lip if holder1 crosses pad0!)
        yield* bot.go(myPad.pad.cx, { tol: 6, max: 3 });
        yield* holdSinkPad(bot, myPad, done);
      }
      // Done latched! Wait for pads to lock flush and Retractable Wall to sink flush, then walk 100% FLAT!
      // Front-most holder walks further right so rear teammates never queue behind them left of `endX`!
      yield* bot.until(() => wallFlush() && pad0.sunk < 0.05 && (!pad1 || pad1.sunk < 0.05));
      const holderEnd = endX + (n - (slot === holder1Slot ? 2 : 3)) * 34 + 28;
      yield* bot.walk(holderEnd);
      yield* bot.until(allPastEnd);
    } else {
      yield* bot.until(() => !!carrier.holding);
      yield* bot.sync();
      const extraIdx = extraSlots.indexOf(slot);
      if (!twoPads) {
        // 3p spare Sun: follow smoothly behind Carrier across p0 -> MidGate -> Sleeping Levi -> past wall!
        yield* bot.until(() => carrier.body.cx > stageX - 20);
        yield* bot.walk(stageX - 38);
        yield* bot.until(() => midGate.slab.bottom < floor - 76);
        yield* bot.until(() => carrier.body.cx > midGateX + 48);
        yield* bot.walk(doneX - 38);
        yield* bot.until(wallFlush);
        yield* bot.walk(endX + 42);
        yield* bot.until(allPastEnd);
      } else {
        // 5-7p extras: shelter behind pad0 until `done`, locked pads, and flush wall, then walk 100% FLAT!
        yield* bot.until(() => done() && wallFlush() && pad0.sunk < 0.05 && (!pad1 || pad1.sunk < 0.05));
        yield* bot.idle(0.18 + extraIdx * 0.16);
        const extraEnd = endX + 34 + (extraSlots.length - 1 - extraIdx) * 34;
        yield* bot.walk(extraEnd);
        yield* bot.until(allPastEnd);
      }
    }

    yield* bot.idle(0.2);
  },
});

/**
 * Changing of the Guard (Finale, Multi #5 — { teams, ride }):
 * - 2–3p Single-Deck VIP Swap: 8.5t Sun bridge under 3 Blue Moon Lasers -> Mid-Island (`need: 2`, VIP SWAP!) ->
 *   8.5t Moon bridge under 3 Orange Sun Lasers (+ two-half rescue Mover bridge on `fin` for 3p spare Sun).
 * - 4–7p Dual-Deck Double-Escort: always-on Updraft splits into Upper Deck (Sun bridge + Blue Moon lasers -> swap ->
 *   Moon bridge + Orange Sun lasers, `uN = upperPairs * 2`, plus spare Sun rescue bridge) and Lower Deck
 *   (Moon bridge + Orange Sun lasers -> swap -> Sun bridge + Blue Moon lasers, `lN = lowerPairs * 2`) with
 *   synchronized Mid-Gates (`uMid & lMid`) and Exit Gates (`uFin & lFin`)!
 */
export const changingOfTheGuard = (): Room => {
  const LEG = 8.5;
  const DECK_H = 280; // 7.0t above Lower floor

  /** Helper: add 3 evenly-spaced ceiling lasers over a bridge of width `LEG * TILE`. */
  const addCeilingLasers = (
    b: Parameters<Room['lay']>[0],
    x0: number,
    y: number,
    team: Team,
    off: string,
  ) => {
    for (const frac of [1.8, 4.25, 6.7]) {
      b.add(Laser, { x: x0 + frac * TILE, y, aim: 'down', team, off });
    }
  };

  /** Helper: add a two-half rescue Mover bridge tucked cleanly inside Mid-Island and Far Bank. */
  const addRescueBridge = (b: Parameters<Room['lay']>[0], x0: number, y: number, when: string) => {
    const half = (LEG / 2) * TILE;
    b.add(Mover, { x: x0 - half, y: y + 1, w: half, h: 20, dx: half, when, stay: true, speed: 460, slick: true, look: 'platform' });
    b.add(Mover, { x: x0 + LEG * TILE, y: y + 1, w: half, h: 20, dx: -half, when, stay: true, speed: 460, slick: true, look: 'platform' });
  };

  return {
    lay(b, r) {
      b.uses('teams');
      const dual = b.n >= 4;
      const hasSpareSun = b.n % 2 === 1;

      if (!dual) {
        // --- 2–3p Single-Deck VIP Swap ---
        b.flat(2).flatPx(Math.ceil(b.n / 2) * 90 + 60).mark(r('leg1'));
        const leg1X = b.x;
        b.add(Sign, { x: leg1X + 2.2 * TILE, y: b.y - 3.0 * TILE, text: 'PROTECT THE VIP!' });
        b.add(Escort, { x: leg1X + LEG * TILE / 2, y: b.y, mode: 'ride' });
        b.add(TeamBlock, { x: leg1X, y: b.y, w: LEG * TILE, h: 24, team: 0 });
        addCeilingLasers(b, leg1X, b.y - 5.5 * TILE, 1, r('mid'));
        b.gap(LEG);

        // Mid-Island (6.5t wide)
        b.mark(r('midL')).flat(1.0);
        b.add(Sign, { x: b.x + 0.3 * TILE, y: b.y - 2.8 * TILE, text: 'SWITCH SHIFTS!' });
        button(b, r('mid'), 2, { latch: true, w: 84 });
        b.flat(1.6);
        gate(b, r('mid'), r('midGate'), { stay: true });
        b.flat(1.0).mark(r('leg2'));

        // Leg 2: 8.5t Moon bridge + 3 Orange Sun Lasers (+ rescue Mover bridge on `fin` for 3p spare Sun)
        const leg2X = b.x;
        b.add(Sign, { x: leg2X + 1.8 * TILE, y: b.y - 3.0 * TILE, text: 'MY TURN TO SHIELD!' });
        b.add(Escort, { x: leg2X + LEG * TILE / 2, y: b.y, mode: 'cover' });
        b.add(TeamBlock, { x: leg2X, y: b.y, w: LEG * TILE, h: 24, team: 1 });
        addCeilingLasers(b, leg2X, b.y - 5.5 * TILE, 0, r('fin'));
        if (hasSpareSun) addRescueBridge(b, leg2X, b.y, r('fin'));
        b.gap(LEG);

        // Far Bank (5.5t wide) + sleek VIP ice slide past the final exit gate!
        b.mark(r('farL')).flat(1.2);
        button(b, r('fin'), 2, { latch: true, w: 84 });
        b.flat(1.4);
        gate(b, r('fin'), r('endGate'), { stay: true });
        b.add(Sign, { x: b.x + 0.2 * TILE, y: b.y - 2.6 * TILE, text: 'EXTRACTION COMPLETE!' });
        b.add(Ice, { x: b.x + 0.2 * TILE, y: b.y, w: 2.0 * TILE });
        b.flat(2.5);
        return;
      }

      // --- 4–7p Dual-Deck Double-Escort ---
      const totalPairs = Math.floor(b.n / 2);
      const upperPairs = Math.ceil(totalPairs / 2);
      const lowerPairs = Math.floor(totalPairs / 2);
      const uN = upperPairs * 2;
      const lN = lowerPairs * 2;
      const stageW = upperPairs >= 2 ? 7.6 : 5.4;
      const midW = upperPairs >= 2 ? 7.6 : 6.2;
      const farW = upperPairs >= 2 ? 6.8 : 5.6;
      const y0 = b.y;
      const yU = y0 - DECK_H;

      // Entrance + always-on Updraft (2.0t wide so Lower Deck strides cleanly underneath while Upper Deck floats up!)
      b.flat(3.5).flatPx(crowd(b.n, 1)).mark(r('up'));
      b.add(Sign, { x: b.x - 2.6 * TILE, y: y0 - 3.6 * TILE, text: 'SPLIT DETAIL: AIR & GROUND!' });
      b.add(Updraft, { x: b.x, y: y0, w: 2.0 * TILE, h: 8.2 * TILE });
      b.flat(2.0);

      // Staging shelf (Lower at y0, Upper at yU = y0 - 280, slab thickness 64px -> bottom at y0 - 216)
      b.mark(r('stage'));
      b.block(0, DECK_H / TILE, stageW, 64 / TILE);
      b.flat(stageW);

      // Leg 1 (8.5t)
      const leg1X = b.x;
      b.mark(r('leg1'));
      // Lower Deck Leg 1: Moon Bridge (team: 1) + 3 Orange Sun Lasers (team: 0, off: lMid)
      b.add(TeamBlock, { x: leg1X, y: y0, w: LEG * TILE, h: 24, team: 1 });
      addCeilingLasers(b, leg1X, y0 - 180, 0, r('lMid'));
      // Upper Deck Leg 1: Divider + Spikes (no falling onto Lower Deck!) + Sun Bridge (team: 0) + 3 Blue Moon Lasers (team: 1, off: uMid)
      b.block(0, 232 / TILE, LEG, 16 / TILE);
      b.add(Spikes, { x: leg1X + 4, y: y0 - 254, w: LEG * TILE - 8 });
      b.add(TeamBlock, { x: leg1X, y: yU, w: LEG * TILE, h: 24, team: 0 });
      addCeilingLasers(b, leg1X, yU - 200, 1, r('uMid'));
      b.gap(LEG);

      // Mid-Island (both decks) + synchronized Mid-Gates (`uMid & lMid`)
      const midX = b.x;
      b.mark(r('midL'));
      const lMidW = Math.max(84, lN * 36 + 12);
      const uMidW = Math.max(84, uN * 36 + 12);
      const midGateOffset = (midW - 1.8) * TILE;
      const midSync = `${r('uMid')} & ${r('lMid')}`;

      // Lower Mid-Island
      b.add(Sign, { x: midX + 0.9 * TILE, y: y0 - 2.6 * TILE, text: 'BRAVO TEAM: SWAP!' });
      b.add(Button, { x: midX + 36, y: y0, w: lMidW, emits: r('lMid'), need: lN, latch: true });
      b.mark(r('lMid'), 36 + lMidW / 2);
      b.block(midGateOffset / TILE, 216 / TILE, 0.8, (216 - 120) / TILE);
      b.add(Mover, { x: midX + midGateOffset, y: y0 - 120, w: 32, h: 120, dy: -114, when: midSync, stay: true, look: 'gate', speed: 380 });

      // Upper Mid-Island
      b.block(0, DECK_H / TILE, midW, 64 / TILE);
      b.add(Sign, { x: midX + 0.9 * TILE, y: yU - 2.6 * TILE, text: 'ALPHA TEAM: SWAP!' });
      b.add(Button, { x: midX + 36, y: yU, w: uMidW, emits: r('uMid'), need: uN, latch: true });
      b.mark(r('uMid'), 36 + uMidW / 2);
      b.block(midGateOffset / TILE, (DECK_H + 1200) / TILE, 0.8, (1200 - 120) / TILE);
      b.add(Mover, { x: midX + midGateOffset, y: yU - 120, w: 32, h: 120, dy: -114, when: midSync, stay: true, look: 'gate', speed: 380 });
      b.mark(r('midGate'), midGateOffset + 16);
      b.flat(midW);

      // Leg 2 (8.5t)
      const leg2X = b.x;
      b.mark(r('leg2'));
      // Lower Deck Leg 2: Sun Bridge (team: 0) + 3 Blue Moon Lasers (team: 1, off: lFin)
      b.add(TeamBlock, { x: leg2X, y: y0, w: LEG * TILE, h: 24, team: 0 });
      addCeilingLasers(b, leg2X, y0 - 180, 1, r('lFin'));
      // Upper Deck Leg 2: Divider + Spikes + Moon Bridge (team: 1) + 3 Orange Sun Lasers (team: 0, off: uFin) + rescue Mover bridge
      b.block(0, 232 / TILE, LEG, 16 / TILE);
      b.add(Spikes, { x: leg2X + 4, y: y0 - 254, w: LEG * TILE - 8 });
      b.add(TeamBlock, { x: leg2X, y: yU, w: LEG * TILE, h: 24, team: 1 });
      addCeilingLasers(b, leg2X, yU - 200, 0, r('uFin'));
      if (hasSpareSun) addRescueBridge(b, leg2X, yU, r('uFin'));
      b.gap(LEG);

      // Far Bank (both decks) + synchronized Exit Gates (`uFin & lFin`)
      const farX = b.x;
      b.mark(r('farL'));
      const lFinW = Math.max(84, lN * 36 + 12);
      const uFinW = Math.max(84, uN * 36 + 12);
      const finGateOffset = (farW - 1.4) * TILE;
      const finSync = `${r('uFin')} & ${r('lFin')}`;

      // Lower Far Bank
      b.add(Button, { x: farX + 36, y: y0, w: lFinW, emits: r('lFin'), need: lN, latch: true });
      b.mark(r('lFin'), 36 + lFinW / 2);
      b.block(finGateOffset / TILE, 216 / TILE, 0.8, (216 - 120) / TILE);
      b.add(Mover, { x: farX + finGateOffset, y: y0 - 120, w: 32, h: 120, dy: -114, when: finSync, stay: true, look: 'gate', speed: 380 });

      // Upper Far Bank
      b.block(0, DECK_H / TILE, farW, 64 / TILE);
      b.add(Button, { x: farX + 36, y: yU, w: uFinW, emits: r('uFin'), need: uN, latch: true });
      b.mark(r('uFin'), 36 + uFinW / 2);
      b.block(finGateOffset / TILE, (DECK_H + 1200) / TILE, 0.8, (1200 - 120) / TILE);
      b.add(Mover, { x: farX + finGateOffset, y: yU - 120, w: 32, h: 120, dy: -114, when: finSync, stay: true, look: 'gate', speed: 380 });
      b.mark(r('endGate'), finGateOffset + 16);
      b.flat(farW);

      // Rejoin drop shelf + slow-motion parachute extraction bubble when both decks clear!
      b.add(Sign, { x: b.x + 0.4 * TILE, y: yU - 2.6 * TILE, text: 'EXTRACTION COMPLETE!' });
      b.add(MoonZone, { x: b.x, y: yU - 1.5 * TILE, w: 3.4 * TILE, h: (DECK_H / TILE + 1.5) * TILE, gravity: 0.44, when: finSync });
      b.block(0.4, 3.5, 2.0, 0.45, true);
      b.flat(3.5);
    },

    *solve(bot, r) {
      const { n, slot, w } = bot;
      const dual = n >= 4;
      const hasSpareSun = n % 2 === 1;
      const suns = slotsOf(n, 0);
      const moons = slotsOf(n, 1);
      const floor = bot.floorAt(r('leg1'));
      const leg1X = bot.at(r('leg1'));
      const midLX = bot.at(r('midL'));
      const leg2X = bot.at(r('leg2'));
      const endGateX = bot.at(r('endGate'));

      /** Helper: mount `carrierSlot` from `side` and stay dead-center perched until `done()`. */
      const rideAcross = function* (carrierSlot: number, side: number, done: () => boolean, dismountDir: number, deckY: number): Script {
        const carrier = w.players[carrierSlot];
        yield* bot.mount(carrierSlot, side);
        bot.perched = true;
        // Center tightly within 3px of carrier so ceiling lasers are 100% shielded!
        while (!(done() && Math.abs(carrier.body.vx) < 8)) {
          const d = carrier.body.cx - bot.b.cx;
          if (Math.abs(d) > 3 && Math.abs(carrier.body.vx) < 20) bot.steer(Math.sign(d));
          yield;
        }
        bot.perched = false;
        while (bot.b.bottom < deckY - 1) {
          bot.steer(dismountDir);
          yield;
        }
        yield* bot.idle(0.1);
      };

      /** Helper: stand at `startX`, wait for `riderSlot` to perch dead-center on head, walk to `targetX`, wait for dismount. */
      const carryAcross = function* (
        riderSlot: number,
        startX: number,
        targetX: number,
        deckY: number,
        delay = 0,
      ): Script {
        const rider = w.players[riderSlot];
        yield* bot.walk(startX);
        const centered = () =>
          rider.grounded &&
          Math.abs(rider.body.bottom - bot.b.y) <= 2 &&
          Math.abs(rider.body.cx - bot.b.cx) < 5 &&
          Math.abs(rider.body.vx) < 20;
        yield* bot.until(centered);
        yield* bot.idle(0.18 + delay);
        yield* bot.walk(targetX);
        yield* bot.until(() => rider.body.bottom >= deckY - 1 && w.physics.ridersOf(bot.b).length === 0);
        yield* bot.idle(0.12);
      };

      if (!dual) {
        // --- 2–3p Single-Deck VIP Swap ---
        const sunSlot = suns[suns.length - 1];
        const moonSlot = moons[0];
        const spareSlot = hasSpareSun ? suns[0] : -1;
        const midX = bot.at(r('mid'));
        const finX = bot.at(r('fin'));
        const midGateX = bot.at(r('midGate'));
        const midGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - midGateX) < 8)!;
        const endGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - endGateX) < 8)!;

        const order = hasSpareSun ? [sunSlot, moonSlot, spareSlot] : [sunSlot, moonSlot];
        yield* bot.lineUp(leg1X - 44, order, 48);

        if (slot === spareSlot) {
          // 3p Spare Sun: wait before Leg 1 until `mid` latches (Blue Lasers OFF!), cross to Mid-Island!
          yield* bot.hold(leg1X - 48, () => bot.on(r('mid')));
          yield* bot.idle(0.2);
          yield* bot.walk(midX);
          yield* bot.until(() => midGate.slab.bottom < floor - 70);
          // Wait at right edge of Mid-Island until Pair 0 launches, then wait for `fin` (Rescue Bridge + Orange Lasers OFF!)
          yield* bot.until(() => w.players[sunSlot].body.cx > leg2X - 20 && w.players[moonSlot].body.cx > leg2X - 20);
          yield* bot.walk(leg2X - 38);
          yield* bot.until(() => bot.on(r('fin')));
          yield* bot.idle(0.6);
          yield* bot.walk(finX);
          yield* bot.until(() => endGate.slab.bottom < floor - 70);
          yield* bot.go(endGateX + 90 + slot * 20, { tol: 12, max: 5 });
          return;
        }

        // Leg 1: Sun carries Moon across Sun Bridge under Blue Moon Lasers onto `mid`!
        if (slot === sunSlot) {
          yield* carryAcross(moonSlot, leg1X - 44, midX, floor);
        } else {
          yield* rideAcross(sunSlot, -1, () => bot.b.cx >= midX - 18 && bot.on(r('mid')), 1, floor);
        }

        // Wait for Mid-Gate open (and 3p Spare Sun to arrive on Mid-Island!)
        yield* bot.until(() => midGate.slab.bottom < floor - 70 && (!hasSpareSun || w.players[spareSlot].body.cx > midLX + 10));

        // Leg 2 (VIP SWAP!): Moon carries Sun across Moon Bridge under Orange Sun Lasers onto `fin`!
        if (slot === moonSlot) {
          yield* carryAcross(sunSlot, leg2X - 40, finX, floor);
        } else {
          yield* rideAcross(moonSlot, -1, () => bot.b.cx >= finX - 18 && bot.on(r('fin')), 1, floor);
        }

        yield* bot.until(() => endGate.slab.bottom < floor - 70);
        yield* bot.go(endGateX + 90 + slot * 20, { tol: 12, max: 5 });
        return;
      }

      // --- 4–7p Dual-Deck Double-Escort ---
      const y0 = floor;
      const yU = floor - DECK_H;
      const upX = bot.at(r('up'));
      const stageX = bot.at(r('stage'));
      const uMidX = bot.at(r('uMid'));
      const lMidX = bot.at(r('lMid'));
      const uFinX = bot.at(r('uFin'));
      const lFinX = bot.at(r('lFin'));
      const midGateX = bot.at(r('midGate'));
      const totalPairs = Math.floor(n / 2);
      const spareSlot = hasSpareSun ? suns[0] : -1;

      const pairs: [number, number][] = [];
      for (let i = 0; i < totalPairs; i++) {
        pairs.push([suns[suns.length - 1 - i], moons[moons.length - 1 - i]]);
      }
      const lowerPairs = Math.floor(totalPairs / 2);
      const lPairs = pairs.slice(0, lowerPairs);
      const uPairs = pairs.slice(lowerPairs);

      const isSpare = slot === spareSlot;
      const uPairIdx = uPairs.findIndex(([s, m]) => s === slot || m === slot);
      const lPairIdx = lPairs.findIndex(([s, m]) => s === slot || m === slot);
      const isUpper = isSpare || uPairIdx >= 0;

      const uMidGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - midGateX) < 8 && e.props.y < y0 - 150)!;
      const lMidGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - midGateX) < 8 && e.props.y >= y0 - 150)!;
      const uEndGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - endGateX) < 8 && e.props.y < y0 - 150)!;
      const lEndGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - endGateX) < 8 && e.props.y >= y0 - 150)!;

      const lowerOrder = lPairs.flatMap(([s, m]) => [m, s]);
      const upperOrder = [...uPairs.flatMap(([s, m]) => [s, m]), ...(hasSpareSun ? [spareSlot] : [])];

      if (!isUpper) {
        // Lower Deck goes first in strict order (`lMoon` then `lSun`) so they never shuffle back into the Updraft!
        const lRank = lowerOrder.indexOf(slot);
        if (lRank > 0) yield* bot.until(() => w.players[lowerOrder[lRank - 1]].body.cx > stageX + 20);
        yield* bot.go(upX - 16, { tol: 10, max: 4 });
        while (bot.b.cx < stageX + 30) { bot.right = true; yield; }
        yield* bot.until(() => bot.p.grounded && bot.b.bottom === y0);
        yield* bot.walk(leg1X - 44 - lRank * 52);
      } else {
        // Upper Deck waits calmly well left of the Updraft until Lower Deck clears past it, then ascends strictly one-by-one in `upperOrder`!
        const myRank = upperOrder.indexOf(slot);
        const holdX = upX - 88 - myRank * 36;
        const prevUpper = myRank > 0 ? w.players[upperOrder[myRank - 1]] : null;
        const myTurn = () =>
          lowerOrder.every((s) => w.players[s].body.cx > stageX + 20) &&
          (!prevUpper || (prevUpper.body.cx >= stageX + 40 && prevUpper.body.bottom <= yU + 2 && prevUpper.grounded));
        while (!myTurn()) {
          if (bot.b.cx > holdX + 8) bot.left = true;
          else if (bot.b.cx < holdX - 18) bot.right = true;
          yield;
        }
        // Hop cleanly past any waiting Upper teammates up to the Updraft edge, then float up to Upper Staging Shelf!
        yield* bot.go(upX - 18, { tol: 10, max: 3 });
        while (bot.b.bottom > yU + 2 || bot.b.cx < stageX + 18 || !bot.p.grounded) {
          if (bot.b.bottom <= yU - 4) {
            bot.right = true;
          } else if (bot.b.cx < upX + 26) {
            bot.right = true;
          } else if (bot.b.cx > upX + 2.0 * TILE - 18) {
            bot.left = true;
          }
          yield;
        }
        // Walk directly to our exact staging slot (front-most arrived first -> zero crowding, zero walking back!)
        const upperTarget = isSpare
          ? stageX + 34
          : leg1X - 44 - uPairIdx * 108 - (slot === uPairs[uPairIdx][1] ? 48 : 0);
        yield* bot.walk(upperTarget);
      }
      yield* bot.sync();

      // --- Spare Sun on Upper Deck (5p/7p) ---
      if (isSpare) {
        yield* bot.until(() => bot.on(r('uMid')));
        yield* bot.idle(0.2);
        yield* bot.walk(midLX + 34);
        yield* bot.until(() => uMidGate.slab.bottom < yU - 70);
        yield* bot.until(() => uPairs.every(([s, m]) => w.players[s].body.cx > leg2X - 40 && w.players[m].body.cx > leg2X - 40));
        yield* bot.walk(leg2X - 38);
        yield* bot.until(() => bot.on(r('uFin')));
        yield* bot.idle(0.6);
        yield* bot.walk(uFinX);
        yield* bot.until(() => uEndGate.slab.bottom < yU - 70);
        yield* bot.go(endGateX + 160 + slot * 14, { tol: 12, max: 8 });
        return;
      }

      // --- Paired Players (Upper or Lower Deck) ---
      if (isUpper) {
        const [mySun, myMoon] = uPairs[uPairIdx];
        const uMidSpot = uPairs.length === 1 ? uMidX : uMidX + (uPairIdx === 0 ? 34 : -34);
        const start1X = leg1X - 44 - uPairIdx * 108;

        // Upper Leg 1: Sun carries Moon across Sun Bridge under Blue Moon Lasers!
        if (slot === mySun) {
          yield* carryAcross(myMoon, start1X, uMidSpot, yU, uPairIdx * 0.65);
        } else {
          yield* rideAcross(mySun, -1, () => bot.b.cx >= uMidSpot - 16 && bot.on(r('uMid')), uPairIdx === 0 ? 1 : -1, yU);
        }

        // Wait for synchronized Mid-Gates (`uMid & lMid`) AND Spare Sun onto Mid-Island!
        yield* bot.until(() => uMidGate.slab.bottom < yU - 70 && (!hasSpareSun || w.players[spareSlot].body.cx > midLX + 14));

        // Upper Leg 2 (VIP SWAP!): Moon carries Sun across Moon Bridge under Orange Sun Lasers!
        const start2X = leg2X - 40 - uPairIdx * 104;
        const uFinSpot = uPairs.length === 1 ? uFinX : uFinX + (uPairIdx === 0 ? 34 : -34);
        if (slot === myMoon) {
          yield* carryAcross(mySun, start2X, uFinSpot, yU, uPairIdx * 0.65);
        } else {
          yield* rideAcross(myMoon, -1, () => bot.b.cx >= uFinSpot - 16 && bot.on(r('uFin')), uPairIdx === 0 ? 1 : -1, yU);
        }

        yield* bot.until(() => uEndGate.slab.bottom < yU - 70);
        yield* bot.go(endGateX + 160 + slot * 14, { tol: 12, max: 8 });
      } else {
        const [mySun, myMoon] = lPairs[lPairIdx];

        // Lower Leg 1: Moon carries Sun across Moon Bridge under Orange Sun Lasers!
        if (slot === myMoon) {
          yield* carryAcross(mySun, leg1X - 44, lMidX, y0);
        } else {
          yield* rideAcross(myMoon, -1, () => bot.b.cx >= lMidX - 16 && bot.on(r('lMid')), 1, y0);
        }

        // Wait for synchronized Mid-Gates (`uMid & lMid`)!
        yield* bot.until(() => lMidGate.slab.bottom < y0 - 70);

        // Lower Leg 2 (VIP SWAP!): Sun carries Moon across Sun Bridge under Blue Moon Lasers!
        if (slot === mySun) {
          yield* carryAcross(myMoon, leg2X - 40, lFinX, y0);
        } else {
          yield* rideAcross(mySun, -1, () => bot.b.cx >= lFinX - 16 && bot.on(r('lFin')), 1, y0);
        }

        yield* bot.until(() => lEndGate.slab.bottom < y0 - 70);
        yield* bot.go(endGateX + 160 + slot * 14, { tol: 12, max: 8 });
      }
    },
  };
};
