import type { Bot, Script } from '../bots/bot.ts';
import type { Dim } from '../core/body.ts';
import { PLAYER, TILE } from '../core/constants.ts';
import { Ball } from '../entities/ball.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { Cracked } from '../entities/cracked.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Gale } from '../entities/gale.ts';
import { Hoop } from '../entities/hoop.ts';
import { Ice } from '../entities/ice.ts';
import { Laser } from '../entities/laser.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { Mirage, Slab } from '../entities/mirage.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { Portal } from '../entities/portal.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import type { LevelBuilder } from '../level/builder.ts';
import { button, gate } from './parts.ts';
import type { Stretch } from './rifts.ts';

const away = (n: number) => Math.floor(n / 2);
const side = (n: number, d: Dim) => (d ? away(n) : n - away(n));
const RING = 104, R = 22;

function placeSinkPad(
  b: LevelBuilder,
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

/** Finish laying a stretch's side so it always terminates at exact `endX`. */
function finishTo(b: LevelBuilder, endX: number) {
  if (b.x < endX) b.flatPx(endX - b.x);
}

/**
 * Cooperatively pump a pair of hydraulic SinkPads (`pad1 | pad2`) until `done()` is true,
 * never letting either pad sink into spikes. Works for 1, 2, 3, or 4 players on that side.
 */
function* pumpTwinPads(
  bot: Bot,
  pad1: SinkPad,
  pad2: SinkPad,
  floor: number,
  done: () => boolean,
): Script {
  const safeLeft = pad1.props.x - 24 - Math.max(0, bot.role - 1) * 30;
  const safeRight = pad2.pad.right + 22;

  if (bot.n === 1) {
    // Solo pumper: alternate back and forth between pad1 and pad2 with crisp hops!
    let active = pad1;
    while (!done()) {
      if (active.sunk > 0.5) active = active === pad1 ? pad2 : pad1;
      const dest = active.pad.cx;
      const d = dest - bot.b.cx;
      if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      // Hop cleanly out of a sunk pit whenever switching pads
      if (Math.abs(d) > 22 && bot.b.bottom > floor + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
      yield;
    }
  } else if (bot.role === 1) {
    // Left pumper owns pad1: hold pad1 until sunk > 0.46, then step left while right pumper holds pad2!
    let resting = false;
    while (!done()) {
      if (pad1.sunk > 0.46) resting = true;
      if (resting && pad1.sunk < 0.14) resting = false;
      const dest = resting ? pad1.props.x - 24 : pad1.pad.cx;
      const d = dest - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (resting && bot.b.bottom > floor + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
      yield;
    }
  } else if (bot.role === 0) {
    // Right pumper owns pad2: wait right of pad2 until pad1 is sinking, then hold pad2 seamlessly!
    yield* bot.go(safeRight, { tol: 8, max: 3 });
    let resting = true;
    while (!done()) {
      if (resting && (pad1.sunk > 0.32 || !pad1.state.down)) resting = false;
      if (!resting && pad2.sunk > 0.48 && pad1.sunk < 0.25) resting = true;
      if (pad2.sunk > 0.62) resting = true;
      const dest = resting ? safeRight : pad2.pad.cx;
      const d = dest - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (resting && bot.b.bottom > floor + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
      yield;
    }
  } else {
    // Extra teammates (3+ on this side): wait safely left of pad1 so we never overload the pistons!
    yield* bot.hold(safeLeft, done);
  }

  // Hop cleanly off any slightly sunk pad once done() locks them safe.
  if (bot.b.bottom > floor + 2) yield* bot.hopTo(bot.b.cx + 42);
}

/**
 * Push a crate (located in our current dimension) right or left until `done(crate)` holds.
 */
function* pushCrate(bot: Bot, crate: Box['crate'], dir: 1 | -1, done: () => boolean): Script {
  while (!done()) {
    const target = dir > 0 ? crate.x - PLAYER.w / 2 - 2 : crate.right + PLAYER.w / 2 + 2;
    const wrongSide = dir > 0 ? bot.b.cx > crate.cx : bot.b.cx < crate.cx;
    if (wrongSide && bot.p.grounded) {
      yield* bot.hopTo(target);
      continue;
    }
    bot.steer(dir);
    yield;
  }
}

/**
 * Bounce off a Trampoline Crate up through a 2.4t chimney onto a 5.5t loft platform (`loftLeft .. loftRight`).
 */
function* bounceToLoft(
  bot: Bot,
  crate: Box['crate'],
  floor: number,
  loftY: number,
  targetX: number,
  done: () => boolean,
): Script {
  while ((bot.b.bottom > loftY + 4 || !bot.p.grounded) && !done()) {
    if (bot.p.grounded && Math.abs(bot.b.bottom - floor) < 6) {
      // Approach cleanly without pushing the crate out of the chimney!
      const approach = crate.x - 28;
      if (Math.abs(bot.b.cx - approach) > 12) yield* bot.go(approach, { tol: 8, max: 2 });
      bot.jump = true;
      yield;
      for (let t = 0; t < 38 && bot.b.vy > -760 && !done(); t++) {
        bot.jump = bot.b.vy < 0;
        const d = crate.cx - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
    }
    // Ride the -940 launch up the chimney, then steer onto the one-way loft on the upper half of the arc!
    while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
      if (bot.b.bottom <= loftY + 72) {
        const d = targetX - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      } else {
        const d = crate.cx - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
      }
      yield;
    }
    yield;
  }
}

// ============================================================================
// 1. twinPistonsA & twinPistonsB — { rift, hold, ride }
// ============================================================================

/**
 * Twin Pistons A:
 * Dim 1 pumps twin hydraulic SinkPads (`p1 | p2`) to hold Dim 0's 6.0t slick bridge and Toothed Crusher
 * open long enough for Dim 0 to reach Latch `done0`.
 */
export const twinPistonsA = (): Stretch => {
  const W = Math.round(14.4 * TILE);
  return {
    width: () => W,
    lay(b, d, r) {
      const x0 = b.x, floor = b.y, endX = x0 + W;
      const open = `${r('p1')} | ${r('p2')} | ${r('done0')}`;
      if (d === 0) {
        b.sign('WAIT FOR THE\nOTHER SIDE!', 0.4, 3.5);
        b.flat(2.0).mark(r('gap0'));
        const bw = 6.0 * TILE;
        b.add(Mover, {
          x: b.x - bw, y: floor + 1, w: bw, h: 22, dx: bw,
          when: open, speed: 480, returnSpeed: 840, slick: true, look: 'platform',
        });
        b.gap(6.0).flat(1.2);
        gate(b, open, r('crush'), { crush: true, speed: 440, returnSpeed: 380 });
        b.flat(1.0);
        b.sign('THEIR TURN!', -0.1, 3.2);
        button(b, r('done0'), 1, { latch: true, w: 56 });
        finishTo(b, endX);
      } else {
        b.sign('PUMP BOTH PADS!\nSAVE THEM!', 0.6, 3.5);
        b.flat(2.0).mark(r('p1'), 32);
        placeSinkPad(b, 64, r('p1'), { need: 1, depth: 80, sinkSpeed: 38, perRider: 14, riseSpeed: 135, linger: 0.65, until: r('done0') });
        b.flat(0.8).mark(r('p2'), 32);
        placeSinkPad(b, 64, r('p2'), { need: 1, depth: 80, sinkSpeed: 38, perRider: 14, riseSpeed: 135, linger: 0.65, until: r('done0') });
        b.flat(1.4);
        gate(b, r('done0'), r('gate1'), { stay: true });
        finishTo(b, endX);
      }
    },
    *solve(bot, d, _place, r) {
      const done = () => bot.on(r('done0'));
      if (d === 1) {
        const p1 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))!;
        const p2 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p2'))!;
        const floor = bot.floorAt(r('p1'));
        yield* pumpTwinPads(bot, p1, p2, floor, done);
        yield* bot.idle(0.25 + bot.role * 0.08);
        yield* bot.go(bot.at(r('gate1')) + 180 - bot.role * 30, { tol: 12, max: 5 });
      } else {
        const gap0 = bot.at(r('gap0')), doneX = bot.at(r('done0'));
        const bridge = bot.w.entities.find((e): e is Mover => e instanceof Mover && !!e.props.slick && Math.abs(e.props.x + e.props.w - gap0) < 4)!.slab;
        yield* bot.hold(gap0 - 24 - bot.role * 30, () => (bot.on(`${r('p1')} | ${r('p2')}`) && bridge.x >= gap0 - 8) || done());
        yield* bot.idle(bot.role * 0.14);
        yield* bot.go(doneX + 32 - bot.role * 30, { tol: 10, max: 6 });
        yield* bot.until(done);
        yield* bot.idle(0.2);
      }
      yield* bot.sync(true);
    },
  };
};

/**
 * Twin Pistons B:
 * Roles reverse! Dim 0 pumps twin hydraulic SinkPads (`q1 | q2`) to power Dim 1's Updraft over a 4.0t
 * spike pit up a 5.5t sheer cliff to Latch `done1`, then Dim 1 steps safely back down to `rise = 0`.
 */
export const twinPistonsB = (): Stretch => {
  const W = Math.round(14.0 * TILE);
  return {
    width: () => W,
    lay(b, d, r) {
      const x0 = b.x, floor = b.y, endX = x0 + W;
      const power = `${r('q1')} | ${r('q2')} | ${r('done1')}`;
      if (d === 0) {
        b.sign('PAYBACK TIME!\nPUMP!', 0.6, 3.5);
        b.flat(2.0).mark(r('q1'), 32);
        placeSinkPad(b, 64, r('q1'), { need: 1, depth: 80, sinkSpeed: 38, perRider: 14, riseSpeed: 135, linger: 0.65, until: r('done1') });
        b.flat(0.8).mark(r('q2'), 32);
        placeSinkPad(b, 64, r('q2'), { need: 1, depth: 80, sinkSpeed: 38, perRider: 14, riseSpeed: 135, linger: 0.65, until: r('done1') });
        b.flat(1.4);
        gate(b, r('done1'), r('gate0'), { stay: true });
        finishTo(b, endX);
      } else {
        b.sign('RIFT UPDRAFT!\nTO THE SKY!', 0.4, 3.6);
        b.flat(2.0).mark(r('pit1'));
        b.add(Updraft, { x: x0 + 1.9 * TILE, y: floor, w: 4.1 * TILE, h: 7.4 * TILE, when: power, speed: 340 });
        // Magical Rift stardust shimmer crowning the 5.5t mirror summit once Dim 1 claims the cliff!
        b.add(MoonZone, { x: x0 + 5.6 * TILE, y: floor - 8.2 * TILE, w: 4.8 * TILE, h: 3.2 * TILE, gravity: 0.52, when: r('done1') });
        b.spikes(4.0, r('done1'));
        b.rise(5.5).mark(r('cliff1'));
        b.sign('MIRROR SUMMIT', 0.2, 2.6).flat(1.4);
        button(b, r('done1'), 1, { latch: true, w: 56 });
        b.flat(1.0).rise(-2.75).flat(1.4).rise(-2.75);
        finishTo(b, endX);
      }
    },
    *solve(bot, d, _place, r) {
      const done = () => bot.on(r('done1'));
      if (d === 0) {
        const q1 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('q1'))!;
        const q2 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('q2'))!;
        const floor = bot.floorAt(r('q1'));
        yield* pumpTwinPads(bot, q1, q2, floor, done);
        yield* bot.idle(0.25 + bot.role * 0.08);
        yield* bot.go(bot.at(r('gate0')) + 180 - bot.role * 30, { tol: 12, max: 5 });
      } else {
        const pit1 = bot.at(r('pit1')), cliff1 = bot.at(r('cliff1')), doneX = bot.at(r('done1'));
        const floor = bot.floorAt(r('pit1')), cliffY = floor - 5.5 * TILE;
        yield* bot.hold(pit1 - 38 - bot.role * 28, () => bot.on(`${r('q1')} | ${r('q2')}`) || done());
        yield* bot.idle(bot.role * 0.22);
        // Ride the Updraft over the 4.0t spikes up onto the 5.5t sheer cliff!
        while (bot.b.cx < cliff1 + 20 || bot.b.bottom > cliffY + 8) {
          if (bot.b.bottom > cliffY - 12) {
            const shaftMid = pit1 + 1.8 * TILE;
            const dX = shaftMid - bot.b.cx;
            if (Math.abs(dX) > 10) bot.steer(Math.sign(dX));
          } else {
            bot.right = true;
          }
          yield;
        }
        yield* bot.go(doneX + 12, { tol: 10, max: 4 });
        yield* bot.until(done);
        // Step safely back down the terrace to rise = 0!
        yield* bot.go(doneX + 4.8 * TILE - bot.role * 30, { tol: 12, max: 4 });
      }
      yield* bot.sync(true);
    },
  };
};

