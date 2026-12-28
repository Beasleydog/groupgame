import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { FlipBlock, Flipper } from '../entities/flip.ts';
import { Ice } from '../entities/ice.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd } from '../level/scale.ts';
import { bridge, button, gate } from './parts.ts';
import type { Room } from './room.ts';

const SINK_DEPTH = 80;
const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/**
 * Tiptoe Toggle: Open-sky Start Bank + continuous 52px solid Low Ceiling over alternating Pink/Teal FlipBlock
 * bridges (over spikes) and Sleeping Evil Levi islands (1 island at 2–3p, 2 islands at 4–7p) + Open-sky Far Bank.
 * Walk silently past Sleeping Levi while an open-sky teammate jumps to toggle bridges!
 */
export const tiptoeToggle = (): Room => ({
  lay(b, r) {
    b.uses('careful');
    const islands = b.n >= 4 ? 2 : 1;
    const bridgeW = b.n >= 4 ? 2.1 : 3.0;
    const islandW = 3.8;
    const on = r('flip');

    const startX = b.x;
    const floor = b.y;
    // Open-sky Start Bank (3.0t)
    b.sign('Jump Here!', 0.2, 3.8);
    b.sign('Shhh... Tiptoe!', 0.2, 2.9);
    b.flat(3.0).mark(r('startEnd'));
    const startEnd = b.x;

    // Continuous 52px (1.3t) solid Low Ceiling over all bridges and Sleeping Levi islands
    const midW = islands * islandW + (islands + 1) * bridgeW;
    b.block(0, 30, midW, 30 - 52 / TILE);

    for (let i = 0; i <= islands; i++) {
      const tone = (i % 2) as 0 | 1;
      b.add(FlipBlock, {
        x: b.x, y: floor, w: Math.round(bridgeW * TILE), h: 20,
        when: tone ? on : `!${on}`, tone,
      });
      b.spikes(bridgeW);
      if (i < islands) {
        const islX = b.x;
        b.mark(r(`isl${i}`), (islandW * TILE) / 2);
        b.add(EvilLevi, { x: islX + 10, to: islX + islandW * TILE - 10, y: floor, sleep: true, speed: 84 });
        b.flat(islandW);
      }
    }

    b.mark(r('farStart'));
    // Open-sky Far Bank (3.5t)
    b.sign('Nice Tiptoe!', 0.4, 3.6);
    b.flat(3.5);

    // Single Flipper covering Start Bank (extended left so rear teammates are included) through Far Bank
    b.add(Flipper, { x: startX - 3 * TILE, y: floor - 220, w: b.x - startX + 3 * TILE, h: 260, emits: on });
    void startEnd;
  },
  *solve(bot, r) {
    const islands = bot.n >= 4 ? 2 : 1;
    const on = r('flip');
    const startEnd = bot.at(r('startEnd'));
    const farStart = bot.at(r('farStart'));
    const w1 = Math.floor(bot.n / 2); // Wave 1: roles 0..w1-1, Wave 2: roles w1..n-1
    const w2 = bot.n - w1;
    const isW1 = bot.role < w1;

    const flipTo = function* (wantOn: boolean, isJumper: boolean): Script {
      yield* bot.settle();
      yield* bot.sync();
      const need = yield* bot.decide(() => bot.on(on) !== wantOn);
      if (need) {
        if (isJumper) yield* bot.hop();
        yield* bot.until(() => bot.on(on) === wantOn);
        yield* bot.idle(0.24);
      }
      yield* bot.sync();
    };

    yield* bot.lineUp(startEnd - 22, undefined, 29);

    // Park everyone tightly on Start Bank (29px spacing keeps 7p span safely inside PACK)
    const startSpot = startEnd - 22 - bot.role * 29;
    yield* bot.walk(startSpot);
    yield* bot.settle();
    yield* bot.sync();

    // --- Wave 1 crosses while role === w1 jumps on Open-sky Start Bank ---
    yield* flipTo(false, bot.role === w1);
    if (isW1) {
      const spot = bot.at(r('isl0')) + ((w1 - 1) / 2 - bot.role) * 29;
      yield* bot.walk(spot);
    }
    yield* flipTo(true, bot.role === w1);
    if (isW1) {
      if (islands === 2) {
        const spot = bot.at(r('isl1')) + ((w1 - 1) / 2 - bot.role) * 29;
        yield* bot.walk(spot);
      } else {
        const spot = farStart + 24 + (w1 - 1 - bot.role) * 29;
        yield* bot.walk(spot);
      }
    }
    if (islands === 2) {
      yield* flipTo(false, bot.role === w1);
      if (isW1) {
        const spot = farStart + 24 + (w1 - 1 - bot.role) * 29;
        yield* bot.walk(spot);
      }
    }

    // --- Wave 2 crosses while role === 0 jumps on Open-sky Far Bank ---
    const idx2 = bot.role - w1;
    yield* flipTo(false, bot.role === 0);
    if (!isW1) {
      const spot = bot.at(r('isl0')) + ((w2 - 1) / 2 - idx2) * 29;
      yield* bot.walk(spot);
    }
    yield* flipTo(true, bot.role === 0);
    if (!isW1) {
      if (islands === 2) {
        const spot = bot.at(r('isl1')) + ((w2 - 1) / 2 - idx2) * 29;
        yield* bot.walk(spot);
      } else {
        const spot = farStart + 24 + (bot.n - 1 - bot.role) * 29;
        yield* bot.walk(spot);
      }
    }
    if (islands === 2) {
      yield* flipTo(false, bot.role === 0);
      if (isW1) {
        // Wave 1 steps forward on Far Bank so Wave 2 has full landing room!
        const spot = farStart + 24 + (bot.n - 1 - bot.role) * 29;
        yield* bot.walk(spot);
      } else {
        const spot = farStart + 24 + (bot.n - 1 - bot.role) * 29;
        yield* bot.walk(spot);
      }
    } else if (isW1) {
      const spot = farStart + 24 + (bot.n - 1 - bot.role) * 29;
      yield* bot.walk(spot);
    }
    yield* bot.settle();
    yield* bot.sync();
  },
});

