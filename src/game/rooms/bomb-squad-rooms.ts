import { TILE } from '../core/constants.ts';
import type { Dim } from '../core/body.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Bumper } from '../entities/bumper.ts';
import { Ember } from '../entities/ember.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Ice } from '../entities/ice.ts';
import { Laser } from '../entities/laser.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Watcher } from '../entities/watcher.ts';
import { crowd, lerpN } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import type { Stretch } from './rifts.ts';
import type { Room } from './room.ts';

const SINK_DEPTH = 80;

/** Generous 2–3p fuse (4.2s) and brisk 4–7p fuse (4.0s) — still requires 4–16+ live passes per room! */
const fuseFor = (n: number, lo = 4.0, hi = 4.2) => (n <= 3 ? hi : lo);

/** Place one SinkPad over a spike pit of width `wPx`. Advances `b.x` by `wPx`. */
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

const findEmber = (bot: Bot, emits: string) =>
  bot.w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === emits)!;

const findPad = (bot: Bot, emits: string) =>
  bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === emits)!;

/**
 * Natural left-to-right SinkPad alignment (back players hold, front players run — ZERO crossing over!):
 * - Holder 0 (frontmost holder) stands at `pad.right - 16` (`b.right = pad.right - 2`, solidly ON pad).
 * - Holder 1 (when `need === 2`) stands at `pad.right - 52` (solidly ON pad, 6px from Holder 0 -> Ember reach!).
 * - Runner stands at `pad.right + 16` (`b.x = pad.right + 2`, STRICTLY OFF pad, 4px from Holder 0 -> Ember reach!).
 */
const holderX = (pad: SinkPad, need: number, idx: number) =>
  need === 2
    ? (idx === 0 ? pad.pad.right - 22 : Math.max(pad.pad.x + 22, pad.pad.right - 62))
    : Math.max(pad.pad.x + 20, pad.pad.right - 30);

const runnerX = (pad: SinkPad) => pad.pad.right + 15;

/** Check that the actual holder roles (`role` in `[1..need]`) are on the SinkPad (even during a micro-hop!). */
const holdersOnPad = (bot: Bot, pad: SinkPad, need: number) =>
  bot.peers
    .filter((p) => p.role >= 1 && p.role <= need)
    .every((p) => p.b.cx > pad.pad.x + 4 && p.b.cx < pad.pad.right - 4 && p.b.bottom > pad.pad.y - 48);

/**
 * Tiny 1-tick hop out of a sunken SinkPad pit onto the adjacent solid lip (never overshooting the lip!).
 * Releases jump on tick 2 so the arc lands cleanly ~24px onto solid ground.
 */
function* escapePit(bot: Bot, floorY: number, dir: 1 | -1, landTarget?: number): Script {
  if (bot.p.grounded && bot.b.bottom > floorY + 3) {
    bot.jump = true;
    bot.steer(dir);
    yield;
    // Release jump (short hop!) and only steer until just over the pit lip, then brake!
    while (!bot.p.grounded) {
      if (landTarget === undefined || (dir > 0 ? bot.b.cx < landTarget : bot.b.cx > landTarget)) {
        bot.steer(dir);
      } else if (Math.abs(bot.b.vx) > 40) {
        bot.steer(-dir);
      }
      yield;
    }
  }
}

/**
 * Stand on a SinkPad at `targetX`. Uses `bot.go()` when far away (e.g. crossing the Ice Rink),
 * a full jump if physically blocked by a waiting crowd just outside the pad, and a 1-tick micro-hop
 * (< 0.22s air time, shorter than linger!) once on the pad when sunk past 35%.
 */
function* holdSinkPadAt(bot: Bot, pad: SinkPad, targetX: number, done: () => boolean): Script {
  if (bot.b.cx < pad.pad.x - 280 || bot.b.cx > pad.pad.right + 280) {
    yield* bot.go(pad.pad.x - 18, { tol: 14, max: 5 });
  }
  let stuck = 0;
  let prevX = bot.b.cx;
  while (!done()) {
    const onPad = bot.b.cx > pad.pad.x + 2 && bot.b.cx < pad.pad.right - 2;
    const d = targetX - bot.b.cx;
    const moved = Math.abs(bot.b.cx - prevX);
    prevX = bot.b.cx;
    if (Math.abs(d) > 4) {
      bot.steer(Math.sign(d));
      if (!onPad && bot.p.grounded && moved < 0.8 && Math.abs(d) > 12) {
        if (++stuck > 6) {
          stuck = 0;
          // Full jump cleanly OVER a blocking teammate onto targetX!
          bot.jump = true;
          yield;
          while (!bot.p.grounded && !done()) {
            const dx = targetX - bot.b.cx;
            if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
            bot.jump = bot.b.vy < 0;
            yield;
          }
          prevX = bot.b.cx;
          continue;
        }
      } else {
        stuck = 0;
      }
    } else {
      stuck = 0;
    }
    if (onPad && !pad.state.locked && pad.sunk > 0.35 && bot.p.grounded) {
      bot.jump = true;
      yield;
      while (!bot.p.grounded && !done()) {
        const dx = targetX - bot.b.cx;
        if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
        yield;
      }
      prevX = bot.b.cx;
      continue;
    }
    yield;
  }
}

/**
 * Perform a MoonZone leap from takeoff edge `takeX` (at floor `takeY`) across a wide/rising chasm
 * onto `landX` at height `landY`.
 */
function* moonLeap(
  bot: Bot,
  takeX: number,
  takeY: number,
  landX: number,
  landY: number,
  ready: () => boolean,
  abort: () => boolean = () => false,
): Script {
  const landed = () => bot.p.grounded && bot.b.cx >= landX - 24 && (bot.b.bottom <= landY + 4 || bot.b.cx >= landX + 120);
  while (!abort() && !landed()) {
    const runStart = takeX - 48;
    while (!bot.p.grounded && !abort() && bot.b.cx < takeX + 4) {
      if (bot.b.cx > runStart) bot.left = true;
      yield;
    }
    yield* escapePit(bot, takeY, 1, runStart);
    let stuck = 0;
    let prevX = bot.b.cx;
    while ((!ready() || bot.b.cx > takeX - 32) && !abort() && bot.p.grounded && bot.b.cx < landX - 60) {
      if (bot.b.bottom > takeY + 3) { yield* escapePit(bot, takeY, 1, runStart); prevX = bot.b.cx; continue; }
      const moved = Math.abs(bot.b.cx - prevX);
      prevX = bot.b.cx;
      const d = runStart - bot.b.cx;
      if (Math.abs(d) > 8) {
        bot.steer(Math.sign(d));
        if (moved < 0.8 && ready() && ++stuck > 8) break;
      } else if (ready()) break;
      yield;
    }
    if (abort()) return;
    let jumped = false;
    for (let t = 0; t < 180 && !abort(); t++) {
      if (landed()) return;
      if (bot.p.grounded && !jumped) {
        if (bot.b.bottom > takeY + 3) { yield* escapePit(bot, takeY, 1, runStart); break; }
        bot.right = true;
        if (bot.b.cx >= takeX + 2) {
          bot.jump = true;
          jumped = true;
        }
      } else if (!bot.p.grounded) {
        bot.jump = bot.b.vy < 0;
        if (bot.b.cx < landX + 28) bot.right = true;
        else if (bot.b.cx > landX + 58) bot.left = true;
      } else {
        break;
      }
      yield;
    }
    yield;
  }
}

/**
 * Ride a chain of neon Bumpers from `takeX` (at floor `takeY`) across spikes onto `landX` at height `landY`.
 */
function* bumperRide(
  bot: Bot,
  takeX: number,
  takeY: number,
  landX: number,
  landY: number,
  ready: () => boolean,
  abort: () => boolean = () => false,
): Script {
  const landed = () => bot.p.grounded && bot.b.cx >= landX - 22 && (bot.b.bottom <= landY + 4 || bot.b.cx >= landX + 120);
  while (!abort() && !landed()) {
    const runStart = takeX - 48;
    while (!bot.p.grounded && !abort() && bot.b.cx < takeX + 4) {
      if (bot.b.cx > runStart) bot.left = true;
      yield;
    }
    yield* escapePit(bot, takeY, 1, runStart);
    let stuck = 0;
    let prevX = bot.b.cx;
    while ((!ready() || bot.b.cx > takeX - 32) && !abort() && bot.p.grounded && bot.b.cx < landX - 60) {
      if (bot.b.bottom > takeY + 3) { yield* escapePit(bot, takeY, 1, runStart); prevX = bot.b.cx; continue; }
      const moved = Math.abs(bot.b.cx - prevX);
      prevX = bot.b.cx;
      const d = runStart - bot.b.cx;
      if (Math.abs(d) > 8) {
        bot.steer(Math.sign(d));
        if (moved < 0.8 && ready() && ++stuck > 8) break;
      } else if (ready()) break;
      yield;
    }
    if (abort()) return;
    let launched = false;
    let runBlocked = 0, runPrevX = bot.b.cx;
    for (let t = 0; t < 240 && !abort(); t++) {
      if (landed()) return;
      if (bot.p.grounded && !launched) {
        if (bot.b.bottom > takeY + 3) { yield* escapePit(bot, takeY, 1, runStart); break; }
        const moved = Math.abs(bot.b.cx - runPrevX);
        runPrevX = bot.b.cx;
        bot.right = true;
        if (bot.b.cx >= takeX - 6) {
          bot.jump = true;
          launched = true;
        } else if (moved < 0.8 && ++runBlocked > 6) {
          bot.jump = true;
          runBlocked = 0;
        } else if (moved >= 0.8) {
          runBlocked = 0;
        }
      } else if (!bot.p.grounded) {
        bot.jump = bot.b.vy < 0;
        if (bot.b.cx < landX + 26) bot.right = true;
        else if (bot.b.cx > landX + 56) bot.left = true;
      } else {
        break;
      }
      yield;
    }
    yield;
  }
}

/**
 * Actively converge carrier and nearest ready teammate within `[minX, maxX]` so the Ember passes smoothly.
 * If a non-ready teammate physically blocks the carrier from reaching a ready teammate, the carrier hops over them!
 */