// ============================================================================
// 2. portalCrate — { rift, crate, hold }
// ============================================================================

/**
 * Portal Crate:
 * Dim 0 pushes a Trampoline Crate onto the Cyan floor Portal -> warps into Dim 1 directly under 2.4t
 * Chimney 1 (5.5t Loft 1: latched at 2-3p, held at 4-7p) -> opens Dim 0 Toothed Gate 1 and powers the
 * Orange return Portal -> Dim 1 pushes the crate back to Dim 0 under Chimney 2 -> Dim 0 bounces onto
 * 5.5t Loft 2 (`need: n >= 5 ? 2 : 1, latch: true`) -> both Exit Gates open!
 */
export const portalCrate = (): Stretch => {
  const W = Math.round(16.4 * TILE);
  return {
    width: () => W,
    lay(b, d, r) {
      const x0 = b.x, floor = b.y, endX = x0 + W;
      const crateNeed = b.n >= 6 ? 2 : 1;
      const loft2Need = b.n >= 5 ? 2 : 1;
      const loft1Power = `${r('loft1')} | ${r('loft2')}`;

      if (d === 0) {
        b.sign('SHIP IT TO\nTHE OTHER SIDE!', 0.4, 3.6);
        b.flat(2.0).mark(r('crate0'));
        b.add(Box, { x: b.x, y: floor, w: 80, h: 60, bouncy: true, need: crateNeed });
        b.flat(3.2).mark(r('cyan0'));
        b.sign('PORTAL OUT ->', -1.2, 2.8);
        b.add(Portal, { x: b.x, y: floor, pair: r('cyan'), kind: 'floor', color: '#38d9a9', accepts: 'cargo' });
        b.flat(1.4);
        gate(b, loft1Power, r('gate1'), { crush: true, speed: 420, returnSpeed: 420 });

        // Zone 2: Orange return portal under 2.4t Chimney 2 (8.4t..10.8t) + 5.5t Loft 2 (10.8t..13.4t) + 1.2t drop chute before Exit Gate 0 (14.6t)
        const z2 = b.x; // 7.4t
        b.block(0, 5.5, 1.0, 0.5); // 7.4t..8.4t ceiling left of Chimney 2
        b.block(3.4, 5.5, 2.6, 0.45, true); // 10.8t..13.4t Loft 2 (one-way so bouncing in is silky smooth!)
        b.sign('LOFT DELIVERY!', 3.6, 7.6);
        const l2W = loft2Need >= 2 ? 84 : 60;
        const l2X = x0 + 11.1 * TILE;
        b.add(Button, { x: l2X, y: floor - 5.5 * TILE, w: l2W, emits: r('loft2'), need: loft2Need, latch: true });
        b.mark(r('loft2'), l2X - z2 + l2W / 2);

        b.flat(2.2).mark(r('orange0'));
        b.sign('<- RETURN PARCEL', -1.3, 2.8);
        b.add(Portal, { x: b.x, y: floor, pair: r('orange'), kind: 'floor', color: '#ff922b', accepts: 'cargo', receiveOnly: true, when: loft1Power });
        b.flat(5.0); // now at 14.6t
        gate(b, r('loft2'), r('exit0'), { stay: true });
        finishTo(b, endX);
      } else {
        // Dim 1: Cyan destination under 2.4t Chimney 1 (3.0t..5.4t) + 5.5t Loft 1 (5.4t..8.8t)
        b.block(0, 5.5, 3.0, 0.5); // 0..3.0t ceiling left of Chimney 1
        b.block(5.4, 5.5, 3.4, 0.45, true); // 5.4t..8.8t Loft 1 (one-way so bouncing in is silky smooth!)
        b.sign(b.n <= 3 ? 'UNLOCKED!\nSEND IT BACK!' : 'HOLD THE GATE!\nSEND IT BACK!', 5.6, 7.8);
        const l1X = x0 + 6.3 * TILE;
        b.add(Button, {
          x: l1X, y: floor - 5.5 * TILE, w: 68, emits: r('loft1'), need: 1,
          latch: b.n <= 3, linger: b.n <= 3 ? 0 : 0.45, until: r('loft2'),
        });
        b.mark(r('loft1'), l1X - x0 + 34);

        b.flat(4.2).mark(r('cyan1'));
        b.sign('PARCEL ARRIVED!\nBOUNCE UP!', -1.4, 2.8);
        b.add(Portal, { x: b.x, y: floor, pair: r('cyan'), kind: 'floor', color: '#38d9a9', accepts: 'cargo', receiveOnly: true });
        b.flat(6.2).mark(r('orange1'));
        b.sign('RETURN TO SENDER', -1.6, 2.8);
        b.add(Portal, { x: b.x, y: floor, pair: r('orange'), kind: 'floor', color: '#ff922b', accepts: 'cargo', when: loft1Power });
        b.flat(4.2); // now at 14.6t
        gate(b, r('loft2'), r('exit1'), { stay: true });
        finishTo(b, endX);
      }
    },
    *solve(bot, d, _place, r) {
      const crateStart = bot.at(r('crate0'));
      const box = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!;
      const crate = box.crate;
      const floor = bot.floorAt(r('crate0')), loftY = floor - 5.5 * TILE;
      const loft1X = bot.at(r('loft1')), loft2X = bot.at(r('loft2'));
      const gate1X = bot.at(r('gate1')), orange0X = bot.at(r('orange0'));
      const done = () => bot.on(r('loft2'));
      const loft2Need = bot.w.n >= 5 ? 2 : 1;

      if (d === 0) {
        // Phase 1: Push Trampoline Crate onto Cyan floor Portal so it warps to Dim 1!
        yield* pushCrate(bot, crate, 1, () => box.dim === 1 || done());

        // Phase 2: Wait for Dim 1 to activate Loft 1 (opening Toothed Gate 1), then enter Zone 2!
        yield* bot.hold(gate1X - 42 - bot.role * 30, () => bot.on(r('loft1')) || done());
        yield* bot.idle(0.18 + bot.role * 0.12);
        yield* bot.go(orange0X - 46 - bot.role * 26, { tol: 10, max: 4 });

        // Phase 3: Wait for Dim 1 to warp the Trampoline Crate back into Dim 0 under Chimney 2!
        yield* bot.hold(orange0X - 64 - bot.role * 28, () => (box.dim === 0 && Math.abs(crate.cx - orange0X) < 56) || done());

        // Phase 4: Bounce `loft2Need` players up Chimney 2 onto Loft 2 to latch `loft2`!
        if (bot.role < loft2Need) {
          yield* bot.idle(bot.role * 0.35);
          const spot2 = loft2X + (bot.role - (loft2Need - 1) / 2) * 32;
          yield* bounceToLoft(bot, crate, floor, loftY, spot2, done);
          while (!done()) {
            const dX = spot2 - bot.b.cx;
            if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
            yield;
          }
          // Drop off the right edge of Loft 2 and walk out!
          while (bot.b.bottom < floor - 4) { bot.right = true; yield; }
        } else {
          yield* bot.hold(orange0X - 104 - (bot.role - loft2Need) * 30, done);
        }
        yield* bot.idle(0.25 + bot.role * 0.08);
        yield* bot.go(bot.at(r('exit0')) + 36 - bot.role * 30, { tol: 12, max: 5 });
      } else {
        const cyan1X = bot.at(r('cyan1')), orange1X = bot.at(r('orange1'));
        // Phase 1: Wait safely left of Chimney 1 until the Trampoline Crate warps into Dim 1!
        const waitLeft = bot.role === 0 ? cyan1X - 66 : cyan1X - 104 - (bot.role - 1) * 30;
        yield* bot.hold(waitLeft, () => box.dim === 1 || done());
        yield* bot.idle(0.15);

        if (bot.role === 0) {
          // Bounce up Chimney 1 onto 5.5t Loft 1, then walk squarely onto `loft1`!
          yield* bounceToLoft(bot, crate, floor, loftY, loft1X, () => bot.on(r('loft1')) || done());
          if (bot.w.n <= 3) {
            // 2-3p: Walk onto `loft1` to latch it, then drop left behind the crate and push it onto Orange Portal!
            while (!bot.on(r('loft1')) && !done()) {
              const dX = loft1X - bot.b.cx;
              if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
              yield;
            }
            while ((bot.b.bottom < floor - 4 || !bot.p.grounded) && !done()) {
              const target = crate.x - 36;
              const dX = target - bot.b.cx;
              if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
              yield;
            }
            yield* bot.idle(0.12);
            yield* pushCrate(bot, crate, 1, () => box.dim === 0 || done());
            yield* bot.hold(orange1X - 40, done);
          } else {
            // 4-7p: Hold Loft 1 steadily until Dim 0 latches Loft 2!
            while (!done()) {
              const dX = loft1X - bot.b.cx;
              if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
              yield;
            }
            while (bot.b.bottom < floor - 4) { bot.right = true; yield; }
          }
        } else {
          // 4-7p ground pushers: wait well left of Chimney 1 until Loft 1 opens Orange Portal, then push crate onto Orange Portal!
          yield* bot.hold(cyan1X - 104 - (bot.role - 1) * 30, () => bot.on(r('loft1')) || done());
          yield* bot.idle(0.15);
          yield* pushCrate(bot, crate, 1, () => box.dim === 0 || done());
          yield* bot.hold(orange1X - 48 - (bot.role - 1) * 28, done);
        }
        yield* bot.idle(0.25 + bot.role * 0.08);
        yield* bot.go(bot.at(r('exit1')) + 36 - bot.role * 30, { tol: 12, max: 5 });
      }
      yield* bot.sync(true);
    },
  };
};

