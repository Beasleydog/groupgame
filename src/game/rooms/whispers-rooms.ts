import type { Bot, Script } from '../bots/bot.ts';
import { TILE } from '../core/constants.ts';
import { Box } from '../entities/box.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { CodeLock, RUNE_W } from '../entities/code-lock.ts';
import { DanceFloor } from '../entities/dance-floor.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { FlipBlock, Flipper } from '../entities/flip.ts';
import { Gale } from '../entities/gale.ts';
import { Ice } from '../entities/ice.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SecretBridge } from '../entities/secret-bridge.ts';
import { SecretDoors } from '../entities/secret-doors.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd, share } from '../level/scale.ts';
import { heave } from './crates.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

const SINK_DEPTH = 80;
const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/** Place one hydraulic SinkPad mounted over a spike pit of width `wPx`. Advances `b.x` by `wPx`. */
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

/** Float up an Updraft silently (zero jumps!) until reaching `targetY`, then land gently at `landX`. */
function* rideUpdraftTo(bot: Bot, updraftCx: number, targetY: number, landX: number, stop?: () => boolean): Script {
  while (bot.b.bottom > targetY + 2 && !stop?.()) {
    const d = updraftCx - bot.b.cx;
    if (Math.abs(d) > 8) bot.steer(Math.sign(d));
    yield;
  }
  while ((!bot.p.grounded || bot.b.bottom > targetY + 6 || Math.abs(bot.b.cx - landX) > 12) && !stop?.()) {
    const d = landX - bot.b.cx;
    if (Math.abs(d) > 6) bot.steer(Math.sign(d));
    yield;
  }
}

/** Operate a single SinkPad with nimble safety-hops onto `safeX` while `done()` is false. */
function* operateSinkPad(bot: Bot, pad: SinkPad, safeX: number, done: () => boolean): Script {
  const floor = pad.props.y;
  let hopping = false;
  while (!done()) {
    if (!hopping && pad.sunk > 0.46) {
      hopping = true;
      const dir = Math.sign(safeX - bot.b.cx) || -1;
      bot.jump = true;
      bot.steer(dir);
      yield;
      for (let t = 0; t < 24 && !done(); t++) {
        bot.jump = t < 6 && bot.b.vy < 0;
        const d = safeX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        if (bot.p.grounded && Math.abs(bot.b.bottom - floor) <= 2 && Math.abs(d) <= 14) break;
        yield;
      }
      continue;
    }
    if (hopping) {
      const d = safeX - bot.b.cx;
      if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      if (bot.b.bottom > floor + 2 && bot.p.grounded) bot.jump = true;
      if (pad.sunk < 0.14) hopping = false;
      yield;
      continue;
    }
    const d = pad.pad.cx - bot.b.cx;
    if (Math.abs(d) > 5) bot.steer(Math.sign(d));
    yield;
  }
}

/**
 * Flip Code: Ride the always-on Left Updraft up to the West Shelf, then hop across 4 alternating
 * Pink/Teal FlipBlock platforms to headbutt the secret CodeLock sequence. Every headbutt flips the
 * floor out from under you into Evil Levi's basement — steer onto the opposite color or ride the
 * Updraft straight back up!
 */