function* exchangeBomb(
  bot: Bot,
  bomb: Ember,
  meetX: number,
  floorY: number,
  done: () => boolean,
  minX = -Infinity,
  maxX = Infinity,
): Script {
  const clamp = (x: number) => Math.max(minX, Math.min(maxX, x));
  let blocked = 0;
  let prevX = bot.b.cx;
  while (!done() && !bomb.state.done) {
    const moved = Math.abs(bot.b.cx - prevX);
    prevX = bot.b.cx;
    const carrier = bomb.by !== null ? bot.w.players[bomb.by] : null;
    let target = clamp(meetX);
    if (carrier === bot.p) {
      const receiver = bot.w.players
        .filter((p) => p !== bot.p && bomb.ready(p.slot, bot.w) && Math.abs(p.body.bottom - bot.b.bottom) < 80 && p.body.cx >= minX - 60 && p.body.cx <= maxX + 60)
        .sort((a, b) => Math.abs(a.body.cx - bot.b.cx) - Math.abs(b.body.cx - bot.b.cx))[0];
      if (receiver) target = clamp(receiver.body.cx);
    } else if (carrier && bomb.ready(bot.slot, bot.w) && Math.abs(carrier.body.bottom - bot.b.bottom) < 80) {
      target = clamp(carrier.body.cx);
    } else if (carrier && carrier !== bot.p && bot.role > 0) {
      // Already used this round (and not the frontmost launcher): stay neatly at meetX (NEVER shove SinkPad holders!).
      target = clamp(meetX);
    }
    const d = target - bot.b.cx;
    // Never stay perched on a teammate's head out of vertical Ember reach! Slide OFF decisively (never off a left cliff!).
    const under = bot.w.physics.groundUnder(bot.b);
    if (bot.p.grounded && under?.person) {
      const slideDir =
        bot.b.cx < minX + 18 ? 1 :
        bot.b.cx > maxX - 18 ? -1 :
        Math.abs(d) > 22 ? Math.sign(d) : (bot.b.cx >= under.cx ? 1 : -1);
      bot.steer(slideDir);
      yield;
      continue;
    }
    const needJumpToReach =
      Math.abs(d) > 14 ||
      (carrier === bot.p && Math.abs(target - bot.b.cx) > 14) ||
      (!!carrier && bomb.ready(bot.slot, bot.w) && Math.abs(target - bot.b.cx) > 14);
    if (Math.abs(d) > 4 || needJumpToReach) {
      if (Math.abs(d) > 4) bot.steer(Math.sign(d));
      else if (carrier) bot.steer(Math.sign(carrier.body.cx - bot.b.cx));
      if (bot.p.grounded && bot.b.bottom > floorY + 3) {
        bot.jump = true;
      } else if (bot.p.grounded && needJumpToReach && moved < 0.8) {
        if (++blocked > 6) {
          blocked = 0;
          bot.jump = true;
          yield;
          while (!bot.p.grounded && !done() && !bomb.state.done) {
            const dx = target - bot.b.cx;
            if (Math.abs(dx) > 4) bot.steer(Math.sign(dx));
            bot.jump = bot.b.vy < 0;
            yield;
          }
          prevX = bot.b.cx;
          continue;
        }
      } else {
        blocked = 0;
      }
    } else {
      blocked = 0;
    }
    yield;
  }
}

/**
 * 1. Lunar Relay: Ember in a 1.6t tunnel -> SinkPad 1 powers MoonZone 1 (gravity 0.36) across a
 * 5.8t chasm rising +2.8t to the Mid-Vault (moon2 latch + SinkPad 2) -> MoonZone 2 across a 6.0t
 * chasm rising +2.4t (+5.2t total) to the Goal Vault + ExitGate + safe step-downs.
 */