// ============================================================================
// 3. silentKennel — { rift, hold, ride }
// ============================================================================

/**
 * Silent Kennel:
 * Zone 1: Dim 1 pumps twin SinkPads (`p1 | p2`) powering Dim 0's Updraft so Dim 0 floats silently
 * (zero jumps!) over two Sleeping Evil Levis onto a 5.5t catwalk (`open1` latch).
 * Zone 2: Dim 0 overlooks a LeviLauncher + Shutter (`fire`) + RC-Car Evil Levi + Cracked wall.
 * Dim 1 holds `fire` so tennis balls boot RC Levi and smash the Cracked wall, then releases `fire`
 * so the Shutter closes and Dim 0 drops safely down to Latch `done`!
 */
export const silentKennel = (): Stretch => {
  const W = Math.round(17.6 * TILE);
  return {
    width: () => W,
    lay(b, d, r) {
      const x0 = b.x, floor = b.y, endX = x0 + W;
      const upPower = `${r('p1')} | ${r('p2')} | ${r('open1')}`;

      if (d === 0) {
        b.mark(r('entry0'));
        b.sign("SILENT KENNEL!\nDON'T JUMP!", 0.4, 3.6);
        // Zone 1: Two Sleeping Evil Levis + Updraft + sealed 5.5t Catwalk
        b.add(EvilLevi, { x: x0 + 1.6 * TILE, to: x0 + 4.4 * TILE, y: floor, sleep: true, startX: x0 + 2.8 * TILE });
        b.add(EvilLevi, { x: x0 + 3.6 * TILE, to: x0 + 6.1 * TILE, y: floor, sleep: true, startX: x0 + 4.8 * TILE });
        b.add(Updraft, { x: x0 + 3.6 * TILE, y: floor, w: 2.6 * TILE, h: 7.4 * TILE, when: upPower, speed: 340 });
        b.mark(r('shaft0'), 4.9 * TILE);

        // Solid dividing wall (6.2t..7.0t, height 5.5t) + 5.5t Catwalk (6.2t..10.2t)
        b.block(6.2, 5.5, 0.8, 5.5);
        b.block(6.2, 5.5, 4.0, 0.5);
        b.sign('CALL THE SHOT!\nWATCH THE DOG!', 6.4, 7.8);
        b.add(Button, { x: x0 + 7.2 * TILE, y: floor - 5.5 * TILE, w: 56, emits: r('open1'), latch: true });
        b.mark(r('open1'), 7.9 * TILE);
        b.mark(r('perch0'), 9.5 * TILE);

        // Zone 2: LeviLauncher + Shutter (`fire`) + RC-Car Evil Levi + Cracked wall + Latch `done`
        b.sign('TENNIS BALL\nINCOMING!', 9.6, 3.4);
        b.add(LeviLauncher, { x: x0 + 7.1 * TILE, y: floor, dir: 1, range: 9.0 * TILE, every: 1.35, speed: 270, lob: 180 });
        // Lintel above Shutter so gunport looks crisp under the catwalk
        b.block(8.6, 5.0, 0.6, 2.6);
        b.add(Mover, {
          x: x0 + 8.6 * TILE, y: floor - 96, w: 24, h: 96, dy: -90,
          when: `${r('fire')} & !${r('done')}`, look: 'gate', speed: 460, returnSpeed: 460,
        });
        b.add(EvilLevi, { x: x0 + 9.4 * TILE, to: x0 + 13.0 * TILE, y: floor, rc: true, speed: 105, startX: x0 + 11.2 * TILE });
        b.add(Cracked, { x: x0 + 13.2 * TILE, y: floor, w: 36, h: 120 });
        b.block(13.2, 30, 0.9, 27); // seals sky above the 3.0t Cracked wall!
        b.mark(r('crack0'), 13.65 * TILE);

        b.flat(14.8);
        button(b, r('done'), 1, { latch: true, w: 56 });
        finishTo(b, endX);
      } else {
        b.sign('LIFT THEM UP!\nNO NOISE!', 0.6, 3.5);
        b.flat(2.0).mark(r('p1'), 32);
        placeSinkPad(b, 64, r('p1'), { need: 1, depth: 80, sinkSpeed: 38, perRider: 14, riseSpeed: 135, linger: 0.65, until: r('open1') });
        b.flat(0.8).mark(r('p2'), 32);
        placeSinkPad(b, 64, r('p2'), { need: 1, depth: 80, sinkSpeed: 38, perRider: 14, riseSpeed: 135, linger: 0.65, until: r('open1') });
        b.flat(1.4);
        gate(b, r('open1'), r('gate1'), { stay: true });
        b.flat(1.8);
        b.sign('HOLD TO FIRE!\nRELEASE TO STOP!', -1.1, 3.6);
        button(b, r('fire'), 1, { w: 56, until: r('done') });
        // Comedic mirror surprise: a Sleeping Rift Evil Levi napping right by Dim 1's exit gate!
        b.sign("SHHH! RIFT LEVI'S\nNAPPING TOO!", 0.3, 3.4);
        b.add(EvilLevi, { x: b.x + 0.3 * TILE, to: b.x + 2.7 * TILE, y: floor, sleep: true, startX: b.x + 1.5 * TILE });
        b.flat(3.0);
        gate(b, r('done'), r('exit1'), { stay: true });
        finishTo(b, endX);
      }
    },
    *solve(bot, d, _place, r) {
      const open1 = () => bot.on(r('open1'));
      const done = () => bot.on(r('done'));
      const entry0 = bot.at(r('entry0')), floor = bot.floorAt(r('entry0'));
      const crackX = bot.at(r('crack0'));
      const cracked = bot.w.entities.find((e): e is Cracked => e instanceof Cracked && Math.abs(e.props.x + 18 - crackX) < 12)!;
      const rcLevi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && !!e.props.rc && e.props.x > entry0 && e.props.x < crackX)!;
      const launcher = bot.w.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher && e.props.x > entry0 && e.props.x < crackX)!;
      const rangeCleared = () => rcLevi.state.gone && cracked.state.gone;

      if (d === 1) {
        const p1 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))!;
        const p2 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p2'))!;
        const fireX = bot.at(r('fire'));

        // Zone 1: Pump twin SinkPads until Dim 0 floats silently onto `open1`!
        yield* pumpTwinPads(bot, p1, p2, floor, open1);
        yield* bot.idle(0.2 + bot.role * 0.1);

        // Zone 2: Front player holds `fire` until RC Levi is booted AND Cracked wall is smashed, then steps OFF `fire`!
        if (bot.role === 0) {
          yield* bot.go(fireX, { tol: 6, max: 4 });
          yield* bot.hold(fireX, () => rangeCleared() || done());
          // Step cleanly off `fire` so the Shutter slams shut for Dim 0!
          yield* bot.go(fireX - 64, { tol: 8, max: 3 });
          yield* bot.hold(fireX - 64, done);
        } else {
          yield* bot.hold(fireX - 72 - bot.role * 28, done);
        }
        // Tiptoe silently (0 jumps!) past the Sleeping Rift Evil Levi through the open Exit Gate!
        yield* bot.idle(0.35 + bot.role * 0.12);
        const exitGoal = bot.at(r('exit1')) + 64 - bot.role * 30;
        for (let t = 0; t < 240 && bot.b.cx < exitGoal - 6; t++) {
          bot.right = true;
          yield;
        }
      } else {
        const shaft0 = bot.at(r('shaft0')), perch0 = bot.at(r('perch0')), doneX = bot.at(r('done'));
        const catY = floor - 5.5 * TILE;

        // Zone 1: NEVER jump! Tiptoe silently into Updraft and float onto the 5.5t catwalk!
        while (!bot.on(`${r('p1')} | ${r('p2')}`) && !open1()) yield;
        yield* bot.idle(bot.role * 0.35);
        while (bot.b.bottom > catY + 8 || bot.b.cx < entry0 + 6.5 * TILE) {
          if (bot.b.bottom > catY - 12) {
            const dX = shaft0 - bot.b.cx;
            if (Math.abs(dX) > 8) bot.steer(Math.sign(dX));
          } else {
            bot.right = true;
          }
          yield;
        }

        // Wait on the 5.5t observation perch (hitting `open1` along the way!) until range is cleared, Shutter is fully closed, and no tennis balls remain!
        const shutter = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === `${r('fire')} & !${r('done')}`)!;
        const myPerch = perch0 - bot.role * 26;
        while (!rangeCleared() || bot.on(r('fire')) || shutter.slab.y < floor - 97 || launcher.balls.length > 0) {
          const dX = myPerch - bot.b.cx;
          if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
          yield;
        }
        yield* bot.idle(0.18 + bot.role * 0.1);

        // Drop safely off the catwalk into the quiet firing range, walk through the smashed Cracked wall, and latch `done`!
        const goalX = doneX + 42 - bot.role * 30;
        while (bot.b.bottom < floor - 4 || !bot.p.grounded) {
          bot.right = true;
          yield;
        }
        yield* bot.go(goalX, { tol: 12, max: 4 });
        yield* bot.until(done);
        yield* bot.idle(0.2);
      }
      yield* bot.sync(true);
    },
  };
};

