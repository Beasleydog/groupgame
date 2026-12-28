// Act 3 Finale snack puzzles: Big Bun, Pea, Upside-Down Cake, Hot Chili, and all four together.
import { PLAYER, TILE } from '../core/constants.ts';
import type { Snack } from '../core/snacks.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Balance } from '../entities/balance.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { Cracked } from '../entities/cracked.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Plate } from '../entities/snack.ts';
import { Spikes } from '../entities/spikes.ts';
import { Spring } from '../entities/spring.ts';
import type { LevelBuilder } from '../level/builder.ts';
import { crowd } from '../level/scale.ts';
import type { Room } from './room.ts';

const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/** Place one SinkPad mounted over a spike pit of width `wPx`. Advances `b.x` by `wPx` (caller handles sub-floor if needed). */
function placeSinkPad(
  b: LevelBuilder,
  wPx: number,
  emits: string,
  o: { need?: number; depth?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string; subFloor?: boolean } = {},
) {
  const x = b.x, y = b.y, depth = o.depth ?? 76;
  b.add(SinkPad, { x, y, w: wPx, emits, depth, need: o.need, linger: o.linger, sinkSpeed: o.sinkSpeed, perRider: o.perRider, riseSpeed: o.riseSpeed, until: o.until });
  b.add(Spikes, { x: x + 2, y: y + depth, w: wPx - 4, off: o.until });
  if (o.subFloor !== false) b.block(0, -(depth + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/** Bot helper: walk to a plate at `x` (floor or ceiling) and eat `kind`. */
function* eatKind(bot: Bot, x: number, kind: Snack): Script {
  while (bot.p.snack?.kind !== kind) {
    if (bot.p.upside) {
      const d = x - 14 - bot.b.cx;
      if (Math.abs(d) > 8) bot.steer(Math.sign(d));
      else {
        if (bot.p.facing < 0) { bot.right = true; yield; continue; }
        yield* bot.press();
      }
      yield;
    } else {
      yield* bot.go(x - 16, { tol: 6, max: 3 });
      while (bot.p.facing < 0) { bot.right = true; yield; }
      yield* bot.press();
      yield;
    }
  }
}

/** Bot helper: bounce on a single SinkPad (jumping off to `offX` briefly whenever it sinks past 50%) until `done()`. */
function* bouncePad(bot: Bot, pad: SinkPad, onX: number, offX: number, floor: number, done: () => boolean, levis: EvilLevi[] = []): Script {
  let resting = false;
  while (!done()) {
    const threat = levis.some((l) => l.awake && Math.abs(l.x - bot.b.cx) < 72 && Math.abs(l.props.y - floor) < 4);
    if (pad.sunk > 0.5) resting = true;
    else if (pad.sunk < 0.14) resting = false;
    const target = resting ? offX : onX;
    const d = target - bot.b.cx;
    if (Math.abs(d) > 5) bot.steer(Math.sign(d));
    if (resting && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
    else if (threat && bot.p.grounded) bot.jump = true;
    else if (!bot.p.grounded && bot.b.vy < 0 && (threat || resting)) bot.jump = true;
    yield;
  }
  while (bot.b.bottom > floor + 2) {
    const d = offX - bot.b.cx;
    if (Math.abs(d) > 4) bot.steer(Math.sign(d));
    bot.jump = bot.p.grounded || bot.b.vy < 0;
    yield;
  }
}

/** Bot helper: while shrunk as a Pea, slide cleanly down a narrow floor crack centered at `crackCx` to `ductFloor`. */
function* dropCrack(bot: Bot, crackCx: number, ductFloor: number): Script {
  while (bot.b.bottom < ductFloor - 4) {
    const d = crackCx - bot.b.cx;
    if (Math.abs(d) > 2 && !(Math.abs(d) < 12 && Math.abs(bot.b.vx) > 55 && Math.sign(bot.b.vx) === Math.sign(d))) {
      bot.steer(Math.sign(d));
    }
    yield;
  }
}

/** Bot helper: while upside-down on Cake, float cleanly up a 40px chimney centered at `chimCx` to `ceilY`. */
function* climbChimney(bot: Bot, chimCx: number, ceilY: number): Script {
  while (bot.b.y > ceilY + 4 && bot.p.upside) {
    const d = chimCx - bot.b.cx;
    if (Math.abs(d) > 3 && !(Math.abs(d) < 14 && Math.abs(bot.b.vx) > 65 && Math.sign(bot.b.vx) === Math.sign(d))) {
      bot.steer(Math.sign(d));
    }
    yield;
  }
}

/** Bot helper: walk onto a basement Spring at `springCx` and ride straight up through a one-way grate to `upperFloor`. */
function* rideSpring(bot: Bot, springCx: number, upperFloor: number): Script {
  while (bot.b.bottom > upperFloor + 2 || !bot.p.grounded) {
    const d = springCx - bot.b.cx;
    if (Math.abs(d) > 4 && !(Math.abs(d) < 14 && Math.abs(bot.b.vx) > 70 && Math.sign(bot.b.vx) === Math.sign(d))) {
      bot.steer(Math.sign(d));
    }
    yield;
  }
}

/**
 * 1. Heavyweight: a sky-high Balance (`8.2t` = 328px, tower-proof!) whose wake threshold is `n + 2`.
 * Normal players alone can neither wake it nor outweigh the larger rider group. One heavy eats the single
 * Big Bun (`weight = 3`, `every: 13, seconds: 12`) so the heavies tip the scales and launch all `riders`
 * up to the 8.2t balcony button, unlocking the lower exit gate and levelling the pans back to ground.
 */
export const heavyBalance = (): Room => {
  const ridersOf = (n: number) => Math.floor((n + 1) / 2);
  const UP = 8.2 * TILE;
  return {
    lay(b, r) {
      const riders = ridersOf(b.n);
      const panW = b.n >= 6 ? 176 : 144;
      const panGap = 20;
      const exitGap = 14;
      b.flatPx(crowd(b.n, 0)).flat(0.8);
      b.sign('Extra Large Bun!', -0.4, 3.8);
      b.mark(r('bun')).add(Plate, { x: b.x, y: b.y, kind: 'bun', every: 13, seconds: 12 }).flat(2.0);
      const x1 = b.x + 8;
      const x2 = x1 + panW + panGap;
      b.add(Balance, { x1, x2, y: b.y, w: panW, range: UP, pulley: b.y - 9.4 * TILE, speed: 110, wake: b.n + 2, lock: r('open') });
      b.mark(r('heavy'), 8 + panW / 2).mark(r('light'), 8 + panW + panGap + panW / 2);
      b.x = x2 + panW + exitGap;

      // Right Balcony (`up = 8.2t`) over the lower exit corridor (`h = 120px`), sealed by `gate(open, stay: true)`.
      const btnW = Math.max(52, riders * (PLAYER.w + 6) + 10);
      const balcW = Math.max(3.6, (btnW + 44) / TILE);
      b.mark(r('gate'));
      b.add(Mover, { x: b.x, y: b.y - 120, w: 32, h: 120, dy: -114, when: r('open'), stay: true, look: 'gate', speed: 360 });
      // Solid slab forming the Balcony floor (from up = 8.2t down to up = 3.0t = 120px)
      b.block(0, 8.2, balcW, 8.2 - 3.0);
      const btnX = b.x + Math.round((balcW * TILE - btnW) / 2);
      b.add(Button, { x: btnX, y: b.y - UP, w: btnW, emits: r('open'), need: riders, latch: true });
      b.mark(r('open'), btnX - b.x + btnW / 2);
      b.sign('VIP Booth!', 0.4, 8.2 + 3.0);
      b.flat(balcW).mark(r('drop'), 40);
      // Soufflé Drop: once VIP Booth latches, a shimmering low-G bubble floats riders down beside a celebratory Dinner Bell!
      b.add(MoonZone, { x: b.x - 16, y: b.y - UP - 80, w: 3.4 * TILE, h: UP + 80, gravity: 0.42, when: r('open') });
      b.add(Bumper, { x: b.x + 2.5 * TILE, y: b.y - 2.8 * TILE, r: 20, power: 680, color: '#ff9f1c', when: r('open') });
      b.flat(3.2);
    },
    *solve(bot, r) {
      const { n, w } = bot, riders = ridersOf(n), heavies = n - riders;
      const bunX = bot.at(r('bun')), floor = bot.floorAt(r('bun'));
      const open = () => bot.on(r('open'));
      const bal = w.entities.find((e): e is Balance => e instanceof Balance && Math.abs(e.props.x1 + e.props.w / 2 - bot.at(r('heavy'))) < 4)!;
      const riderList = Array.from({ length: riders }, (_, i) => who(bot, i));
      const helperHeavies = Array.from({ length: heavies - 1 }, (_, i) => who(bot, riders + i));
      const onPanB = (p: typeof bot.p) => p.grounded && p.body.cx >= bal.b.x + 12 && p.body.cx <= bal.b.right - 12;
      const onPanA = (p: typeof bot.p) => p.grounded && p.body.cx >= bal.a.x + 12 && p.body.cx <= bal.a.right - 12;

      yield* bot.lineUp(bunX - 24);
      if (bot.role < riders) {
        // Riders walk across level Pan A onto Pan B (rightmost slots for frontmost roles so nobody crosses)
        const seat = bal.b.cx + ((riders - 1) / 2 - bot.role) * 32;
        yield* bot.go(seat, { tol: 8, max: 5 });
        while (!open() && bal.b.y > floor - UP + 10) {
          const d = seat - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        // Step onto the 8.2t balcony button and latch `open`!
        const btnSeat = bot.spread(r('open'), riders - 1 - bot.role, riders);
        while (!open()) {
          const d = btnSeat - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.idle(0.15 + bot.role * 0.1);
        const dropX = bot.at(r('drop')) + 30;
        while (bot.b.bottom < floor - 4 || bot.b.cx < dropX) {
          bot.right = true;
          yield;
        }
      } else if (bot.role < n - 1) {
        // Non-eater heavies wait for riders to clear Pan A, then board the right side of Pan A
        const hIdx = bot.role - riders;
        const seat = bal.a.right - 22 - hIdx * 32;
        yield* bot.until(() => riderList.every((p) => p.body.cx > bal.a.right) || open());
        yield* bot.go(seat, { tol: 8, max: 4 });
        while (!open() || bal.a.y > floor + 4) {
          const d = seat - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.idle(0.2 + hIdx * 0.1);
        yield* bot.go(bot.at(r('drop')) + 20, { through: true });
      } else {
        // Rearmost heavy eats the Big Bun once everyone else is aboard, then boards Pan A!
        const seat = bal.a.x + 42;
        yield* bot.until(() => (riderList.every(onPanB) && helperHeavies.every(onPanA)) || open());
        while (!open()) {
          if (bot.p.snack?.kind !== 'bun') {
            yield* eatKind(bot, bunX, 'bun');
          }
          // Walk cleanly onto Pan A while Bun is active
          while (!open() && bot.p.snack?.kind === 'bun') {
            const d = seat - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
          if (!open()) {
            while (bot.b.cx > bunX - 24 && bal.a.y <= floor + 6) { bot.left = true; yield; }
          }
          yield;
        }
        while (bal.a.y > floor + 4) {
          const d = seat - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.idle(0.35);
        yield* bot.go(bot.at(r('drop')) + 10, { through: true });
      }
    },
  };
};

/**
 * 2. Through the Cracks: Pea runners shrink and slip down a 25px (`< 28px` normal player!) floor crack into a
 * 26px-tall basement duct. Upper-deck teammates bounce on SinkPads while dodging Evil Levi(s) to open toothed
 * mini-crushers below, letting the Pea runner(s) latch `done` and bounce up a Spring(920) through a one-way grate
 * past the exit gate.
 */
export const floorCrack = (): Room => {
  const DUCT_FLOOR = 136;
  const DUCT_H = 26;
  const DUCT_CEIL = DUCT_FLOOR - DUCT_H; // 110px
  const PAD_DEPTH = 72; // Spikes at +72, bottom at +94, solid pit floor +94..+110 (16px above duct ceiling!)
  return {
    lay(b, r) {
      const wide = b.n >= 4;
      const crackW = 25; // 25px: Pea (14px) drops straight in; normal player (28px) can NEVER fall through!
      const ductTiles = wide ? 14.0 : 12.2;
      b.flatPx(crowd(b.n, 0)).flat(0.6);
      b.sign('Shrink to Fit!', -0.4, 3.8);
      b.mark(r('pea')).add(Plate, { x: b.x, y: b.y, kind: 'pea', every: 2.5, seconds: 12 }).flat(1.3);

      const x0 = b.x, floorY = b.y;
      b.mark(r('ductStart'));
      // Left wall of basement duct (solid from y=0 down to DEEP is already from previous flat; add explicit duct floor & right wall)
      // Basement duct floor: runs from x0 to x0 + ductTiles * TILE at y = floorY + DUCT_FLOOR
      b.block(0, -DUCT_FLOOR / TILE, ductTiles, 22);

      // Upper slab segments (y = floorY to y = floorY + DUCT_CEIL, i.e., height 110px = 2.75t), leaving cutouts for:
      // 1) 25px floor crack, 2) SinkPad pit(s), 3) 48px Spring exit chimney!
      const upperSolid = (startPx: number, endPx: number) => {
        if (endPx > startPx) b.block(startPx / TILE, 0, (endPx - startPx) / TILE, DUCT_CEIL / TILE);
      };
      const crackX = 20; // 0.5t in from x0
      b.mark(r('crack'), crackX + crackW / 2);
      upperSolid(0, crackX);

      if (!wide) {
        // 2-3p: 1 SinkPad (p0) + 1 Normal EvilLevi + 1 mini-crusher
        const pad0X = Math.round(3.0 * TILE), padW = 64;
        upperSolid(crackX + crackW, pad0X);
        b.x = x0 + pad0X;
        b.mark(r('pad0'), padW / 2);
        placeSinkPad(b, padW, r('p0'), { depth: PAD_DEPTH, linger: 0.68, sinkSpeed: 28, perRider: 4, riseSpeed: 135, until: r('done'), subFloor: false });
        // Solid pit floor beneath SinkPad 0 (from +94 to +110, cleanly separating pit from basement duct!)
        b.x = x0;
        b.block(pad0X / TILE, -(PAD_DEPTH + 22) / TILE, padW / TILE, (DUCT_CEIL - (PAD_DEPTH + 22)) / TILE);

        const gateX = Math.round(10.2 * TILE);
        const chimX = Math.round(11.0 * TILE);
        upperSolid(pad0X + padW, chimX);
        // Upper Exit Gate (`done`, `stay: true`) + tall upper wall sealing sky
        b.x = x0 + gateX;
        b.block(0, 30, 0.8, 30 - 3);
        b.add(Mover, { x: b.x, y: floorY - 120, w: 32, h: 120, dy: -114, when: r('done'), stay: true, look: 'gate', speed: 360 });
        b.mark(r('gate'), 16);
        b.x = x0;

        // Normal EvilLevi prowling right of SinkPad 0 toward the Exit Gate
        b.add(EvilLevi, { x: x0 + pad0X + padW + 10, to: x0 + gateX - 8, y: floorY, startX: x0 + Math.round(7.4 * TILE), speed: 68, lunge: true });

        // Basement Duct: mini-crusher 1 (p0 | done), Button(done, need: 1), Spring(920)
        const c1X = x0 + Math.round(5.4 * TILE);
        b.mark(r('c1'), c1X - x0);
        b.add(Mover, { x: c1X, y: floorY + DUCT_CEIL, w: 32, h: DUCT_H, dy: -DUCT_H, when: `${r('p0')} | ${r('done')}`, crush: true, speed: 240, returnSpeed: 340, look: 'gate' });
        const btnX = x0 + Math.round(8.4 * TILE);
        b.add(Button, { x: btnX, y: floorY + DUCT_FLOOR, w: 48, emits: r('done'), need: 1, latch: true });
        b.mark(r('done'), btnX - x0 + 24);

        // 48px Spring exit chimney capped at y = floorY by a one-way grate!
        b.block(chimX / TILE, 0, 1.2, 0.35, true);
        b.add(Spring, { x: x0 + chimX, y: floorY + DUCT_FLOOR, power: 920 });
        b.mark(r('spring'), chimX + 24);
      } else {
        // 4-7p: 2 SinkPads (p0, p1) + Normal EvilLevi + RC-Car EvilLevi + 2 mini-crushers + Button(need: 2)
        const pad0X = Math.round(2.4 * TILE), pad1X = Math.round(6.2 * TILE), padW = 60;
        upperSolid(crackX + crackW, pad0X);
        b.x = x0 + pad0X;
        b.mark(r('pad0'), padW / 2);
        placeSinkPad(b, padW, r('p0'), { depth: PAD_DEPTH, linger: 0.68, sinkSpeed: 28, perRider: 4, riseSpeed: 135, until: r('done'), subFloor: false });
        b.x = x0;
        b.block(pad0X / TILE, -(PAD_DEPTH + 22) / TILE, padW / TILE, (DUCT_CEIL - (PAD_DEPTH + 22)) / TILE);

        upperSolid(pad0X + padW, pad1X);
        b.x = x0 + pad1X;
        b.mark(r('pad1'), padW / 2);
        placeSinkPad(b, padW, r('p1'), { depth: PAD_DEPTH, linger: 0.68, sinkSpeed: 28, perRider: 4, riseSpeed: 135, until: r('done'), subFloor: false });
        b.x = x0;
        b.block(pad1X / TILE, -(PAD_DEPTH + 22) / TILE, padW / TILE, (DUCT_CEIL - (PAD_DEPTH + 22)) / TILE);

        const gateX = Math.round(12.0 * TILE);
        const chimX = Math.round(12.8 * TILE);
        upperSolid(pad1X + padW, chimX);
        b.x = x0 + gateX;
        b.block(0, 30, 0.8, 30 - 3);
        b.add(Mover, { x: b.x, y: floorY - 120, w: 32, h: 120, dy: -114, when: r('done'), stay: true, look: 'gate', speed: 360 });
        b.mark(r('gate'), 16);
        b.x = x0;

        // Upper deck Evil Levis: Normal between pads, RC-Car past pad 1!
        b.add(EvilLevi, { x: x0 + pad0X + padW + 8, to: x0 + pad1X - 8, y: floorY, startX: x0 + Math.round(5.0 * TILE), speed: 62, lunge: false });
        b.add(EvilLevi, { x: x0 + pad1X + padW + 8, to: x0 + gateX - 8, y: floorY, startX: x0 + Math.round(9.8 * TILE), speed: 108, rc: true, lunge: false });

        // Basement Duct: mini-crusher 1 (p0 | done), mini-crusher 2 (p1 | done), Button(done, need: 2), Spring(920)
        const c1X = x0 + Math.round(4.6 * TILE);
        const c2X = x0 + Math.round(8.4 * TILE);
        b.mark(r('c1'), c1X - x0).mark(r('c2'), c2X - x0);
        b.add(Mover, { x: c1X, y: floorY + DUCT_CEIL, w: 32, h: DUCT_H, dy: -DUCT_H, when: `${r('p0')} | ${r('done')}`, crush: true, speed: 240, returnSpeed: 340, look: 'gate' });
        b.add(Mover, { x: c2X, y: floorY + DUCT_CEIL, w: 32, h: DUCT_H, dy: -DUCT_H, when: `${r('p1')} | ${r('done')}`, crush: true, speed: 240, returnSpeed: 340, look: 'gate' });
        const btnX = x0 + Math.round(10.4 * TILE);
        b.add(Button, { x: btnX, y: floorY + DUCT_FLOOR, w: 64, emits: r('done'), need: 2, latch: true });
        b.mark(r('done'), btnX - x0 + 32);

        b.block(chimX / TILE, 0, 1.2, 0.35, true);
        b.add(Spring, { x: x0 + chimX, y: floorY + DUCT_FLOOR, power: 920 });
        b.mark(r('spring'), chimX + 24);
      }

      b.x = x0 + Math.round(ductTiles * TILE);
      b.sign('Pop-Up Toaster!', -1.2, 3.8);
      b.mark(r('out'), 60).flat(3.2);
    },
    *solve(bot, r) {
      const { n, w } = bot, wide = n >= 4;
      const runners = wide ? 2 : 1;
      const floor = bot.floorAt(r('pea')), ductFloor = floor + DUCT_FLOOR;
      const peaX = bot.at(r('pea')), crackCx = bot.at(r('crack')), springCx = bot.at(r('spring')), outX = bot.at(r('out'));
      const done = () => bot.on(r('done'));
      const pad0 = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p0'))!;
      const pad1 = wide ? w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))! : null;
      const c1 = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === bot.at(r('c1')))!.slab;
      const c2 = wide ? w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === bot.at(r('c2')))!.slab : null;
      const gateSlab = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - bot.at(r('gate'))) < 4)!.slab;
      const levis = w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && e.props.x > peaX && e.props.to < outX);

      yield* bot.lineUp(peaX - 24);
      if (bot.role < runners) {
        // Pea Runner(s): eat Pea one by one, slip down the 25px floor crack, weave past open mini-crusher(s), latch `done`, Spring up!
        if (bot.role === 1) {
          yield* bot.until(() => who(bot, 0).body.bottom > floor + 40 || done());
        }
        yield* eatKind(bot, peaX, 'pea');
        yield* dropCrack(bot, crackCx, ductFloor);

        // Wait before Mini-Crusher 1 until fully retracted flush with duct ceiling
        while (bot.b.cx < c1.x - 16) { bot.right = true; yield; }
        yield* bot.until(() => c1.bottom <= floor + DUCT_CEIL + 2 || done());
        while (bot.b.x < c1.right + 10) { bot.right = true; yield; }

        if (c2) {
          while (bot.b.cx < c2.x - 16) { bot.right = true; yield; }
          yield* bot.until(() => c2.bottom <= floor + DUCT_CEIL + 2 || done());
          while (bot.b.x < c2.right + 10) { bot.right = true; yield; }
        }

        // Stand on the basement latch button until `done` latches!
        const btnTarget = bot.at(r('done')) + (wide ? (bot.role === 0 ? 14 : -14) : 0);
        while (!done()) {
          const d = btnTarget - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          yield;
        }
        // Walk onto Spring(920) one at a time so both pop cleanly up through the one-way grate!
        if (bot.role === 1) yield* bot.until(() => who(bot, 0).body.bottom <= floor + 2 && who(bot, 0).body.cx > springCx + 24);
        yield* rideSpring(bot, springCx, floor);
        yield* bot.go(outX + (runners - bot.role) * 28, { through: true });
      } else if (bot.role === runners) {
        // Upper holder 0: wait for Pea runners to clear the crack, then bounce on SinkPad 0!
        yield* bot.until(() => Array.from({ length: runners }, (_, i) => who(bot, i)).every((p) => p.body.bottom > floor + 30) || done());
        yield* bot.go(pad0.pad.cx, { tol: 8, max: 4 });
        yield* bouncePad(bot, pad0, pad0.pad.cx, pad0.props.x - 24, floor, done, levis);
        yield* bot.until(() => gateSlab.bottom <= floor - 64);
        yield* bot.idle(0.15);
        yield* bot.go(outX, { through: true });
      } else if (wide && bot.role === runners + 1 && pad1) {
        // Upper holder 1 (4-7p): cross past pad 0 and Normal EvilLevi, then bounce on SinkPad 1!
        yield* bot.until(() => Array.from({ length: runners }, (_, i) => who(bot, i)).every((p) => p.body.bottom > floor + 30) || done());
        yield* bot.idle(0.25);
        yield* bot.go(pad1.pad.cx, { tol: 8, max: 6 });
        yield* bouncePad(bot, pad1, pad1.pad.cx, pad1.props.x - 24, floor, done, levis);
        yield* bot.until(() => gateSlab.bottom <= floor - 64);
        yield* bot.idle(0.1);
        yield* bot.go(outX + 12, { through: true });
      } else {
        // Extra teammates wait safely near the entry until `done` opens the gate, then cross!
        yield* bot.hold(peaX - 36 - (bot.role - runners) * 28, () => done() && gateSlab.bottom <= floor - 64);
        yield* bot.idle((bot.role - runners) * 0.14);
        yield* bot.go(outX - 10, { through: true });
      }
    },
  };
};

/**
 * 3. Upside-Down Kennel: Cake runners eat under a 2.4t roof and float up a 40px Cake Chimney onto a 6.4t
 * ceiling duct (`floor 4.9t`, 60px tall). Lower-floor teammates bounce on SinkPads while evading RC-Car &
 * Sleeping Evil Levis to retract toothed ceiling gates, letting Cake runners reach the Sky Penthouse (`floor 4.6t`),
 * eat a Pea to cancel Cake gravity instantly, latch `done`, and drop past the exit gate.
 */
export const roofRunners = (): Room => {
  const ROOF_UP = 2.4; // 96px
  const DUCT_FLOOR_UP = 4.9; // 196px
  const PENT_FLOOR_UP = 4.6; // 184px
  const CEIL_UP = 6.4; // 256px
  const DUCT_H = Math.round((CEIL_UP - DUCT_FLOOR_UP) * TILE); // 60px
  return {
    lay(b, r) {
      const wide = b.n >= 4;
      b.flatPx(crowd(b.n, 0)).flat(0.6);
      const x0 = b.x, floorY = b.y;
      b.sign('Upside-Down Cake!', -2.2, 3.8);
      // Left facade wall + Entry Lobby 2.4t roof (solid up to sky on left edge so nobody towers onto the roof!)
      const lobbyW = 2.2;
      b.block(0, 26, 0.7, 26 - ROOF_UP);
      b.block(0, CEIL_UP + 1.0, lobbyW, CEIL_UP + 1.0 - ROOF_UP);
      b.mark(r('cake'), 0.9 * TILE).add(Plate, { x: x0 + 0.9 * TILE, y: floorY, kind: 'cake', every: 2.5, seconds: 11 });
      b.flat(lobbyW);

      // 40px (1.0t) Cake Chimney straight up to the 6.4t ceiling!
      const chimX = b.x;
      b.mark(r('chim'), 0.5 * TILE);
      // Top cap over the chimney + entire ceiling duct + Sky Penthouse + drop shaft
      const ductW = wide ? 7.2 : 5.6;
      const pentW = 3.8;
      const dropW = 1.4;
      const totalUpperW = 1.0 + ductW + pentW + dropW;
      b.block(0, CEIL_UP + 1.2, totalUpperW + 0.6, 1.2); // solid roof above 6.4t ceiling!
      // Right stopper wall at the end of the drop shaft (from ceiling down to exit doorway top)
      b.block(totalUpperW, CEIL_UP + 1.2, 0.6, CEIL_UP + 1.2 - 3.0);

      // Ceiling Duct floor (`4.9t`) & solid cheek wall right of the 40px chimney (from `4.9t` down to `2.4t`)
      b.block(1.0, DUCT_FLOOR_UP, 0.6, DUCT_FLOOR_UP - ROOF_UP);
      b.block(1.0, DUCT_FLOOR_UP, ductW, 0.5);
      // Sky Penthouse floor (`4.6t`) — ends at drop shaft!
      b.block(1.0 + ductW, PENT_FLOOR_UP, pentW, 0.5);

      const ceilY = floorY - Math.round(CEIL_UP * TILE);
      const pentY = floorY - Math.round(PENT_FLOOR_UP * TILE);

      // Lower floor layout + Ceiling Gates
      b.flat(1.0); // under chimney
      if (!wide) {
        // 2-3p: 1 SinkPad (p0) + RC-Car EvilLevi + 1 ceiling gate (p0 | done)
        b.flat(1.2);
        b.mark(r('pad0'), 32);
        placeSinkPad(b, 64, r('p0'), { depth: 76, linger: 0.68, sinkSpeed: 28, perRider: 4, riseSpeed: 135, until: r('done') });
        const leviStart = b.x + 12;
        const gateOffset = Math.round((1.0 + ductW + pentW - 0.8) * TILE);
        const flatBeforeGate = Math.max(2.0, (chimX + gateOffset - b.x) / TILE);
        b.flat(flatBeforeGate);
        const gateX = b.x;
        b.add(EvilLevi, { x: leviStart, to: gateX - 8, y: floorY, startX: (leviStart + gateX) / 2, speed: 108, rc: true, lunge: false });
        // Lower Exit Gate (sealed up to the Sky Penthouse floor!)
        // Lower Exit Gate (retracted top = -172, safely beneath the -184 Sky Penthouse floor!)
        b.block(0, PENT_FLOOR_UP - 0.5, 0.8, PENT_FLOOR_UP - 0.5 - 2.2);
        b.add(Mover, { x: gateX, y: floorY - 88, w: 32, h: 88, dy: -84, when: r('done'), stay: true, look: 'gate', speed: 360 });
        b.mark(r('gate'), 16).flat(0.8);

        // Ceiling Gate 1 (`p0 | done`, `dy = -DUCT_H` so flush with ceiling!)
        const cg1X = chimX + Math.round(3.6 * TILE);
        b.add(Mover, { x: cg1X, y: ceilY, w: 32, h: DUCT_H, dy: -DUCT_H, when: `${r('p0')} | ${r('done')}`, crush: true, speed: 360, returnSpeed: 480, look: 'gate' });
        b.mark(r('cg1'), cg1X - b.x);
      } else {
        // 4-7p: 2 SinkPads (p0, p1) + Sleeping EvilLevi + RC-Car EvilLevi + 2 ceiling gates
        b.flat(1.0);
        b.mark(r('pad0'), 30);
        placeSinkPad(b, 60, r('p0'), { depth: 76, linger: 0.68, sinkSpeed: 28, perRider: 4, riseSpeed: 135, until: r('done') });
        const sleepStart = b.x + 10;
        b.flat(2.4);
        const sleepEnd = b.x - 10;
        b.sign('Shhh...', -2.0, 2.2);
        b.add(EvilLevi, { x: sleepStart, to: sleepEnd, y: floorY, startX: (sleepStart + sleepEnd) / 2, sleep: true, speed: 70 });
        b.mark(r('pad1'), 30);
        placeSinkPad(b, 60, r('p1'), { depth: 76, linger: 0.68, sinkSpeed: 28, perRider: 4, riseSpeed: 135, until: r('done') });
        const rcStart = b.x + 10;
        const gateOffset = Math.round((1.0 + ductW + pentW - 0.8) * TILE);
        const flatBeforeGate = Math.max(2.6, (chimX + gateOffset - b.x) / TILE);
        b.flat(flatBeforeGate);
        const gateX = b.x;
        b.add(EvilLevi, { x: rcStart, to: gateX - 8, y: floorY, startX: (rcStart + gateX) / 2, speed: 108, rc: true, lunge: false });
        // Lower Exit Gate (retracted top = -172, safely beneath the -184 Sky Penthouse floor!)
        b.block(0, PENT_FLOOR_UP - 0.5, 0.8, PENT_FLOOR_UP - 0.5 - 2.2);
        b.add(Mover, { x: gateX, y: floorY - 88, w: 32, h: 88, dy: -84, when: r('done'), stay: true, look: 'gate', speed: 360 });
        b.mark(r('gate'), 16).flat(0.8);

        // Ceiling Gates 1 & 2 (`p0 | done`, `p1 | done`)
        const cg1X = chimX + Math.round(3.1 * TILE);
        const cg2X = chimX + Math.round(5.8 * TILE);
        b.add(Mover, { x: cg1X, y: ceilY, w: 32, h: DUCT_H, dy: -DUCT_H, when: `${r('p0')} | ${r('done')}`, crush: true, speed: 360, returnSpeed: 480, look: 'gate' });
        b.add(Mover, { x: cg2X, y: ceilY, w: 32, h: DUCT_H, dy: -DUCT_H, when: `${r('p1')} | ${r('done')}`, crush: true, speed: 360, returnSpeed: 480, look: 'gate' });
        b.mark(r('cg1'), cg1X - b.x).mark(r('cg2'), cg2X - b.x);
      }

      // Sky Penthouse contents: Pea Plate (cancels Cake!) + latched Button(done)
      const pentLeft = chimX + Math.round((1.0 + ductW) * TILE);
      const peaX = pentLeft + Math.round(1.0 * TILE);
      const btnW = wide ? 64 : 48;
      const btnX = pentLeft + Math.round(2.1 * TILE);
      b.add(Plate, { x: peaX, y: pentY, kind: 'pea', every: 2, seconds: 2.2 });
      b.add(Button, { x: btnX, y: pentY, w: btnW, emits: r('done'), need: wide ? 2 : 1, latch: true });
      b.mark(r('skyPea'), peaX - b.x).mark(r('done'), btnX - b.x + btnW / 2);

      const dropX = chimX + Math.round((1.0 + ductW + pentW + 0.7) * TILE);
      b.mark(r('drop'), dropX - b.x);
      // Celebratory low-G drop chute once the Sky Penthouse latches!
      b.add(MoonZone, {
        x: chimX + Math.round((1.0 + ductW + pentW) * TILE), y: floorY - Math.round(PENT_FLOOR_UP * TILE) - 40,
        w: Math.round((dropW + 1.0) * TILE), h: Math.round(PENT_FLOOR_UP * TILE) + 40,
        gravity: 0.44, when: r('done'),
      });
      b.flat(dropW + 2.8).mark(r('out'), -40);
    },
    *solve(bot, r) {
      const { n, w } = bot, wide = n >= 4;
      const runners = wide ? 2 : 1;
      const floor = bot.floorAt(r('cake'));
      const ceilY = floor - Math.round(CEIL_UP * TILE);
      const pentY = floor - Math.round(PENT_FLOOR_UP * TILE);
      const cakeX = bot.at(r('cake')), chimCx = bot.at(r('chim')), skyPeaX = bot.at(r('skyPea')), outX = bot.at(r('out'));
      const done = () => bot.on(r('done'));
      const pad0 = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p0'))!;
      const pad1 = wide ? w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))! : null;
      const cg1 = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - bot.at(r('cg1'))) < 4)!.slab;
      const cg2 = wide ? w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - bot.at(r('cg2'))) < 4)!.slab : null;
      const gateSlab = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - bot.at(r('gate'))) < 4)!.slab;
      const levis = w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && e.props.x > cakeX && e.props.to < outX);

      yield* bot.lineUp(cakeX - 26);
      if (bot.role < runners) {
        // Cake Runner(s): eat Cake, float up 40px Cake Chimney, cross ceiling duct through open gate(s), eat Pea in Sky Penthouse, latch `done`, drop!
        if (bot.role === 1) yield* bot.until(() => who(bot, 0).body.y < floor - 140 || done());
        while (!done()) {
          if (bot.b.bottom > pentY + 12) {
            if (!bot.p.upside) yield* eatKind(bot, cakeX, 'cake');
            yield* climbChimney(bot, chimCx, ceilY);
          }
          // Walk right along the 6.4t ceiling, waiting before each Ceiling Gate if closed
          while (bot.p.upside && bot.b.cx < cg1.x - 22) { bot.right = true; yield; }
          if (bot.p.upside && bot.b.cx < cg1.right) {
            yield* bot.until(() => cg1.bottom <= ceilY + 2 || !bot.p.upside || done());
            while (bot.p.upside && bot.b.x < cg1.right + 10) { bot.right = true; yield; }
          }
          if (cg2 && bot.p.upside && bot.b.cx < cg2.right) {
            while (bot.p.upside && bot.b.cx < cg2.x - 22) { bot.right = true; yield; }
            yield* bot.until(() => cg2.bottom <= ceilY + 2 || !bot.p.upside || done());
            while (bot.p.upside && bot.b.x < cg2.right + 10) { bot.right = true; yield; }
          }
          // In Sky Penthouse: eat Pea plate to cancel Cake gravity immediately!
          if (bot.p.upside && bot.b.cx >= (cg2 ? cg2.right : cg1.right)) {
            yield* eatKind(bot, skyPeaX, 'pea');
          }
          // Drop onto Sky Penthouse floor and press `done`!
          if (!bot.p.upside && bot.b.bottom <= pentY + 10) {
            const btnTarget = bot.at(r('done')) + (wide ? (bot.role === 0 ? 14 : -14) : 0);
            while (!done() && bot.b.bottom <= pentY + 10) {
              const d = btnTarget - bot.b.cx;
              if (Math.abs(d) > 4) bot.steer(Math.sign(d));
              yield;
            }
          }
          yield;
        }
        // Drop right off the Sky Penthouse past the Exit Gate, and let the short Pea wear off cleanly before the next room!
        while (bot.b.bottom < floor - 4 || bot.b.cx < outX) {
          bot.right = true;
          yield;
        }
        yield* bot.until(() => !bot.p.snack);
      } else if (bot.role === runners) {
        yield* bot.until(() => Array.from({ length: runners }, (_, i) => who(bot, i)).every((p) => p.body.y < floor - 130) || done());
        yield* bot.go(pad0.pad.cx, { tol: 8, max: 4 });
        yield* bouncePad(bot, pad0, pad0.pad.cx, pad0.props.x - 24, floor, done, levis);
        yield* bot.until(() => gateSlab.bottom <= floor - 64);
        yield* bot.idle(0.15);
        yield* bot.go(outX, { through: true });
      } else if (wide && bot.role === runners + 1 && pad1) {
        yield* bot.until(() => Array.from({ length: runners }, (_, i) => who(bot, i)).every((p) => p.body.y < floor - 130) || done());
        yield* bot.idle(0.2);
        yield* bot.go(pad1.pad.cx, { tol: 8, max: 6 });
        yield* bouncePad(bot, pad1, pad1.pad.cx, pad1.props.x - 24, floor, done, levis);
        yield* bot.until(() => gateSlab.bottom <= floor - 64);
        yield* bot.idle(0.1);
        yield* bot.go(outX + 12, { through: true });
      } else {
        yield* bot.hold(cakeX - 36 - (bot.role - runners) * 28, () => done() && gateSlab.bottom <= floor - 64);
        yield* bot.idle((bot.role - runners) * 0.14);
        yield* bot.go(outX - 10, { through: true });
      }
    },
  };
};