export const flipCode = (): Room => {
  const UP = 6.8;
  const PLAT_W = 2.0 * TILE; // 80px (leaves 14px clear sky on left & right of the 52px rune block!)
  const GAP = 0.3 * TILE;    // 12px
  const STEP = PLAT_W + GAP; // 92px
  return {
    lay(b, r) {
      const y0 = b.y;
      const cy = y0 - Math.round(UP * TILE);
      const flip = r('flip');
      const open = r('open');

      b.flat(1.5);
      const updraftX = b.x;
      b.sign('FLOAT UP!\nCHECK YOUR PHONE', -0.4, 3.6);
      b.add(Updraft, { x: updraftX, y: y0, w: 2.2 * TILE, h: 8.0 * TILE, speed: 320 });
      b.mark(r('updraft'), 1.1 * TILE).flat(2.2);

      // West Shelf at cy (2.8t wide, thin solid deck so basement connects openly to Updraft underneath)
      b.block(0, UP, 2.8, 0.5).mark(r('ws'), 1.4 * TILE);
      b.sign('EVERY JUMP FLIPS!', 0.2, UP + 2.6);
      b.flat(2.8);
      const wsEnd = b.x;
      b.mark(r('wsEnd'));

      // 4 FlipBlock platforms over Basement
      const flipStart = wsEnd + Math.round(0.25 * TILE);
      const platXs = [0, 1, 2, 3].map((i) => flipStart + Math.round(i * STEP));
      const runeXs = platXs.map((px) => px + Math.round((PLAT_W - RUNE_W) / 2));
      platXs.forEach((px, i) => {
        const tone = (i % 2) as 0 | 1;
        b.add(FlipBlock, {
          x: px, y: cy, w: PLAT_W, h: 20,
          when: tone ? `${flip} | ${open}` : `!${flip} | ${open}`,
          tone,
        });
        b.mark(r(`plat${i}`), px + PLAT_W / 2 - wsEnd);
      });
      const flipEnd = platXs[3] + PLAT_W;
      const spanW = (flipEnd + Math.round(0.25 * TILE)) - wsEnd;

      // Basement Evil Levi(s) patrolling strictly under the 4 FlipBlocks (safe vestibule under West Shelf + Updraft!)
      const baseLeft = wsEnd + Math.round(0.2 * TILE);
      const baseRight = wsEnd + spanW - Math.round(0.2 * TILE);
      b.sign("LEVI'S BASEMENT", 1.2, 2.2);
      // Neon rescue pinball bumper high in the basement so players leaping over Evil Levi can bounce right back toward the Updraft!
      b.add(Bumper, { x: baseRight - Math.round(1.1 * TILE), y: y0 - Math.round(2.4 * TILE), r: 22, power: 760, color: '#ff2ec4' });
      if (b.n < 4) {
        b.add(EvilLevi, { x: baseLeft, to: baseRight, y: y0, startX: baseLeft + Math.round(spanW * 0.5), speed: 68, lunge: false });
      } else {
        b.add(EvilLevi, { x: baseLeft, to: baseRight, y: y0, startX: baseLeft + Math.round(spanW * 0.3), speed: 68, lunge: false });
        b.add(EvilLevi, { x: baseLeft, to: baseRight, y: y0, startX: baseLeft + Math.round(spanW * 0.72), rc: true, speed: 98, lunge: false });
      }

      b.flatPx(spanW);

      // East Shelf at cy (solid wall closes Basement on the right!) + stay:true Gate
      b.rise(UP).mark(r('east')).flat(1.6);
      gate(b, open, r('gate'), { stay: true });
      b.sign('CLEARANCE GRANTED', 0.2, 3.2).flat(2.0);

      // CodeLock (ys at cy - 96, length: Math.max(4, n)) + Flipper covering ONLY the 4 FlipBlocks!
      b.add(CodeLock, {
        xs: runeXs, y: cy - 96, ys: [cy - 96, cy - 96, cy - 96, cy - 96], panelY: cy - 172,
        zone: { x: updraftX - 5 * TILE, w: b.x - updraftX + 6 * TILE },
        length: Math.max(4, b.n), emits: open,
      });
      b.add(Flipper, { x: flipStart + 2, y: cy - 220, w: flipEnd - flipStart - 4, h: 240, need: 1, emits: flip });
    },
    *solve(bot, r) {
      const updraftCx = bot.at(r('updraft'));
      const wsCx = bot.at(r('ws'));
      const wsEnd = bot.at(r('wsEnd'));
      const eastX = bot.at(r('east'));
      const gateX = bot.at(r('gate'));
      const y0 = bot.floorAt(r('updraft'));
      const cy = y0 - Math.round(UP * TILE);
      const flip = r('flip');
      const open = () => bot.on(r('open'));
      const platCx = [0, 1, 2, 3].map((i) => bot.at(r(`plat${i}`)));
      const lock = bot.w.entities.find((e): e is CodeLock => e instanceof CodeLock && e.props.emits === r('open'))!;
      const flipper = bot.w.entities.find((e): e is Flipper => e instanceof Flipper && e.props.emits === flip)!;

      yield* bot.lineUp(updraftCx - 64);

      if (bot.role > 0) {
        // Roles 1..2 wait calmly on West Shelf (keeping total team span compact inside PACK!); roles 3..6 wait left of Updraft.
        if (bot.role <= 2) {
          // Wait until Role 0 has already floated onto West Shelf so nobody bumps inside the Updraft!
          yield* bot.until(() => (who(bot, 0).body.bottom <= cy + 6 && who(bot, 0).body.cx >= wsCx) || open());
          yield* bot.idle((bot.role - 1) * 0.28);
          yield* bot.walk(updraftCx);
          const shelfSpot = wsCx - 38 + (bot.role - 1) * 30;
          yield* rideUpdraftTo(bot, updraftCx, cy, shelfSpot, open);
          while (!open()) {
            if (bot.b.bottom > cy + 20) {
              if (bot.b.cx > updraftCx + 54) yield* bot.go(updraftCx + 56, { tol: 14, max: 4 });
              yield* rideUpdraftTo(bot, updraftCx, cy, shelfSpot, open);
            } else if (Math.abs(bot.b.cx - shelfSpot) > 8) {
              bot.steer(Math.sign(shelfSpot - bot.b.cx));
            }
            yield;
          }
        } else {
          const waitX = updraftCx - 68 - (bot.role - 3) * 30;
          yield* bot.hold(waitX, open);
          yield* bot.idle(0.15 + (bot.role - 3) * 0.16);
          yield* bot.walk(updraftCx);
          yield* rideUpdraftTo(bot, updraftCx, cy, wsCx);
        }
        yield* bot.idle(0.25 + bot.role * 0.08);
        yield* bot.go(gateX + 56, { through: true });
        return;
      }

      // Role 0 (Runner): rides Updraft to West Shelf, navigates the 4 FlipBlocks & headbutts each rune in sequence!
      const platformAt = () => {
        if (!bot.p.grounded || Math.abs(bot.b.bottom - cy) > 6) return -1;
        return platCx.findIndex((cx) => Math.abs(bot.b.cx - cx) <= PLAT_W / 2 + 4);
      };

      const ensureUp = function* (): Script {
        if (bot.b.bottom <= cy + 6) return;
        // Never call bot.go(updraftCx) directly (Updraft keeps grounded=false forever!); approach its right edge first!
        if (bot.b.cx > updraftCx + 54) yield* bot.go(updraftCx + 56, { tol: 14, max: 5 });
        yield* rideUpdraftTo(bot, updraftCx, cy, wsEnd - 22, open);
      };

      yield* bot.walk(updraftCx);
      yield* rideUpdraftTo(bot, updraftCx, cy, wsEnd - 22, open);

      while (!open()) {
        if (bot.b.bottom > cy + 16) {
          yield* ensureUp();
          yield;
          continue;
        }
        if (!bot.p.grounded || flipper.due) { yield; continue; }

        const target = lock.code[lock.at];
        const cur = platformAt();

        if (cur === -1) {
          // On West Shelf or East Shelf: walk directly across the 10px gap if the adjacent FlipBlock is solid,
          // or low-hop (5 ticks -> peak 56px < 60px rune clearance!) over the ghosted platform onto the next one!
          if (bot.b.cx < wsEnd + 6) {
            const first = bot.on(flip) ? 1 : 0;
            if (first === 0) {
              yield* bot.walk(platCx[0]);
            } else {
              yield* bot.walk(wsEnd - 24);
              while (bot.p.grounded && bot.b.cx < wsEnd - 6) { bot.right = true; yield; }
              bot.right = true;
              bot.jump = true;
              yield;
              for (let t = 0; t < 44 && (!bot.p.grounded || bot.b.vy < 0) && !open(); t++) {
                bot.jump = t < 3 && bot.b.vy < 0;
                const d = platCx[1] - bot.b.cx;
                if (Math.abs(d) > 6 && !(Math.abs(d) < 34 && Math.abs(bot.b.vx) > 140 && Math.sign(bot.b.vx) === Math.sign(d))) {
                  bot.steer(Math.sign(d));
                }
                yield;
              }
              yield* bot.idle(0.12);
            }
          } else {
            const last = bot.on(flip) ? 3 : 2;
            if (last === 3) {
              yield* bot.walk(platCx[3]);
            } else {
              yield* bot.walk(eastX + 24);
              while (bot.p.grounded && bot.b.cx > eastX + 6) { bot.left = true; yield; }
              bot.left = true;
              bot.jump = true;
              yield;
              for (let t = 0; t < 44 && (!bot.p.grounded || bot.b.vy < 0) && !open(); t++) {
                bot.jump = t < 3 && bot.b.vy < 0;
                const d = platCx[2] - bot.b.cx;
                if (Math.abs(d) > 6 && !(Math.abs(d) < 34 && Math.abs(bot.b.vx) > 140 && Math.sign(bot.b.vx) === Math.sign(d))) {
                  bot.steer(Math.sign(d));
                }
                yield;
              }
              yield* bot.idle(0.12);
            }
          }
          continue;
        }

        if (cur === target) {
          // Bias 12px toward the adjacent opposite-color platform (still 28px >> 9px inside the 52px rune!) so after bonk we land cleanly on it!
          const landDir = cur === 0 ? 1 : -1;
          const hitX = platCx[cur] + landDir * 12;
          const landX = platCx[cur + landDir];
          yield* bot.walk(hitX);
          while (!lock.armed && !open() && bot.p.grounded && Math.abs(bot.b.bottom - cy) <= 6) yield;
          if (open()) break;
          if (!bot.p.grounded || Math.abs(bot.b.bottom - cy) > 6) { yield; continue; }
          const before = lock.at;
          bot.jump = true;
          yield;
          for (let t = 0; t < 44 && !open(); t++) {
            const bonked = lock.at !== before || bot.b.vy >= 0;
            bot.jump = !bonked && bot.b.vy < 0;
            if (bonked) {
              const d = landX - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            }
            yield;
            if (bot.p.grounded) break;
          }
          yield* bot.idle(0.18);
          continue;
        }

        // Hop 1 platform toward target with a low hop (peak < 60px -> NEVER bonks any overhead rune!)
        const dir = target > cur ? 1 : -1;
        const next = cur + dir;
        const edgeX = platCx[cur] + dir * (PLAT_W / 2 - 10);
        yield* bot.walk(edgeX);
        if (bot.b.bottom > cy + 16) { yield; continue; }
        // Wait for Flipper deaf timer to clear so this hop reliably flips `next` solid!
        yield* bot.idle(0.18);
        if (!bot.p.grounded || bot.b.bottom > cy + 16) { yield; continue; }
        bot.jump = true;
        bot.steer(dir);
        yield;
        for (let t = 0; t < 44 && (!bot.p.grounded || bot.b.vy < 0) && !open(); t++) {
          bot.jump = t < 3 && bot.b.vy < 0;
          const d = platCx[next] - bot.b.cx;
          if (Math.abs(d) > 6 && !(Math.abs(d) < 36 && Math.abs(bot.b.vx) > 140 && Math.sign(bot.b.vx) === Math.sign(d))) {
            bot.steer(Math.sign(d));
          }
          yield;
        }
        yield* bot.idle(0.14);
      }

      yield* ensureUp();
      yield* bot.idle(0.25);
      yield* bot.go(gateX + 56, { through: true });
    },
  };
};