// ============================================================================
// 4. portalDunk — { rift, ball, crate, hold }
// ============================================================================

/**
 * Portal Dunk:
 * Dim 1 pushes a Trampoline Crate onto the `set` target pad (`boxes: true, need: n + 1, latch: true`)
 * -> spawns a Beach Ball in Dim 0! Dim 0 holds `lid` (`linger: 2.6` at 2-3p; `need: side0 - 1` at 4-7p)
 * and kicks the Ball into Wall Portal A (`ballX + 3.0t`) -> exits Wall Portal B (`receiveOnly: true`)
 * in Dim 1 -> bounces off the Trampoline Crate at `+5.0t` -> swishes the 5.5t Hoop (`need: n >= 4 ? 2 : 1`)!
 */
export const portalDunk = (): Stretch => {
  const W = Math.round(17.6 * TILE);
  return {
    width: () => W,
    lay(b, d, r) {
      const x0 = b.x, floor = b.y, endX = x0 + W;
      const side0 = side(b.n, 0), side1 = side(b.n, 1);
      const lidNeed = b.n <= 3 ? 1 : Math.max(1, side0 - 1);
      const lidW = Math.max(56, lidNeed * 34 + 12);
      const portalPower = `${r('lid')} | ${r('in')}`;

      if (d === 0) {
        b.sign('OPEN THE PORTAL!', 0.4, 3.5);
        b.flat(1.6);
        button(b, r('lid'), lidNeed, { w: lidW, linger: b.n <= 3 ? 2.6 : 0.35, until: r('in') });
        const ballX = x0 + 7.2 * TILE;
        b.mark(r('ball0'), ballX - b.x);
        b.sign('ALLEY-OOP ->\nKICK THROUGH!', (ballX - b.x) / TILE - 1.6, 3.6);
        b.add(Ball, { x: ballX, y: floor, when: r('set') });

        // Sliding Shutter + Wall Portal A at ballX + 3.0t (centered vertically at floor - 3.6t = floor - 144px)
        b.add(Mover, {
          x: ballX + 2.4 * TILE, y: floor - 4.8 * TILE, w: 18, h: 2.4 * TILE, dy: -2.4 * TILE,
          when: portalPower, look: 'gate', speed: 480, returnSpeed: 480,
        });
        b.sign('CROSS-DIM\nPASS!', (ballX + 2.2 * TILE - b.x) / TILE, 5.4);
        b.add(Portal, {
          x: ballX + 3.0 * TILE, y: floor - 2.4 * TILE, pair: r('dunk'), kind: 'wall',
          color: '#ff6f91', accepts: 'cargo', when: portalPower,
        });

        // Celebratory victory ice runway leading into Exit Gate 0!
        b.add(Ice, { x: x0 + 11.8 * TILE, y: floor, w: 3.6 * TILE });
        finishTo(b, x0 + 15.8 * TILE);
        gate(b, r('in'), r('exit0'), { stay: true });
        finishTo(b, endX);
      } else {
        const portalBX = x0 + 3.2 * TILE;
        const crateTargetCx = portalBX + 5.0 * TILE; // 8.2t
        const crateNeed = Math.max(1, Math.min(2, side1));

        // Trampoline Crate starts at 2.4t..4.8t, pushed right onto `set` pad at 7.0t..9.4t (centered at 8.2t = portalBX + 5.0t!)
        b.sign('PARK CRATE\nON TARGET ->', 0.6, 3.6);
        b.flat(2.4).mark(r('crate1'));
        b.add(Box, { x: b.x, y: floor, w: 96, h: 60, bouncy: true, need: crateNeed });

        // Wall Portal B (`receiveOnly: true`): launches ball onto Trampoline Crate at +5.0t!
        b.sign('INCOMING!!', 0.2, 5.2);
        b.add(Portal, {
          x: portalBX, y: floor - 2.4 * TILE, pair: r('dunk'), kind: 'wall',
          color: '#ff6f91', accepts: 'cargo', receiveOnly: true, exitVx: 345, exitVy: -330,
        });

        // `set` target pad + tiny 0.5t stopper curb at right edge so crate stops dead center on +5.0t
        b.flat(4.6); // now at 7.0t
        button(b, r('set'), b.n + 1, { boxes: true, latch: true, w: 96 });
        b.block(0, 0.5, 0.45, 0.5); // at 9.4t: stops crate dead-on, players hop right over

        // 5.5t Hoop at crateTargetCx + 6.1t + real Rift Backboard behind the far rim!
        const hoopCx = crateTargetCx + 6.1 * TILE;
        b.sign(b.n >= 4 ? 'DOUBLE DUNK!!' : 'SLAM DUNK!!', (hoopCx - RING / 2 - b.x) / TILE, 7.6);
        b.add(Hoop, {
          x: Math.round(hoopCx - RING / 2), y: floor - 5.5 * TILE, w: RING,
          need: b.n >= 4 ? 2 : 1, emits: r('in'), floor,
        });
        b.block((hoopCx + RING / 2 + 12 - b.x) / TILE, 7.6, 0.35, 2.2);

        // Matching celebratory victory ice runway leading into Exit Gate 1!
        b.add(Ice, { x: x0 + 11.8 * TILE, y: floor, w: 3.6 * TILE });
        finishTo(b, x0 + 15.8 * TILE);
        gate(b, r('in'), r('exit1'), { stay: true });
        finishTo(b, endX);
      }
    },
    *solve(bot, d, _place, r) {
      const done = () => bot.on(r('in'));
      const set = () => bot.on(r('set'));

      if (d === 1) {
        const crateStart = bot.at(r('crate1')), setX = bot.at(r('set'));
        const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
        // Push Trampoline Crate right onto `set` target pad (dead flush against the 0.5t curb at +5.0t)!
        yield* pushCrate(bot, crate, 1, () => (set() && crate.cx >= setX - 4) || done());
        // Stand safely left of the crate so we never deflect the incoming beach ball!
        yield* bot.hold(setX - 88 - bot.role * 28, done);
        yield* bot.idle(0.25 + bot.role * 0.08);
        yield* bot.go(bot.at(r('exit1')) + 32 - bot.role * 30, { tol: 12, max: 6 });
      } else {
        const lidX = bot.at(r('lid')), ballX = bot.at(r('ball0'));
        const ball = bot.w.entities.find((e): e is Ball => e instanceof Ball && Math.abs(e.props.x - ballX) < 2)!;
        const kickX = ballX - R - PLAYER.w / 2 - 6;
        const side0 = bot.n;

        if (side0 === 1) {
          // 2p solo Dim 0: wait for Ball to spawn, step on `lid` (2.6s linger!), run to ball and kick!
          yield* bot.hold(lidX, () => set() || done());
          while (!done()) {
            yield* bot.go(lidX, { tol: 6, max: 3 });
            yield* bot.until(() => (bot.on(r('lid')) && ball.resting) || done());
            if (done()) break;
            yield* bot.go(kickX, { tol: 5, max: 3 });
            if (bot.p.facing < 0) { bot.right = true; yield; }
            yield* bot.until(() => Math.abs(bot.b.vx) < 12 || done());
            if (!done() && ball.resting && bot.on(r('lid'))) {
              yield* bot.press();
              yield* bot.idle(2.2);
            }
            yield;
          }
        } else if (bot.role === 0) {
          // Kicker (frontmost in Dim 0 at 3-7p): wait at kickX and kick cleanly whenever `lid` is active!
          yield* bot.go(kickX, { tol: 5, max: 4 });
          while (!done()) {
            if (Math.abs(bot.b.cx - kickX) > 6) yield* bot.go(kickX, { tol: 5, max: 2 });
            if (bot.p.facing < 0) { bot.right = true; yield; continue; }
            if (set() && ball.resting && bot.on(r('lid')) && bot.p.grounded && Math.abs(bot.b.vx) < 8) {
              yield* bot.press();
              yield* bot.idle(2.4);
            }
            yield;
          }
        } else {
          // Lid holders (roles 1..side0-1): hold `lid` smoothly until Hoop scores!
          const holderCount = side0 - 1;
          const holderIdx = bot.role - 1;
          const spot = lidX + (holderIdx - (holderCount - 1) / 2) * 32;
          yield* bot.hold(spot, done);
        }
        yield* bot.idle(0.25 + bot.role * 0.08);
        yield* bot.go(bot.at(r('exit0')) + 32 - bot.role * 30, { tol: 12, max: 6 });
      }
      yield* bot.sync(true);
    },
  };
};