/**
 * Trampoline Flip: Throw friend(s) silently (0 jumps -> 0 flip!) across the pit onto a recessed Trampoline Crate
 * resting on a Pink FlipBlock floor; they bounce cleanly through an open Teal ceiling hatch onto the 4.4t Right Loft.
 * THEN jump once to drop the vertical Pink Loft wall so they can hit the latched `open` button (need 1 at 2–3p, 2 at 4–7p),
 * extending the ground bridge & opening the exit gate!
 */
export const trampolineFlip = (): Room => ({
  lay(b, r) {
    b.uses('throw');
    const loftNeed = b.n >= 4 ? 2 : 1;
    const on = r('flip');
    const open = r('open');

    const startX = b.x;
    const floor = b.y;
    const appW = Math.max(4.5 * TILE, crowd(b.n) + 2.2 * TILE);
    b.flatPx(appW).mark(r('edge'));
    const edge = b.x;
    b.sign('Throw! No Jump!', -2.8, 2.8);

    // 3.5t solid ceiling over start of launch floor, opening to 4.4t on final 2.0t + 1.6t moat for throw clearance
    b.block(-appW / TILE, 30, appW / TILE - 2.0, 30 - 3.5);
    b.block(-2.0, 30, 3.6, 30 - 4.4);

    // 1.6t moat + 3.0t recessed crate bay spanned by bridge(open) once latched
    const bayX = edge + 1.6 * TILE;
    const bayW = 3.0 * TILE;
    bridge(b, 4.6, open, { stay: true });
    const bayEnd = b.x;

    // Pink FlipBlock floor at y = +20px holds Trampoline Crate until flipped or solved;
    // Teal FlipBlock lower catch-shelf at y = +110px tucks crate safely underground once flipped/solved!
    b.add(FlipBlock, { x: bayX, y: floor + 20, w: bayW, h: 20, when: `!${on} & !${open}`, tone: 0 });
    b.add(FlipBlock, { x: bayX, y: floor + 110, w: bayW, h: 20, when: `${on} | ${open}`, tone: 1 });
    b.add(Box, { x: bayX + 40, y: floor + 20, w: 72, h: 60, bouncy: true });
    b.add(FlipBlock, { x: bayX, y: floor - 4.4 * TILE, w: bayW, h: 18, when: on, tone: 1 });
    b.mark(r('crate'), bayX + 76 - bayEnd);

    // 5.0t Right Loft at -4.4t (under-loft mass down to -1.6t leaves 64px ground tunnel and acts as throw backboard!)
    b.block(0, 4.4, 5.0, 4.4 - 1.6);
    b.mark(r('loft'), 0);
    b.sign('NOW Jump!', 0.2, 4.4 + 3.2);

    // Vertical Pink FlipBlock wall blocking Loft button + solid wall above it to sky
    b.add(FlipBlock, { x: bayEnd + 2.1 * TILE, y: floor - 8.4 * TILE, w: 24, h: 4.0 * TILE, when: `!${on}`, tone: 0 });
    b.block(2.1, 30, 0.6, 30 - 8.4);

    // Latched `open` button on Right Loft
    const btnW = loftNeed >= 2 ? 84 : 52;
    const btnX = bayEnd + Math.round(2.85 * TILE);
    b.add(Button, { x: btnX, y: floor - 4.4 * TILE, w: btnW, emits: open, need: loftNeed, latch: true });
    b.mark(r('open'), btnX - bayEnd + btnW / 2);

    // 5.0t Loft ground + 1.6t far-right one-way drop chute down to ground exit gate
    // Victory Glide: once `open` latches, the Loft drop chute lights up with slow-mo low-G!
    b.add(MoonZone, {
      x: bayEnd + Math.round(5.0 * TILE), y: floor - Math.round(5.2 * TILE),
      w: Math.round(1.8 * TILE), h: Math.round(5.2 * TILE),
      gravity: 0.44, when: open,
    });
    b.flat(6.6);
    gate(b, open, r('gate'), { stay: true }).flat(2.0);

    b.add(Flipper, { x: startX, y: floor - 9 * TILE, w: b.x - startX, h: 9 * TILE + 80, emits: on });
  },
  *solve(bot, r) {
    const loftNeed = bot.n >= 4 ? 2 : 1;
    const on = r('flip');
    const edge = bot.at(r('edge'));
    const loftX = bot.at(r('loft'));
    const openX = bot.at(r('open'));
    const gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('edge'));
    const loftY = floor - 4.4 * TILE;
    const open = () => bot.on(r('open'));
    const onLoft = (p: typeof bot.p) => p.grounded && p.body.bottom <= loftY + 4 && p.body.cx >= loftX + 4;

    const throwPos = edge - 48;
    const flyerPos = edge - 18;
    const throwerRole = 1; // role 1 always throws (role 0 in front, and role 2 behind at 4–7p!)
    const isFlyer = bot.role === 0 || (loftNeed >= 2 && bot.role === 2);

    yield* bot.lineUp(flyerPos);

    // Make sure Flipper starts Pink ON (!on) before throwing
    yield* bot.settle();
    yield* bot.sync();
    if (yield* bot.decide(() => bot.on(on))) {
      if (bot.role === throwerRole) yield* bot.hop();
      yield* bot.until(() => !bot.on(on));
      yield* bot.idle(0.75); // wait for crate respawn if it had dropped
    }
    yield* bot.sync();

    if (isFlyer) {
      const flyerIdx = bot.role === 0 ? 0 : 1;
      const myStagingX = loftX + (loftNeed === 1 ? 44 : flyerIdx === 0 ? 64 : 28);
      const waitX = flyerIdx === 0 ? flyerPos : throwPos - 34;
      if (flyerIdx > 0) {
        yield* bot.walk(waitX);
        yield* bot.until(() => onLoft(who(bot, 0)) || open());
      } else {
        yield* bot.walk(waitX);
      }
      while (!onLoft(bot.p) && !open()) {
        if (bot.p.heldBy === null && bot.p.grounded && bot.b.bottom >= floor - 4 && bot.b.cx < edge) {
          yield* bot.walk(waitX);
        }
        yield* bot.until(() => bot.p.heldBy !== null || onLoft(bot.p) || open());
        yield* bot.until(() => bot.p.heldBy === null || onLoft(bot.p) || open());
        // Airborne from throw -> bounce off Trampoline Crate -> steer right onto Right Loft!
        while (!onLoft(bot.p) && !open()) {
          if (bot.b.bottom < loftY + 12) bot.right = true;
          else if (bot.b.cx < loftX - 24) bot.right = true;
          yield;
          if (bot.p.grounded && bot.b.bottom >= floor - 4) break;
        }
      }
      // Hold staging spot left of Pink wall until all flyers are up and Pink wall drops!
      while (!bot.on(on) && !open()) {
        const d = myStagingX - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        yield;
      }
      // Pink wall dropped! Walk right onto latched `open` button!
      const btnSpot = loftNeed === 1 ? openX : openX + (flyerIdx === 0 ? 18 : -18);
      while (!open()) {
        const d = btnSpot - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.idle(0.15);
      // Walk off far-right drop chute down to ground exit gate!
      while (bot.b.bottom < floor - 4) {
        bot.right = true;
        yield;
      }
      yield* bot.idle(0.1 + flyerIdx * 0.08);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    if (bot.role === throwerRole) {
      // Thrower (role 1): grab & throw role 0 (in front), then turn left to grab role 2 (behind) & throw right!
      const flyerRoles = loftNeed >= 2 ? [0, 2] : [0];
      for (let f = 0; f < flyerRoles.length; f++) {
        const flyer = who(bot, flyerRoles[f]);
        const targetWaitX = f === 0 ? flyerPos : throwPos - 34;
        yield* bot.walk(throwPos);
        yield* bot.until(() => (flyer.grounded && Math.abs(flyer.body.cx - targetWaitX) < 12 && Math.abs(flyer.body.vx) < 12) || onLoft(flyer) || open());
        if (onLoft(flyer) || open()) continue;
        if (f === 0) {
          while (bot.p.facing < 0) { bot.right = true; yield; }
        } else {
          while (bot.p.facing > 0) { bot.left = true; yield; }
        }
        yield* bot.idle(0.06);
        while (!bot.p.holding && !onLoft(flyer) && !open()) {
          if (f === 0 && flyer.body.x - bot.b.right > 6) bot.right = true;
          if (f === 1 && bot.b.x - flyer.body.right > 6) bot.left = true;
          yield* bot.press();
        }
        yield* bot.walk(throwPos);
        while (bot.p.facing < 0) { bot.right = true; yield; }
        yield* bot.idle(0.05);
        if (bot.p.holding) yield* bot.press();
        yield* bot.until(() => onLoft(flyer) || open());
      }
      // All flyers are safely on Loft! Wait a beat, then jump ONCE to drop the Pink Loft wall!
      yield* bot.idle(0.2);
      if (!bot.on(on) && !open()) {
        yield* bot.hop();
        yield* bot.until(() => bot.on(on) || open());
      }
      yield* bot.until(open);
      yield* bot.idle(0.45);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    // Remaining ground teammates wait safely back until `open` latches, then stroll across bridge & through gate!
    const waitSpot = throwPos - 72 - (bot.role - 2) * 32;
    yield* bot.walk(waitSpot);
    yield* bot.until(open);
    yield* bot.idle(0.45 + (bot.role - 2) * 0.08);
    yield* bot.go(gateX + 56, { through: true });
  },
});

/**
 * Flip Flue: An Updraft chimney with 3 horizontal alternating FlipBlock baffles (-3.2t Pink, -6.0t Teal, -8.8t Pink)
 * leading to the -10.5t Top Deck (`top` latch). Powered by a hydraulic SinkPad (need 1 at 2–3p, 2 at 4–5p, 3 at 6–7p).
 * Safety-hopping off the SinkPad before hitting spikes flips the baffles for airborne floaters!
 */
export const flipFlue = (): Room => ({
  lay(b, r) {
    const padNeed = b.n <= 3 ? 1 : b.n <= 5 ? 2 : 3;
    const padW = padNeed === 1 ? 64 : padNeed === 2 ? 112 : 136;
    const shaftW = b.n >= 4 ? 4.0 : 2.6;
    const on = r('flip');
    const pad = r('pad');
    const top = r('top');

    const startX = b.x;
    const floor = b.y;

    // Ground approach & safety-hop staging area left of SinkPad
    b.flatPx(Math.max(2.6 * TILE, crowd(padNeed, 1.0)));
    const padX = b.x;
    b.sign('Bounce the Beat!', -0.4, 3.8);
    b.add(SinkPad, { x: padX, y: floor, w: padW, emits: pad, need: padNeed, depth: SINK_DEPTH, linger: 0.9, sinkSpeed: 24, perRider: 5, riseSpeed: 155, until: top });
    b.add(Spikes, { x: padX + 2, y: floor + SINK_DEPTH, w: padW - 4, off: top });
    b.block(0, -(SINK_DEPTH + 22) / TILE, padW / TILE, 22);
    b.mark(pad, padW / 2);
    b.x += padW;

    // Safe strip + left chimney wall (from 2.4t up to 30t sky so nobody can tower outside the chimney)
    b.flat(1.4);
    b.block(0, 30, 0.5, 30 - 2.4).flat(0.5);

    // Updraft chimney with 3 alternating horizontal FlipBlock baffles
    const shaftX = b.x;
    const shaftPx = Math.round(shaftW * TILE);
    b.add(Updraft, { x: shaftX, y: floor, w: shaftPx, h: 11.4 * TILE, when: `${pad} | ${top}`, speed: 240 });
    b.add(FlipBlock, { x: shaftX + 2, y: floor - 3.2 * TILE, w: shaftPx - 4, h: 18, when: `!${on} & !${top}`, tone: 0 });
    b.add(FlipBlock, { x: shaftX + 2, y: floor - 6.0 * TILE, w: shaftPx - 4, h: 18, when: `${on} & !${top}`, tone: 1 });
    b.add(FlipBlock, { x: shaftX + 2, y: floor - 8.8 * TILE, w: shaftPx - 4, h: 18, when: `!${on} & !${top}`, tone: 0 });
    b.mark(r('shaft'), shaftPx / 2);
    b.flatPx(shaftPx);

    // Permanently rise to -10.5t Top Deck (`top` latch keeps Updraft permanently ON & baffles permanently OFF!)
    b.rise(10.5).mark(r('deck'));
    b.sign('Top of the Charts!', 0.3, 3.6);
    b.flat(1.2);
    button(b, top, 1, { latch: true });
    // Zero-G Encore runway past the `top` latch button!
    b.add(MoonZone, {
      x: b.x + Math.round(0.4 * TILE), y: b.y - Math.round(3.6 * TILE),
      w: Math.round(2.4 * TILE), h: Math.round(3.6 * TILE),
      gravity: 0.46, when: top,
    });
    b.flat(2.5);

    b.add(Flipper, { x: startX, y: floor - 12 * TILE, w: b.x - startX, h: 12 * TILE + 120, emits: on });
  },
  *solve(bot, r) {
    const padNeed = bot.n <= 3 ? 1 : bot.n <= 5 ? 2 : 3;
    const floatCount = bot.n - padNeed;
    const on = r('flip');
    const top = r('top');
    const shaftCx = bot.at(r('shaft'));
    const deckX = bot.at(r('deck'));
    const topX = bot.at(r('top'));
    const floor = bot.floorAt(r('shaft'));
    const deckY = floor - 10.5 * TILE;
    const sinkPad = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('pad'))!;
    const done = () => bot.on(top);

    const floatToDeck = function* (destX: number): Script {
      while (bot.b.bottom > deckY + 2) {
        const d = shaftCx - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        yield;
      }
      while (!bot.p.grounded || bot.b.bottom > deckY + 4 || bot.b.cx < deckX + 12) {
        const d = destX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
    };

    yield* bot.lineUp(sinkPad.props.x - 20);

    if (bot.role < floatCount) {
      // Floaters (roles 0..floatCount-1): cross SinkPad cleanly (hop over pit edge if pad sinks) into Updraft chimney!
      const fIdx = bot.role;
      const shaftSlot = shaftCx + ((floatCount - 1) / 2 - fIdx) * 28;
      while (bot.b.cx < sinkPad.pad.right + 16 && !done()) {
        bot.right = true;
        if (bot.b.bottom > floor + 1 || (bot.b.right > sinkPad.props.x - 10 && bot.b.x < sinkPad.pad.right - 8)) {
          bot.jump = bot.p.grounded || bot.b.vy < 0;
        }
        yield;
      }
      yield* bot.walk(shaftSlot);
      while (!done()) {
        if (bot.b.bottom <= deckY + 2) {
          // Clear of Top Deck! Steer right onto Top Deck and press `top` latch!
          const aim = fIdx === 0 ? topX : deckX + 28 + fIdx * 28;
          const d = aim - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        } else {
          const d = shaftSlot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
        yield;
      }
      yield* bot.go(topX + 40 + fIdx * 24, { tol: 12, max: 3 });
      yield* bot.sync();
      return;
    }

    // SinkPad Holders (roles floatCount..n-1): wait for floaters to enter chimney, then stand on SinkPad and
    // safety-hop off left whenever the floaters reach a baffle (or pad gets deep), flipping the baffles!
    const hIdx = bot.role - floatCount;
    const safeX = sinkPad.props.x - 22 - hIdx * 30;
    const padSlot = padNeed === 1
      ? sinkPad.props.x + sinkPad.width / 2
      : sinkPad.props.x + 20 + ((padNeed - 1 - hIdx) / (padNeed - 1)) * (sinkPad.width - 40);
    const leadFloater = who(bot, 0);
    const floatersInShaft = () => Array.from({ length: floatCount }, (_, i) => who(bot, i)).every((p) => p.body.x > sinkPad.pad.right + 48);

    yield* bot.walk(safeX);
    yield* bot.until(() => floatersInShaft() || done());

    let hopping = false;
    let cooldown = 0;
    while (!done()) {
      cooldown = Math.max(0, cooldown - 1);
      // Decide if we need a safety hop (either pad sunk > 0.52 OR lead floater is parked right under the active baffle!)
      const fy = floor - leadFloater.body.bottom;
      const blockedByPink1 = !bot.on(on) && fy > 64 && fy < 115 && Math.abs(leadFloater.body.vy) < 40;
      const blockedByTeal2 = bot.on(on) && fy > 176 && fy < 228 && Math.abs(leadFloater.body.vy) < 40;
      const blockedByPink3 = !bot.on(on) && fy > 288 && fy < 340 && Math.abs(leadFloater.body.vy) < 40;
      const wantFlip = cooldown === 0 && (sinkPad.sunk > 0.52 || blockedByPink1 || blockedByTeal2 || blockedByPink3);

      if (!hopping && wantFlip) {
        hopping = true;
        // Hop straight off left onto safe bank — triggers Flipper (and all holders within FLIP_DELAY share 1 flip!)
        bot.jump = true;
        bot.left = true;
        yield;
        for (let t = 0; t < 26 && !done(); t++) {
          bot.jump = bot.b.vy < 0;
          const d = safeX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        cooldown = 38;
        continue;
      }

      if (hopping) {
        // Wait briefly on safe bank for SinkPad to spring back up (linger keeps Updraft alive!)
        const d = safeX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        if (bot.b.bottom > floor + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
        if (sinkPad.sunk < 0.14) hopping = false;
        yield;
        continue;
      }

      // Stand on our SinkPad slot to power the Updraft!
      const d = padSlot - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      yield;
    }

    // `top` is latched! SinkPad is locked safe, baffles are permanently OFF, Updraft is permanently ON!
    // Walk into chimney and float straight up to Top Deck!
    yield* bot.idle(0.15 + hIdx * 0.14);
    while (bot.b.cx < shaftCx - 12 && bot.b.bottom > deckY + 2) {
      bot.right = true;
      yield;
    }
    yield* floatToDeck(topX + 40 + (floatCount + hIdx) * 24);
    yield* bot.sync();
  },
});

/**
 * Doggy Drop: Upgraded flipDrop (need: b.n Flipper vote countdown!) across 3 tiers:
 * Tier 0 Pink floor (y = 0) -> Tier 1 Teal floor (y = +4.5t, with right-wall LeviLauncher at 4–7p!) ->
 * Tier 2 (y = +9.0t) with spiked Left Pen (0..4.2t), Pink vertical Cage Wall at 4.2t, safe Right Exit Zone,
 * and RC-Car Evil Levi patrolling bottom! Hold the last vote on Tier 1 until Levi zooms left of 4.2t, then drop & cage him!
 */
export const doggyDrop = (): Room => ({
  lay(b, r) {
    const hasLauncher = b.n >= 4;
    const penW = 4.2;
    const wallW = 0.6;
    const rightW = Math.max(4.6, (b.n * 34 + 92) / TILE);
    const w = Math.round((penW + wallW + rightW) * TILE);
    const on = r('flip');

    b.flat(3.0);
    const shaftX = b.x;
    const floor = b.y;
    const tier1Y = floor + 4.5 * TILE;
    const bottom = floor + 9.0 * TILE;

    b.mark(r('shaft'), w / 2);
    b.mark(r('penWall'), Math.round(penW * TILE));
    b.mark(r('safe'), Math.round((penW + wallW + rightW / 2) * TILE));
    b.sign('Everyone Vote!', 0.4, 3.4);
    b.sign('Wait for Levi!', 0.4, -1.7);
    b.sign('Time Out, Levi!', 0.4, -5.8);

    // Flipper covers Tier 0 and Tier 1 (stops above Tier 2 so the cage stays locked once you drop!)
    b.add(Flipper, { x: shaftX, y: floor - 180, w, h: 180 + 7.5 * TILE, need: b.n, emits: on });

    // Tier 0 Pink floor (y = 0) and Tier 1 Teal floor (y = +4.5t)
    b.add(FlipBlock, { x: shaftX + 1, y: floor, w: w - 2, h: 22, when: `!${on}`, tone: 0 });
    b.add(FlipBlock, { x: shaftX + 1, y: tier1Y, w: w - 2, h: 22, when: on, tone: 1 });

    // Tier 2 (y = +9.0t): Spiked Left Pen + Pink vertical Cage Wall at 4.2t + RC-Car Evil Levi
    b.add(Spikes, { x: shaftX + 2, y: bottom - 22, w: Math.round(penW * TILE) - 4 });
    b.add(FlipBlock, {
      x: shaftX + Math.round(penW * TILE), y: bottom - 3.6 * TILE,
      w: Math.round(wallW * TILE), h: 3.6 * TILE,
      when: `!${on}`, tone: 0,
    });
    b.add(EvilLevi, {
      x: shaftX + 4, to: shaftX + w - 4, y: bottom,
      startX: shaftX + w - 48, rc: true, speed: 105,
    });

    // Right shaft wall (with recessed Tier 1 LeviLauncher alcove at 4–7p!)
    if (!hasLauncher) {
      b.block(w / TILE, 9, 1.0, 9 + 6.0);
    } else {
      b.block(w / TILE, 9, 1.5, 9 + 1.2);
      b.block(w / TILE, -4.5, 1.5, 1.5);
      b.block(w / TILE + 1.5, 9, 0.8, 9 + 6.0);
      b.add(LeviLauncher, { x: shaftX + w + 8, y: tier1Y, dir: -1, range: w + 16, every: 3.2, speed: 195, lob: 360 });
    }

    b.rise(-9.0).flatPx(w);
    b.sign('Caged!!', 0.4, 3.4);
    b.add(Ice, { x: b.x + 8, y: b.y, w: 2.5 * TILE });
    b.flat(3.5).mark(r('out'));
  },
  *solve(bot, r) {
    const shaftMid = bot.at(r('shaft'));
    const penWallX = bot.at(r('penWall'));
    const safeMid = bot.at(r('safe'));
    const outX = bot.at(r('out'));
    const floor = bot.floorAt(r('shaft'));
    const tier1Y = floor + 4.5 * TILE;
    const bottom = floor + 9.0 * TILE;
    const flipper = bot.w.entities.find((e): e is Flipper => e instanceof Flipper && e.props.emits === r('flip'))!;
    const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === bottom)!;
    const launcher = bot.w.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher && e.props.y === tier1Y);
    const ballSafe = () => !launcher || launcher.balls.every((b) => Math.abs(b.x - bot.b.cx) > 78);

    // Rightmost safe spot is parked directly under the high arc of the Tier 1 LeviLauncher (~80px left of launcher)
    // so role 0 never gets forced to dodge-jump early and holds the final vote cleanly!
    const rightEdge = flipper.props.x + flipper.props.w;
    const safeSpot = bot.role === 0
      ? rightEdge - 72
      : Math.max(penWallX + 42, rightEdge - 72 - bot.role * 34);

    yield* bot.lineUp(flipper.props.x - 24);

    // Phase 1: Walk onto Tier 0 Pink floor (already aligned over the Safe Right Exit Zone!) and vote to drop to Tier 1!
    yield* bot.walk(safeSpot);
    while (!(yield* bot.agree(() => bot.mates.every((p) => p.body.bottom >= tier1Y - 4)))) {
      yield* bot.walk(safeSpot);
      yield* bot.settle();
      yield* bot.sync();
      if (bot.b.bottom < tier1Y - 4) yield* bot.hop();
      yield* bot.idle(0.5);
      yield* bot.settle();
    }

    // Phase 2: On Tier 1 Teal floor! Roles 1..n-1 cast their votes first; role 0 holds the LAST vote until
    // RC-Car Evil Levi zooms deep into the Left Pen (< penWallX - 44), then hops to drop & cage him!
    const allBottom = () => bot.mates.every((p) => p.body.bottom >= tier1Y + 80);
    const inSafeZone = () => bot.mates.every((p) => p.body.x >= penWallX + 24);
    const leviInPen = () => levi.x < penWallX - 44 && (levi.dir < 0 || levi.x < penWallX - 68);

    while (!allBottom()) {
      if (bot.b.bottom >= tier1Y + 80) {
        const d = safeMid - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        yield;
        continue;
      }
      // Stay aligned at our safe spot on Tier 1
      const d = safeSpot - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));

      if (bot.role > 0) {
        // Non-gatekeepers cast their vote early (checking no tennis ball is directly overhead!)
        if (!flipper.voted.has(bot.slot) && !flipper.due && bot.p.grounded && Math.abs(d) < 16 && ballSafe()) {
          bot.jump = true;
        }
      } else {
        // Gatekeeper (role 0): hold final vote until everyone else has voted, everyone is in Safe Zone, and Levi is in Left Pen!
        if (!flipper.voted.has(bot.slot) && !flipper.due && bot.p.grounded && ballSafe()
          && flipper.voted.size >= bot.n - 1 && inSafeZone() && leviInPen()) {
          bot.jump = true;
        }
      }
      yield;
    }

    yield* bot.idle(0.2 + bot.role * 0.06);
    yield* bot.go(outX - bot.role * 18, { through: true });
    void shaftMid;
  },
});

/**
 * Flip Gauntlet (Act 4 Finale under Swap + Chaser!):
 * Stage 1 Pink Bridge (4.6t) -> Island 1 + Pink Sky-Gate (h = 3.0t, wall to sky) ->
 * Stage 2 Teal Bridge (4.6t) -> Island 2 ->
 * Stage 3 3-step oneWay Flip Climb (-1.8t Pink, -3.6t Teal, -5.4t Pink -> -7.2t Solid Exit Deck)!
 */
export const flipGauntlet = (): Room => ({
  lay(b, r) {
    const on = r('flip');
    const bridgeW = 4.6;
    const isl1W = Math.round(crowd(b.n, 1.2));
    const climbW = Math.round(crowd(b.n, 2.2));
    const floor = b.y;

    const startX = b.x;
    b.mark(r('s1'));

    // Stage 1: Pink Bridge (4.6t) over spikes
    b.sign('No Jumping!', 0.4, 3.4);
    b.add(FlipBlock, { x: b.x, y: floor, w: Math.round(bridgeW * TILE), h: 22, when: `!${on}`, tone: 0 });
    b.spikes(bridgeW);

    // Island 1 + Pink Sky-Gate (h = 3.0t, solid wall above to sky)
    b.mark(r('isl1'), isl1W / 2);
    b.sign('One Hop!', 0.2, 3.4);
    b.flatPx(isl1W);
    b.add(FlipBlock, { x: b.x, y: floor - 3.0 * TILE, w: 28, h: 3.0 * TILE, when: `!${on}`, tone: 0 });
    b.block(0, 30, 0.7, 30 - 3.0).flat(0.7);

    // Stage 2: Teal Bridge (4.6t) over spikes
    b.add(FlipBlock, { x: b.x, y: floor, w: Math.round(bridgeW * TILE), h: 22, when: on, tone: 1 });
    b.spikes(bridgeW);

    // Island 2 + Stage 3 3-step oneWay Flip Climb (-1.8t Pink, -3.6t Teal, -5.4t Pink -> -7.2t Solid Exit Deck)
    const climbX = b.x;
    b.add(FlipBlock, { x: climbX, y: floor - 1.8 * TILE, w: climbW, h: 18, when: `!${on}`, tone: 0, oneWay: true });
    b.add(FlipBlock, { x: climbX, y: floor - 3.6 * TILE, w: climbW, h: 18, when: on, tone: 1, oneWay: true });
    b.add(FlipBlock, { x: climbX, y: floor - 5.4 * TILE, w: climbW, h: 18, when: `!${on}`, tone: 0, oneWay: true });
    b.block(0, 7.2, climbW / TILE, 0.45, true);
    b.mark(r('climb'), climbW / 2);
    b.sign('Sync Climb!!', 0.4, 8.4);
    b.flatPx(climbW);
    const climbEnd = b.x;

    b.rise(7.2).mark(r('exitDeck'));
    // Encore Stage: low-G celebration deck with Pink & Teal neon rhythm bumpers overhead!
    b.sign('ENCORE!!', 0.4, 4.0);
    b.add(MoonZone, { x: b.x, y: b.y - Math.round(3.8 * TILE), w: Math.round(2.5 * TILE), h: Math.round(3.8 * TILE), gravity: 0.44 });
    b.add(Bumper, { x: b.x + Math.round(0.9 * TILE), y: b.y - Math.round(2.8 * TILE), r: 18, power: 620, color: '#ff5fa2' });
    b.add(Bumper, { x: b.x + Math.round(1.9 * TILE), y: b.y - Math.round(2.8 * TILE), r: 18, power: 620, color: '#2ce6d6' });
    b.flat(2.5);

    // Single Flipper covering Stage 1 through Stage 3 Steps 1–3 (excludes -7.2t Solid Exit Deck so arrivals don't drop climbers!)
    b.add(Flipper, { x: startX, y: floor - 7.2 * TILE + 12, w: climbEnd - startX, h: 7.2 * TILE + 60, emits: on });
  },
  *solve(bot, r) {
    const on = r('flip');
    const isl1 = bot.at(r('isl1'));
    const climb = bot.at(r('climb'));
    const exitDeck = bot.at(r('exitDeck'));
    const floor = bot.floorAt(r('isl1'));
    const top = floor - 7.2 * TILE;

    const spreadAt = (cx: number) => cx + (bot.seat - (bot.n - 1) / 2) * 32;

    // Stage 1: Cross Pink Bridge onto Island 1 without jumping!
    yield* bot.walk(spreadAt(isl1));
    yield* bot.settle();
    yield* bot.sync();

    // Flip ONCE on Island 1 -> Pink Sky-Gate opens & Stage 2 Teal Bridge materializes!
    if (yield* bot.decide(() => !bot.on(on))) {
      if (bot.role === 0) yield* bot.hop();
      yield* bot.until(() => bot.on(on));
      yield* bot.idle(0.18);
    }
    yield* bot.sync();

    // Stage 2: Cross Teal Bridge onto Island 2 without jumping!
    yield* bot.walk(spreadAt(climb));
    yield* bot.settle();
    yield* bot.sync();

    // Stage 3: 3-step synchronized oneWay Flip Climb up to -7.2t Solid Exit Deck!
    while (!(yield* bot.agree(() => bot.mates.every((p) => p.body.bottom <= top + 2)))) {
      yield* bot.walk(spreadAt(climb));
      yield* bot.settle();
      yield* bot.sync();
      if (bot.b.bottom > top + 2) yield* bot.hop();
      yield* bot.idle(0.15);
      yield* bot.settle();
    }

    yield* bot.walk(exitDeck + 48 + bot.seat * 16);
  },
});