export const lunarRelay = (): Room => {
  const needOf = (n: number) => (n >= 5 ? 2 : 1);
  return {
    lay(b, r) {
      const need = needOf(b.n);
      const padW = need === 2 ? 84 : 60;

      b.flatPx(crowd(b.n, 0.5)).flat(0.6).mark(r('entry'));

      // 1.6t ceiling tunnel housing the Ember (prevents throwing/stacking on entry).
      b.sign('HOT POTATO!', -0.1, 3.5);
      b.block(0, 30, 2.2, 30 - 1.6);
      const emberX = b.x + 1.1 * TILE, emberY = b.y - 26;
      b.mark(r('bomb'), 1.1 * TILE).flat(2.2);

      // Apron -> SinkPad 1 -> 1.8t solid takeoff lip.
      b.flat(0.6);
      placeSinkPad(b, padW, r('pad1'), {
        need, linger: 0.30, sinkSpeed: 18, perRider: 5, riseSpeed: 150,
        until: `${r('moon2')} | ${r('boom')}`,
      });
      b.mark(r('pad1'), -padW / 2);
      b.flat(1.8).mark(r('take1'));
      b.sign('ONE SMALL LEAP', -0.6, 3.4);

      // MoonZone 1 over 5.8t chasm rising +2.8t. Starts 0.8t before take1 so hopping over SinkPad 1 stays on Earth gravity!
      const take1X = b.x, baseY = b.y;
      b.add(MoonZone, {
        x: take1X - 0.8 * TILE, y: baseY - 8.8 * TILE,
        w: (0.8 + 5.8 + 1.4) * TILE, h: 10.2 * TILE,
        gravity: 0.36, when: `${r('pad1')} | ${r('moon2')} | ${r('boom')}`,
      });
      b.gap(5.8).rise(2.8).mark(r('mid'));

      // Mid-Vault: landing (generous 2.4t so 7p left waiters stand flat without head-stacking!) + moon2 latch + SinkPad 2 + 1.8t takeoff lip.
      b.flat(2.4);
      button(b, r('moon2'), 1, { latch: true, w: 56 });
      b.flat(0.6);
      placeSinkPad(b, padW, r('pad2'), {
        need, linger: 0.45, sinkSpeed: 12, perRider: 3, riseSpeed: 150,
        until: r('boom'),
      });
      b.mark(r('pad2'), -padW / 2);
      b.flat(1.8).mark(r('take2'));
      b.sign("DON'T DROP IT!", -0.6, 3.4);

      // MoonZone 2 over 5.6t chasm rising +2.4t (+5.2t total — impossible without MoonZone, forgiving landing margin!).
      const take2X = b.x, midY = b.y;
      b.add(MoonZone, {
        x: take2X - 0.8 * TILE, y: midY - 8.6 * TILE,
        w: (0.8 + 5.6 + 1.4) * TILE, h: 10.0 * TILE,
        gravity: 0.34, when: `${r('pad2')} | ${r('boom')}`,
      });
      b.gap(5.6).rise(2.4).mark(r('vault'));

      // Goal Vault + Ember + ExitGate.
      b.sign('BOOM!', 0.4, 3.1);
      b.flat(1.8).mark(r('goal'));
      b.add(Ember, { x: emberX, y: emberY, fuse: fuseFor(b.n), goalX: b.x, goalY: b.y, emits: r('boom') });
      b.flat(1.2);
      gate(b, r('boom'), r('gate'), { stay: true, speed: 900 });
      b.flat(1.6);

      // Safe step-downs back to baseline (-5.2t total).
      b.rise(-2.6).flat(2.2).rise(-2.6).flat(2.0).mark(r('end'));
    },
    *solve(bot, r) {
      const need = needOf(bot.n);
      const bomb = findEmber(bot, r('boom'));
      const pad1 = findPad(bot, r('pad1'));
      const pad2 = findPad(bot, r('pad2'));
      const entryX = bot.at(r('entry'));
      const baseY = bot.floorAt(r('entry'));
      const take1X = bot.at(r('take1'));
      const midX = bot.at(r('mid'));
      const midY = bot.floorAt(r('mid'));
      const moon2X = bot.at(r('moon2'));
      const take2X = bot.at(r('take2'));
      const vaultX = bot.at(r('vault'));
      const vaultY = bot.floorAt(r('vault'));
      const goalX = bot.at(r('goal'));
      const endX = bot.at(r('end'));

      // Strict monotonic left-to-right order (ZERO crossing over teammates!):
      // role === 0 (rightmost): Lead runner (right of SinkPad)
      // role 1..need (middle): SinkPad holders (directly on SinkPad!)
      // role > need (leftmost): Left waiters (left of SinkPad!)
      const isHolder = bot.role >= 1 && bot.role <= need;
      const hIdx = bot.role - 1;
      const h1X = holderX(pad1, need, hIdx);
      const h2X = holderX(pad2, need, hIdx);
      const r1X = runnerX(pad1);
      const r2X = runnerX(pad2);

      yield* bot.lineUp(entryX - 18, undefined, 31);

      if (isHolder) {
        // Hold SinkPad 1 until `moon2` latches (at 2p, hop off once mate is well past midpoint so we meet on Mid-Vault in time!).
        yield* holdSinkPadAt(bot, pad1, h1X, () => {
          if (bot.on(r('moon2')) || bomb.state.done) return true;
          if (bot.n === 2) {
            const mate = bot.w.players.find((p) => p !== bot.p)!;
            return mate.body.cx > take1X + 3.4 * TILE && mate.body.bottom < midY + 40;
          }
          return false;
        });
        // Wait for moon2 AND every left waiter (`role > need`) to clear take1X + 40 (and hIdx 1 waits for hIdx 0) — ZERO takeoff collisions!
        if (bot.n >= 3) {
          yield* bot.until(() =>
            bomb.state.done || (
              bot.peers.filter((p) => p.role > need).every((p) => p.b.cx > take1X + 40) &&
              (hIdx === 0 || bot.peers.some((p) => p.role === 1 && p.b.cx > take1X + 40))
            ),
          );
        }
        yield* moonLeap(bot, take1X, baseY, midX + 34, midY, () => bot.on(r('moon2')) || bomb.state.done);
        if (bot.n === 2) {
          yield* exchangeBomb(bot, bomb, midX + 42, midY, () => bomb.state.done || bomb.by === bot.slot, midX + 16, pad2.pad.x - 12);
        }
        yield* holdSinkPadAt(bot, pad2, h2X, () => bomb.state.done);
        // After boom, launch Chasm 2 strictly one-by-one in `bot.role` order (each waits until all p.role < bot.role land at vaultX - 24!).
        const myTurn2 = () => bot.peers.filter((p) => p.role < bot.role).every((p) => p.b.cx >= vaultX - 24);
        while (!myTurn2()) {
          const under = bot.w.physics.groundUnder(bot.b);
          if (bot.p.grounded && under?.person) bot.steer(bot.b.cx < midX + 56 ? 1 : -1);
          else if (bot.b.cx < midX + 36) bot.right = true;
          else if (bot.b.cx > pad2.pad.right - 8) bot.left = true;
          else if (bot.p.grounded && Math.abs(bot.b.vx) > 20) bot.steer(-Math.sign(bot.b.vx));
          yield;
        }
        yield* moonLeap(bot, take2X, midY, vaultX + 34, vaultY, () => bot.on(r('pad2')) || bomb.state.done);
      } else {
        // ONLY lead runner (`role === 0`) waits on the 1.8t takeoff lip right of SinkPad 1 (r1X);
        // left waiters (`role > need`) wait cleanly LEFT of SinkPad 1, stepping onto pad1 ONLY if needed for a round-robin pass!
        if (bot.role === 0) {
          const fuse = fuseFor(bot.n);
          if (bot.n >= 3) {
            // Sprint straight past pad1 to take1X - 18 (>50px from Holder 0) and launch Chasm 1 immediately when pad1 lights up!
            while (!bomb.state.done && !bot.on(r('moon2')) && bot.b.cx < take1X - 24) {
              bot.right = true;
              if (bot.p.grounded && bot.b.bottom > baseY + 3) bot.jump = true;
              yield;
            }
            yield* moonLeap(
              bot, take1X, baseY, midX + 38, midY,
              () => (bot.on(r('pad1')) && holdersOnPad(bot, pad1, need)) || bot.on(r('moon2')) || bomb.state.done,
              () => !bomb.state.done && !bot.on(r('moon2')) && bomb.by !== bot.slot && bot.b.cx < take1X - 4,
            );
          }
          // 2p (or fallback if bomb passed before takeoff): trade at r1X and leap!
          while (!bomb.state.done && !bot.on(r('moon2')) && bot.b.cx < midX - 20) {
            while (!bomb.state.done && !bot.on(r('moon2')) && bot.b.cx < r1X - 2) {
              bot.right = true;
              if (bot.p.grounded && bot.b.bottom > baseY + 3) bot.jump = true;
              yield;
            }
            yield* exchangeBomb(bot, bomb, r1X + 4, baseY, () => {
              if (bomb.state.done || bot.on(r('moon2'))) return true;
              const followerReady = bot.n === 2 || bot.peers.some((p) => p.role > need && bomb.ready(p.slot, bot.w));
              return bot.on(r('pad1')) && holdersOnPad(bot, pad1, need) && bomb.by === bot.slot && bomb.left > fuse - 0.35 && followerReady;
            }, pad1.pad.right + 2, take1X - 10);
            if (bomb.state.done || bot.on(r('moon2'))) break;
            yield* moonLeap(bot, take1X, baseY, midX + 38, midY, () => bot.on(r('pad1')) || bot.on(r('moon2')) || bomb.state.done, () => !bomb.state.done && !bot.on(r('moon2')) && bomb.by !== bot.slot && bot.b.cx < take1X - 4);
            yield;
          }
        } else {
          const wait1X = pad1.pad.x - 15 - (bot.role - need - 1) * 30;
          const myTurn1 = () =>
            bot.peers
              .filter((p) => p.role === 0 || (p.role > need && p.role < bot.role))
              .every((p) => p.b.cx > take1X + 64);
          yield* exchangeBomb(bot, bomb, wait1X, baseY, () => {
            if (bomb.state.done || bot.on(r('moon2'))) return true;
            return bot.on(r('pad1')) && holdersOnPad(bot, pad1, need) && myTurn1();
          }, entryX - 20, pad1.pad.x - 14);
          // Even if moon2 latched while waiting, launch strictly in role order so nobody deadlocks or collides on take1!
          yield* bot.until(() => bomb.state.done || myTurn1());
          // Hop cleanly OVER any waiting teammate and SinkPad 1 onto the takeoff lip and LAND on Earth gravity before launching!
          let hop1Stuck = 0, hop1Prev = bot.b.cx;
          while (!bomb.state.done && (bot.b.cx < r1X - 2 || !bot.p.grounded)) {
            const moved = Math.abs(bot.b.cx - hop1Prev);
            hop1Prev = bot.b.cx;
            if (bot.b.cx < r1X - 2) bot.right = true;
            const blocked = bot.p.grounded && bot.b.cx < pad1.pad.x && moved < 0.8 && ++hop1Stuck > 4;
            if (!blocked && moved >= 0.8) hop1Stuck = 0;
            if (bot.p.grounded && (blocked || (bot.b.right > pad1.pad.x - 10 && bot.b.cx < pad1.pad.right) || bot.b.bottom > baseY + 3)) {
              bot.jump = true;
              hop1Stuck = 0;
            } else if (!bot.p.grounded) bot.jump = bot.b.vy < 0 && bot.b.cx < r1X;
            yield;
          }
          yield* moonLeap(bot, take1X, baseY, midX + 38, midY, () => bot.on(r('pad1')) || bot.on(r('moon2')) || bomb.state.done);
        }
        yield* bot.go(moon2X, { tol: 10, max: 2.5 });

        if (bot.role === 0) {
          if (bot.n === 2) {
            yield* exchangeBomb(bot, bomb, midX + 38, midY, () => bomb.state.done || bomb.by !== bot.slot, midX + 16, pad2.pad.x - 12);
          } else {
            // Wait right at moon2X (next to pad2!) so incoming teammates & holders are always within Ember reach!
            yield* exchangeBomb(bot, bomb, moon2X, midY, () => {
              if (bomb.state.done) return true;
              const allHere = bot.peers.every((p) => p.b.cx > midX + 10 && p.b.bottom <= midY + 60);
              return allHere && holdersOnPad(bot, pad2, need);
            }, midX + 16, pad2.pad.right - 14);
          }
          // Hop cleanly OVER any waiters and SinkPad 2 onto the takeoff lip (r2X), then wait for fresh pass + holdersOnPad!
          let hopStuck = 0, hopPrevX = bot.b.cx;
          while (!bomb.state.done && (bot.b.cx < r2X - 2 || !bot.p.grounded)) {
            const moved = Math.abs(bot.b.cx - hopPrevX);
            hopPrevX = bot.b.cx;
            if (bot.b.cx < r2X - 2) bot.right = true;
            const blockedLeft = bot.p.grounded && bot.b.cx < pad2.pad.x && moved < 0.8 && ++hopStuck > 4;
            if (!blockedLeft && moved >= 0.8) hopStuck = 0;
            if (bot.p.grounded && (blockedLeft || (bot.b.right > pad2.pad.x - 36 && bot.b.cx < pad2.pad.right) || bot.b.bottom > midY + 3)) {
              bot.jump = true;
              hopStuck = 0;
            } else if (!bot.p.grounded) bot.jump = bot.b.vy < 0 && bot.b.cx < r2X;
            yield;
          }
          const fuse = fuseFor(bot.n);
          while (!bomb.state.done && bot.b.cx < vaultX - 20) {
            yield* exchangeBomb(bot, bomb, r2X + 4, midY, () => {
              if (bomb.state.done) return true;
              return bot.on(r('pad2')) && holdersOnPad(bot, pad2, need) && bomb.by === bot.slot && bomb.left > fuse - 0.35;
            }, pad2.pad.x + 22, take2X - 10);
            if (bomb.state.done) break;
            yield* moonLeap(bot, take2X, midY, vaultX + 34, vaultY, () => bot.on(r('pad2')) || bomb.state.done, () => !bomb.state.done && bomb.by !== bot.slot && bot.b.cx < take2X - 4);
            yield;
          }
        } else {
          // Left waiters spread cleanly LEFT of SinkPad 2 (zero head-stacking!) until boom, then launch strictly by `bot.role`!
          const wait2X = Math.max(midX + 20, pad2.pad.x - 15 - (bot.role - need - 1) * 26);
          yield* exchangeBomb(bot, bomb, wait2X, midY, () => bomb.state.done, midX + 16, pad2.pad.right - 14);
          const myTurn2 = () => bot.peers.filter((p) => p.role < bot.role).every((p) => p.b.cx >= vaultX - 24);
          while (!myTurn2()) {
            const under = bot.w.physics.groundUnder(bot.b);
            if (bot.p.grounded && under?.person) bot.steer(bot.b.cx < midX + 56 ? 1 : -1);
            else if (bot.b.cx < midX + 36) bot.right = true;
            else if (bot.b.cx > pad2.pad.x - 12) bot.left = true;
            else if (bot.p.grounded && Math.abs(bot.b.vx) > 20) bot.steer(-Math.sign(bot.b.vx));
            yield;
          }
          let hopStuck2 = 0, hopPrev2 = bot.b.cx;
          while (bot.b.cx < r2X - 2 || !bot.p.grounded) {
            const moved = Math.abs(bot.b.cx - hopPrev2);
            hopPrev2 = bot.b.cx;
            if (bot.b.cx < r2X - 2) bot.right = true;
            const blocked = bot.p.grounded && bot.b.cx < pad2.pad.x && moved < 0.8 && ++hopStuck2 > 4;
            if (!blocked && moved >= 0.8) hopStuck2 = 0;
            if (bot.p.grounded && (blocked || (bot.b.right > pad2.pad.x - 10 && bot.b.cx < pad2.pad.right) || bot.b.bottom > midY + 3)) {
              bot.jump = true;
              hopStuck2 = 0;
            } else if (!bot.p.grounded) bot.jump = bot.b.vy < 0 && bot.b.cx < r2X;
            yield;
          }
          yield* moonLeap(bot, take2X, midY, vaultX + 34, vaultY, () => bot.on(r('pad2')) || bomb.state.done);
        }

        while (!bomb.state.done) {
          yield* bot.go(goalX, { tol: 8, max: 2 });
          yield;
        }
      }

      yield* bot.until(() => bomb.state.done);
      yield* bot.go(endX - 24, { through: true });
      yield* bot.hold(endX - 24, () => bot.w.players.every((p) => !p.present || p.body.cx >= endX - 180));
    },
  };
};

/**
 * 2. Black Ice: Ember -> Ice + 2.0t spikes + Ice -> SinkPad 1 (linger 0.30, need: n>=5?2:1) lifts
 * Toothed Blast Door 1 -> 7.8t Ice Rink under 3.2t ceiling with RC-Car EvilLevi -> mid latch +
 * SinkPad 2 (linger 0.30) lifts Toothed Blast Door 2 -> 5.0t Ice strip with periodic Laser ->
 * Goal (boom) + ExitGate.
 */
