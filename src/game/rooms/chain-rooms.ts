import type { Bot } from '../bots/bot.ts';
import { PLAYER, TILE } from '../core/constants.ts';
import { Ball, flight, KICK } from '../entities/ball.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { Cord } from '../entities/cord.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Hoop } from '../entities/hoop.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { crowd, share } from '../level/scale.ts';
import { heave } from './crates.ts';
import { button, gate, trapdoor } from './parts.ts';
import type { Room } from './room.ts';

const HAUL = 145;
const R = 22, RING = 104, HIGH = 130;
const SHOT = flight(KICK, HIGH - R);
const chain = (n: number) => (n < 4 ? 1 : 2);
const byRole = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/**
 * Bungee Loft: push a Trampoline Crate under a 2.6t Low Ceiling into a 2.8t spike pit so its spring top sits flush
 * with the ground. A solo bounce onto the 4.2t Loft overhead is yanked back down at 3.37t by grounded rope neighbors,
 * so the whole tied line must jump and bounce together on three to latch the exit gate!
 */
export const bungeeBounce = (): Room => {
  const loftNeed = (n: number) => (n <= 3 ? 1 : n <= 5 ? 2 : 3);
  const pitW = 2.8, pitDeep = 60, crateW = 100, crateH = 60, loftUp = 4.2, loftW = 4.6, runToPit = 4.6;
  return {
    lay(b, r) {
      const need = loftNeed(b.n);
      const padW = Math.max(56, need * 34 + 12);
      b.uses('together');
      b.flatPx(crowd(b.n, 0.5));
      b.mark(r('crate')).add(Box, { x: b.x, y: b.y, w: crateW, h: crateH, need: share(b.n, 0.6), bouncy: true });
      // Solid 2.6t Low Ceiling over the push runway prevents bouncing before the crate drops into the pit.
      b.block(-0.5, 30, runToPit + 0.5, 30 - 2.6);
      b.sign('Push into pit!', 1.2, 2.0);
      b.flat(runToPit).mark(r('edge'));
      const pitX = b.x, pitFloor = b.y;
      b.sign('Bounce on 3!', 1.4, 2.6);
      // 2.8t (112px) wide, 1.5t (60px) deep spike pit: Trampoline Crate drops flush at y = 0.
      b.add(Spikes, { x: b.x, y: b.y + pitDeep - 22, w: pitW * TILE });
      b.block(0, -pitDeep / TILE, pitW, 10);
      // One-way 4.2t (168px) Loft overhead with latched button.
      b.block(0.4, loftUp, loftW, 0.45, true);
      const padX = b.x + Math.round((0.4 + loftW / 2) * TILE - padW / 2);
      b.add(Button, { x: padX, y: b.y - loftUp * TILE, w: padW, emits: r('open'), need, latch: true });
      b.sign('Squad lift!', 0.4 + loftW / 2, loftUp + 2.2);
      // Zero-G Bungee Celebration once the squad latches the 4.2t Loft together!
      b.add(MoonZone, { x: pitX, y: pitFloor - Math.round((loftUp + 2.4) * TILE), w: Math.round((pitW + 3.4) * TILE), h: Math.round((loftUp + 2.4) * TILE), gravity: 0.44, when: r('open') });
      b.mark(r('pad'), padX - b.x + padW / 2);
      b.gap(pitW).flat(3.6);
      gate(b, r('open'), r('gate'), { stay: true }).flat(2.5);
    },
    *solve(bot, r) {
      const crateStart = bot.at(r('crate')), edge = bot.at(r('edge')), padX = bot.at(r('pad')), gateX = bot.at(r('gate'));
      const floor = bot.floorAt(r('edge')), loftY = floor - loftUp * TILE;
      const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const open = () => bot.on(r('open'));
      const need = loftNeed(bot.n);

      yield* bot.lineUp(crateStart - 24);
      // Push the Trampoline Crate under the low ceiling until it drops flush into the spike pit.
      yield* heave(bot, crateStart, (c) => c.y >= floor || open());
      yield* bot.sync();

      // Line up tight behind the pit, then surge together onto the sunken Trampoline Crate so the rope never yanks anyone down!
      while (!open()) {
        yield* bot.go(edge - 20 - bot.role * 30, { tol: 10, max: 3 });
        yield* bot.settle();
        yield* bot.sync();
        if (open()) break;
        const spot = bot.role < need ? padX + ((need - 1) / 2 - bot.role) * 30 : padX + 24;
        for (let t = 0; t < 180 && !open(); t++) {
          if (bot.b.bottom <= loftY + 4 && bot.p.grounded) {
            const d = spot - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          } else if (bot.b.cx < crate.cx + 12 && bot.b.bottom >= floor - 6) {
            bot.right = true;
          } else {
            const d = spot - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            if (bot.p.grounded && bot.b.bottom >= floor - 4 && bot.b.cx >= crate.right) bot.jump = true;
          }
          yield;
        }
      }

      // Gate is latched open: clear the Loft/pit and stroll through the exit gate!
      yield* bot.idle(0.15 + bot.role * 0.06);
      while (bot.b.cx < gateX + 56) {
        if (bot.b.cx < edge + pitW * TILE + 8 && bot.b.bottom > loftY + 12 && bot.b.cx > edge - 24) {
          bot.right = true;
        } else {
          bot.right = true;
        }
        yield;
      }
      yield* bot.go(gateX + 64, { through: true, max: 3 });
    },
  };
};