// ============================================================================
// 5. blindSpotter & tailwindRun — { rift, hold, wind }
// ============================================================================

/**
 * Blind Spotter:
 * 4 Mirage columns (`path = 'duud'`, real `Slab`s visible in both dims, fake `Mirage`s in Dim 0) plus
 * 2 vertical Lasers (`off: cut1 | cut2 | done0`). Dim 1 is gated behind `done0` right next to twin
 * SinkPads (`cut1`, `cut2`) — spotting the real stones while pumping the lasers off!
 */
export const blindSpotter = (): Stretch => {
  const PATH = 'duud';
  const COL_W = 1.8, COL_GAP = 0.9, UP = 1.7, START = 6.4;
  const colX = (i: number) => START + i * (COL_W + COL_GAP);
  const FAR = START + PATH.length * (COL_W + COL_GAP); // 6.4 + 4*2.7 = 17.2t
  const W = Math.round((FAR + 4.4) * TILE); // 21.6t (cut1..done0 = 16.5t = 660px << PACK!)

  return {
    width: () => W,
    both(b, r) {
      b.mark(r('start'));
      [...PATH].forEach((p, i) => {
        b.add(Slab, {
          x: b.x + colX(i) * TILE,
          y: b.y - (p === 'u' ? UP : 0) * TILE,
          w: COL_W * TILE,
          h: 24,
        });
      });
    },
    lay(b, d, r) {
      const x0 = b.x, floor = b.y, endX = x0 + W;
      const cut = `${r('cut1')} | ${r('cut2')} | ${r('done0')}`;

      if (d === 0) {
        b.sign('HALF ARE FAKE!\nASK THE OTHER SIDE!', 0.4, 3.6);
        // Fake Mirages on the opposite height of every column!
        [...PATH].forEach((p, i) => {
          b.add(Mirage, {
            x: x0 + colX(i) * TILE,
            y: floor - (p === 'u' ? 0 : UP) * TILE,
            w: COL_W * TILE,
            h: 24,
          });
        });
        // 2 vertical Lasers slicing between columns 0-1 and 2-3!
        b.add(Laser, { x: x0 + (colX(0) + COL_W + COL_GAP / 2) * TILE, y: floor - 7.4 * TILE, aim: 'down', off: cut });
        b.add(Laser, { x: x0 + (colX(2) + COL_W + COL_GAP / 2) * TILE, y: floor - 7.4 * TILE, aim: 'down', off: cut });

        b.flat(5.6).gap(FAR - 5.6).flat(0.3);
        button(b, r('done0'), 1, { latch: true, w: 56 });
        finishTo(b, endX);
      } else {
        b.sign('YOU SEE THE TRUTH!\nCALL TOP / LOW!', 0.4, 3.6);
        b.flat(1.0).mark(r('cut1'), 28);
        placeSinkPad(b, 56, r('cut1'), { need: 1, depth: 80, sinkSpeed: 38, perRider: 14, riseSpeed: 135, linger: 0.65, until: r('done0') });
        b.flat(0.5).mark(r('cut2'), 28);
        placeSinkPad(b, 56, r('cut2'), { need: 1, depth: 80, sinkSpeed: 38, perRider: 14, riseSpeed: 135, linger: 0.65, until: r('done0') });
        b.flat(0.5);
        gate(b, r('done0'), r('gate1'), { stay: true });
        // Note: 1.0 + 1.4 + 0.5 + 1.4 + 0.5 + 0.8 = 5.6t! Matches Dim 0's cliff edge!
        b.gap(FAR - 5.6);
        finishTo(b, endX);
      }
    },
    *solve(bot, d, _place, r) {
      const start = bot.at(r('start')), floor = bot.floorAt(r('start'));
      const done = () => bot.on(r('done0'));

      const hopColumns = function* (): Script {
        yield* bot.idle(bot.role * 1.25);
        for (let i = 0; i < PATH.length; i++) {
          const fromEdge = i === 0 ? start + 5.6 * TILE - 22 : start + (colX(i - 1) + COL_W) * TILE - 22;
          if (bot.b.cx < fromEdge - 4) yield* bot.walk(fromEdge);
          yield* bot.hopTo(start + (colX(i) + COL_W / 2) * TILE);
        }
        const lastEdge = start + (colX(PATH.length - 1) + COL_W) * TILE - 22;
        if (bot.b.cx < lastEdge - 4) yield* bot.walk(lastEdge);
        yield* bot.hopTo(start + (FAR + 0.85) * TILE);
      };

      if (d === 1) {
        const c1 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('cut1'))!;
        const c2 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('cut2'))!;
        yield* pumpTwinPads(bot, c1, c2, floor, done);
        yield* bot.idle(0.25);
        yield* bot.go(start + 5.1 * TILE - bot.role * 26, { tol: 8, max: 4 });
        yield* hopColumns();
        yield* bot.go(start + W - 36 - bot.role * 32, { tol: 12, max: 4 });
      } else {
        yield* bot.hold(start + 5.0 * TILE - bot.role * 28, () => bot.on(`${r('cut1')} | ${r('cut2')}`) || done());
        yield* hopColumns();
        yield* bot.go(start + W - 36 - bot.role * 32, { tol: 12, max: 4 });
        yield* bot.until(done);
        yield* bot.idle(0.2);
      }
      yield* bot.sync(true);
    },
  };
};