export const blackIce = (): Room => {
  const needOf = (n: number) => (n >= 5 ? 2 : 1);
  return {
    lay(b, r) {
      const need = needOf(b.n);
      const padW = need === 2 ? 84 : 60;

      b.flatPx(crowd(b.n, 0.5)).flat(0.8).mark(r('start'));
      const emberX = b.x + 24, emberY = b.y - 26;
      b.mark(r('bomb'), 24).flat(1.2);

      // Ice + 2.0t spikes + Ice.
      b.sign('NO RUNNING!', 0.2, 3.3);
      b.add(Ice, { x: b.x, y: b.y, w: 3.0 * TILE }).flat(3.0).mark(r('spike1'));
      b.spikes(2.0);
      b.add(Ice, { x: b.x, y: b.y, w: 3.0 * TILE }).flat(3.0);

      // SinkPad 1 + 3.2t apron (too far to solo-slip with linger 0.30!) + Toothed Blast Door 1.
      placeSinkPad(b, padW, r('p1'), {
        need, linger: 0.30, sinkSpeed: 18, perRider: 5, riseSpeed: 150,
        until: `${r('mid')} | ${r('boom')}`,
      });
      b.mark(r('p1'), -padW / 2);
      b.flat(3.2);
      gate(b, `${r('p1')} | ${r('mid')} | ${r('boom')}`, r('door1'), { crush: true, speed: 460, returnSpeed: 900 });

      // 7.8t Ice Rink under 3.6t ceiling with RC-Car EvilLevi (smooth crisp patrol on slippery Ice!).
      const rinkX = b.x, floor = b.y;
      b.mark(r('rink'));
      b.sign('MIND THE RC DOG', 1.4, 4.5);
      b.block(0, 30, 7.8, 30 - 3.6);
      b.add(Ice, { x: rinkX, y: floor, w: 7.8 * TILE });
      b.add(EvilLevi, { x: rinkX + 0.6 * TILE, to: rinkX + 7.2 * TILE, y: floor, startX: rinkX + 6.6 * TILE, rc: true, speed: 68, lunge: false });
      b.flat(7.8).mark(r('rinkEnd'));

      // Mid-Vault: mid latch + SinkPad 2 + 3.2t apron + Toothed Blast Door 2.
      b.flat(0.8);
      button(b, r('mid'), 1, { latch: true, w: 56 });
      b.flat(0.6);
      placeSinkPad(b, padW, r('p2'), {
        need, linger: 0.30, sinkSpeed: 12, perRider: 3, riseSpeed: 150,
        until: r('boom'),
      });
      b.mark(r('p2'), -padW / 2);
      b.flat(4.2);
      gate(b, `${r('p2')} | ${r('boom')}`, r('door2'), { crush: true, speed: 460, returnSpeed: 900 });

      // 5.0t Ice strip with periodic Laser + Goal + ExitGate.
      const ice2X = b.x;
      b.sign('CUT THE BLUE WIRE', 0.2, 3.5);
      b.add(Ice, { x: ice2X, y: b.y, w: 5.0 * TILE });
      b.add(Laser, { x: ice2X + 2.5 * TILE, y: b.y - 6 * TILE, aim: 'down', on: 0.9, pause: lerpN(b.n, 1.8, 2.3), phase: 0.4, off: r('boom') });
      b.flat(5.0).mark(r('goal'), 28);
      b.flat(1.4);
      b.add(Ember, { x: emberX, y: emberY, fuse: fuseFor(b.n), goalX: b.x - 28, goalY: b.y, emits: r('boom') });
      gate(b, r('boom'), r('gate'), { stay: true, speed: 900 });
      b.flat(2.0).mark(r('end'));
    },
    *solve(bot, r) {
      const need = needOf(bot.n);
      const bomb = findEmber(bot, r('boom'));
      const pad1 = findPad(bot, r('p1'));
      const pad2 = findPad(bot, r('p2'));
      const laser = bot.w.entities.find((e): e is Laser => e instanceof Laser && e.props.off === r('boom'))!;
      const startX = bot.at(r('start'));
      const floor = bot.floorAt(r('start'));
      const spike1X = bot.at(r('spike1'));
      const door1X = bot.at(r('door1'));
      const door2X = bot.at(r('door2'));
      const rinkX = bot.at(r('rink'));
      const midX = bot.at(r('mid'));
      const goalX = bot.at(r('goal'));
      const endX = bot.at(r('end'));

      // Natural left-to-right order: BACK `need` players hold SinkPads, FRONT `n - need` players run!
      const isHolder = bot.role >= bot.n - need;
      const hIdx = bot.role - (bot.n - need);
      const iceHolderX = (pad: SinkPad) => (need === 2 ? (hIdx === 0 ? pad.pad.right - 14 : pad.pad.right - 38) : pad.pad.right - 16);
      const h1X = iceHolderX(pad1);
      const h2X = iceHolderX(pad2);
      const r1X = pad1.pad.right + 16;
      const r2X = pad2.pad.right + 16;

      yield* bot.lineUp(startX - 18, undefined, 31);

      while (bot.b.cx < spike1X + 2.3 * TILE) {
        bot.right = true;
        if (bot.p.grounded && bot.b.right > spike1X - 16 && bot.b.cx < spike1X + 12) bot.jump = true;
        else if (!bot.p.grounded) bot.jump = bot.b.vy < 0;
        yield;
      }

      if (isHolder) {
        // Hold SinkPad 1 until ALL front runners have cleared Blast Door 1 (`door1X + 44`), then race up to Door 1!
        yield* holdSinkPadAt(bot, pad1, h1X, () => {
          if (bot.on(r('mid')) || bomb.state.done) return true;
          const runners = bot.peers.filter((p) => p.role < bot.n - need);
          return runners.every((p) => p.b.cx > door1X + 44);
        });
        yield* escapePit(bot, floor, 1, pad1.pad.right + 18);
        yield* bot.go(door1X - 38, { tol: 12, max: 3 });
        yield* bot.until(() => bot.on(r('mid')) || bomb.state.done);
        // Cross Ice Rink cleanly to SinkPad 2!
        yield* holdSinkPadAt(bot, pad2, h2X, () => bomb.state.done);
      } else {
        while (!bomb.state.done && !bot.on(r('mid')) && bot.b.cx < r1X - 2) {
          bot.right = true;
          if (bot.p.grounded && bot.b.bottom > floor + 3) bot.jump = true;
          yield;
        }
        // Frontmost runner (`role === 0`) catches fresh pass (> 2.2s) & dashes through Door 1 once actual holders are grounded on pad1!
        const iceHoldersOn = (pad: SinkPad) =>
          pad.have >= need &&
          bot.peers.filter((p) => p.role >= bot.n - need).every((p) => p.b.cx > pad.pad.x + 4 && p.b.cx < pad.pad.right - 4 && p.b.bottom >= floor - 8);
        const spread1 = Math.max(r1X, Math.min(door1X - 26, door1X - 26 - bot.role * 24));
        yield* exchangeBomb(bot, bomb, spread1, floor, () => {
          if (bomb.state.done || bot.on(r('mid'))) return true;
          if (!bot.on(r('p1')) || !iceHoldersOn(pad1)) return false;
          if (bot.role === 0 && bomb.by === bot.slot && bomb.left > 2.2 && (bot.n === 2 || bomb.passes >= 2)) return true;
          const lead = bot.peers.find((p) => p.role === 0)!;
          return bot.role > 0 && lead.b.cx > door1X + 16;
        }, pad1.pad.right - 16, door1X - 24);
        const midWait = Math.max(rinkX + 80, pad2.pad.x - 18 - bot.role * 28);
        yield* bot.go(bot.role === 0 ? midX : midWait, { tol: 16, max: 5 });

        if (bot.n === 2) {
          const holder = bot.peers.find((p) => p.role >= bot.n - need)!;
          while (!bomb.state.done && bomb.by === bot.slot && !bot.on(r('p2'))) {
            const meet = Math.max(rinkX + 40, Math.min(midX - 8, holder.b.cx + 30));
            if (Math.abs(meet - bot.b.cx) > 12) yield* bot.go(meet, { tol: 14, max: 0.45 });
            yield;
          }
        } else {
          // 3–7p: spread runners cleanly left of pad2 (zero 3-high stacking!) until holders arrive near midX, then clear pad2!
          yield* exchangeBomb(bot, bomb, midWait, floor, () => {
            if (bomb.state.done || bot.on(r('p2'))) return true;
            const holdersNear = bot.peers.filter((p) => p.role >= bot.n - need).every((p) => p.b.cx > midX - 110);
            const runnersHere = bot.peers.filter((p) => p.role < bot.n - need).every((p) => p.b.cx > midX - 160);
            return holdersNear && runnersHere;
          }, rinkX + 40, pad2.pad.x - 14);
        }

        // Hop cleanly OVER SinkPad 2 onto solid apron r2X and LAND before launching Door 2!
        while (!bomb.state.done && (bot.b.cx < r2X - 2 || !bot.p.grounded)) {
          if (bot.b.cx < r2X - 2) bot.right = true;
          if (bot.p.grounded && (bot.b.right > pad2.pad.x - 10 && bot.b.cx < pad2.pad.right || bot.b.bottom > floor + 3)) bot.jump = true;
          else if (!bot.p.grounded) bot.jump = bot.b.vy < 0 && bot.b.cx < r2X;
          yield;
        }
        // ANY front runner holding a fresh pass (> 1.95s) dashes through Door 2 when the Laser will be OFF at arrival (~0.95s)!
        const maxApron2 = door2X - 24;
        const spread2 = Math.max(r2X, Math.min(maxApron2, maxApron2 - bot.role * 28));
        yield* exchangeBomb(bot, bomb, spread2, floor, () => {
          if (bomb.state.done) return true;
          const { on = 0, pause = 0, phase = 0 } = laser.props, cyc = on + pause;
          const tArr = (bot.w.time + 0.95 + phase) % cyc;
          const clearOnArrival = tArr >= on && tArr + 0.28 < cyc;
          return bot.on(r('p2')) && pad2.have >= need && bomb.by === bot.slot && bomb.left > 1.95 && clearOnArrival;
        }, pad2.pad.right - 8, maxApron2);

        // Dash through Blast Door 2 across the 5.0t Ice + periodic Laser (with early Ice braking before laser!).
        let dashBlocked = 0;
        while (!bomb.state.done) {
          const dxLaser = laser.props.x - bot.b.right;
          if (dxLaser > 8 && dxLaser < 86 && !bot.clear(laser, 0.85)) {
            if (bot.b.vx > 12) bot.left = true;
            dashBlocked = 0;
            yield;
            continue;
          }
          const d = goalX - bot.b.cx;
          if (Math.abs(d) > 8) {
            bot.steer(Math.sign(d));
            if (bot.p.grounded && Math.abs(bot.b.vx) < 20 && bot.b.cx < laser.props.x - 100 && ++dashBlocked > 5) {
              bot.jump = true;
              dashBlocked = 0;
            }
          }
          yield;
        }
      }

      yield* bot.until(() => bomb.state.done);
      yield* escapePit(bot, floor, 1, pad2.pad.right + 18);
      yield* bot.go(endX - 10, { through: true });
    },
  };
};