/**
 * Under the Bridge: the back of the roped line (slot < k) drops down a 2.4t Entry Shaft to swing like a wrecking ball
 * beneath an 11.5t trapdoor catwalk dotted with two Red Buttons, ringing both under-bridge bells (linger 9.0s) before
 * climbing straight up through the 3.0t one-way Exit Hatch while the anchors sprint through the gate to latch it open!
 */
export const wreckingBall = (): Room => {
  const shaftW = 2.4, catW = 11.5, hatchW = 3.0, totalSpan = shaftW + catW + hatchW;
  return {
    lay(b, r) {
      const k = chain(b.n);
      const bell0Y = b.y + 96, bell1Y = b.y + (k === 1 ? 96 : 246);
      const spikeY = b.y + (k === 1 ? 204 : 354);
      b.uses('careful');
      b.flatPx(crowd(b.n, 0.5)).mark(r('shaft'));
      b.sign('Drop in, wrecking ball!', 1.1, 3.0);
      // Under-bridge chamber & spikes across the full 16.9t span.
      b.block(0, -(spikeY - b.y + 22) / TILE, totalSpan, 8);
      b.add(Spikes, { x: b.x, y: spikeY, w: totalSpan * TILE });
      // 2.4t Entry Shaft gap.
      b.gap(shaftW).mark(r('cat'));
      const catX = b.x;
      b.sign('Watch your step!', 5.7, 3.0);
      // 11.5t catwalk: 3.0 + 1.2 + 3.1 + 1.2 + 3.0 = 11.5t, with 2 Red Buttons (w: 38) on thin deck slabs.
      trapdoor(b, 3.0, r('oops'));
      b.block(0, 0, 1.2, 0.65).add(Button, { x: b.x + 5, y: b.y, w: 38, emits: r('oops'), evil: true }).mark(r('rb0'), 24).gap(1.2);
      trapdoor(b, 3.1, r('oops'));
      b.block(0, 0, 1.2, 0.65).add(Button, { x: b.x + 5, y: b.y, w: 38, emits: r('oops'), evil: true }).mark(r('rb1'), 24).gap(1.2);
      trapdoor(b, 3.0, r('oops'));
      // Under-bridge Cord bells hanging from the catwalk underside.
      const b0X = catX + Math.round((k === 1 ? 3.8 : 4.4) * TILE);
      const b1X = catX + Math.round((k === 1 ? 8.0 : 6.8) * TILE);
      b.add(Cord, { x: b0X, y: bell0Y, top: b.y + 26, emits: r('b0'), linger: 9.0 });
      b.add(Cord, { x: b1X, y: bell1Y, top: b.y + 26, emits: r('b1'), linger: 9.0 });
      b.marks[r('b0')] = b0X; b.marks[r('b1')] = b1X;
      // 3.0t one-way Exit Hatch flush at y = 0 so danglers climb straight up from underneath.
      b.mark(r('hatch')).sign("Haul 'em up!", 1.5, 3.0);
      // Lunar Extraction Beam: ringing both under-bridge bells lights up anti-gravity in the Exit Hatch shaft!
      b.add(MoonZone, {
        x: b.x, y: b.y - Math.round(1.4 * TILE), w: Math.round(hatchW * TILE), h: spikeY - b.y + Math.round(1.2 * TILE),
        gravity: 0.48, when: `${r('b0')} & ${r('b1')} | ${r('done')}`,
      });
      b.block(0, 0, hatchW, 0.45, true).gap(hatchW).mark(r('far'));
      b.flat(2.4);
      gate(b, `${r('b0')} & ${r('b1')} | ${r('done')}`, r('gate'), { stay: false, returnSpeed: 340 });
      b.flat(1.2);
      button(b, r('done'), 1, { latch: true });
      b.flatPx(crowd(b.n, 0.5) + 80);
    },
    *solve(bot, r) {
      const k = chain(bot.n);
      const shaftX = bot.at(r('shaft')), catX = bot.at(r('cat')), hatchX = bot.at(r('hatch')), farX = bot.at(r('far'));
      const rb0 = bot.at(r('rb0')), rb1 = bot.at(r('rb1')), b0X = bot.at(r('b0')), b1X = bot.at(r('b1'));
      const gateX = bot.at(r('gate')), doneX = bot.at(r('done')), floor = bot.floorAt(r('shaft'));
      const bell0Y = floor + 96, bell1Y = floor + (k === 1 ? 96 : 246);
      const done = () => bot.on(r('done'));
      const both = () => bot.on(`${r('b0')} & ${r('b1')}`) || done();
      const danglers = Array.from({ length: k }, (_, s) => bot.w.players[s]);
      const anchors = Array.from({ length: bot.n - k }, (_, i) => bot.w.players[k + i]);
      const allDanglersUp = () => danglers.every((p) => p.grounded && p.body.bottom <= floor + 2 && p.body.cx >= hatchX - 8);
      const allDanglersDown = () => danglers.every((p) => p.body.bottom > floor + 44);
      const isDangler = bot.slot < k;

      /** Step right along the catwalk jumping cleanly over the Entry Shaft and both Red Buttons without `leashed()` stalling. */
      const stepCatwalkRight = (targetX: number) => {
        const b = bot.b;
        const nearShaft = b.right > shaftX - 18 && b.x < shaftX + 8;
        const nearRb0 = b.right > rb0 - 38 && b.x < rb0 - 16;
        const nearRb1 = b.right > rb1 - 38 && b.x < rb1 - 16;
        if (b.cx < targetX - 6) {
          bot.right = true;
          if (bot.p.grounded && (nearShaft || nearRb0 || nearRb1)) {
            bot.jump = true;
          } else if (!bot.p.grounded && b.vy < 0) {
            bot.jump = true;
          }
        } else if (b.cx > targetX + 14) {
          // Only step back if not right beside a red button.
          const safeLeft = Math.abs(b.cx - rb0) > 46 && Math.abs(b.cx - rb1) > 46 && b.x > catX + 26;
          if (safeLeft) bot.left = true;
        }
      };

      yield* bot.lineUp(shaftX - 24);

      if (!isDangler) {
        const aIdx = bot.slot - k; // 0 = rear-most anchor (directly tied to dangler k-1), anchors.length-1 = front-most
        const frontOffset = (anchors.length - 1 - aIdx) * 32;
        const behind = bot.w.players[bot.slot - 1];
        // Phase 1: Cross the 2.4t Entry Shaft cleanly onto the catwalk (leaping over rb0 if a large group extends past it!).
        const startSpot = catX + 26 + aIdx * 34;
        while (bot.b.cx < startSpot - 6 || !bot.p.grounded) {
          const behindReady = bot.b.cx > shaftX || behind.body.cx >= shaftX - 38;
          if (!behindReady && bot.b.right >= shaftX - 24) {
            if (bot.b.cx < shaftX - 30) bot.right = true;
            yield;
            continue;
          }
          // Avoid parking on Red Button 1 when 6–7 players spread across the catwalk: jump cleanly past rb0!
          const safeStart = Math.abs(startSpot - rb0) < 34 ? rb0 + 44 + Math.max(0, aIdx - 3) * 32 : startSpot;
          stepCatwalkRight(safeStart);
          if (bot.b.cx >= safeStart - 6 && bot.p.grounded) break;
          yield;
        }
        // Wait briefly for danglers to drop into the Entry Shaft.
        yield* bot.until(() => allDanglersDown() || both());

        // Phase 2: March right across the catwalk (leaping over Red Buttons) to drag danglers through B0 & B1!
        while (!both()) {
          // Target ahead of whichever bell is still un-rung, spacing anchors neatly without crowding the gate.
          const needX = !bot.on(r('b0'))
            ? b0X + 68 + aIdx * 32
            : Math.min(gateX - 42 - frontOffset, b1X + (k === 1 ? 82 : 124) + aIdx * 32);
          // Front anchors don't outrun anchor 0 (who carries the rope load).
          const leadCap = anchors[0].body.cx + aIdx * 48 + 36;
          const dest = Math.min(needX, leadCap, gateX - 36 - frontOffset);
          stepCatwalkRight(dest);
          yield;
        }

        // Phase 3: Both bells are ringing! Sprint through the open Exit Gate and press latched `done`, then haul danglers up!
        const haulDest = doneX + 90 + aIdx * 36;
        while (!done() || !allDanglersUp()) {
          const dest = done() ? haulDest : doneX + aIdx * 20;
          stepCatwalkRight(dest);
          yield;
        }
        yield* bot.idle(0.15 + (anchors.length - 1 - aIdx) * 0.06);
        yield* bot.go(doneX + 110, { through: true, max: 2.5 });
        return;
      }

      // Danglers (slot < k, BACK of line): walk right up to the left lip of the Entry Shaft so anchors cross with slack, then drop in!
      const lipSpot = shaftX - 18 - (k - 1 - bot.slot) * 30;
      while (!anchors.every((p) => p.body.x > catX + 6) && !both()) {
        const d = lipSpot - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
      while (bot.b.bottom <= floor + 44 && !both()) {
        const d = shaftX + shaftW * TILE / 2 - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
      // Swing beneath the catwalk to ring B0 and B1!
      while (!both()) {
        const wantB0 = (k === 1 || bot.slot === k - 1) && !bot.on(r('b0'));
        const wantB1 = (k === 1 ? bot.on(r('b0')) : bot.slot === 0) && !bot.on(r('b1'));
        const aimX = wantB0 ? b0X : wantB1 ? b1X : hatchX + hatchW * TILE / 2;
        const aimY = wantB0 ? bell0Y : bell1Y;
        if (Math.abs(aimX - bot.b.cx) > 6) bot.steer(Math.sign(aimX - bot.b.cx));
        if (bot.b.cy > aimY + 14) bot.jump = bot.w.ticks % 28 < 14;
        yield;
      }
      // Climb straight up through the 3.0t one-way Exit Hatch while anchors haul right!
      while (!bot.p.grounded || bot.b.bottom > floor + 2 || bot.b.cx < hatchX - 8) {
        if (bot.b.cx < farX - 24) bot.right = true;
        bot.jump = bot.w.ticks % 26 < 13;
        yield;
      }
      yield* bot.go(doneX + 90, { through: true, max: 4 });
    },
  };
};

/**
 * Hook, Line & Levi: anchors hold HatchBtn to open a 2.6t flush Hatch above an Underground Dog Den with corner spikes.
 * Danglers (role < k) descend on the rope to boop Evil Levi (normal at 2–3p, RC Car at 4–7p) onto the need: 2 pad
 * (dizzy Levi counts as 2!), holding the Hatch & Exit Gate open while anchors haul them up and everyone sprints to `done`!
 */
export const hookLineLevi = (): Room => {
  const hatchW = 2.6, denW = 6.6;
  return {
    lay(b, r) {
      const k = chain(b.n), anchors = b.n - k;
      const denDepth = k === 1 ? 156 : 304;
      const padW = Math.max(52, anchors * 34 + 12);
      b.flatPx(crowd(b.n) + k * HAUL);
      const denLeft = b.x, floor = b.y;
      const hatchX = denLeft + 2.0 * TILE;
      const btnX = hatchX - 8 - padW;
      // Left 2.0t solid ceiling slab over the Dog Den + HatchBtn flush at y = 0.
      b.block(0, 0, 2.0, 0.65);
      b.sign("Gone fishin'!", 0.4, 3.0);
      b.add(Button, { x: btnX, y: floor, w: padW, emits: r('hatch'), need: anchors, until: r('done') });
      b.marks[r('btn')] = btnX + padW / 2;
      b.marks[r('btnLeft')] = btnX;
      // 2.6t flush Mover Hatch slides left into the left ceiling slab when open.
      b.add(Mover, {
        x: hatchX, y: floor, w: hatchW * TILE, h: 26, dx: -hatchW * TILE,
        when: `${r('hatch')} | ${r('levi')} | ${r('done')}`, speed: 560, returnSpeed: 360, slick: true, look: 'floor',
      });
      b.mark(r('hatch'), 2.0 * TILE);
      b.sign('Boop the dog!', 3.3, 3.0);
      // Right 2.0t one-way exit grate over the Dog Den: solid from above, lets hauled danglers pop straight up toward the Exit Gate!
      b.block(4.6, 0, 2.0, 0.45, true);
      // Victory Low-G Catch Celebration over the Exit Grate & Gate once `done` latches!
      b.add(MoonZone, {
        x: hatchX + Math.round(2.4 * TILE), y: floor - Math.round(3.6 * TILE), w: Math.round(5.2 * TILE), h: Math.round(3.6 * TILE),
        gravity: 0.48, when: r('done'),
      });
      // Underground Dog Den floor, 1.0t corner spikes (40px clear of Hatch!), need: 2 pad, and Evil Levi!
      b.block(0, -denDepth / TILE, denW, 10);
      b.add(Spikes, { x: denLeft, y: floor + denDepth - 22, w: TILE });
      b.add(Spikes, { x: denLeft + (denW - 1.0) * TILE, y: floor + denDepth - 22, w: TILE });
      const leviPadW = 104;
      const leviPadX = hatchX + Math.round((hatchW * TILE - leviPadW) / 2);
      b.add(Button, { x: leviPadX, y: floor + denDepth, w: leviPadW, emits: r('levi'), need: 2, linger: k === 1 ? 5.0 : 5.5, until: r('done') });
      b.marks[r('leviPad')] = leviPadX + leviPadW / 2;
      b.add(EvilLevi, {
        x: denLeft + 1.1 * TILE, to: denLeft + (denW - 1.1) * TILE, y: floor + denDepth,
        speed: k === 1 ? 70 : 112, rc: k === 2, lunge: false,
      });
      b.gap(denW).mark(r('denRight')).flat(1.6);
      gate(b, `${r('levi')} | ${r('done')}`, r('gate'), { stay: false, returnSpeed: 340 });
      b.flat(1.2);
      button(b, r('done'), 1, { latch: true }).sign('Good catch!', 0.4, 2.8);
      b.flatPx(crowd(b.n, 0.5) + 180);
    },
    *solve(bot, r) {
      const k = chain(bot.n), anchors = bot.n - k;
      const denDepth = k === 1 ? 156 : 304;
      const btnLeft = bot.at(r('btnLeft')), hatchX = bot.at(r('hatch')), leviPadCx = bot.at(r('leviPad'));
      const doneX = bot.at(r('done')), floor = bot.floorAt(r('hatch'));
      const farX = hatchX + hatchW * TILE;
      const denFloor = floor + denDepth;
      const padW = Math.max(52, anchors * 34 + 12);
      const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - denFloor) < 4)!;
      const leviOn = () => bot.on(r('levi')) || bot.on(r('done'));
      const danglerUp = (role: number) => {
        const p = byRole(bot, role);
        return p.grounded && p.body.bottom <= floor + 2 && p.body.cx >= farX - 6;
      };
      const allDanglersUp = () => Array.from({ length: k }, (_, i) => i).every(danglerUp);

      yield* bot.lineUp(btnLeft - 24);

      if (bot.role < k) {
        // Danglers step onto the left-center of the Hatch (gentle swing, 40px+ clear of corner spikes!) and boop Evil Levi!
        while (!leviOn()) {
          if (bot.b.bottom <= floor + 16) {
            const aim = hatchX + (bot.role === 0 ? 34 : 22);
            if (Math.abs(aim - bot.b.cx) > 5) bot.steer(Math.sign(aim - bot.b.cx));
          } else if (bot.role === 0) {
            // Booper: bounce safely above Evil Levi's head until he enters the pad, then drop squarely onto his head!
            const leviOnPad = Math.abs(levi.x - leviPadCx) < 44;
            const aim = Math.max(hatchX + 18, leviOnPad ? levi.x : leviPadCx);
            if (Math.abs(aim - bot.b.cx) > 4) bot.steer(Math.sign(aim - bot.b.cx));
            const overHead = leviOnPad && Math.abs(levi.x - bot.b.cx) < (k === 1 ? 30 : 24) && bot.b.vy > 80;
            const needLift = bot.b.cx < hatchX + 8 || (bot.b.bottom > denFloor - (k === 1 ? 44 : 54) && !overHead);
            if (needLift) bot.jump = bot.w.ticks % 28 < 18;
          } else {
            // Upper dangler (4–7p): stay centered in the Hatch shaft so booper reaches cleanly!
            const aim = hatchX + 46;
            if (Math.abs(aim - bot.b.cx) > 6) bot.steer(Math.sign(aim - bot.b.cx));
          }
          yield;
        }
        // Evil Levi is booped! Synchronized rope climb (`bot.w.ticks % 36 < 20`): stay centered under the Hatch (90px+ clear of corner spikes!) until within 80px of y = 0, then pop up through the 2.0t one-way exit grate!
        while (!danglerUp(bot.role)) {
          if (bot.b.bottom > floor + 80) {
            const aim = hatchX + 56;
            if (Math.abs(aim - bot.b.cx) > 6) bot.steer(Math.sign(aim - bot.b.cx));
          } else if (bot.b.cx < farX + 42) {
            bot.right = true;
          }
          bot.jump = bot.w.ticks % 36 < 20;
          yield;
        }
        yield* bot.go(doneX + 60, { through: true, max: 6 });
        return;
      }

      // Anchors: wait until danglers walk ahead of HatchBtn, then hold HatchBtn until Evil Levi is booped!
      const aIdx = bot.role - k; // 0 = rightmost anchor (nearest to Hatch)
      const spot = anchors === 1
        ? btnLeft + padW - 18
        : btnLeft + padW - 16 - (aIdx / (anchors - 1)) * (padW - 34);
      yield* bot.until(() => byRole(bot, k - 1).body.cx >= btnLeft + padW - 20 || leviOn());
      yield* bot.hold(spot, leviOn);
      // Leap RIGHT across the 2.6t open Hatch with full runway (`hatchX - 42`) right as the top dangler climbs upward (`vy < -120` or `< floor + 75`) so there is ZERO rope tug mid-jump!
      const leadAnchor = byRole(bot, k);
      while (bot.b.cx < farX + 12 || !bot.p.grounded || bot.b.bottom > floor + 2) {
        const topDangler = byRole(bot, k - 1);
        const waitSlack = aIdx === 0 && bot.b.cx < hatchX - 6 && topDangler.body.bottom > floor + 75 && (topDangler.body.bottom > floor + 110 || topDangler.body.vy > -120);
        const waitLead = aIdx > 0 && bot.b.cx < hatchX - 6 && leadAnchor.body.cx < hatchX;
        if (waitSlack || waitLead) {
          const holdX = aIdx === 0 ? hatchX - 42 : Math.min(hatchX - 42 - aIdx * 30, leadAnchor.body.cx - 30 * aIdx);
          if (bot.b.cx < holdX - 4) bot.right = true;
          else if (bot.b.cx > holdX + 4) bot.left = true;
          yield;
          continue;
        }
        if (bot.b.cx < farX + 14) bot.right = true;
        const needJumpHatch = bot.b.right >= hatchX + 10 && bot.b.x < hatchX + 18 && bot.b.bottom <= floor + 4;
        if (bot.p.grounded && needJumpHatch) {
          bot.jump = true;
        } else if (!bot.p.grounded && bot.b.vy < 0) {
          bot.jump = true;
        } else if (!bot.p.grounded && bot.b.bottom > floor + 16) {
          bot.jump = bot.w.ticks % 36 < 20;
        }
        yield;
      }
      const haulGoal = Math.max(doneX + 120, farX + 140 + k * HAUL) + aIdx * 36;
      const bottomDangler = byRole(bot, 0);
      while (!bot.on(r('done')) || !allDanglersUp()) {
        const waitClearSpikes = aIdx === 0 && bottomDangler.body.bottom > denFloor - 55;
        const targetX = waitClearSpikes ? farX + 18 : haulGoal;
        if (bot.b.cx < targetX - 8) bot.right = true;
        else if (waitClearSpikes && bot.b.cx > farX + 26) bot.left = true;
        // If a dangler is caught in the 0..45px lip dead-zone below y = 0, hop on the bank to yank them cleanly over the lip!
        const lipSnag = Array.from({ length: k }, (_, i) => byRole(bot, i)).some((p) => !p.grounded && p.body.bottom > floor && p.body.bottom < floor + 45);
        if (aIdx === 0 && lipSnag && bot.b.cx >= farX + 30) {
          bot.jump = bot.p.grounded ? bot.w.ticks % 2 === 0 : bot.b.vy < 0;
        }
        yield;
      }
      yield* bot.go(doneX + 64, { through: true, max: 4 });
    },
  };
};