/**
 * Whisper Bridge: Lookout(s) hold hydraulic SinkPad(s) to keep the far Toothed Crusher Gate lifted
 * while reading live per-column TOP ▲ / BOT ▼ phone clues for blind runners crossing mirage stepping
 * stones over a spike pit under a 5.2t ceiling. Latching `done` slides out the Return Safe Bridge!
 */
export const whisperBridge = (): Room => ({
  lay(b, r) {
    const twoLookouts = b.n >= 4;
    const cols = twoLookouts ? 4 : 3;
    const pitTiles = twoLookouts ? 9.8 : 9.0;
    const pitPx = Math.round(pitTiles * TILE);
    const stoneW = twoLookouts ? 60 : 68;
    const latchNeed = twoLookouts ? Math.min(3, b.n - 2) : b.n - 1;
    const padW = twoLookouts ? 52 : 64;
    const y0 = b.y;
    const highY = y0 - 2.0 * TILE;
    const done = r('done');

    b.flat(2.0);
    const p0X = b.x;
    b.sign('LOOKOUT BOOTH\nREAD YOUR PHONE!', -0.4, 3.4);
    placeSinkPad(b, padW, r('p0'), { linger: 0.95, sinkSpeed: 22, riseSpeed: 165, until: done });
    b.mark(r('p0'), -padW / 2);

    const lookouts: { x: number; w: number }[] = [];
    if (twoLookouts) {
      b.flat(1.5); // 60px shared safe island between p0 and p1 (both lookouts hop inward -> stays strictly inside PACK!)
      const p1X = b.x;
      placeSinkPad(b, padW, r('p1'), { linger: 0.95, sinkSpeed: 22, riseSpeed: 165, until: done });
      b.mark(r('p1'), -padW / 2);
      lookouts.push({ x: p0X - 20, w: 20 + padW + 30 });
      lookouts.push({ x: p1X - 30, w: 30 + padW + 14 });
      b.flat(2.2); // 88px takeoff ledge comfortably holds up to 3 active runners right of p1!
    } else {
      lookouts.push({ x: p0X - 44, w: 44 + padW + 24 });
      b.flat(1.4);
    }

    const pitX = b.x;
    b.sign('TRUST FALL!', -1.2, 3.2);
    b.mark(r('pit'));

    // 5.2t solid ceiling over the entire spike pit gauntlet (prevents throwing/towering over!)
    b.block(0, 30, pitTiles, 30 - 5.2);

    // Paired TOP ▲ / BOT ▼ SecretBridge columns
    const gapPx = (pitPx - cols * stoneW) / (cols + 1);
    const xs = Array.from({ length: cols }, (_, i) => Math.round(pitX + gapPx + i * (stoneW + gapPx)));
    b.add(SecretBridge, {
      xs, w: stoneW, lowY: y0, highY,
      gauntletX: pitX - 40, gauntletEnd: pitX + pitPx + 24,
      lookouts, done,
    });

    // Spike pit + Return Safe Bridge sliding out from the right bank once `done` latches!
    b.spikes(pitTiles);
    const pitEnd = b.x;
    b.mark(r('pitEnd'));
    b.add(Mover, {
      x: pitEnd, y: y0 + 1, w: pitPx, h: 22, dx: -pitPx,
      when: done, stay: true, speed: 520, slick: true, look: 'platform',
    });

    // Far bank: apron -> Toothed Crusher Gate -> `done` Latch
    b.flat(0.5);
    const gateWhen = twoLookouts ? `${r('p0')} & ${r('p1')} | ${done}` : `${r('p0')} | ${done}`;
    gate(b, gateWhen, r('gate'), { crush: true, returnSpeed: 760 });
    b.flat(0.25);
    const latchW = Math.max(52, latchNeed * 30 + 6);
    button(b, done, latchNeed, { latch: true, w: latchW });
    b.sign('NICE CALL!', 0.2, 3.2);
    b.add(Ice, { x: b.x + Math.round(0.4 * TILE), y: y0, w: Math.round(1.6 * TILE) }).flat(2.4);
  },
  *solve(bot, r) {
    const twoLookouts = bot.n >= 4;
    const latchNeed = twoLookouts ? Math.min(3, bot.n - 2) : bot.n - 1;
    const pitX = bot.at(r('pit'));
    const pitEnd = bot.at(r('pitEnd'));
    const gateX = bot.at(r('gate'));
    const y0 = bot.floorAt(r('pit'));
    const done = () => bot.on(r('done'));
    const bridge = bot.w.entities.find((e): e is SecretBridge => e instanceof SecretBridge && e.props.done === r('done'))!;
    const p0 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p0'))!;
    const p1 = twoLookouts ? bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))! : null;
    const doneBtn = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('done'))!;
    const gateSlab = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 4)!.slab;
    const retBridge = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('done') && e.props.look === 'platform')!.slab;

    yield* bot.lineUp(p0.props.x - 22);

    // Assign roles front-to-back cleanly:
    // 2–3p: roles 0..latchNeed-1 = Active Runners; role latchNeed (last) = Lookout 0 (p0).
    // 4–7p: roles 0..latchNeed-1 = Active Runners (max 3); role latchNeed = Lookout 1 (p1); role latchNeed+1 = Lookout 0 (p0);
    //       extra roles at 6–7p (latchNeed+2..) stay cleanly behind/on center island so they never crowd the takeoff ledge!
    const isActiveRunner = bot.role < latchNeed;
    const isL1 = twoLookouts && bot.role === latchNeed;
    const isL0 = bot.role === (twoLookouts ? latchNeed + 1 : latchNeed);

    if (isL0 || isL1) {
      const pad = isL0 ? p0 : p1!;
      const safeX = isL0 ? (twoLookouts ? p0.props.x + p0.width + 15 : p0.props.x - 20) : p1!.props.x - 15;
      // Wait only for the teammate directly ahead (last active runner for L1, or L1 for L0) to clear our SinkPad!
      const ahead = who(bot, bot.role - 1);
      yield* bot.until(() => ahead.body.cx > pad.props.x + pad.width + 4 || done());
      while (bot.b.cx < pad.pad.cx - 8 && !done()) {
        bot.right = true;
        if (bot.b.bottom > y0 + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }
      yield* operateSinkPad(bot, pad, safeX, done);
      // Wait for Return Safe Bridge to finish sliding across the spike pit, then stroll out!
      yield* bot.until(() => retBridge.x <= pitX + 4);
      while (bot.b.bottom > y0 + 2) { bot.right = true; bot.jump = bot.p.grounded || bot.b.vy < 0; yield; }
      yield* bot.idle(isL1 ? 0.15 : 0.35);
      yield* bot.go(doneBtn.props.x + doneBtn.width + 40, { through: true });
      return;
    }

    if (!isActiveRunner) {
      // Extra players at 6–7p: role 5 waits just left of p0 (within PACK!); role 6 hops onto center island between p0 & p1!
      const extraIdx = bot.role - (latchNeed + 2);
      const waitSpot = extraIdx === 0 ? p0.props.x - 14 : p0.props.x + p0.width + 30;
      if (extraIdx === 1) {
        yield* bot.until(() => who(bot, latchNeed + 1).body.cx >= p0.props.x + 12 || done());
        while (bot.b.cx < waitSpot - 6 && !done()) {
          bot.right = true;
          if (bot.b.bottom > y0 + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
      }
      while (!done()) {
        const d = waitSpot - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.until(() => retBridge.x <= pitX + 4);
      yield* bot.idle(0.35 + extraIdx * 0.12);
      yield* bot.go(doneBtn.props.x + doneBtn.width + 40, { through: true });
      return;
    }

    // Active Runners cross the mirage SecretBridge one by one using live safeY(i) transitions!
    const rIdx = bot.role;
    const latchSlot = latchNeed === 1
      ? doneBtn.props.x + doneBtn.width / 2
      : doneBtn.props.x + doneBtn.width - 16 - (rIdx / (latchNeed - 1)) * (doneBtn.width - 32);

    // Pack cleanly onto the 88px takeoff ledge (pitX - 14, pitX - 42, pitX - 70 -> all strictly > p1.right!)
    const stageX = pitX - 14 - rIdx * 28;
    while (bot.b.cx < stageX - 6 && !done()) {
      bot.right = true;
      if (bot.b.bottom > y0 + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
      yield;
    }

    // Wait for previous runner to clear the pit AND Crusher Gate to be lifted!
    while (!done()) {
      const prevCleared = rIdx === 0 || who(bot, rIdx - 1).body.cx > pitEnd + 16;
      if (prevCleared && gateSlab.bottom < y0 - 64) break;
      const d = stageX - bot.b.cx;
      if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      yield;
    }

    const { xs, w: stoneW, lowY } = bridge.props;
    const stepOnto = function* (targetX: number, targetY: number, fromY: number): Script {
      const goingHigh = targetY < fromY - 20;
      const goingLow = targetY > fromY + 20;
      const stayingLow = !goingHigh && !goingLow && targetY >= lowY - 4;

      if (goingLow) {
        // Walk gently right off the high stone down onto the low stone (zero jump, never hits fake top!)
        while (!bot.p.grounded || bot.b.bottom < targetY - 6 || bot.b.cx < targetX - 18) {
          const d = targetX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
          if (bot.p.grounded && Math.abs(bot.b.bottom - targetY) <= 4 && Math.abs(bot.b.cx - targetX) <= stoneW / 2 - 4) break;
        }
        return;
      }

      // Jump from near right edge of current platform
      bot.jump = true;
      bot.right = true;
      yield;
      const maxJumpTicks = stayingLow ? 4 : 26;
      for (let t = 0; t < 56; t++) {
        bot.jump = t < maxJumpTicks && bot.b.vy < 0;
        const d = targetX - bot.b.cx;
        if (Math.abs(d) > 5 && !(Math.abs(d) < 30 && Math.abs(bot.b.vx) > 130 && Math.sign(bot.b.vx) === Math.sign(d))) {
          bot.steer(Math.sign(d));
        }
        yield;
        if (bot.p.grounded && Math.abs(bot.b.bottom - targetY) <= 6 && Math.abs(bot.b.cx - targetX) <= stoneW / 2) break;
      }
    };

    // Step across each column
    let curY = y0;
    for (let i = 0; i < xs.length && !done(); i++) {
      const colCx = xs[i] + stoneW / 2;
      const safeY = bridge.safeY(i);
      const takeoffX = i === 0 ? pitX - 10 : xs[i - 1] + stoneW - 10;
      yield* bot.walk(takeoffX);
      yield* stepOnto(colCx, safeY, curY);
      curY = safeY;
      yield* bot.walk(colCx);
    }

    // Leap from final column onto Far Bank
    if (!done()) {
      const lastRight = xs[xs.length - 1] + stoneW - 10;
      yield* bot.walk(lastRight);
      if (curY < y0 - 20) {
        while (bot.b.cx < pitEnd + 18 || !bot.p.grounded) { bot.right = true; yield; }
      } else {
        bot.jump = true; bot.right = true; yield;
        for (let t = 0; t < 40; t++) {
          bot.jump = t < 8 && bot.b.vy < 0;
          bot.right = bot.b.cx < pitEnd + 22;
          yield;
          if (bot.p.grounded && bot.b.cx >= pitEnd + 10) break;
        }
      }
    }

    // Hold our slot on the `done` Latch!
    yield* bot.hold(latchSlot, done);
    yield* bot.idle(0.2 + rIdx * 0.08);
    yield* bot.go(doneBtn.props.x + doneBtn.width + 40, { through: true });
  },
});

/**
 * Silent Disco: Step on the Fan Button (3.0s linger) to ride the Updraft silently (zero jumps!) up
 * to the 4.2t Penthouse Stage, then copy the secret dancer's move for 2 rounds without waking the
 * Sleeping Evil Levi(s) — all while Swap rotates controls!
 */
export const silentDisco = (): Room => {
  const UP = 4.2;
  return {
    lay(b, r) {
      const y0 = b.y;
      const stageY = y0 - Math.round(UP * TILE);
      const fan = r('fan');
      const done = r('done');

      b.flat(1.8);
      b.sign('NO JUMPING!\nFLOAT UP', -0.4, 3.4);
      button(b, fan, 1, { linger: 3.0, until: done });
      b.flat(0.6);

      const updraftX = b.x;
      b.add(Updraft, { x: updraftX, y: y0, w: 2.6 * TILE, h: 5.4 * TILE, when: `${fan} | ${done}`, speed: 300 });
      b.mark(r('updraft'), 1.3 * TILE).flat(2.6);

      // 4.2t Penthouse Stage with secret DanceFloor + Sleeping Evil Levi(s) + Zero-G Disco Afterparty on clear!
      b.rise(UP).mark(r('stage')).flat(0.8);
      const danceX = b.x;
      const danceW = Math.max(crowd(b.n, 2.5), 7.5 * TILE);
      b.sign("SILENT DISCO!\nSHHH... LEVI'S\nNAPPING", -5.4, 4.2);
      b.add(DanceFloor, { x: danceX, y: stageY, w: danceW, rounds: 2, emits: done, secret: true });
      b.add(MoonZone, { x: danceX, y: stageY - Math.round(4.4 * TILE), w: danceW, h: Math.round(4.4 * TILE), gravity: 0.42, when: done });
      b.mark(r('floor'), danceW / 2);

      // Sleeping Evil Levi(s) curled up right on the dance floor!
      if (b.n < 4) {
        b.add(EvilLevi, { x: danceX + 12, to: danceX + danceW - 12, y: stageY, startX: danceX + danceW * 0.5, sleep: true, speed: 92 });
      } else {
        b.add(EvilLevi, { x: danceX + 12, to: danceX + danceW - 12, y: stageY, startX: danceX + danceW * 0.32, sleep: true, speed: 92 });
        b.add(EvilLevi, { x: danceX + 12, to: danceX + danceW - 12, y: stageY, startX: danceX + danceW * 0.68, sleep: true, speed: 92 });
      }

      b.flatPx(danceW).flat(1.5);
      gate(b, done, r('gate'), { stay: true }).flat(2.0);
    },
    *solve(bot, r) {
      const fanX = bot.at(r('fan'));
      const updraftCx = bot.at(r('updraft'));
      const stageX = bot.at(r('stage'));
      const floorCx = bot.at(r('floor'));
      const gateX = bot.at(r('gate'));
      const stageY = bot.floorAt(r('stage'));
      const done = () => bot.on(r('done'));
      const club = bot.w.entities.find((e): e is DanceFloor => e instanceof DanceFloor && e.props.emits === r('done'))!;
      const danceW = club.props.w;
      const mySpot = club.props.x + 28 + (bot.n === 1 ? danceW / 2 - 28 : (bot.seat / (bot.n - 1)) * (danceW - 56));
      const isUp = (p: typeof bot.p) => p.grounded && p.body.bottom <= stageY + 4 && p.body.cx >= stageX + 8;

      yield* bot.lineUp(fanX - 24);

      if (bot.role === bot.n - 1) {
        // Last in line holds Fan Button until everyone ahead has floated silently onto the Penthouse Stage!
        yield* bot.walk(fanX);
        while (!bot.mates.every((p) => p === bot.p || isUp(p)) && !done()) {
          const d = fanX - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          yield;
        }
        // Step off Fan Button (3.0s linger!) and float silently up the Updraft!
        yield* bot.walk(updraftCx);
        yield* rideUpdraftTo(bot, updraftCx, stageY, mySpot, done);
      } else {
        // Wait until Fan Button is powered, then walk silently into the Updraft and float onto the Penthouse Stage!
        yield* bot.until(() => bot.on(r('fan')) || done());
        yield* bot.idle(bot.role * 0.14);
        yield* bot.walk(updraftCx);
        yield* rideUpdraftTo(bot, updraftCx, stageY, mySpot, done);
      }

      // Silently dance on the Penthouse Stage (ZERO jumps — never use bot.go here!)
      while (!done()) {
        if (Math.abs(mySpot - bot.b.cx) > 10) {
          yield* bot.walk(mySpot);
        }
        for (let t = 0; t < 10 + bot.seat * 5 && !done(); t++) yield;
        if (club.state.done) { yield; continue; }
        const lead = bot.w.players[club.dancer];
        const move = lead === bot.p ? club.wants : lead.emote?.id;
        if (move !== undefined && bot.p.emote?.id !== move) bot.p.react(bot.w, move);
        yield;
      }

      // Walk silently past Sleeping Evil Levi(s) through the open Gate!
      yield* bot.idle(0.35 + bot.role * 0.08);
      while (bot.b.cx < gateX + 56) {
        bot.right = true;
        yield;
      }
      void floorCx;
    },
  };
};

/**
 * Don't Open That!: Push the heavy Trampoline Crate out from under the low bay ceiling to reach the
 * 5.4t Upper Loft, then pool everyone's phone trap-elimination clues to pick the one safe Rune Door
 * across 2 guaranteed split-tier rounds (▲ ● downstairs with Ground Evil Levi; ■ ★ upstairs with
 * RC-Car Evil Levi at 4–7p).
 */
export const dontOpenThat = (): Room => {
  const LOFT_UP = 5.4;
  return {
    lay(b, r) {
      const y0 = b.y;
      const loftY = y0 - Math.round(LOFT_UP * TILE);
      const need = share(b.n, 0.5);
      const open = r('open');

      b.flat(1.5);
      const bayX = b.x;
      b.sign("DON'T OPEN THAT!", 0.1, 4.4);
      // Solid low-ceiling bay (2.6t..30t sky wall) over the 3.6t Crate Bay: players walk freely underneath, cannot bounce up or climb on top!
      b.block(0, 30, 3.6, 30 - 2.6);
      const crateX = bayX + Math.round(0.8 * TILE);
      b.mark(r('crate'), crateX - bayX);
      b.add(Box, { x: crateX, y: y0, w: 60, h: 60, need, bouncy: true });
      b.flat(3.6);

      // 10.0t Two-Tier Main Hall
      const hallX = b.x;
      b.mark(r('hall'));
      const d0X = hallX + Math.round(3.0 * TILE);
      const d1X = hallX + Math.round(6.8 * TILE);
      b.mark(r('d0'), d0X + RUNE_W / 2 - hallX);
      b.mark(r('d1'), d1X + RUNE_W / 2 - hallX);
      b.sign('ONE IS SAFE.\nCOMPARE PHONES!', 3.6, 4.0);

      // One-way 5.4t Upper Loft spanning [hallX + 0.6t .. hallX + 9.2t]
      b.block(0.6, LOFT_UP, 8.6, 0.45, true);
      b.sign('VIP DOORS ONLY', 3.8, LOFT_UP + 3.8);

      // Ground Evil Levi patrolling past ▲ and ● (leaving crate drop zone at hallX + 0.7t clear!)
      b.add(EvilLevi, { x: hallX + Math.round(2.4 * TILE), to: hallX + Math.round(9.4 * TILE), y: y0, startX: hallX + Math.round(7.4 * TILE), speed: 70 });

      // At 4–7p: RC-Car Evil Levi patrolling the 5.4t Upper Loft!
      if (b.n >= 4) {
        b.add(EvilLevi, { x: hallX + Math.round(0.9 * TILE), to: hallX + Math.round(8.9 * TILE), y: loftY, startX: hallX + Math.round(7.4 * TILE), rc: true, speed: 96, lunge: false });
      }

      b.flat(10.0);
      b.flat(0.6);
      gate(b, open, r('gate'), { stay: true }).flat(2.0);

      // SecretDoors: ▲ ● downstairs, ■ ★ upstairs
      b.add(SecretDoors, {
        doors: [
          { x: d0X, y: y0 - 86 },
          { x: d1X, y: y0 - 86 },
          { x: d0X, y: loftY - 86 },
          { x: d1X, y: loftY - 86 },
        ],
        zone: { x: bayX - 3 * TILE, w: b.x - bayX + 4 * TILE },
        emits: open,
      });
    },
    *solve(bot, r) {
      const crateStart = bot.at(r('crate'));
      const hallX = bot.at(r('hall'));
      const gateX = bot.at(r('gate'));
      const y0 = bot.floorAt(r('hall'));
      const loftY = y0 - Math.round(LOFT_UP * TILE);
      const open = () => bot.on(r('open'));
      const doors = bot.w.entities.find((e): e is SecretDoors => e instanceof SecretDoors && e.props.emits === r('open'))!;
      const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const groundLevi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - y0) < 4 && e.props.x > hallX)!;
      const upperLevi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - loftY) < 4);

      yield* bot.lineUp(crateStart - 22);

      // Phase 1: Everyone pushes the Trampoline Crate cleanly out into the Main Hall under the left edge of the Upper Loft!
      const parkX = hallX + Math.round(0.75 * TILE);
      yield* heave(bot, crateStart, (c) => c.x >= parkX || open());

      if (bot.role > 0) {
        // Waiters hold well left of the Trampoline Crate takeoff runway (inside SecretDoors zone so Armer auto-arms!)
        const waitX = hallX - 72 - (bot.role - 1) * 30;
        yield* bot.hold(waitX, open);
        yield* bot.idle(0.25 + bot.role * 0.14);
        // Clean running jump OVER the 60px Trampoline Crate so waiters don't boing onto the Upper Loft into RC-Levi!
        while (bot.b.cx < crate.right + 16) {
          bot.right = true;
          if (bot.p.grounded && crate.x - bot.b.right <= 32 && crate.x - bot.b.right > -4) bot.jump = true;
          else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
        yield* bot.go(gateX + 56, { through: true });
        return;
      }

      // Role 0 (Door Opener): solves both guaranteed split-tier rounds cleanly with zero wrong headbutts!
      const bounceToLoft = function* (): Script {
        const landX = hallX + Math.round(1.6 * TILE);
        while (bot.b.bottom > loftY + 4 && !open()) {
          if (bot.p.grounded && Math.abs(bot.b.bottom - y0) <= 4) {
            // Stand on clear ground beside the crate (left or right side, whichever is closer) and hop cleanly onto its top!
            const onRight = bot.b.cx > crate.cx;
            const approach = onRight ? crate.right + 28 : crate.x - 28;
            if (Math.abs(bot.b.cx - approach) > 12) yield* bot.walk(approach);
            if (upperLevi && upperLevi.awake && upperLevi.x < hallX + 3.2 * TILE) { yield; continue; }
            bot.jump = true;
            yield;
            for (let t = 0; t < 38 && bot.b.vy > -750 && !open(); t++) {
              bot.jump = bot.b.vy < 0;
              if (bot.b.bottom < crate.y + 8 || Math.abs(bot.b.cx - crate.cx) > 30) {
                bot.steer(Math.sign(crate.cx - bot.b.cx));
              }
              yield;
            }
          }
          while ((!bot.p.grounded || bot.b.vy < 0) && !open()) {
            const d = landX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
          yield;
        }
      };

      /** Safely approach `doorCx` without ever jumping under a wrong door, then headbutt `doorCx` when armed! */
      const hitSafeDoor = function* (doorIdx: number, levi: EvilLevi | undefined, deckY: number, safeStagingX: number): Script {
        const doorCx = doors.props.doors[doorIdx].x + RUNE_W / 2;
        const wrongIdx = doorIdx < 2 ? 1 - doorIdx : 5 - doorIdx;
        const wrongCx = doors.props.doors[wrongIdx].x + RUNE_W / 2;
        const midSafeX = (doorCx + wrongCx) / 2;

        while (!open() && doors.safe === doorIdx) {
          if (!bot.p.grounded) { yield; continue; }
          if (Math.abs(bot.b.bottom - deckY) > 12) { yield; return; }
          // If an awake Evil Levi is near target, near wrong door we must pass, or between us and door, wait/boop in open air!
          if (levi && levi.awake) {
            const betweenUsAndDoor = (levi.x - bot.b.cx) * (doorCx - bot.b.cx) > -30 && Math.abs(levi.x - doorCx) < Math.abs(bot.b.cx - doorCx) + 80;
            const nearDoor = Math.abs(levi.x - doorCx) < 100;
            const mustPassWrong = (bot.b.cx - wrongCx) * (doorCx - wrongCx) < 0;
            const leviNearWrong = mustPassWrong && Math.abs(levi.x - wrongCx) < 120;
            const nearWrong = Math.abs(bot.b.cx - wrongCx) < 62;
            if (nearDoor || betweenUsAndDoor || leviNearWrong) {
              // If Levi is approaching us in a door-free zone (safeStagingX or midSafeX), boop him dizzy!
              const underAnyDoor = Math.abs(bot.b.cx - doorCx) < 50 || Math.abs(bot.b.cx - wrongCx) < 50;
              if (!underAnyDoor && Math.abs(levi.x - bot.b.cx) < 88 && bot.p.grounded) {
                yield* bot.hopTo(levi.x + levi.dir * (levi.props.rc ? 36 : 16));
                yield* bot.idle(0.1);
                continue;
              }
              // Otherwise hold at the nearest door-free spot until Levi walks past or comes to get booped!
              const holdX = Math.abs(bot.b.cx - midSafeX) < Math.abs(bot.b.cx - safeStagingX) && !nearWrong ? midSafeX : safeStagingX;
              const d = holdX - bot.b.cx;
              if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              yield;
              continue;
            }
          }

          // Clear path! Walk straight under `doorCx` (no jumping under wrong door!)
          const d = doorCx - bot.b.cx;
          if (Math.abs(d) > 6) {
            bot.steer(Math.sign(d));
            yield;
            continue;
          }
          if (!doors.armed) { yield; continue; }
          // Armed & aligned under the exact safe door — headbutt!
          const prevRound = doors.round;
          bot.jump = true;
          yield;
          for (let t = 0; t < 36 && !open() && doors.round === prevRound; t++) {
            bot.jump = bot.b.vy < 0;
            const dx = doorCx - bot.b.cx;
            if (Math.abs(dx) > 4) bot.steer(Math.sign(dx));
            yield;
            if (bot.p.grounded) break;
          }
          yield* bot.idle(0.12);
        }
      };

      while (!open()) {
        const target = doors.safe;
        if (target >= 2) {
          // Upper Loft round (■ or ★)
          if (bot.b.bottom > loftY + 12) {
            yield* bounceToLoft();
            yield;
            continue;
          }
          yield* hitSafeDoor(target, upperLevi, loftY, hallX + Math.round(1.4 * TILE));
        } else {
          // Ground tier round (▲ or ●)
          if (bot.b.bottom < y0 - 20) {
            // Drop cleanly off the RIGHT edge of the Upper Loft straight down to the ground floor!
            while (bot.b.bottom < y0 - 4 && !open()) { bot.right = true; yield; }
            yield* bot.idle(0.1);
            continue;
          }
          // If still left of the Trampoline Crate on ground, hop cleanly over the crate into the open hall!
          if (bot.b.cx < crate.right + 12) {
            yield* bot.go(hallX + Math.round(4.9 * TILE), { tol: 14, max: 3 });
            yield;
            continue;
          }
          yield* hitSafeDoor(target, groundLevi, y0, hallX + Math.round(4.9 * TILE));
        }
        yield;
      }

      // Solved! If still on Upper Loft, drop off right side toward the open Exit Gate!
      while (bot.b.bottom < y0 - 4) { bot.right = true; yield; }
      yield* bot.idle(0.2);
      yield* bot.go(gateX + 56, { through: true });
    },
  };
};