/**
 * 3. Pinball Relay: Ember -> SinkPad 1 (linger 0.30) under 2.8t ceiling powers neon Bumpers A & B
 * across 4.8t spikes up to +5.2t Upper Gallery (topBtn latch + SinkPad 2) -> 9.2t spike canyon
 * with always-on Bumper C + gated Bumpers D & E -> +5.6t Goal Vault + ExitGate + safe step-downs.
 */
export const pinballRelay = (): Room => {
  const needOf = (n: number) => (n >= 5 ? 2 : 1);
  return {
    lay(b, r) {
      const need = needOf(b.n);
      const padW = need === 2 ? 84 : 60;

      b.flatPx(crowd(b.n, 0.5)).flat(0.6).mark(r('entry'));
      b.sign('PINBALL DEFUSAL', -0.2, 3.8);
      const emberX = b.x + 28, emberY = b.y - 26;
      b.mark(r('bomb'), 28).flat(1.4);

      // 2.8t ceiling over SinkPad 1 ONLY (ends 1.6t before takeoff lip so jumps NEVER bonk the ceiling!).
      const ceilW = padW / TILE + 0.7;
      b.block(-0.4, 30, ceilW, 30 - 2.8);
      placeSinkPad(b, padW, r('pad1'), {
        need, linger: 0.30, sinkSpeed: 18, perRider: 5, riseSpeed: 150,
        until: `${r('topBtn')} | ${r('boom')}`,
      });
      b.mark(r('pad1'), -padW / 2);
      b.flat(1.9).mark(r('take1'));

      // 4.8t spikes + gated neon Bumpers A & B (verified 4/4 takeoff forgiveness, 1.08s flight to +5.2t Gallery!).
      const edge1 = b.x, baseY = b.y;
      const abWhen = `${r('pad1')} | ${r('topBtn')} | ${r('boom')}`;
      b.add(Bumper, { x: edge1 + 2.7 * TILE, y: baseY - 1.3 * TILE, r: 24, power: 860, when: abWhen, color: '#00e5ff' });
      b.add(Bumper, { x: edge1 + 4.4 * TILE, y: baseY - 2.6 * TILE, r: 24, power: 860, when: abWhen, color: '#ff2ec4' });
      b.spikes(4.8);
      b.rise(5.2).mark(r('gallery'));

      // Upper Gallery (+5.2t): landing (generous 2.4t so 7p left waiters stand flat without head-stacking!) + topBtn latch + SinkPad 2 + 1.9t takeoff lip.
      b.flat(2.4);
      button(b, r('topBtn'), 1, { latch: true, w: 56 });
      b.flat(0.6);
      placeSinkPad(b, padW, r('pad2'), {
        need, linger: 0.45, sinkSpeed: 12, perRider: 3, riseSpeed: 150,
        until: r('boom'),
      });
      b.mark(r('pad2'), -padW / 2);
      b.flat(1.9).mark(r('take2'));
      b.sign('TILT!', -0.4, 3.6);

      // 9.2t spike canyon (trough 1.4t below Upper Gallery) with always-on Bumper C + gated D & E.
      const edge2 = b.x, galY = b.y;
      const deWhen = `${r('pad2')} | ${r('boom')}`;
      b.add(Bumper, { x: edge2 + 2.8 * TILE, y: galY - 0.6 * TILE, r: 24, power: 780, color: '#ffd43b' });
      b.add(Bumper, { x: edge2 + 5.2 * TILE, y: galY - 0.7 * TILE, r: 24, power: 800, when: deWhen, color: '#00e5ff' });
      b.add(Bumper, { x: edge2 + 7.4 * TILE, y: galY - 0.9 * TILE, r: 24, power: 840, when: deWhen, color: '#ff2ec4' });
      b.rise(-1.4).spikes(9.2).rise(1.8).mark(r('vault'));

      // +5.6t Goal Vault + Ember + ExitGate.
      b.sign('JACKPOT!', 0.2, 3.2);
      b.flat(1.8).mark(r('goal'));
      b.add(Ember, { x: emberX, y: emberY, fuse: fuseFor(b.n), goalX: b.x, goalY: b.y, emits: r('boom') });
      b.flat(1.2);
      gate(b, r('boom'), r('gate'), { stay: true, speed: 900 });
      b.flat(1.6);

      // Safe step-downs from +5.6t back to baseline.
      b.rise(-2.0).flat(2.0).rise(-1.8).flat(2.0).rise(-1.8).flat(2.0).mark(r('end'));
    },
    *solve(bot, r) {
      const need = needOf(bot.n);
      const bomb = findEmber(bot, r('boom'));
      const pad1 = findPad(bot, r('pad1'));
      const pad2 = findPad(bot, r('pad2'));
      const entryX = bot.at(r('entry'));
      const baseY = bot.floorAt(r('entry'));
      const take1X = bot.at(r('take1'));
      const galX = bot.at(r('gallery'));
      const galY = bot.floorAt(r('gallery'));
      const topBtnX = bot.at(r('topBtn'));
      const take2X = bot.at(r('take2'));
      const vaultX = bot.at(r('vault'));
      const vaultY = bot.floorAt(r('vault'));
      const goalX = bot.at(r('goal'));
      const endX = bot.at(r('end'));

      // Strict monotonic left-to-right order (ZERO crossing over teammates!):
      // role === 0 (rightmost): Lead runner (right of SinkPad)
      // role 1..need (middle): SinkPad holders (directly on SinkPad!)
      // role > need (leftmost): Left waiters (left of SinkPad!)
      const isHolder = bot.role >= 1 && bot.role <= need;
      const hIdx = bot.role - 1;
      const h1X = holderX(pad1, need, hIdx);
      const h2X = holderX(pad2, need, hIdx);
      const r1X = runnerX(pad1);
      const r2X = runnerX(pad2);

      yield* bot.lineUp(entryX - 18, undefined, 31);

      if (isHolder) {
        // Hold SinkPad 1 until `topBtn` latches (at 2p, hop off once mate is well up on Bumper B so we meet in time!).
        yield* holdSinkPadAt(bot, pad1, h1X, () => {
          if (bot.on(r('topBtn')) || bomb.state.done) return true;
          if (bot.n === 2) {
            const mate = bot.w.players.find((p) => p !== bot.p)!;
            return mate.body.cx > take1X + 4.0 * TILE && mate.body.bottom < galY + 30;
          }
          return false;
        });
        // Wait for topBtn AND every left waiter (`role > need`) to clear take1X + 40 (and hIdx 1 waits for hIdx 0) — ZERO collisions!
        if (bot.n >= 3) {
          yield* bot.until(() =>
            bomb.state.done || (
              bot.peers.filter((p) => p.role > need).every((p) => p.b.cx > take1X + 40) &&
              (hIdx === 0 || bot.peers.some((p) => p.role === 1 && p.b.cx > take1X + 40))
            ),
          );
        }
        yield* bumperRide(bot, take1X, baseY, galX + 34, galY, () => bot.on(r('topBtn')) || bomb.state.done);
        yield* holdSinkPadAt(bot, pad2, h2X, () => bomb.state.done);
        // After boom, ride Canyon 2 strictly one-by-one in `bot.role` order (each waits until all p.role < bot.role land at vaultX - 24!).
        const myTurn2 = () => bot.peers.filter((p) => p.role < bot.role).every((p) => p.b.cx >= vaultX - 24);
        while (!myTurn2()) {
          const under = bot.w.physics.groundUnder(bot.b);
          if (bot.p.grounded && under?.person) bot.steer(bot.b.cx < galX + 56 ? 1 : -1);
          else if (bot.b.cx < galX + 36) bot.right = true;
          else if (bot.b.cx > pad2.pad.right - 8) bot.left = true;
          else if (bot.p.grounded && Math.abs(bot.b.vx) > 20) bot.steer(-Math.sign(bot.b.vx));
          yield;
        }
        yield* bumperRide(bot, take2X, galY, vaultX + 34, vaultY, () => bot.on(r('pad2')) || bomb.state.done);
      } else {
        // ONLY lead runner (`role === 0`) waits on the 1.9t takeoff lip right of SinkPad 1 (r1X);
        // left waiters (`role > need`) wait cleanly LEFT of SinkPad 1, stepping onto pad1 ONLY if needed for a round-robin pass!
        if (bot.role === 0) {
          const fuse = fuseFor(bot.n);
          if (bot.n >= 3) {
            // Sprint straight past pad1 to take1X - 24 (>50px from Holder 0) and ride Bumpers A & B immediately when pad1 lights up!
            while (!bomb.state.done && !bot.on(r('topBtn')) && bot.b.cx < take1X - 24) {
              bot.right = true;
              if (bot.p.grounded && bot.b.bottom > baseY + 3) bot.jump = true;
              yield;
            }
            yield* bumperRide(
              bot, take1X, baseY, galX + 36, galY,
              () => (bot.on(r('pad1')) && holdersOnPad(bot, pad1, need)) || bot.on(r('topBtn')) || bomb.state.done,
              () => !bomb.state.done && !bot.on(r('topBtn')) && bomb.by !== bot.slot && bot.b.cx < take1X - 4,
            );
          }
          // 2p (or fallback if bomb passed before takeoff): trade at r1X and ride!
          while (!bomb.state.done && !bot.on(r('topBtn')) && bot.b.cx < galX - 20) {
            while (!bomb.state.done && !bot.on(r('topBtn')) && bot.b.cx < r1X - 2) {
              bot.right = true;
              if (bot.p.grounded && bot.b.bottom > baseY + 3) bot.jump = true;
              yield;
            }
            yield* exchangeBomb(bot, bomb, r1X + 4, baseY, () => {
              if (bomb.state.done || bot.on(r('topBtn'))) return true;
              const followerReady = bot.n === 2 || bot.peers.some((p) => p.role > need && bomb.ready(p.slot, bot.w));
              return bot.on(r('pad1')) && holdersOnPad(bot, pad1, need) && bomb.by === bot.slot && bomb.left > fuse - 0.35 && followerReady;
            }, pad1.pad.right + 2, take1X - 10);
            if (bomb.state.done || bot.on(r('topBtn'))) break;
            yield* bumperRide(bot, take1X, baseY, galX + 36, galY, () => bot.on(r('pad1')) || bot.on(r('topBtn')) || bomb.state.done, () => !bomb.state.done && !bot.on(r('topBtn')) && bomb.by !== bot.slot && bot.b.cx < take1X - 4);
            yield;
          }
        } else {
          const wait1X = pad1.pad.x - 15 - (bot.role - need - 1) * 30;
          const myTurn1 = () =>
            bot.peers
              .filter((p) => p.role === 0 || (p.role > need && p.role < bot.role))
              .every((p) => p.b.cx > take1X + 64);
          yield* exchangeBomb(bot, bomb, wait1X, baseY, () => {
            if (bomb.state.done || bot.on(r('topBtn'))) return true;
            return bot.on(r('pad1')) && holdersOnPad(bot, pad1, need) && myTurn1();
          }, entryX - 20, pad1.pad.right - 14);
          yield* bot.until(() => bomb.state.done || myTurn1());
          let hop1Stuck = 0, hop1Prev = bot.b.cx;
          while (!bomb.state.done && (bot.b.cx < r1X - 2 || !bot.p.grounded)) {
            const moved = Math.abs(bot.b.cx - hop1Prev);
            hop1Prev = bot.b.cx;
            if (bot.b.cx < r1X - 2) bot.right = true;
            const blocked = bot.p.grounded && bot.b.cx < pad1.pad.x && moved < 0.8 && ++hop1Stuck > 4;
            if (!blocked && moved >= 0.8) hop1Stuck = 0;
            if (bot.p.grounded && (blocked || (bot.b.right > pad1.pad.x - 10 && bot.b.cx < pad1.pad.right) || bot.b.bottom > baseY + 3)) {
              bot.jump = true;
              hop1Stuck = 0;
            } else if (!bot.p.grounded) bot.jump = bot.b.vy < 0 && bot.b.cx < r1X;
            yield;
          }
          yield* bumperRide(bot, take1X, baseY, galX + 36, galY, () => bot.on(r('pad1')) || bot.on(r('topBtn')) || bomb.state.done);
        }
        yield* bot.go(topBtnX, { tol: 10, max: 2.5 });

        if (bot.role === 0) {
          if (bot.n > 2) {
            // Wait at galX + 44 ONLY until a teammate lands on Upper Gallery and takes the bomb (or passes >= 1 more),
            // then immediately clear right over pad2 to r2X so nobody stacks on topBtnX and Holder 0 is always within 38px!
            const startPasses = bomb.passes;
            yield* exchangeBomb(bot, bomb, galX + 44, galY, () => {
              if (bomb.state.done) return true;
              const mateHere = bot.peers.some((p) => p !== bot && p.b.cx > galX + 10 && p.b.bottom <= galY + 60);
              return mateHere && (bomb.by !== bot.slot || bomb.passes > startPasses);
            }, galX + 16, pad2.pad.x - 14);
          }
          // Hop cleanly OVER any waiters and SinkPad 2 onto solid takeoff lip (r2X), then wait for fresh pass + holdersOnPad!
          let hopStuck = 0, hopPrevX = bot.b.cx;
          while (!bomb.state.done && (bot.b.cx < r2X - 2 || !bot.p.grounded)) {
            const moved = Math.abs(bot.b.cx - hopPrevX);
            hopPrevX = bot.b.cx;
            if (bot.b.cx < r2X - 2) bot.right = true;
            const blockedLeft = bot.p.grounded && bot.b.cx < pad2.pad.x && moved < 0.8 && ++hopStuck > 4;
            if (!blockedLeft && moved >= 0.8) hopStuck = 0;
            if (bot.p.grounded && (blockedLeft || (bot.b.right > pad2.pad.x - 36 && bot.b.cx < pad2.pad.right) || bot.b.bottom > galY + 3)) {
              bot.jump = true;
              hopStuck = 0;
            } else if (!bot.p.grounded) bot.jump = bot.b.vy < 0 && bot.b.cx < r2X;
            yield;
          }
          const fuse = fuseFor(bot.n);
          while (!bomb.state.done && bot.b.cx < vaultX - 20) {
            yield* exchangeBomb(bot, bomb, r2X + 4, galY, () => {
              if (bomb.state.done) return true;
              return bot.on(r('pad2')) && holdersOnPad(bot, pad2, need) && bomb.by === bot.slot && bomb.left > fuse - 0.35;
            }, pad2.pad.x + 22, take2X - 10);
            if (bomb.state.done) break;
            yield* bumperRide(bot, take2X, galY, vaultX + 34, vaultY, () => bot.on(r('pad2')) || bomb.state.done, () => !bomb.state.done && bomb.by !== bot.slot && bot.b.cx < take2X - 4);
            yield;
          }
        } else {
          // Left waiters spread cleanly LEFT of SinkPad 2 (zero head-stacking!) until boom, then ride strictly by `bot.role`!
          const wait2X = Math.max(galX + 20, pad2.pad.x - 15 - (bot.role - need - 1) * 26);
          yield* exchangeBomb(bot, bomb, wait2X, galY, () => bomb.state.done, galX + 16, pad2.pad.right - 14);
          const myTurn2 = () => bot.peers.filter((p) => p.role < bot.role).every((p) => p.b.cx >= vaultX - 24);
          let waitBackStuck = 0, waitBackPrev = bot.b.cx;
          while (!myTurn2()) {
            const moved = Math.abs(bot.b.cx - waitBackPrev);
            waitBackPrev = bot.b.cx;
            const under = bot.w.physics.groundUnder(bot.b);
            if (bot.p.grounded && under?.person) bot.steer(bot.b.cx < galX + 56 ? 1 : -1);
            else if (bot.b.cx < galX + 36) bot.right = true;
            else if (bot.b.cx > pad2.pad.x - 12) {
              bot.left = true;
              if (bot.p.grounded && moved < 0.8 && ++waitBackStuck > 4) { bot.jump = true; waitBackStuck = 0; }
            } else if (bot.p.grounded && Math.abs(bot.b.vx) > 20) bot.steer(-Math.sign(bot.b.vx));
            if (moved >= 0.8) waitBackStuck = 0;
            yield;
          }
          let hopStuck2 = 0, hopPrev2 = bot.b.cx;
          while (bot.b.cx < r2X - 2 || !bot.p.grounded) {
            const moved = Math.abs(bot.b.cx - hopPrev2);
            hopPrev2 = bot.b.cx;
            if (bot.b.cx < r2X - 2) bot.right = true;
            const blocked = bot.p.grounded && bot.b.cx < pad2.pad.x && moved < 0.8 && ++hopStuck2 > 4;
            if (!blocked && moved >= 0.8) hopStuck2 = 0;
            if (bot.p.grounded && (blocked || (bot.b.right > pad2.pad.x - 10 && bot.b.cx < pad2.pad.right) || bot.b.bottom > galY + 3)) {
              bot.jump = true;
              hopStuck2 = 0;
            } else if (!bot.p.grounded) bot.jump = bot.b.vy < 0 && bot.b.cx < r2X;
            yield;
          }
          yield* bumperRide(bot, take2X, galY, vaultX + 34, vaultY, () => bot.on(r('pad2')) || bomb.state.done);
        }
        while (!bomb.state.done) {
          yield* bot.go(goalX, { tol: 8, max: 2 });
          yield;
        }
      }

      yield* bot.until(() => bomb.state.done);
      yield* bot.go(endX - 24, { through: true });
      yield* bot.hold(endX - 24, () => bot.w.players.every((p) => !p.present || p.body.cx >= endX - 180));
    },
  };
};