/**
 * 4. Spicy Strike: throw a Chili-blazing striker across a 3.7t pit up into a 2.75t (110px) Upper Bowling Alley
 * to smash two Cracked walls and boot Normal & RC-Car Evil Levis flying! At 4–7p, SinkPad holder(s) raise both
 * the pit bridge and the Upper Alley mid-crusher while a second Chili striker blasts through a Lower Alley!
 */
export const chiliCannon = (): Room => {
  const UPPER_UP = 2.75; // 110px (> 106px solo jump, prime throw height from near edge!)
  const LOWER_H = 94; // Clearance beneath the 110px upper floor slab (16px thick)
  const PIT_T = 3.7;
  return {
    lay(b, r) {
      b.uses('throw');
      const wide = b.n >= 4;
      const padNeed = b.n >= 6 ? 2 : 1;
      const padW = padNeed === 2 ? 92 : 64;
      b.flatPx(crowd(b.n, 0)).flat(0.6);

      if (wide) {
        b.mark(r('pad'), padW / 2);
        placeSinkPad(b, padW, r('pad'), { need: padNeed, depth: 76, linger: 0.9, sinkSpeed: 24, perRider: 4, riseSpeed: 165, until: r('hi') });
        b.flat(1.1);
      }
      b.sign('Spicy Express!', -0.4, 3.8);
      b.mark(r('chili')).add(Plate, { x: b.x, y: b.y, kind: 'chili', every: 3.5, seconds: 7 }).flat(2.1);
      b.sign('Throw Friend!', -1.2, 2.6);
      b.mark(r('edge'));

      // 3.7t pit with bridge (`open` at 2-3p; `pad | lo` at 4-7p)
      const bridgeW = Math.round(PIT_T * TILE);
      const bridgeWhen = wide ? `${r('pad')} | ${r('lo')}` : r('open');
      b.add(Mover, { x: b.x - bridgeW, y: b.y, w: bridgeW, h: 22, dx: bridgeW, when: bridgeWhen, stay: !wide, speed: 460, returnSpeed: 880, slick: true, look: 'platform' });
      b.gap(PIT_T);

      const alleyX = b.x, floorY = b.y, upperY = floorY - Math.round(UPPER_UP * TILE);
      const alleyW = 8.4;
      b.mark(r('alley'));
      b.sign('STRIKE!!', 2.2, UPPER_UP + 3.6);

      // Upper Bowling Alley floor slab (y = -110 to -94, thickness 16px = 0.4t)
      b.block(0, UPPER_UP, alleyW, 0.4);
      // Front Cracked wall (1.0t x 3.0t) + solid wall above
      b.add(Cracked, { x: alleyX + Math.round(0.6 * TILE), y: upperY, w: TILE, h: 3 * TILE });
      b.block(0.6, 30, 1.0, 30 - (UPPER_UP + 3.0));
      // Back Cracked wall (1.0t x 3.0t) + solid wall above
      b.add(Cracked, { x: alleyX + Math.round(5.6 * TILE), y: upperY, w: TILE, h: 3 * TILE });
      b.block(5.6, 30, 1.0, 30 - (UPPER_UP + 3.0));

      if (!wide) {
        // 2-3p: Normal & RC-Car EvilLevi in Upper Bowling Alley -> latched `open` button
        b.add(EvilLevi, { x: alleyX + Math.round(1.7 * TILE), to: alleyX + Math.round(3.6 * TILE), y: upperY, startX: alleyX + Math.round(2.6 * TILE), speed: 68, lunge: false });
        b.add(EvilLevi, { x: alleyX + Math.round(3.6 * TILE), to: alleyX + Math.round(5.5 * TILE), y: upperY, startX: alleyX + Math.round(4.6 * TILE), speed: 108, rc: true, lunge: false });
        const hiBtnX = alleyX + Math.round(6.7 * TILE);
        b.add(Button, { x: hiBtnX, y: upperY, w: 64, emits: r('open'), need: 1, latch: true });
        b.mark(r('open'), hiBtnX - alleyX + 32);

        // Lower corridor sealed by Exit Gate (`open`, `stay: true`, retracts cleanly DOWN into floor!)
        const gateX = alleyX + Math.round((alleyW - 1.0) * TILE);
        b.add(Mover, { x: gateX, y: floorY - LOWER_H, w: 32, h: LOWER_H, dy: LOWER_H + 2, when: r('open'), stay: true, look: 'gate', speed: 360 });
        b.mark(r('gate'), gateX - alleyX + 16);
      } else {
        // 4-7p Upper Alley: Normal EvilLevi + mid-alley crusher (`pad | hi`) + RC-Car EvilLevi -> latched `hi`
        b.add(EvilLevi, { x: alleyX + Math.round(1.7 * TILE), to: alleyX + Math.round(3.3 * TILE), y: upperY, startX: alleyX + Math.round(2.5 * TILE), speed: 66, lunge: false });
        const midCrushX = alleyX + Math.round(3.4 * TILE);
        b.add(Mover, { x: midCrushX, y: upperY - 120, w: 32, h: 120, dy: -114, when: `${r('pad')} | ${r('hi')}`, crush: true, speed: 460, returnSpeed: 680, look: 'gate' });
        b.block(3.4, 30, 0.8, 30 - (UPPER_UP + 3.0));
        b.mark(r('midCrush'), midCrushX - alleyX);
        b.add(EvilLevi, { x: alleyX + Math.round(4.3 * TILE), to: alleyX + Math.round(5.5 * TILE), y: upperY, startX: alleyX + Math.round(4.9 * TILE), speed: 104, rc: true, lunge: false });
        const hiBtnX = alleyX + Math.round(6.7 * TILE);
        b.add(Button, { x: hiBtnX, y: upperY, w: 64, emits: r('hi'), need: 1, latch: true });
        b.mark(r('hi'), hiBtnX - alleyX + 32);

        // 4-7p Lower Alley: Cracked wall + Sleeping & Normal EvilLevi + latched `lo` -> Exit Gate (`hi & lo`, `stay: true`)
        b.add(Cracked, { x: alleyX + Math.round(0.6 * TILE), y: floorY, w: TILE, h: LOWER_H });
        b.add(EvilLevi, { x: alleyX + Math.round(1.7 * TILE), to: alleyX + Math.round(3.6 * TILE), y: floorY, startX: alleyX + Math.round(2.7 * TILE), sleep: true, speed: 66 });
        b.add(EvilLevi, { x: alleyX + Math.round(3.7 * TILE), to: alleyX + Math.round(5.6 * TILE), y: floorY, startX: alleyX + Math.round(4.7 * TILE), speed: 70, lunge: false });
        const loBtnX = alleyX + Math.round(5.8 * TILE);
        b.add(Button, { x: loBtnX, y: floorY, w: 56, emits: r('lo'), need: 1, latch: true });
        b.mark(r('lo'), loBtnX - alleyX + 28);

        const gateX = alleyX + Math.round((alleyW - 1.0) * TILE);
        b.add(Mover, { x: gateX, y: floorY - LOWER_H, w: 32, h: LOWER_H, dy: LOWER_H + 2, when: `${r('hi')} & ${r('lo')}`, stay: true, look: 'gate', speed: 360 });
        b.mark(r('gate'), gateX - alleyX + 16);
      }

      const clearSig = wide ? `${r('hi')} & ${r('lo')}` : r('open');
      b.flat(alleyW).mark(r('drop'), 40);
      // Cool-Down Mist + high neon Strike Bell over the bowling exit apron once solved!
      b.add(MoonZone, { x: b.x - 12, y: upperY - 40, w: 3.0 * TILE, h: Math.round(UPPER_UP * TILE) + 40, gravity: 0.45, when: clearSig });
      b.add(Bumper, { x: b.x + 2.6 * TILE, y: floorY - 4.5 * TILE, r: 20, power: 680, color: '#ff5232', when: clearSig });
      b.flat(3.4).mark(r('out'), -20);
    },
    *solve(bot, r) {
      const { n, w } = bot, wide = n >= 4;
      const padNeed = n >= 6 ? 2 : 1;
      const chiliX = bot.at(r('chili')), edgeX = bot.at(r('edge')), outX = bot.at(r('out')), floor = bot.floorAt(r('chili'));
      const hiDone = () => bot.on(wide ? r('hi') : r('open'));
      const allDone = () => bot.on(wide ? `${r('hi')} & ${r('lo')}` : r('open'));
      const pad = wide ? w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('pad'))! : null;
      const midCrush = wide ? w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - bot.at(r('midCrush'))) < 4)!.slab : null;
      const upperY = floor - Math.round(UPPER_UP * TILE);
      const gateSlab = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - bot.at(r('gate'))) < 4)!.slab;
      const gateOpen = () => gateSlab.y >= floor - 10;
      const bridgeSlab = w.entities.find((e): e is Mover => e instanceof Mover && e.props.look === 'platform' && Math.abs(e.props.x + e.props.w - edgeX) < 6)!.slab;
      const carrier = who(bot, 0), strikerHi = who(bot, 1);

      yield* bot.lineUp(wide ? pad!.props.x - 18 : chiliX - 24);

      if (bot.role === 0) {
        // Carrier: wait right of Chili plate (clear of plate reach!), catch Upper Chili Striker, carry to edge, THROW up!
        const catchX = chiliX + 64;
        yield* bot.go(catchX, { tol: 4, max: 5 });
        while (!hiDone()) {
          if (!bot.p.holding) {
            yield* bot.go(catchX, { tol: 4, max: 3 });
            while (bot.p.facing > 0) { bot.left = true; yield; }
            yield* bot.until(() => (strikerHi.snack?.kind === 'chili' && Math.abs(strikerHi.body.cx - bot.b.cx) < 36) || hiDone());
            while (!bot.p.holding && !hiDone() && strikerHi.snack?.kind === 'chili' && strikerHi.body.bottom >= floor - 12) {
              if (strikerHi.body.cx > bot.b.cx + 4 && bot.p.facing < 0) { bot.right = true; yield; }
              else if (strikerHi.body.cx < bot.b.cx - 4 && bot.p.facing > 0) { bot.left = true; yield; }
              yield* bot.press();
              yield;
            }
          }
          if (bot.p.holding) {
            yield* bot.go(edgeX - 18, { tol: 4, max: 3 });
            while (bot.p.facing < 0) { bot.right = true; yield; }
            if (wide && pad && midCrush) {
              // Wait for SinkPad to be actively held (not lingering empty) & mid-alley crusher wide open so the Chili Striker sails right under!
              yield* bot.until(() => (bot.on(r('pad')) && pad.have >= padNeed && pad.sunk < 0.38 && midCrush.bottom <= upperY - 96) || !bot.p.holding);
            }
            if (bot.p.holding) yield* bot.press();
            yield* bot.idle(0.4);
          }
          yield;
        }
        // At 4-7p, Carrier is already right beside Plate('chili') with a completely clear runway: eat Chili & blitz the Lower Alley!
        if (wide) {
          yield* bot.until(() => bridgeSlab.x >= edgeX - 4);
          yield* eatKind(bot, chiliX, 'chili');
          const loBtnCx = bot.at(r('lo'));
          while (!bot.on(r('lo'))) {
            bot.perched = bot.p.snack?.kind === 'chili';
            bot.steer(bot.b.cx <= loBtnCx + 8 ? 1 : -1);
            yield;
          }
          bot.perched = false;
        }
        yield* bot.until(() => allDone() && bridgeSlab.x >= edgeX - 4 && gateOpen());
        yield* bot.go(outX + 14, { through: true });
        yield* bot.until(() => !bot.p.snack);
      } else if (bot.role === 1) {
        // Upper Chili Striker: eat Chili once Carrier is ready (and SinkPad is lit at 4-7p), get caught & thrown, blast right!
        yield* bot.go(chiliX - 30, { tol: 6, max: 5 });
        while (!hiDone()) {
          if (bot.b.bottom >= floor - 12 && !bot.p.heldBy) {
            yield* bot.until(() => (Math.abs(carrier.body.cx - (chiliX + 64)) < 24 && carrier.facing < 0 && carrier.grounded && (!wide || bot.on(r('pad')))) || hiDone());
            if (hiDone()) break;
            yield* eatKind(bot, chiliX, 'chili');
            // Run right into Carrier's arms (reverse before passing Carrier so we never run onto the bridge!)
            while (!bot.p.heldBy && !hiDone() && bot.p.snack?.kind === 'chili' && bot.b.bottom >= floor - 12) {
              const target = carrier.body.cx - 18;
              bot.steer(bot.b.cx < target ? 1 : -1);
              yield;
            }
          }
          if (bot.p.heldBy) {
            yield* bot.until(() => !bot.p.heldBy || hiDone());
          }
          // Flying / blazing through the Upper Bowling Alley -> keep perched=true while on Chili so we bowl straight through Evil Levis!
          const hiBtnCx = bot.at(wide ? r('hi') : r('open'));
          while (bot.b.bottom < floor - 40 && !hiDone()) {
            bot.perched = bot.p.snack?.kind === 'chili';
            bot.steer(bot.b.cx <= hiBtnCx + 6 ? 1 : -1);
            yield;
          }
          bot.perched = false;
          yield;
        }
        // Drop off the right end of Upper Alley past Exit Gate and wait for Chili to wear off before the next room!
        while (bot.b.bottom < floor - 4 || bot.b.cx < outX) {
          bot.right = true;
          yield;
        }
        yield* bot.until(() => !bot.p.snack);
      } else if (wide && bot.role >= 2 && bot.role < 2 + padNeed && pad) {
        // SinkPad holder(s) (4-7p): roles 2..(1+padNeed), immediately behind Carrier (0) & Upper Striker (1) — zero crossing!
        const hIdx = bot.role - 2;
        const onX = padNeed === 2 ? (hIdx === 0 ? pad.pad.right - 22 : pad.props.x + 22) : pad.pad.cx;
        const offX = padNeed === 2 && hIdx === 0 ? pad.pad.right + 20 : pad.props.x - 22;
        yield* bot.until(() => [0, 1].every((i) => who(bot, i).body.cx > pad.pad.right + 6) || allDone());
        if (padNeed === 2 && hIdx === 1) yield* bot.until(() => who(bot, 2).body.cx > pad.pad.cx || allDone());
        yield* bot.go(onX, { tol: 8, max: 4 });
        yield* bouncePad(bot, pad, onX, offX, floor, allDone);
        yield* bot.until(() => allDone() && bridgeSlab.x >= edgeX - 4 && gateOpen());
        yield* bot.idle(0.15 + hIdx * 0.12);
        yield* bot.go(outX - 10, { through: true });
      } else {
        // Extra teammates wait snug behind SinkPad holders (well inside PACK!), then cross once `allDone` + bridge + gate open!
        if (wide && pad) {
          yield* bot.until(() => who(bot, 2 + padNeed - 1).body.cx >= pad.props.x - 4 || hiDone());
          yield* bot.hold(pad.props.x - 24 - (bot.role - 2 - padNeed) * 28, () => hiDone());
          yield* bot.hold(pad.pad.cx, () => allDone() && bridgeSlab.x >= edgeX - 4 && gateOpen());
        } else {
          yield* bot.hold(chiliX - 50, () => allDone() && bridgeSlab.x >= edgeX - 4 && gateOpen());
        }
        yield* bot.idle(bot.role * 0.12);
        yield* bot.go(outX - 20, { through: true });
      }
    },
  };
};