/**
 * Pit Shot: anchors hold LidBtn (linger 0.12s) while danglers drop into a 2.6t haul-up shaft beside an 8.2t canyon.
 * The bottom dangler kicks a beach ball from mid-air off a 1.0t pedestal into the canyon Hoop (at 4–7p, the middle
 * dangler also rings a mid-shaft bell so `lid & bell` lifts the Hoop Lid!), extending the 5.6t bridge from the far bank!
 */
export const pitShot = (): Room => {
  const shaftW = 2.6, bridgeW = 5.6, canyonW = shaftW + bridgeW;
  return {
    lay(b, r) {
      const k = chain(b.n), anchors = b.n - k, deep = k === 1 ? 128 : 272;
      const padW = Math.max(52, anchors * 34 + 12);
      b.flatPx(crowd(b.n) + k * HAUL - 20);
      button(b, r('lid'), anchors, { w: padW, linger: 0.12, until: r('in') }).sign('Hold the lid!', -0.8, 3.0).flat(0.35).mark(r('edge'));
      const edge = b.x, floor = b.y;
      b.sign('Dangle & kick!', 1.3, 3.0);
      // 8.2t canyon spikes + floor at y + deep + 64.
      b.add(Spikes, { x: edge, y: floor + deep + 64, w: canyonW * TILE });
      b.block(0, -(deep + 86) / TILE, canyonW, 8);
      // 1.0t (40px) ball pedestal at y + deep holding Ball(size: 44).
      const ballX = edge + 62;
      b.block(42 / TILE, -deep / TILE, 1.0, 4.0);
      b.add(Ball, { x: ballX, y: floor + deep, size: 44 }).mark(r('ball'), 62);
      // 4–7p: mid-shaft Cord bell required alongside LidBtn to lift the Hoop Lid.
      if (k === 2) {
        b.add(Cord, { x: edge + 24, y: floor + 132, top: floor - 120, emits: r('bell'), linger: 5.5 }).mark(r('bell'), 24);
      }
      // Hoop positioned at exact standstill kick arc + Mover Lid.
      const hoopCx = ballX + SHOT.dx, hoopY = floor + deep - HIGH;
      b.add(Hoop, { x: hoopCx - RING / 2, y: hoopY, w: RING, board: 48, emits: r('in'), floor: floor + deep + 86 });
      b.add(Mover, {
        x: hoopCx - RING / 2 - 8, y: hoopY - 26, w: RING + 10, h: 14,
        dy: k === 1 ? -150 : -260,
        when: k === 1 ? `${r('lid')} | ${r('in')}` : `${r('lid')} & ${r('bell')} | ${r('in')}`,
        look: 'gate', speed: 560, returnSpeed: 420,
      });
      // 5.6t bridge retracted inside far bank (dx: -224), extending permanently once Hoop scores.
      b.add(Mover, {
        x: edge + canyonW * TILE, y: floor, w: bridgeW * TILE, h: 22,
        dx: -Math.round(bridgeW * TILE), when: r('in'), stay: true, look: 'platform', speed: 480,
      });
      b.sign('Canyon swish!', (hoopCx - edge) / TILE, 3.2);
      // Swish Crossing: once the ball scores, low-G stardust lights up the shaft & canyon bridge for a floaty roped leap!
      b.add(MoonZone, {
        x: edge, y: floor - Math.round(3.2 * TILE), w: Math.round(canyonW * TILE), h: deep + Math.round(3.2 * TILE),
        gravity: 0.48, when: r('in'),
      });
      b.gap(canyonW).mark(r('far')).flat(3.0);
    },
    *solve(bot, r) {
      const k = chain(bot.n), anchors = bot.n - k;
      const edge = bot.at(r('edge')), ballX = bot.at(r('ball')), farX = bot.at(r('far')), floor = bot.floorAt(r('edge'));
      const lidBtn = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('lid'))!;
      const ball = bot.w.entities.find((e): e is Ball => e instanceof Ball && Math.abs(e.props.x - ballX) < 2)!;
      const bridge = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.dx === -Math.round(bridgeW * TILE))!.slab;
      const scored = () => bot.on(r('in'));
      const up = (role: number) => {
        const p = byRole(bot, role);
        return p.grounded && p.body.bottom <= floor + 2 && p.body.cx < edge + 4;
      };
      const allUp = () => Array.from({ length: k }, (_, i) => i).every(up);

      yield* bot.lineUp(lidBtn.props.x - 20);

      if (bot.role < k) {
        // Danglers walk straight into the open 2.6t shaft left of the ball pedestal!
        while (!scored()) {
          if (bot.b.bottom <= floor + 14) {
            if (bot.b.cx < edge + 18) bot.right = true;
            else if (bot.b.cx > edge + 26) bot.left = true;
          } else if (bot.role === 0) {
            // Kicker: hang right beside the ball (cx ≈ edge + 19), face right, and kick cleanly from mid-air!
            const targetCx = ballX - R - PLAYER.w / 2 - 7;
            const d = targetCx - bot.b.cx;
            if (Math.abs(d) > 4) bot.steer(Math.sign(d));
            else if (bot.p.facing < 0) { bot.right = true; yield; continue; }
            const lidOpen = bot.on(r('lid')) && (k === 1 || bot.on(r('bell')));
            const inReach = bot.b.right + 24 > ball.skin.x && bot.b.bottom > ball.skin.y + 4 && bot.b.y < ball.skin.bottom - 4;
            const steady = Math.abs(bot.b.vx) < 18 && Math.abs(bot.b.vy) < 35;
            if (ball.resting && lidOpen && inReach && steady && bot.p.facing > 0) {
              yield* bot.press();
              yield* bot.idle(1.2);
            }
          } else {
            // Middle dangler (4–7p): hang on the mid-shaft Cord bell so `bell` stays freshly rung!
            const aimX = edge + 24, aimY = floor + 132;
            if (Math.abs(aimX - bot.b.cx) > 5) bot.steer(Math.sign(aimX - bot.b.cx));
            if (!bot.on(r('bell')) && bot.b.cy > aimY + 12) bot.jump = bot.w.ticks % 28 < 14;
          }
          yield;
        }
        // Climb back up out of the shaft while anchors haul left!
        while (!up(bot.role)) {
          bot.left = true;
          bot.jump = bot.w.ticks % 32 < 16;
          yield;
        }
        yield* bot.go(edge - 34 - bot.role * HAUL, { tol: 20, max: 1.8 });
      } else {
        // Anchors: wait until danglers walk past LidBtn, then hold LidBtn steadily until Hoop scores!
        const aIdx = bot.role - k;
        const spot = anchors === 1
          ? lidBtn.props.x + lidBtn.width - 20
          : lidBtn.props.x + lidBtn.width - 18 - (aIdx / (anchors - 1)) * (lidBtn.width - 36);
        yield* bot.until(() => byRole(bot, k - 1).body.cx >= lidBtn.props.x + lidBtn.width - 16 || scored());
        yield* bot.hold(spot, scored);
        while (!allUp()) {
          yield* bot.go(edge - 34 - k * HAUL - aIdx * 34, { tol: 20, max: 0.8 });
          yield;
        }
      }

      yield* bot.until(() => allUp() && bridge.x <= edge + shaftW * TILE + 8);
      yield* bot.lineUp(edge - 24);
      // Explicitly jump the 2.6t open shaft onto the 5.6t bridge (don't let Bot.drop mistake the ball pedestal below for a safe drop!).
      const bridgeStart = edge + shaftW * TILE;
      while (bot.b.cx < bridgeStart + 24 || !bot.p.grounded) {
        const behind = bot.slot > 0 ? bot.w.players[bot.slot - 1] : null;
        if (behind && bot.b.cx < edge && bot.b.right >= edge - 24 && behind.body.cx < edge - 46) {
          if (bot.b.cx < edge - 30) bot.right = true;
          yield;
          continue;
        }
        bot.right = true;
        if (bot.p.grounded && bot.b.right > edge - 16 && bot.b.x < edge + 8) bot.jump = true;
        else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        yield;
      }
      yield* bot.go(farX + 60, { through: true, max: 6 });
    },
  };
};