/**
 * 4. Rift Bomb Vault (`Stretch` inside `rift`): Shared Ember (`both`). Dim 0 lights Ember, hits sw0
 * (opens Dim 1's Gate 1), passes through Pass Window 1 (7.6t) to Dim 1 -> Dim 1 crosses 4.8t
 * MoonZone + neon Bumper chasm, hits sw1 (opens Dim 0's Gate 0) -> Dim 0 sprints Ice + RC-Car
 * EvilLevi to Pass Window 2 (15.2t) for Pass #2 -> jumps 2.2t pit, hits sw2 (opens Dim 1's
 * Gate 2), detonates Goal (boom)!
 */
export const riftBombVault = (): Stretch => {
  const TOTAL_TILES = 24.5;
  return {
    width: () => TOTAL_TILES * TILE,
    both(b, r) {
      const x0 = b.x, y0 = b.y;
      b.mark(r('start'));
      b.sign('TWO WORLDS, ONE FUSE', 0.4, 3.8);
      b.mark(r('pass1'), 7.6 * TILE);
      b.mark(r('pass2'), 15.2 * TILE);
      b.mark(r('goal'), 21.8 * TILE);
      b.sign('PASS ACROSS!', 6.6, 4.2);
      b.sign('CATCH IT!', 14.4, 4.2);
      b.sign('SPECIAL DELIVERY', 20.2, 3.6);
      b.add(Ember, {
        x: x0 + 2.8 * TILE, y: y0 - 26,
        fuse: fuseFor(b.n, 3.5, 3.8),
        goalX: x0 + 21.8 * TILE, goalY: y0,
        emits: r('boom'),
      });
    },
    lay(b, d: Dim, r) {
      const x0 = b.x, y0 = b.y;
      if (d === 0) {
        b.flat(4.4);
        button(b, r('sw0'), 1, { latch: true, w: 56 }); // 4.4 .. 5.8t
        b.flat(2.4); // 5.8 .. 8.2t (Pass Window 1 at 7.6t)
        gate(b, `${r('sw1')} | ${r('boom')}`, r('gate0'), { stay: true, speed: 720 }); // 8.2 .. 9.0t

        // 9.0 .. 14.8t: 5.8t Ice + RC-Car EvilLevi sprint lane (0.9t runway after gate0!).
        const iceX = b.x;
        b.add(Ice, { x: iceX, y: y0, w: 5.8 * TILE });
        b.add(EvilLevi, { x: iceX + 0.9 * TILE, to: iceX + 5.3 * TILE, y: y0, startX: iceX + 4.4 * TILE, rc: true, speed: 95, lunge: false });
        b.flat(5.8);

        // 14.8 .. 16.4t: Pass Window 2 (15.2t) + takeoff lip -> 2.2t pit -> sw2 -> Goal -> ExitGate.
        b.flat(1.6);
        b.gap(2.2);
        b.flat(0.4);
        button(b, r('sw2'), 1, { latch: true, w: 56 }); // 19.0 .. 20.4t
        b.flat(2.0);
        gate(b, r('boom'), r('exit0'), { stay: true, speed: 900 });
        b.flat(1.3);
      } else {
        b.flat(1.4);
        gate(b, `${r('sw0')} | ${r('boom')}`, r('gate1'), { stay: true, speed: 720 });
        b.flat(6.6);
        b.mark(r('d1take'));

        b.add(MoonZone, {
          x: x0 + 8.0 * TILE, y: y0 - 7.4 * TILE,
          w: 6.4 * TILE, h: 8.8 * TILE,
          gravity: 0.36,
        });
        b.add(Bumper, { x: x0 + 11.2 * TILE, y: y0 - 0.5 * TILE, r: 22, power: 720, color: '#ff2ec4' });
        b.gap(4.8);
        b.mark(r('d1land'));

        b.flat(0.2);
        button(b, r('sw1'), 1, { latch: true, w: 48 });
        b.flat(1.0);
        gate(b, `${r('sw2')} | ${r('boom')}`, r('gate2'), { stay: true, speed: 720 });
        b.flat(5.6);
        gate(b, r('boom'), r('exit1'), { stay: true, speed: 900 });
        b.flat(1.3);
      }
    },
    *solve(bot, d, place, r) {
      const bomb = findEmber(bot, r('boom'));
      const startX = bot.at(r('start'));
      const pass1X = bot.at(r('pass1'));
      const pass2X = bot.at(r('pass2'));
      const goalX = bot.at(r('goal'));
      const y0 = bot.floorAt(r('start'));
      const isFront = place === bot.n - 1;

      if (d === 0) {
        if (isFront) {
          yield* bot.go(pass1X, { tol: 8, max: 4 });
          yield* bot.until(() => bomb.state.done || (bomb.by !== null && bot.w.players[bomb.by].body.dim === 1));
          yield* bot.go(pass1X - 58, { tol: 12, max: 1.5 });
        } else {
          yield* bot.go(startX + 54 - (bot.n - 1 - place) * 24, { tol: 12, max: 3 });
          yield* bot.until(() => bomb.state.done || (bomb.by !== null && bot.w.players[bomb.by].body.dim === 1));
          yield* bot.go(pass1X - 24, { tol: 14, max: 2.5 });
        }

        // Wait for Dim 1 to hit sw1 and open Gate 0, then sprint Ice + RC-Car EvilLevi to Pass Window 2!
        yield* bot.until(() => bot.on(r('sw1')) || bomb.state.done);
        if (bot.n > 1 && !bomb.ready(bot.slot, bot.w)) yield* bot.idle(0.15);
        else if (place < bot.n - 2) yield* bot.idle((bot.n - 2 - place) * 0.14);
        const laneTarget = bomb.ready(bot.slot, bot.w) ? pass2X : pass2X - 44;
        yield* bot.go(laneTarget, { tol: 12, max: 4.5 });

        while (!bomb.state.done && (bomb.by === null || bot.w.players[bomb.by].body.dim === 1 || (bot.n >= 4 && bomb.passes < 4))) {
          const holder = bomb.by !== null ? bot.w.players[bomb.by] : null;
          const amReady = bomb.ready(bot.slot, bot.w);
          let aim = amReady ? (holder ? holder.body.cx : pass2X) : pass2X - 46;
          if (holder === bot.p && bot.n >= 4 && bomb.passes < 4) {
            const dim0Recv = bot.w.players.find((p) => p !== bot.p && p.body.dim === 0 && bomb.ready(p.slot, bot.w) && p.body.cx > pass2X - 110);
            if (dim0Recv) aim = dim0Recv.body.cx;
            else break;
          }
          const dx = aim - bot.b.cx;
          if (Math.abs(dx) > 4) bot.steer(Math.sign(dx));
          yield;
        }

        while (!bomb.state.done) {
          yield* bot.go(goalX, { tol: 10, max: 4 });
          yield;
        }
        yield* bot.go(startX + TOTAL_TILES * TILE - 20, { through: true });
      } else {
        yield* bot.go(startX + 26 - (bot.n - 1 - place) * 28, { tol: 12, max: 3 });
        yield* bot.until(() => bot.on(r('sw0')) || bomb.state.done);

        yield* bot.go(pass1X - (isFront ? 0 : 28 * (bot.n - 1 - place)), { tol: 10, max: 4 });
        if (isFront) {
          while (!bomb.state.done && (bomb.by === null || bot.w.players[bomb.by].body.dim === 0)) {
            const dx = pass1X - bot.b.cx;
            if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
            yield;
          }
        } else {
          yield* bot.until(() => bomb.state.done || (bomb.by !== null && bot.w.players[bomb.by].body.dim === 1));
          yield* bot.idle((bot.n - 1 - place) * 0.45);
        }

        const takeX = startX + 8.8 * TILE;
        const landX = startX + 13.6 * TILE;
        yield* moonLeap(bot, takeX, y0, landX + 28, y0, () => true, () => bomb.state.done);

        yield* bot.go(pass2X - (isFront ? 0 : 12), { tol: 10, max: 3 });
        while (!bomb.state.done && !bot.on(r('sw2'))) {
          const carrier = bomb.by !== null ? bot.w.players[bomb.by] : null;
          if (carrier && carrier.body.dim === 0) {
            const dx = pass2X - 54 - bot.b.cx;
            if (Math.abs(dx) > 8) bot.steer(Math.sign(dx));
            yield;
            continue;
          }
          let wantX = pass2X;
          const under = bot.w.physics.groundUnder(bot.b);
          if (bot.p.grounded && under?.person) {
            bot.steer(bot.b.cx >= under.cx ? 1 : -1);
            yield;
            continue;
          }
          if (carrier === bot.p) {
            const dim0Ready = bot.w.players.find((p) => p.body.dim === 0 && bomb.ready(p.slot, bot.w) && p.body.cx > pass2X - 46);
            const dim1Ready = bot.w.players
              .filter((p) => p !== bot.p && p.body.dim === 1 && bomb.ready(p.slot, bot.w) && p.body.cx > landX)
              .sort((a, b) => Math.abs(a.body.cx - bot.b.cx) - Math.abs(b.body.cx - bot.b.cx))[0];
            if (dim1Ready && (bomb.left < 1.8 || (bot.n >= 4 && bomb.passes < 2))) wantX = dim1Ready.body.cx;
            else if (dim0Ready) wantX = Math.min(pass2X + 12, Math.max(landX + 20, dim0Ready.body.cx));
            else if (dim1Ready && bomb.left < 2.4) wantX = dim1Ready.body.cx;
          } else if (carrier && carrier.body.dim === 1 && bomb.ready(bot.slot, bot.w)) {
            wantX = carrier.body.cx;
          }
          const dx = wantX - bot.b.cx;
          if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
          yield;
        }
        yield* bot.until(() => bot.on(r('sw2')) || bomb.state.done);
        yield* bot.until(() => bomb.state.done);
        yield* bot.go(startX + TOTAL_TILES * TILE - 20, { through: true });
      }
    },
  };
};