/**
 * Emergency Broadcast (Act 6 Finale): Hold the Left SinkPad(s) (1 at 2–3p for the Central Updraft;
 * 2 at 4–7p adding an Upstairs Crusher operator) while teammates split across the 2-Deck Broadcast
 * Studio to headbutt the secret CodeLock sequence (▲ ■ downstairs with Ground Evil Levi; ● ★ on the
 * 5.4t Upper Broadcast Booth with Gusty Gale at 2–3p or RC-Car Evil Levi + Crusher at 4–7p).
 * Solving pops open the East Drop-Hatch and lifts the stay:true Exit Gate!
 */
export const emergencyBroadcast = (): Room => {
  const LOFT_UP = 5.4;
  return {
    lay(b, r) {
      const twoPads = b.n >= 4;
      const padW = twoPads ? 60 : 64;
      const y0 = b.y;
      const loftY = y0 - Math.round(LOFT_UP * TILE);
      const open = r('open');

      b.flat(1.8);
      const p0X = b.x;
      b.sign(twoPads ? 'POWER & DOOR\nHOLD THE BOOTH!' : 'POWER THE LIFT!', -0.4, 3.5);
      placeSinkPad(b, padW, r('p0'), { linger: 1.0, sinkSpeed: 22, riseSpeed: 165, until: open });
      b.mark(r('p0'), -padW / 2);

      if (twoPads) {
        b.flat(1.2); // safe island between p0 and p1
        placeSinkPad(b, padW, r('p1'), { linger: 1.0, sinkSpeed: 22, riseSpeed: 165, until: open });
        b.mark(r('p1'), -padW / 2);
      }
      b.flat(0.8);

      // Central Updraft (`p0 | open`) lifting silently to 5.4t Upper Broadcast Booth
      const updraftX = b.x;
      b.sign('ON AIR!', 0.1, 3.6);
      b.add(Updraft, { x: updraftX, y: y0, w: 2.4 * TILE, h: 6.6 * TILE, when: `${r('p0')} | ${open}`, speed: 310 });
      b.mark(r('updraft'), 1.2 * TILE).flat(2.4);

      // 2-Deck Broadcast Studio (8.8t wide) + 2.0t East Drop-Hatch
      const studioX = b.x;
      b.mark(r('studio'));
      const studioW = 8.8;
      const hatchW = 2.0;

      // Solid Upper Broadcast Booth floor at 5.4t (entry from Central Updraft on the left)
      b.block(0, LOFT_UP, studioW, 0.45);
      b.sign('FLOOR CREW', 3.4, 3.4);
      b.sign('LIVE BROADCAST!', 3.2, LOFT_UP + 3.6);

      // East Drop-Hatch at 5.4t (slides open permanently on `open` so upstairs crew drops straight to Exit Gate!)
      b.add(Mover, {
        x: studioX + Math.round(studioW * TILE), y: loftY, w: Math.round(hatchW * TILE), h: 18,
        dx: -Math.round(hatchW * TILE), when: open, stay: true, speed: 1200, slick: true, look: 'floor',
      });
      // Celebratory Zero-G Broadcast Surge over the Drop-Hatch & Exit Gate when the broadcast clears!
      b.add(MoonZone, {
        x: studioX + Math.round((studioW - 0.4) * TILE),
        y: loftY - Math.round(2.4 * TILE),
        w: Math.round((hatchW + 3.2) * TILE),
        h: Math.round((LOFT_UP + 2.4) * TILE),
        gravity: 0.44,
        when: open,
      });

      // Rune positions: 0=▲ (ground left), 1=● (upper left), 2=■ (ground right), 3=★ (upper right)
      const r0X = studioX + Math.round(2.2 * TILE);
      const r1X = studioX + Math.round(2.2 * TILE);
      const r2X = studioX + Math.round(6.0 * TILE);
      const r3X = studioX + Math.round(6.0 * TILE);
      b.mark(r('r0'), r0X + RUNE_W / 2 - studioX);
      b.mark(r('r2'), r2X + RUNE_W / 2 - studioX);

      // Downstairs Ground Evil Levi
      b.add(EvilLevi, { x: studioX + Math.round(0.6 * TILE), to: studioX + Math.round(8.4 * TILE), y: y0, startX: studioX + Math.round(4.4 * TILE), speed: 74 });

      // Upstairs Hazard: Gusty Gale at 2–3p; Upstairs Crusher (`p1 | open`) + RC-Car Evil Levi at 4–7p!
      if (!twoPads) {
        b.add(Gale, {
          x: studioX, y: loftY - 160, w: Math.round((studioW + hatchW) * TILE), h: 160,
          need: Infinity, on: 1.3, pause: 2.8, off: open,
        });
      } else {
        // Upstairs Toothed Crusher guarding entrance of Upper Broadcast Booth (solid wall above to sky!)
        const crushX = studioX + Math.round(0.2 * TILE);
        b.block(0.2, 30, 0.8, 30 - (LOFT_UP + 2.8));
        b.add(Mover, {
          x: crushX, y: loftY - 112, w: 32, h: 112, dy: -106,
          when: `${r('p1')} | ${open}`, crush: true, speed: 420, returnSpeed: 640, look: 'gate',
        });
        b.mark(r('crusher'), crushX + 16 - studioX);
        b.add(EvilLevi, {
          x: studioX + Math.round(1.2 * TILE), to: studioX + Math.round(8.6 * TILE), y: loftY,
          startX: studioX + Math.round(7.2 * TILE), rc: true, speed: 94, lunge: false,
        });
      }

      // Ground floor under Studio + Drop-Hatch -> stay:true Exit Gate (whose sky-wall also caps Upper Booth!)
      b.flat(studioW + hatchW);
      gate(b, open, r('gate'), { stay: true }).flat(2.0);

      // 2-Deck CodeLock (status panel centered cleanly between the two decks so it's never clipped at the top!)
      b.add(CodeLock, {
        xs: [r0X, r1X, r2X, r3X],
        y: y0 - 86,
        ys: [y0 - 86, loftY - 86, y0 - 86, loftY - 86],
        panelY: y0 - 164,
        zone: { x: p0X - 5 * TILE, w: b.x - p0X + 6 * TILE },
        length: Math.max(4, b.n),
        emits: open,
      });
    },
    *solve(bot, r) {
      const twoPads = bot.n >= 4;
      const updraftCx = bot.at(r('updraft'));
      const studioX = bot.at(r('studio'));
      const gateX = bot.at(r('gate'));
      const y0 = bot.floorAt(r('studio'));
      const loftY = y0 - Math.round(LOFT_UP * TILE);
      const open = () => bot.on(r('open'));
      const lock = bot.w.entities.find((e): e is CodeLock => e instanceof CodeLock && e.props.emits === r('open'))!;
      const p0 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p0'))!;
      const p1 = twoPads ? bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))! : null;
      const groundLevi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - y0) < 4 && e.props.x > studioX)!;
      const upperLevi = twoPads ? bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - loftY) < 4) : undefined;
      const gale = !twoPads ? bot.w.entities.find((e): e is Gale => e instanceof Gale && Math.abs(e.props.x - studioX) < 8) : undefined;
      const crusher = twoPads ? bot.w.entities.find((e): e is Mover => e instanceof Mover && e.crush && Math.abs(e.props.y - (loftY - 112)) < 4)!.slab : null;

      yield* bot.lineUp(p0.props.x - 22);

      // Assign roles strictly front-to-back so nobody ever walks into a waiter!
      // 2p: 0=Runner, 1=P0. 3p: 0=Upper, 1=Ground, 2=P0. 4–7p: 0=Upper, 1=Ground, 2=P1, 3=P0, 4..=Waiters behind P0!
      const isUpperRunner = bot.role === 0;
      const isGroundRunner = bot.n >= 3 && bot.role === 1;
      const isP1 = twoPads && bot.role === 2;
      const isP0 = bot.role === (twoPads ? 3 : bot.n - 1);

      if (isP0 || isP1) {
        const pad = isP0 ? p0 : p1!;
        const safeX = isP0 ? p0.props.x - 20 : p0.props.x + p0.width + 24;
        // Wait for teammate directly ahead (and Ground Runner to walk deep into Ground Studio at 3–7p!) before turning on Updraft / Crusher!
        const ahead = who(bot, bot.role - 1);
        yield* bot.until(() => (ahead.body.cx > pad.props.x + pad.width + 12 && (!isP0 || bot.n < 3 || who(bot, 1).body.cx > studioX + 44)) || open());
        while (bot.b.cx < pad.pad.cx - 8 && !open()) {
          bot.right = true;
          if (bot.b.bottom > y0 + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
        if (bot.n === 2 && isP0) {
          // At 2p, toggle Updraft ON only when Role 0 needs to ride UP; step OFF p0 when Role 0 needs to drop DOWN!
          const runner = who(bot, 0);
          while (!open()) {
            const next = lock.code[lock.at];
            const needUp = (next === 1 || next === 3) && runner.body.bottom > loftY + 12;
            if (!needUp) {
              const d = safeX - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
              if (bot.b.bottom > y0 + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
              yield;
              continue;
            }
            yield* operateSinkPad(bot, pad, safeX, () => open() || !((lock.code[lock.at] === 1 || lock.code[lock.at] === 3) && runner.body.bottom > loftY + 12));
            yield;
          }
        } else {
          yield* operateSinkPad(bot, pad, safeX, open);
        }
        while (bot.b.bottom > y0 + 2) { bot.right = true; bot.jump = bot.p.grounded || bot.b.vy < 0; yield; }
        yield* bot.idle(isP1 ? 0.15 : 0.35);
        yield* bot.go(gateX + 56, { through: true });
        return;
      }

      if (!isUpperRunner && !isGroundRunner) {
        // Extra teammates at 5–7p wait cleanly behind p0 (wait until P0 takes p0 so nobody jumps ahead of P0/P1!)
        const waitIdx = bot.role - 4;
        const waitX = p0.props.x - 48 - waitIdx * 28;
        yield* bot.until(() => who(bot, 3).body.cx >= p0.props.x + 8 || open());
        yield* bot.hold(waitX, open);
        yield* bot.idle(0.25 + waitIdx * 0.14);
        yield* bot.go(gateX + 56, { through: true });
        return;
      }

      /** Safely headbutt rune `idx` on our deck without accidentally bonking the other rune on the same deck. */
      const hitDeckRune = function* (idx: number, levi: EvilLevi | undefined, deckY: number, safeHoldX: number): Script {
        const runeCx = lock.props.xs[idx] + RUNE_W / 2;
        const otherIdx = idx === 0 ? 2 : idx === 2 ? 0 : idx === 1 ? 3 : 1;
        const otherCx = lock.props.xs[otherIdx] + RUNE_W / 2;
        const midX = (runeCx + otherCx) / 2;

        while (!open() && lock.code[lock.at] === idx) {
          if (!bot.p.grounded) {
            if (deckY < y0 - 40 && bot.b.x < studioX + 6) bot.right = true;
            yield;
            continue;
          }
          if (Math.abs(bot.b.bottom - deckY) > 16) { yield; return; }

          // At 2–3p upstairs: respect Gusty Gale calm windows!
          if (gale && deckY < y0 - 40 && gale.calmFor(bot.w) <= 0.15) {
            bot.right = true;
            yield;
            continue;
          }

          // Avoid colliding with or jumping under wrong rune because of Evil Levi
          if (levi && levi.awake) {
            const nearTarget = Math.abs(levi.x - runeCx) < 92;
            const between = (levi.x - bot.b.cx) * (runeCx - bot.b.cx) > -24 && Math.abs(levi.x - runeCx) < Math.abs(bot.b.cx - runeCx) + 80;
            if (nearTarget || between) {
              const underRune = Math.abs(bot.b.cx - runeCx) < 50 || Math.abs(bot.b.cx - otherCx) < 50;
              if (!underRune && Math.abs(levi.x - bot.b.cx) < 88 && bot.p.grounded) {
                yield* bot.hopTo(levi.x + levi.dir * (levi.props.rc ? 36 : 16));
                yield* bot.idle(0.1);
                continue;
              }
              const holdX = Math.abs(bot.b.cx - midX) < Math.abs(bot.b.cx - safeHoldX) && Math.abs(bot.b.cx - otherCx) > 54 ? midX : safeHoldX;
              const d = holdX - bot.b.cx;
              if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              yield;
              continue;
            }
          }

          const d = runeCx - bot.b.cx;
          if (Math.abs(d) > 6) {
            bot.steer(Math.sign(d));
            yield;
            continue;
          }
          if (!lock.armed) { yield; continue; }
          const before = lock.at;
          bot.jump = true;
          yield;
          for (let t = 0; t < 36 && !open() && lock.at === before; t++) {
            bot.jump = bot.b.vy < 0;
            const dx = runeCx - bot.b.cx;
            if (Math.abs(dx) > 4) bot.steer(Math.sign(dx));
            yield;
            if (bot.p.grounded) break;
          }
          yield* bot.idle(0.1);
        }
      };

      const crossPadsToUpdraft = function* (): Script {
        while (bot.b.cx < updraftCx - 8 && !open()) {
          bot.right = true;
          if (bot.b.bottom > y0 + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
      };

      const floatIntoBooth = function* (): Script {
        const landX = twoPads ? studioX + Math.round(1.5 * TILE) : studioX + Math.round(1.2 * TILE);
        while (bot.b.bottom > loftY + 4 && !open()) {
          if (bot.p.grounded && bot.b.cx > updraftCx + 56) {
            // On ground right of Updraft: walk left to Updraft's right edge cleanly (jumping over Ground Levi if needed)
            yield* bot.go(updraftCx + 58, { tol: 12, max: 3 });
          }
          // Wait in Updraft center until a full 6px ABOVE loftY (never drift under Upper Booth ceiling!) AND entrance is clear!
          const readyToEnter = bot.b.bottom <= loftY - 6
            && (!crusher || crusher.bottom < loftY - 56)
            && (!upperLevi || !upperLevi.awake || upperLevi.x > studioX + 3.0 * TILE)
            && (!gale || gale.calmFor(bot.w) > 0.6);
          if (readyToEnter) {
            bot.right = true;
          } else {
            const d = updraftCx - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
        while (bot.b.cx < landX - 6 && bot.b.bottom <= loftY + 6 && !open()) {
          bot.right = true;
          yield;
        }
      };

      if (isGroundRunner) {
        // Dedicated Downstairs Runner (at 3–7p): pause just left of Central Updraft until crossing linger clears,
        // then walk straight through the off Updraft deep into Ground Studio BEFORE p0 turns Updraft on!
        yield* bot.idle(0.08);
        const safeGroundX = studioX + Math.round(4.1 * TILE);
        const updraftLeft = updraftCx - Math.round(1.2 * TILE);
        while (bot.b.cx < updraftLeft - 18 && !open()) {
          bot.right = true;
          if (bot.b.bottom > y0 + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
        yield* bot.until(() => !bot.on(r('p0')) || open());
        while (bot.b.cx < studioX + 52 && !open()) {
          bot.right = true;
          yield;
        }
        while (!open()) {
          const next = lock.code[lock.at];
          if (next === 0 || next === 2) {
            yield* hitDeckRune(next, groundLevi, y0, safeGroundX);
          } else {
            // Hold safely in the open center between ▲ and ■ (far from active Updraft!) while Upstairs Runner handles ● / ★!
            if (groundLevi.awake && Math.abs(groundLevi.x - bot.b.cx) < 84 && bot.p.grounded) {
              yield* bot.hopTo(groundLevi.x + groundLevi.dir * 16);
              yield* bot.idle(0.1);
              continue;
            }
            const d = safeGroundX - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            yield;
          }
        }
        yield* bot.idle(0.2);
        yield* bot.go(gateX + 56, { through: true });
        return;
      }

      // Role 0: Upstairs Runner (and also handles Downstairs at 2p!)
      yield* crossPadsToUpdraft();
      const safeUpperX = studioX + Math.round(1.5 * TILE);
      const safeGroundX = studioX + Math.round(4.1 * TILE);

      while (!open()) {
        const next = lock.code[lock.at];
        const isUpRune = next === 1 || next === 3;
        if (isUpRune) {
          if (bot.b.bottom > loftY + 12 || bot.b.x < studioX + 6) {
            yield* floatIntoBooth();
            yield;
            continue;
          }
          yield* hitDeckRune(next, upperLevi, loftY, safeUpperX);
        } else if (bot.n === 2) {
          // At 2p, Role 0 handles both decks! Drop cleanly down through the Central Updraft shaft once P0 releases p0!
          if (bot.b.bottom < y0 - 20) {
            while (bot.b.bottom < y0 - 4 && !open()) {
              const d = updraftCx - bot.b.cx;
              if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              yield;
            }
            yield* bot.idle(0.1);
            continue;
          }
          yield* hitDeckRune(next, groundLevi, y0, safeGroundX);
        } else {
          // At 3–7p, wait safely on Upper Booth (away from runes & RC-Levi) while Ground Runner hits ▲ / ■!
          if (bot.b.bottom > loftY + 12 || bot.b.x < studioX + 6) {
            yield* floatIntoBooth();
            yield;
            continue;
          }
          if (upperLevi && upperLevi.awake && Math.abs(upperLevi.x - bot.b.cx) < 84 && bot.p.grounded) {
            const underRune = Math.abs(bot.b.cx - (lock.props.xs[1] + RUNE_W / 2)) < 50 || Math.abs(bot.b.cx - (lock.props.xs[3] + RUNE_W / 2)) < 50;
            if (!underRune) { yield* bot.hopTo(upperLevi.x); yield* bot.idle(0.1); continue; }
          }
          const d = safeUpperX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          yield;
        }
        yield;
      }

      // Solved! East Drop-Hatch is open — drop straight down right in front of the Exit Gate!
      if (bot.b.bottom < y0 - 20) {
        while (bot.b.bottom < y0 - 4) { bot.right = true; yield; }
      }
      yield* bot.idle(0.2);
      yield* bot.go(gateX + 56, { through: true });
    },
  };
};