/**
 * Hydraulic Heist (Chain Gang Finale): anchors ride a sinking hydraulic SinkPad down over spikes to open a 2.6t Hatch
 * AND lower the danglers an extra 26px+ past surface rope reach to ring the deep shaft Cord (linger 9.0 / 10.5s)!
 * The moment the bell rings, anchors leap off the SinkPad, haul the danglers out, and everyone races under the
 * Toothed Crusher Gate to hit the latched `done` button (locking both gate and SinkPad safe!).
 */
export const winchVault = (): Room => {
  const hatchW = 2.6, sinkDepth = 104;
  return {
    lay(b, r) {
      const k = chain(b.n), anchors = b.n - k;
      const bellDepth = k === 1 ? 196 : 346;
      const padW = Math.max(56, anchors * 34 + 12);
      b.flatPx(crowd(b.n) + k * HAUL - 20);
      const padX = b.x, floor = b.y;
      // Hydraulic SinkPad over spikes (locks flush & safe once `done` latches).
      b.add(SinkPad, {
        x: padX, y: floor, w: padW, emits: r('winch'), need: anchors,
        depth: sinkDepth, sinkSpeed: 28, perRider: 2, riseSpeed: 120, linger: 0.5, until: r('done'),
      });
      b.add(Spikes, { x: padX + 2, y: floor + sinkDepth, w: padW - 4, off: r('done') });
      b.block(0, -(sinkDepth + 22) / TILE, padW / TILE, 14);
      b.mark(r('pad'), padW / 2);
      b.sign('Lower the winch!', padW / (2 * TILE), 3.0);
      b.x += Math.round(padW);
      b.flat(1.0).mark(r('edge'));
      // 2.6t flush Mover Hatch slides past the 1.0t one-way exit grate into the solid far bank when open!
      const hatchX = b.x;
      b.sign('Ring the deep bell!', 1.4, 3.0);
      b.add(Mover, {
        x: hatchX, y: floor, w: hatchW * TILE, h: 26, dx: (hatchW + 1.0) * TILE,
        when: `${r('winch')} | ${r('bell')} | ${r('done')}`, speed: 780, returnSpeed: 420, slick: true, look: 'floor',
      });
      // Deep shaft Cord bell (26px deeper than rope reach from y = 0!) + bottom spikes.
      // A 1.0t one-way exit grate right beside the Hatch ensures hauled danglers pop cleanly up onto the far bank without snagging on the vertical lip!
      b.add(Cord, { x: hatchX + 0.85 * TILE, y: floor + bellDepth, top: floor - 140, emits: r('bell'), linger: k === 1 ? 9.0 : 10.5 });
      b.mark(r('bell'), 0.85 * TILE);
      b.add(Spikes, { x: hatchX, y: floor + bellDepth + 52, w: (hatchW + 1.0) * TILE });
      b.block(0, -(bellDepth + 74) / TILE, hatchW + 1.0, 6);
      // Victory Low-G Heist Celebration above the shaft & gate once `done` latches!
      b.add(MoonZone, {
        x: hatchX, y: floor - Math.round(3.4 * TILE), w: Math.round((hatchW + 4.4) * TILE), h: Math.round(3.4 * TILE),
        gravity: 0.48, when: r('done'),
      });
      b.gap(hatchW).mark(r('far'));
      b.block(0, 0, 1.0, 0.45, true).gap(1.0).flat(1.6);
      // Toothed Crusher Gate -> latched `done` button!
      gate(b, `${r('bell')} | ${r('done')}`, r('gate'), { crush: true, stay: false, returnSpeed: 340 });
      b.flat(1.2);
      button(b, r('done'), 1, { latch: true }).sign('Heist complete!', 0.4, 2.8);
      b.flatPx(crowd(b.n, 0.5) + 180);
    },
    *solve(bot, r) {
      const k = chain(bot.n), anchors = bot.n - k;
      const edge = bot.at(r('edge')), farX = bot.at(r('far')), doneX = bot.at(r('done')), floor = bot.floorAt(r('edge'));
      const sinkPad = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('winch'))!;
      const padX = sinkPad.props.x, padW = sinkPad.width;
      const rung = () => bot.on(r('bell')) || bot.on(r('done'));
      const allDanglersUp = () => Array.from({ length: k }, (_, i) => byRole(bot, i)).every((p) => p.grounded && p.body.bottom <= floor + 2 && p.body.cx >= farX - 6);

      yield* bot.lineUp(padX - 24);

      if (bot.role < k) {
        // Danglers hop cleanly across the SinkPad onto the 2.6t Hatch and ride down to ring the deep Cord!
        while (!rung()) {
          const aim = edge + 0.85 * TILE;
          if (Math.abs(aim - bot.b.cx) > 6) bot.steer(Math.sign(aim - bot.b.cx));
          if (bot.b.cx < edge + 6 && bot.b.bottom > floor + 1) {
            bot.jump = bot.p.grounded ? bot.w.ticks % 2 === 0 : bot.b.vy < 0;
          }
          yield;
        }
        // Bell rung! Synchronized rope climb (`bot.w.ticks % 36 < 20` so both danglers jump on the exact same tick!) straight UP & RIGHT through the 1.0t one-way exit grate!
        while (!bot.p.grounded || bot.b.bottom > floor + 2 || bot.b.cx < farX - 4) {
          if (bot.b.cx < farX + 44) bot.right = true;
          bot.jump = bot.w.ticks % 36 < 20;
          yield;
        }
        yield* bot.go(doneX + 60, { through: true, max: 6 });
        return;
      }

      // Anchors step onto the SinkPad in tight formation and ride it down until the deep bell rings!
      const aIdx = bot.role - k; // 0 = rightmost anchor (nearest to shaft!)
      const spot = anchors === 1
        ? padX + padW - 18
        : padX + padW - 16 - (aIdx / (anchors - 1)) * (padW - 32);
      let bailing = false;
      while (!rung()) {
        if (sinkPad.sunk > 0.78) bailing = true;
        if (bailing && sinkPad.sunk < 0.14) bailing = false;
        const dest = bailing ? padX - 28 - aIdx * 30 : spot;
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (bailing && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded ? bot.w.ticks % 2 === 0 : bot.b.vy < 0;
        yield;
      }
      // Phase 1 after bell: `aIdx === 0` hops cleanly onto the 1.0t lip (`edge - 26`), while rear anchors stay neatly behind `leadAnchor` (never cutting in front to block it!).
      const leadAnchor = byRole(bot, k);
      if (aIdx === 0) {
        while (!bot.p.grounded || bot.b.bottom > floor + 2 || bot.b.cx < edge - 38) {
          const lipX = edge - 26;
          if (bot.b.cx < lipX - 4) bot.right = true;
          else if (bot.b.cx > lipX + 6) bot.left = true;
          if (bot.b.bottom > floor + 1) {
            bot.jump = bot.p.grounded ? bot.w.ticks % 2 === 0 : bot.b.vy < 0;
          }
          yield;
        }
      } else {
        while (leadAnchor.body.cx < edge) {
          const holdX = Math.min(edge - 56, leadAnchor.body.cx - 32 * aIdx);
          if (bot.b.cx < holdX - 6) bot.right = true;
          else if (bot.b.cx > holdX + 6) bot.left = true;
          if (bot.b.bottom > floor + 1) {
            bot.jump = bot.p.grounded ? bot.w.ticks % 2 === 0 : bot.b.vy < 0;
          }
          yield;
        }
      }
      // Phase 2: `aIdx === 0` leaps first right as the top dangler rockets upward (`vy <= -180`), and rear anchors sprint right behind across the 2.6t shaft onto `far`!
      while (bot.b.cx < farX + 14 || !bot.p.grounded || bot.b.bottom > floor + 2) {
        const topDangler = byRole(bot, k - 1);
        const waitSlack = aIdx === 0 && bot.b.cx < edge - 6 && topDangler.body.bottom > floor + 100 && topDangler.body.vy >= 0;
        if (waitSlack) {
          if (bot.b.cx < edge - 30) bot.right = true;
          else if (bot.b.cx > edge - 24) bot.left = true;
          yield;
          continue;
        }
        bot.right = true;
        const needHopPad = bot.b.cx < edge - 2 && bot.b.bottom > floor + 1;
        const needJumpShaft = bot.b.right >= edge + 10 && bot.b.x < edge + 18 && bot.b.bottom <= floor + 4;
        if (bot.p.grounded && needJumpShaft) {
          bot.jump = true;
        } else if (bot.p.grounded && needHopPad) {
          bot.jump = bot.w.ticks % 2 === 0;
        } else if (!bot.p.grounded && bot.b.vy < 0) {
          bot.jump = true;
        } else if (!bot.p.grounded && bot.b.bottom > floor + 18) {
          bot.jump = bot.w.ticks % 36 < 20;
        }
        yield;
      }
      // Phase 3: Immediately sprint through the open Toothed Crusher Gate past `done` and keep hauling right until all danglers pop up through the one-way grate!
      const haulGoal = Math.max(doneX + 120, farX + 140 + k * HAUL) + aIdx * 36;
      while (!bot.on(r('done')) || !allDanglersUp()) {
        if (bot.b.cx < haulGoal - 8) bot.right = true;
        // If a dangler is caught in the 0..45px lip dead-zone below y = 0, hop on the bank to yank them cleanly over the lip!
        const lipSnag = Array.from({ length: k }, (_, i) => byRole(bot, i)).some((p) => !p.grounded && p.body.bottom > floor && p.body.bottom < floor + 45);
        if (aIdx === 0 && lipSnag && bot.b.cx >= farX + 30) {
          bot.jump = bot.p.grounded ? bot.w.ticks % 2 === 0 : bot.b.vy < 0;
        }
        yield;
      }
      yield* bot.go(doneX + 64, { through: true, max: 4 });
    },
  };
};