/**
 * Tailwind Run:
 * Dim 0 has RC-Car Evil Levi patrolling over the `gust` button (`need: side0 + 1, linger: 0.8`) ->
 * boop him dizzy on `gust` (weight 2!) with teammates to power Dim 1's roaring Tailwind Gale
 * (`dir: 1, push: 240`) and Toothed Crusher over a 5.8t spike canyon to Latch `finish`!
 */
export const tailwindRun = (): Stretch => {
  const W = Math.round(14.4 * TILE);
  return {
    width: () => W,
    lay(b, d, r) {
      const x0 = b.x, floor = b.y, endX = x0 + W;
      const side0 = side(b.n, 0);
      const gustNeed = side0 + 1;
      const gustW = Math.max(152, side0 * 32 + 44);
      const gustPower = `${r('gust')} | ${r('finish')}`;

      if (d === 0) {
        const gustX = x0 + Math.round(5.6 * TILE - gustW / 2);
        b.mark(r('entry0'));
        b.sign('BOOP RC LEVI\nON THE PAD!', 2.4, 3.6);
        b.add(Button, { x: gustX, y: floor, w: gustW, emits: r('gust'), need: gustNeed, linger: 0.8, until: r('finish') });
        b.mark(r('gust'), gustX - x0 + gustW / 2);
        b.add(EvilLevi, { x: x0 + 3.0 * TILE, to: x0 + 8.2 * TILE, y: floor, rc: true, speed: 96, lunge: false, startX: x0 + 5.6 * TILE });
        b.flat(9.6);
        gate(b, r('finish'), r('gate0'), { stay: true });
        finishTo(b, endX);
      } else {
        b.sign('WAIT FOR THE\nTAILWIND!', 0.4, 3.6);
        b.flat(2.4).mark(r('canyon1'));
        b.sign('FULL SEND!!', 1.8, 4.4);
        b.add(Gale, {
          x: x0 + 0.8 * TILE, y: floor - 6.5 * TILE, w: 10.4 * TILE, h: 6.7 * TILE,
          dir: 1, need: Infinity, push: 240, tint: '#7fd8ff', when: gustPower,
        });
        b.spikes(5.8, r('finish'));
        b.flat(1.4);
        gate(b, gustPower, r('crush'), { crush: true, speed: 440, returnSpeed: 380 });
        b.flat(1.0);
        button(b, r('finish'), 1, { latch: true, w: 56 });
        finishTo(b, endX);
      }
    },
    *solve(bot, d, _place, r) {
      const done = () => bot.on(r('finish'));

      if (d === 0) {
        const entry0 = bot.at(r('entry0')), gustX = bot.at(r('gust')), gate0X = bot.at(r('gate0'));
        const floor = bot.floorAt(r('entry0'));
        const side0 = bot.n;
        const gustW = Math.max(152, side0 * 32 + 44);
        const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && !!e.props.rc && e.props.x > entry0 && e.props.x < gate0X)!;
        const leviOnPad = () => levi.daze > 0 && Math.abs(levi.x - gustX) < gustW / 2 - 8;

        if (bot.role === 0) {
          // Booper: wait safely just left of RC-Car Evil Levi's turf, then hop cleanly onto his head while he's on `gust`!
          const safeWait = entry0 + 2.3 * TILE;
          while (!done()) {
            if (levi.awake) {
              const dist = Math.abs(levi.x - bot.b.cx);
              const closing = (levi.x - bot.b.cx) * levi.dir < 0;
              if (bot.p.grounded) {
                const onPadNow = Math.abs(levi.x - gustX) < gustW / 2 - 20;
                if (dist < (closing ? 112 : 70)) {
                  bot.jump = true;
                } else if (bot.b.cx < entry0 + 2.6 * TILE && (!onPadNow || levi.dir > 0)) {
                  // Hold just outside his left patrol bound until he cruises back across `gust` toward us!
                  const dX = safeWait - bot.b.cx;
                  if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
                } else {
                  const dX = (onPadNow ? levi.x - 70 : gustX) - bot.b.cx;
                  if (Math.abs(dX) > 8) bot.steer(Math.sign(dX));
                }
              } else {
                bot.jump = bot.b.vy < 0;
                const overPad = Math.abs(levi.x - gustX) < gustW / 2 - 14;
                const aim = overPad
                  ? levi.x + levi.dir * 96 * (bot.b.vy < 0 ? 0.18 : 0.05)
                  : (dist < 56 ? safeWait : gustX);
                const dX = aim - bot.b.cx;
                if (Math.abs(dX) > 5 && !(Math.abs(dX) < 28 && Math.sign(bot.b.vx) === Math.sign(dX) && Math.abs(bot.b.vx) > 110)) {
                  bot.steer(Math.sign(dX));
                }
              }
            } else if (leviOnPad()) {
              // Keep standing within 36px of booped Levi on `gust`!
              const stand = levi.x >= gustX ? Math.max(gustX - gustW / 2 + 22, levi.x - 24) : Math.min(gustX + gustW / 2 - 22, levi.x + 24);
              const dX = stand - bot.b.cx;
              if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
            } else {
              // Booped off the pad: step well left (> 60px away) so he wakes up and drives back onto `gust`!
              const awayX = entry0 + 0.5 * TILE;
              const dX = awayX - bot.b.cx;
              if (Math.abs(dX) > 8) bot.steer(Math.sign(dX));
            }
            yield;
          }
        } else {
          // Teammates: wait safely left of RC-Car Levi's turf until he's booped on `gust`, then step onto `gust`!
          const waitX = entry0 + 1.4 * TILE - (bot.role - 1) * 28;
          const standX = gustX + (bot.role - side0 / 2) * 28;
          while (!done()) {
            const dest = leviOnPad() ? standX : waitX;
            const dX = dest - bot.b.cx;
            if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
            yield;
          }
        }
        // Finish latched! Cross cleanly past RC-Car Evil Levi (hopping over if awake) through Gate 0!
        yield* bot.idle(0.2 + bot.role * 0.1);
        const exitTarget = gate0X + 136 - bot.role * 32;
        while (bot.b.cx < exitTarget) {
          bot.right = true;
          const dL = levi.x - bot.b.cx;
          if (levi.awake && bot.p.grounded && Math.abs(bot.b.bottom - floor) < 4 && dL > -14 && dL < 86) bot.jump = true;
          if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
      } else {
        const canyon1 = bot.at(r('canyon1')), finishX = bot.at(r('finish'));
        // Wait on launch runway until Tailwind Gale is roaring, then leap clean across the 5.8t spike canyon!
        yield* bot.hold(canyon1 - 52 - bot.role * 24, () => bot.on(r('gust')) || done());
        yield* bot.idle(bot.role * 0.25);
        while (bot.b.cx < canyon1 + 6.2 * TILE) {
          bot.right = true;
          if (bot.p.grounded && bot.b.right >= canyon1 - 12 && bot.b.cx < canyon1 + 16) bot.jump = true;
          if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
        yield* bot.go(finishX + 36 - bot.role * 30, { tol: 12, max: 3 });
        yield* bot.until(done);
        yield* bot.idle(0.2);
      }
      yield* bot.sync(true);
    },
  };
};