/**
 * 5. All-You-Can-Eat (Act 3 Finale!): compact 18.6t 3-story vault using ALL FOUR SNACKS simultaneously!
 * - Bottom (`bot`): Pea slips down 25px crack -> mini-crusher (`p0 | bot`, opened by Big Bun on SinkPad!) -> Button(bot) -> Spring(920) up past Exit Gate.
 * - Middle (`mid`): Chili blasts Cracked wall -> boots RC-Car & Normal Evil Levi -> Button(mid).
 * - Top (`top`): Cake floats up 40px Chimney -> Ceiling Gate (`mid | top`) -> Sky Penthouse Pea cancels Cake -> Button(top) -> drop past Exit Gate.
 * Master Exit Gate opens on `bot & mid & top` (`stay: true`).
 */
export const grandBuffet = (): Room => {
  const DUCT_FLOOR = 136;
  const DUCT_H = 26;
  const DUCT_CEIL = DUCT_FLOOR - DUCT_H; // 110px
  const PAD_DEPTH = 72;
  const ROOF_UP = 2.4; // 96px
  const MID_CEIL_UP = 3.2; // 128px
  const PENT_FLOOR_UP = 4.6; // 184px
  const TOP_FLOOR_UP = 4.9; // 196px
  const TOP_CEIL_UP = 6.4; // 256px
  const TOP_DUCT_H = Math.round((TOP_CEIL_UP - TOP_FLOOR_UP) * TILE); // 60px
  const CRACK_W = 25;
  return {
    lay(b, r) {
      const { n } = b;
      const padNeed = n >= 5 ? 4 : 3;
      const botNeed = n >= 6 ? 2 : 1;
      const midNeed = n >= 5 ? 2 : 1;
      const vaultW = 18.6;

      b.flat(0.8);
      const x0 = b.x, floorY = b.y;
      b.sign('All-You-Can-Eat!', -2.2, 3.8);
      const upperSolid = (startPx: number, endPx: number) => {
        if (endPx > startPx) b.block(startPx / TILE, 0, (endPx - startPx) / TILE, DUCT_CEIL / TILE);
      };

      // --- BOTTOM BASEMENT DUCT FLOOR (`y = floorY + 136`, full vault width) ---
      b.block(0, -DUCT_FLOOR / TILE, vaultW, 22);

      // --- ENTRY LOBBY (`dx = 0 .. 10.0`, roof at 2.4t up to 7.3, 40px Cake Chimney at 7.3..8.3) ---
      // Left tower-proof facade + lobby ceiling slab
      b.block(0, 26, 0.6, 26 - ROOF_UP);
      b.block(0, TOP_CEIL_UP + 1.2, 7.3, TOP_CEIL_UP + 1.2 - ROOF_UP);
      // Solid top roof over Cake Chimney + Top Duct + Sky Penthouse + Drop Shaft
      b.block(7.3, TOP_CEIL_UP + 1.2, vaultW - 7.3 + 0.5, 1.2);
      // Right stopper wall at the far end of the drop shaft (`dx = 18.6`)
      b.block(vaultW, TOP_CEIL_UP + 1.2, 0.5, TOP_CEIL_UP + 1.2 - MID_CEIL_UP);

      // Plate('pea') + 25px Floor Crack (`dx = 1.15t`)
      const peaX = x0 + Math.round(0.65 * TILE);
      const crackX = Math.round(1.15 * TILE);
      b.add(Plate, { x: peaX, y: floorY, kind: 'pea', every: 2.5, seconds: 12 });
      b.sign('1. Pea', 0.25, 1.9);
      b.mark(r('pea'), peaX - x0).mark(r('crack'), crackX + CRACK_W / 2);
      upperSolid(0, crackX);

      // Plate('bun') + SinkPad(p0, need: 3 or 4, until: bot)
      const bunX = x0 + Math.round(2.55 * TILE);
      const padX = Math.round(3.4 * TILE);
      const padW = 104; // 2.6t -> ends at 6.0t (comfortably fits Bun 56px + helper 28px!)
      b.add(Plate, { x: bunX, y: floorY, kind: 'bun', every: 4, seconds: 12 });
      b.sign('2. Bun', 2.2, 1.9);
      b.mark(r('bun'), bunX - x0);
      upperSolid(crackX + CRACK_W, padX);

      b.x = x0 + padX;
      b.mark(r('pad0'), padW / 2);
      placeSinkPad(b, padW, r('p0'), { need: padNeed, depth: PAD_DEPTH, linger: 0.85, sinkSpeed: 18, perRider: 3, riseSpeed: 165, until: r('bot'), subFloor: false });
      b.x = x0;
      b.block(padX / TILE, -(PAD_DEPTH + 22) / TILE, padW / TILE, (DUCT_CEIL - (PAD_DEPTH + 22)) / TILE);

      // Plate('cake') + 40px Cake Chimney (`dx = 7.3 .. 8.3`) + Plate('chili')
      const cakeX = x0 + Math.round(6.65 * TILE);
      const chimX = x0 + Math.round(7.3 * TILE);
      const chiliX = x0 + Math.round(9.0 * TILE);
      b.add(Plate, { x: cakeX, y: floorY, kind: 'cake', every: 2.5, seconds: 11 });
      b.add(Plate, { x: chiliX, y: floorY, kind: 'chili', every: 3.0, seconds: 10 });
      b.sign('3. Cake', 6.1, 1.9);
      b.sign('4. Chili', 8.5, 1.9);
      b.mark(r('cake'), cakeX - x0).mark(r('chim'), chimX - x0 + 20).mark(r('chili'), chiliX - x0);

      // Chimney right cheek (from 4.9t down to 2.4t, 0.5t wide) + Middle Alley ceiling (4.9t/4.6t down to 3.2t)
      b.block(8.3, TOP_FLOOR_UP, 0.5, TOP_FLOOR_UP - ROOF_UP);
      b.block(8.8, TOP_FLOOR_UP, 3.8, TOP_FLOOR_UP - MID_CEIL_UP);
      b.block(12.6, PENT_FLOOR_UP, 4.4, PENT_FLOOR_UP - MID_CEIL_UP);

      // Upper floor slab from SinkPad right edge (`6.0t`) to Spring chimney (`17.2t`)
      const chimSpringX = Math.round(17.2 * TILE);
      upperSolid(padX + padW, chimSpringX);

      // --- MIDDLE ALLEY (`dx = 10.0 .. 17.0`, y = floorY, ceiling at -128px) ---
      const crackedX = x0 + Math.round(10.0 * TILE);
      b.add(Cracked, { x: crackedX, y: floorY, w: TILE, h: Math.round(MID_CEIL_UP * TILE) });
      b.mark(r('cracked'), crackedX - x0);
      b.add(EvilLevi, { x: x0 + Math.round(11.15 * TILE), to: x0 + Math.round(13.8 * TILE), y: floorY, startX: x0 + Math.round(12.8 * TILE), speed: 102, rc: true, lunge: false });
      if (n >= 4) {
        b.add(EvilLevi, { x: x0 + Math.round(11.15 * TILE), to: x0 + Math.round(13.6 * TILE), y: floorY, startX: x0 + Math.round(11.9 * TILE), speed: 64, lunge: false });
      }
      const midBtnW = midNeed >= 2 ? 64 : 48;
      const midBtnX = x0 + Math.round(14.5 * TILE);
      b.add(Button, { x: midBtnX, y: floorY, w: midBtnW, emits: r('mid'), need: midNeed, latch: true });
      b.mark(r('mid'), midBtnX - x0 + midBtnW / 2);

      // Master Exit Gate (`bot & mid & top`, `stay: true`) at `dx = 16.2 .. 17.0`
      // Height 88px (retracted top = -172, safely beneath the -184 Sky Penthouse floor! Still > 72px Big Bun height!)
      const gateX = x0 + Math.round(16.2 * TILE);
      b.block(16.2, MID_CEIL_UP, 0.8, MID_CEIL_UP - 2.2);
      b.add(Mover, { x: gateX, y: floorY - 88, w: 32, h: 88, dy: -84, when: `${r('bot')} & ${r('mid')} & ${r('top')}`, stay: true, look: 'gate', speed: 360 });
      b.mark(r('gate'), gateX - x0 + 16);

      // --- BOTTOM BASEMENT DUCT CONTENTS (`y = floorY + 136`, height 26px) ---
      const miniX = x0 + Math.round(6.4 * TILE);
      b.add(Mover, { x: miniX, y: floorY + DUCT_CEIL, w: 32, h: DUCT_H, dy: -DUCT_H, when: `${r('p0')} | ${r('bot')}`, crush: true, speed: 240, returnSpeed: 340, look: 'gate' });
      b.mark(r('mini'), miniX - x0);
      const botBtnW = botNeed >= 2 ? 64 : 48;
      const botBtnX = x0 + Math.round(13.8 * TILE);
      b.add(Button, { x: botBtnX, y: floorY + DUCT_FLOOR, w: botBtnW, emits: r('bot'), need: botNeed, latch: true });
      b.mark(r('bot'), botBtnX - x0 + botBtnW / 2);

      // 48px Spring exit chimney (`dx = 17.2 .. 18.4`) capped at y = floorY by a one-way steel grate!
      b.block(chimSpringX / TILE, 0, 1.2, 0.35, true);
      upperSolid(chimSpringX + 48, Math.round(vaultW * TILE));
      b.add(Spring, { x: x0 + chimSpringX, y: floorY + DUCT_FLOOR, power: 920 });
      b.mark(r('spring'), chimSpringX + 24);

      // --- TOP CEILING DUCT & SKY PENTHOUSE (`ceiling = 6.4t = -256px`) ---
      const topCeilY = floorY - Math.round(TOP_CEIL_UP * TILE);
      const pentY = floorY - Math.round(PENT_FLOOR_UP * TILE);
      const cgX = x0 + Math.round(10.4 * TILE);
      b.add(Mover, { x: cgX, y: topCeilY, w: 32, h: TOP_DUCT_H, dy: -TOP_DUCT_H, when: `${r('mid')} | ${r('top')}`, crush: true, speed: 360, returnSpeed: 480, look: 'gate' });
      b.mark(r('cg'), cgX - x0);
      const skyPeaX = x0 + Math.round(13.6 * TILE);
      const topBtnX = x0 + Math.round(15.0 * TILE);
      b.add(Plate, { x: skyPeaX, y: pentY, kind: 'pea', every: 2, seconds: 6 });
      b.add(Button, { x: topBtnX, y: pentY, w: 48, emits: r('top'), need: 1, latch: true });
      b.mark(r('skyPea'), skyPeaX - x0).mark(r('top'), topBtnX - x0 + 24);

      // Grand Buffet Victory Party: once all 3 courses latch, the drop shaft & toaster exit burst into low-G float!
      const feastSig = `${r('bot')} & ${r('mid')} & ${r('top')}`;
      b.add(MoonZone, {
        x: x0 + Math.round(17.0 * TILE), y: floorY - Math.round(PENT_FLOOR_UP * TILE) - 40,
        w: Math.round(4.4 * TILE), h: Math.round(PENT_FLOOR_UP * TILE) + 40,
        gravity: 0.44, when: feastSig,
      });
      b.x = x0 + Math.round(vaultW * TILE);
      b.sign('Bon Appetit!', 0.4, 3.8);
      b.mark(r('out'), 40).flat(3.0);
    },
    *solve(bot, r) {
      const { n, w } = bot;
      const floor = bot.floorAt(r('pea')), ductFloor = floor + DUCT_FLOOR;
      const topCeilY = floor - Math.round(TOP_CEIL_UP * TILE);
      const pentY = floor - Math.round(PENT_FLOOR_UP * TILE);
      const peaX = bot.at(r('pea')), crackCx = bot.at(r('crack')), bunX = bot.at(r('bun'));
      const cakeX = bot.at(r('cake')), chimCx = bot.at(r('chim')), chiliX = bot.at(r('chili'));
      const skyPeaX = bot.at(r('skyPea')), springCx = bot.at(r('spring')), outX = bot.at(r('out'));
      const botDone = () => bot.on(r('bot'));
      const midDone = () => bot.on(r('mid'));
      const topDone = () => bot.on(r('top'));
      const allDone = () => bot.on(`${r('bot')} & ${r('mid')} & ${r('top')}`);

      const pad0 = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p0'))!;
      const mini = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - bot.at(r('mini'))) < 4)!.slab;
      const cg = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - bot.at(r('cg'))) < 4)!.slab;
      const gateSlab = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - bot.at(r('gate'))) < 4)!.slab;
      const cracked = w.entities.find((e): e is Cracked => e instanceof Cracked && Math.abs(e.props.x - bot.at(r('cracked'))) < 4)!;

      // Helper routines for each of the 3 vault branches (cleanly composable for 2p sequential & 3-7p parallel!)
      const runBottom = function* (idx: number, count: number): Script {
        if (idx === 1) yield* bot.until(() => who(bot, 0).body.bottom > floor + 40 || botDone());
        yield* eatKind(bot, peaX, 'pea');
        yield* dropCrack(bot, crackCx, ductFloor);
        while (bot.b.cx < mini.x - 16) { bot.right = true; yield; }
        yield* bot.until(() => mini.bottom <= floor + DUCT_CEIL + 2 || botDone());
        while (bot.b.x < mini.right + 10) { bot.right = true; yield; }
        const btnX = bot.at(r('bot')) + (count === 2 ? (idx === 0 ? 14 : -14) : 0);
        while (!botDone()) {
          const d = btnX - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          yield;
        }
        if (idx === 1) yield* bot.until(() => who(bot, 0).body.bottom <= floor + 2 && who(bot, 0).body.cx > springCx + 20);
        yield* rideSpring(bot, springCx, floor);
      };

      const runMiddleChili = function* (): Script {
        yield* eatKind(bot, chiliX, 'chili');
        const midX = bot.at(r('mid'));
        while (!midDone()) {
          // Keep perched=true while Chili burns so dodge() never jumps over Evil Levis — bowl straight through them!
          bot.perched = bot.p.snack?.kind === 'chili';
          if (bot.b.cx < midX - 8) bot.right = true;
          else if (bot.b.cx > midX + 10) bot.left = true;
          else if (bot.p.snack?.kind === 'chili') {
            bot.steer(bot.b.cx > midX ? -1 : 1);
          }
          yield;
        }
        bot.perched = false;
      };

      const runTopCake = function* (): Script {
        while (!topDone()) {
          if (bot.b.bottom > pentY + 12) {
            if (!bot.p.upside) yield* eatKind(bot, cakeX, 'cake');
            yield* climbChimney(bot, chimCx, topCeilY);
          }
          while (bot.p.upside && bot.b.cx < cg.x - 22) { bot.right = true; yield; }
          if (bot.p.upside && bot.b.cx < cg.right) {
            yield* bot.until(() => cg.bottom <= topCeilY + 2 || !bot.p.upside || topDone());
            while (bot.p.upside && bot.b.x < cg.right + 10) { bot.right = true; yield; }
          }
          if (bot.p.upside && bot.b.cx >= cg.right) {
            yield* eatKind(bot, skyPeaX, 'pea');
          }
          if (!bot.p.upside && bot.b.bottom <= pentY + 10) {
            const topX = bot.at(r('top'));
            while (!topDone() && bot.b.bottom <= pentY + 10) {
              const d = topX - bot.b.cx;
              if (Math.abs(d) > 4) bot.steer(Math.sign(d));
              yield;
            }
          }
          yield;
        }
        while (bot.b.bottom < floor - 4 || bot.b.cx < outX) {
          bot.right = true;
          yield;
        }
      };

      // Wait cleanly left of the Pea plate before starting
      yield* bot.lineUp(peaX - 30);

      if (n === 2) {
        // 2p choreography: role 0 = Pea Bottom Runner; role 1 = Bun Holder -> Chili Middle -> Cake Top!
        if (bot.role === 0) {
          yield* runBottom(0, 1);
          // Stay right near the exit apron (well inside PACK!) while partner finishes Mid + Top!
          yield* bot.hold(springCx + 10, () => allDone() && gateSlab.bottom <= floor - 64);
          yield* bot.go(outX + 30, { through: true });
        } else {
          yield* bot.until(() => who(bot, 0).body.bottom > floor + 30 || botDone());
          yield* eatKind(bot, bunX, 'bun');
          yield* bot.go(pad0.pad.cx, { tol: 8, max: 4 });
          yield* bouncePad(bot, pad0, pad0.pad.cx, pad0.props.x - 32, floor, botDone);
          yield* runMiddleChili();
          yield* runTopCake();
        }
        return;
      }

      // 3-7p simultaneous choreography:
      // - Bottom Pea Runner(s): role 0 (and role 1 at 6-7p)
      // - Middle Chili Striker: role = botRunners
      // - Top Cake Runner: role = botRunners + 1 (at 3p, Bun Holder does Top Cake after botDone!)
      // - Bun Holder: role = n - 1 (rearmost, closest to Entry!)
      // - Bun Helper (at 5-7p, for SinkPad need = 4): role = n - 2 (after botDone, walks into Middle to help latch mid need = 2!)
      const botRunners = n >= 6 ? 2 : 1;
      const chiliRole = botRunners;
      const cakeRole = n >= 4 ? botRunners + 1 : -1;
      const bunRole = n - 1;
      const bunHelperRole = n >= 5 ? n - 2 : -1;

      if (bot.role < botRunners) {
        yield* runBottom(bot.role, botRunners);
        yield* bot.hold(springCx + 8 + bot.role * 24, () => allDone() && gateSlab.bottom <= floor - 64);
        yield* bot.go(outX + 24, { through: true });
      } else if (bot.role === chiliRole) {
        // Wait for Bottom Pea runner(s) to drop into crack, then cross safely to Chili plate & blast Middle Alley!
        yield* bot.until(() => Array.from({ length: botRunners }, (_, i) => who(bot, i)).every((p) => p.body.bottom > floor + 30) || botDone());
        yield* bot.go(chiliX - 24, { tol: 8, max: 5 });
        yield* runMiddleChili();
        yield* bot.until(() => allDone() && gateSlab.bottom <= floor - 64);
        yield* bot.go(outX + 10, { through: true });
      } else if (bot.role === cakeRole) {
        yield* bot.until(() => Array.from({ length: botRunners }, (_, i) => who(bot, i)).every((p) => p.body.bottom > floor + 30) || botDone());
        yield* bot.idle(0.2);
        yield* bot.go(cakeX - 24, { tol: 8, max: 5 });
        yield* runTopCake();
      } else if (bot.role === bunRole) {
        // Wait for runners ahead to clear SinkPad(p0), eat Bun, and synchronize with bunHelper (5-7p) on SinkPad until `bot` latches!
        yield* bot.until(() => {
          const runnersCleared = Array.from({ length: botRunners }, (_, i) => who(bot, i)).every((p) => p.body.bottom > floor + 30);
          const chiliCleared = who(bot, chiliRole).body.cx > pad0.pad.right + 8;
          const cakeCleared = cakeRole < 0 || who(bot, cakeRole).body.cx > pad0.pad.right + 8;
          return (runnersCleared && chiliCleared && cakeCleared) || botDone();
        });
        while (!botDone()) {
          if (bot.p.snack?.kind !== 'bun') {
            yield* eatKind(bot, bunX, 'bun');
          }
          const onX = bunHelperRole >= 0 ? pad0.props.x + 34 : pad0.pad.cx;
          yield* bot.go(onX, { tol: 8, max: 4 });
          yield* bouncePad(bot, pad0, onX, pad0.props.x - 32, floor, () => botDone() || bot.p.snack?.kind !== 'bun');
          yield;
        }
        if (n === 3) {
          // At 3p, Bun holder seamlessly eats Cake (cancelling Bun!) and finishes the Top branch!
          yield* runTopCake();
        } else {
          // At 4-7p, walk through Middle Alley once Master Gate opens!
          yield* bot.until(() => cracked.state.gone && allDone() && gateSlab.bottom <= floor - 64);
          yield* bot.go(outX - 10, { through: true });
        }
      } else if (bot.role === bunHelperRole) {
        // 5-7p: Wait until Bun Holder has eaten Bun so both step onto SinkPad(p0) in lockstep, then join Middle Alley!
        yield* bot.until(() => who(bot, bunRole).snack?.kind === 'bun' || botDone());
        if (!botDone()) {
          const onX = pad0.pad.right - 20;
          yield* bot.go(onX, { tol: 8, max: 4 });
          yield* bouncePad(bot, pad0, onX, pad0.pad.right + 20, floor, botDone);
        }
        // Now walk through the smashed Middle Alley and stand on `Button(mid)`!
        yield* bot.until(() => cracked.state.gone || midDone());
        yield* bot.go(bot.at(r('mid')) - 12, { tol: 8, max: 5 });
        yield* bot.hold(bot.at(r('mid')) - 12, midDone);
        yield* bot.until(() => allDone() && gateSlab.bottom <= floor - 64);
        yield* bot.go(outX, { through: true });
      } else {
        // Extra player at 7p (role 4): stay safely left of SinkPad until Middle Cracked wall is smashed, then walk straight through!
        yield* bot.hold(peaX - 36, () => cracked.state.gone && allDone() && gateSlab.bottom <= floor - 64);
        yield* bot.idle(0.25);
        yield* bot.go(outX - 20, { through: true });
      }
    },
  };
};