/**
 * 5. Blackout Defusal (wrapped in `dark([...])` with `hat('water', 0)`): Watcher + Ember ->
 * Ice (slip 0.10) + spikes + Ice -> SinkPad 1 (linger 0.30) lifts Toothed Blast Door -> Sleeping
 * EvilLevi stealth lane + farBtn latch -> Ice + spikes -> Goal (boom) + ExitGate.
 */
export const blackoutDefusal = (): Room => {
  const needOf = (n: number) => (n >= 5 ? 2 : 1);
  return {
    lay(b, r) {
      const need = needOf(b.n);
      const padW = need === 2 ? 84 : 60;

      b.flatPx(crowd(b.n, 0.5)).flat(0.8);
      const watchX = b.x;
      b.mark(r('start'));
      b.sign('SPLASH IT!', -0.3, 3.1);
      const emberX = b.x + 28, emberY = b.y - 26;
      b.mark(r('bomb'), 28).flat(1.5);

      // Ice (slip 0.10) + 1.8t spikes + 3.2t Ice apron (fits all 4 left waiters at 7p safely clear of spikes!).
      b.add(Ice, { x: b.x, y: b.y, w: 2.6 * TILE, slip: 0.10 }).flat(2.6);
      b.spikes(1.8);
      b.add(Ice, { x: b.x, y: b.y, w: 3.2 * TILE, slip: 0.10 }).flat(3.2);

      // SinkPad 1 (gentle sinkSpeed so freezing on red lights never drops holders out of 2D Ember reach or into spikes!).
      placeSinkPad(b, padW, r('pad'), {
        need, linger: 0.30, sinkSpeed: 6, perRider: 2, riseSpeed: 160,
        until: r('boom'),
      });
      b.mark(r('pad'), -padW / 2);
      b.flat(2.8);
      gate(b, `${r('pad')} | ${r('farBtn')} | ${r('boom')}`, r('door'), { crush: true, speed: 460, returnSpeed: 900 });

      // Sleeping EvilLevi stealth lane + farBtn latch (sized so pad -> Goal = 14.4t = 576px -> 2.15s sprint!).
      const stealthX = b.x;
      b.mark(r('stealth'));
      b.sign("SHHH... LEVI'S NAPPING", 0.5, 3.3);
      b.add(EvilLevi, { x: stealthX + 0.5 * TILE, to: stealthX + 4.1 * TILE, y: b.y, startX: stealthX + 2.3 * TILE, sleep: true, speed: 78 });
      b.flat(4.6).mark(r('stealthEnd'));
      button(b, r('farBtn'), 1, { latch: true, w: 56 });

      // Final Ice (slip 0.10) + 1.6t spikes (disarmed on boom!) + Ice -> Goal + ExitGate.
      b.flat(0.4);
      b.add(Ice, { x: b.x, y: b.y, w: 1.4 * TILE, slip: 0.10 }).flat(1.4);
      b.spikes(1.6, r('boom'));
      b.add(Ice, { x: b.x, y: b.y, w: 1.2 * TILE, slip: 0.10 }).flat(1.2);
      b.flat(0.8).mark(r('goal'), 14);
      b.sign('DEFUSED!', -0.2, 3.1);
      b.add(Ember, { x: emberX, y: emberY, fuse: fuseFor(b.n), goalX: b.x + 14, goalY: b.y, emits: r('boom') });
      b.flat(1.4);
      gate(b, r('boom'), r('gate'), { stay: true, speed: 900 });
      b.flat(2.0).mark(r('end'));

      // Watcher overseeing the entire defusal gauntlet until `boom`!
      b.add(Watcher, {
        x: watchX, y: b.y - 700, w: b.x - watchX, h: 700,
        shut: lerpN(b.n, 3.2, 3.6), open: 1.35, off: r('boom'),
      });
    },
    *solve(bot, r) {
      const need = needOf(bot.n);
      const bomb = findEmber(bot, r('boom'));
      const pad = findPad(bot, r('pad'));
      const eye = bot.w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.off === r('boom'))!;
      const startX = bot.at(r('start'));
      const floor = bot.floorAt(r('start'));
      const stealthX = bot.at(r('stealth'));
      const stealthEndX = bot.at(r('stealthEnd'));
      const goalX = bot.at(r('goal'));
      const endX = bot.at(r('end'));

      // Strict monotonic left-to-right order:
      // role === 0 (rightmost): Lead runner (waitRight)
      // role 1..need (middle): SinkPad holders (on pad)
      // role > need (leftmost): Left waiters (waitLeft)
      const isHolder = bot.role >= 1 && bot.role <= need;
      const hIdx = bot.role - 1;
      const standX = holderX(pad, need, hIdx);
      const waitRight = runnerX(pad);
      const waitLeft = pad.pad.x - 15;

      const stepWatched = (targetX: number, allowJump: boolean) => {
        const b = bot.b;
        const watched = !bot.on(r('boom')) && b.right > eye.props.x - 24;
        // If we are carrying the bomb on the final stretch and can detonate Goal BEFORE red light starts, COMMIT!
        const commitToGoal =
          !eye.active && bomb.by === bot.slot && b.cx > stealthX - 10 &&
          (goalX - b.cx) / 270 < eye.left - 0.06;

        // Water-Hat player: splash a runner bomb carrier during green light if fuse is getting low (never yeet a SinkPad holder!).
        if (bot.p.power === 'water' && !bomb.state.done && bomb.by !== null && bomb.by !== bot.slot && !bomb.doused) {
          const carrierRole = bot.peers[bomb.by].role;
          const carrierOnPad = carrierRole >= 1 && carrierRole <= need && !bot.on(r('farBtn'));
          const carrier = bot.w.players[bomb.by].body;
          const dx = carrier.cx - b.cx;
          const safeWindow = !watched || (!eye.active && eye.left > 0.78);
          if (!carrierOnPad && safeWindow && bomb.left < 2.25 && Math.abs(dx) < 118 && Math.abs(dx) > 4 && Math.abs(carrier.bottom - b.bottom) < 42) {
            const wantDir = Math.sign(dx);
            if (bot.p.facing !== wantDir) { bot.steer(wantDir); return; }
            if (bot.p.cooldown <= 0) { bot.action = true; return; }
          }
        }

        // Surface-aware freeze margin: 0.78s on slippery Ice (active brake takes 0.36s), 0.36s on normal ground!
        const brakeLead = bot.p.slip < 0.5 ? 0.78 : 0.36;
        if (watched && !commitToGoal && (eye.active || eye.left < brakeLead)) {
          if (!bot.p.grounded) {
            bot.jump = b.vy < 0;
            return;
          }
          if (!eye.active && eye.left > 0.10 && Math.abs(b.vx) > 6) {
            bot.steer(-Math.sign(b.vx));
          }
          return;
        }

        const inStealth = b.cx > stealthX - 24 && b.cx < stealthEndX + 24;
        const d = targetX - b.cx;
        // Slide off teammates' heads decisively during green light so nobody swaps order or oscillates!
        const under = bot.w.physics.groundUnder(b);
        if (bot.p.grounded && under?.person) {
          bot.steer(Math.abs(d) > 22 ? Math.sign(d) : (b.cx >= under.cx ? 1 : -1));
          return;
        }

        // Check for spikes ahead BEFORE walking: if red light is coming (< 1.15s) and spikes are right ahead, BRAKE instead of walking in!
        const spikesAhead = bot.p.grounded && d > 16 && bot.w.entities.some(
          (e): e is Spikes => e instanceof Spikes && Math.abs(e.props.y - (b.bottom + TILE - 22)) < 12 &&
            e.props.x > b.cx - 4 && e.props.x - b.right < 36,
        );
        if (spikesAhead && watched && !commitToGoal && eye.left < 1.15) {
          if (Math.abs(b.vx) > 6) bot.steer(-Math.sign(b.vx));
          return;
        }

        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        else if (Math.abs(b.vx) > 25 && bot.p.grounded) bot.steer(-Math.sign(b.vx));

        if (!allowJump || inStealth || (watched && !commitToGoal && eye.left < 1.15)) return;

        if (bot.p.grounded) {
          if (b.bottom > floor + 3 && Math.abs(d) > 6) { bot.jump = true; return; }
          const spikes = bot.w.entities.find(
            (e): e is Spikes => e instanceof Spikes && Math.abs(e.props.y - (b.bottom + TILE - 22)) < 12 &&
              e.props.x > b.cx - 4 && e.props.x - b.right < 18,
          );
          if (spikes && d > 20) bot.jump = true;
        } else {
          bot.jump = b.vy < 0;
        }
      };

      yield* bot.lineUp(startX - 24, undefined, 31);

      // Keep left waiters strictly on the 3.2t Ice apron (pad.x - 90..pad.x - 15) — NEVER backing into the 1.8t spikes!
      const safeWaitLeft = Math.max(pad.pad.x - 88, waitLeft - (bot.role - need - 1) * 24);
      const p1Target = isHolder ? standX : bot.role === 0 ? waitRight : safeWaitLeft;
      while (!bomb.state.done && (bot.role === 0 ? bot.b.x < pad.pad.right + 1 : Math.abs(bot.b.cx - p1Target) > 12)) {
        stepWatched(p1Target, true);
        yield;
      }

      if (isHolder) {
        let holderStuck = 0;
        let prevX = bot.b.cx;
        while (!bot.on(r('farBtn')) && !bomb.state.done) {
          const moved = Math.abs(bot.b.cx - prevX);
          prevX = bot.b.cx;
          const watched = !bot.on(r('boom')) && bot.b.right > eye.props.x - 24;
          const onPad = bot.b.cx > pad.pad.x + 6 && bot.b.cx < pad.pad.right - 6;
          const runnerInDoor = bot.peers.some((p) => p.role === 0 && p.b.cx > pad.pad.right + 28 && p.b.cx < stealthX + 20);
          // 1-tick micro-hop during mid-green light (never during the fresh launch window eye.left > 2.75 or while runner is under the Blast Door!)
          if (!runnerInDoor && onPad && !pad.state.locked && pad.sunk > 0.35 && bot.p.grounded && (!watched || (!eye.active && eye.left > 0.72 && eye.left < 2.75))) {
            bot.jump = true;
            yield;
            while (!bot.p.grounded && !bomb.state.done && !bot.on(r('farBtn'))) {
              const dx = standX - bot.b.cx;
              if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
              yield;
            }
            prevX = bot.b.cx;
            continue;
          }
          // If blocked outside pad during safe green light, jump cleanly over the blocking teammate onto standX!
          if (!onPad && bot.p.grounded && Math.abs(standX - bot.b.cx) > 14 && moved < 0.8 && (!watched || (!eye.active && eye.left > 1.2))) {
            if (++holderStuck > 6) {
              holderStuck = 0;
              bot.jump = true;
              yield;
              while (!bot.p.grounded && !bomb.state.done && !bot.on(r('farBtn'))) {
                bot.steer(Math.sign(standX - bot.b.cx));
                bot.jump = bot.b.vy < 0;
                yield;
              }
              prevX = bot.b.cx;
              continue;
            }
          } else {
            holderStuck = 0;
          }
          stepWatched(standX, true);
          yield;
        }
        while (!bomb.state.done) {
          stepWatched(goalX, true);
          yield;
        }
      } else {
        // Runner(s): ONLY frontmost runner (`role === 0`) waits strictly OFF pad on the right apron (`waitRight`) and
        // dashes on a FRESH green light (`eye.left > 2.35s`) while holders are ON pad; left waiters (`role > need`) wait
        // strictly OFF pad on the left (`safeWaitLeft`), stepping onto pad ONLY when no ready teammate is within 44px!
        let waitBlocked = 0;
        let prevX = bot.b.cx;
        const baseWait = bot.role === 0 ? waitRight + 4 : safeWaitLeft;
        while (!bomb.state.done && !bot.on(r('farBtn'))) {
          const moved = Math.abs(bot.b.cx - prevX);
          prevX = bot.b.cx;
          const c = bomb.by;
          const greenReady = !eye.active && eye.left > 2.35;
          if (bot.role === 0 && bot.on(r('pad')) && holdersOnPad(bot, pad, need) && greenReady && c === bot.slot && bomb.left > 2.35 && bot.b.cx >= pad.pad.right + 6) break;
          const carrier = c !== null ? bot.w.players[c] : null;
          // NEVER pull role === 0 onto the SinkPad (prevents weighing down the pad during micro-hops!);
          // left waiters stay strictly right of the 1.8t spikes (`>= pad.pad.x - 80`).
          const minWait = bot.role === 0 ? pad.pad.right + 12 : pad.pad.x - 88;
          const maxWait = bot.role === 0 ? pad.pad.right + 28 : pad.pad.right - 14;
          let aim = baseWait;
          if (carrier && carrier !== bot.p && bomb.ready(bot.slot, bot.w) && Math.hypot(carrier.body.cx - bot.b.cx, carrier.body.bottom - bot.b.bottom) >= 42) {
            aim = Math.max(minWait, Math.min(maxWait, carrier.body.cx));
          } else if (carrier === bot.p) {
            const recv = bot.w.players
              .filter((p) => p !== bot.p && bomb.ready(p.slot, bot.w) && p.body.cx >= minWait - 65 && p.body.cx <= maxWait + 65)
              .sort((a, b) => Math.abs(a.body.cx - bot.b.cx) - Math.abs(b.body.cx - bot.b.cx))[0];
            if (recv && Math.hypot(recv.body.cx - bot.b.cx, recv.body.bottom - bot.b.bottom) >= 42) aim = Math.max(minWait, Math.min(maxWait, recv.body.cx));
          }
          stepWatched(aim, false);
          // If blocked by a teammate while carrying/receiving during safe green light, full-jump over them (never jump into carrier's face!).
          const needHop = (carrier === bot.p || (!!carrier && bomb.ready(bot.slot, bot.w))) && Math.abs(aim - bot.b.cx) > 14;
          if (bot.p.grounded && needHop && !eye.active && eye.left > 1.6 && moved < 0.8) {
            if (++waitBlocked > 3) {
              waitBlocked = 0;
              bot.jump = true;
              yield;
              while (!bot.p.grounded && !bomb.state.done && !bot.on(r('farBtn'))) {
                bot.steer(Math.sign(aim - bot.b.cx));
                bot.jump = bot.b.vy < 0;
                yield;
              }
              prevX = bot.b.cx;
              continue;
            }
          } else {
            waitBlocked = 0;
          }
          yield;
        }

        // Dash straight through Blast Door, tiptoe past Sleeping EvilLevi, click farBtn, and detonate Goal!
        while (!bomb.state.done) {
          stepWatched(goalX, true);
          yield;
        }
      }

      yield* bot.until(() => bomb.state.done);
      yield* escapePit(bot, floor, 1, pad.pad.right + 18);
      // Cross the final Ice + 1.6t spikes cleanly with our Ice-aware jump before finishing!
      while (bot.b.cx < goalX - 10) {
        stepWatched(endX - 10, true);
        yield;
      }
      yield* bot.go(endX - 10, { through: true });
    },
  };
};
