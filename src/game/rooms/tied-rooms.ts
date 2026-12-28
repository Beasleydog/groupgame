import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { Echo } from '../entities/echo.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { FlipBlock, Flipper } from '../entities/flip.ts';
import { Gale } from '../entities/gale.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { Rift } from '../entities/rift.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd, lerpN } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/** Place one SinkPad mounted over a spike pit of width `wPx`. Advances `b.x` by `wPx`. */
function placeSinkPad(
  b: Parameters<Room['lay']>[0],
  wPx: number,
  emits: string,
  o: { need?: number; depth?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const x = b.x, y = b.y, depth = o.depth ?? 68;
  b.add(SinkPad, { x, y, w: wPx, emits, depth, ...o });
  b.add(Spikes, { x: x + 2, y: y + depth, w: wPx - 4, off: o.until });
  b.block(0, -(depth + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/** Float up an updraft shaft at `shaftCx` until feet are above `targetY`, then steer toward `landX`. */
function* rideShaft(bot: Bot, shaftCx: number | (() => number), targetY: number, landX: number, stop: () => boolean): Script {
  while (!stop()) {
    const cx = typeof shaftCx === 'number' ? shaftCx : shaftCx();
    if (bot.b.bottom > targetY - 8) {
      const d = cx - bot.b.cx;
      if (Math.abs(d) > 6) bot.steer(Math.sign(d));
    } else {
      const d = landX - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
    }
    yield;
  }
}

/**
 * 1. Plumb Bob: `k` Plumb-Bobs drop as Stone straight through an always-on Updraft onto a spiked `low` button
 * (`need: k`) to lift the Toothed Crusher Gate (`low | done`). Flyers float up onto the `2.8t` Sky-Deck to hit
 * the `done` latch (`need: n - k`), then walk right to winch the Stone Plumb-Bobs `>= 28px` up off the spikes
 * so they can release Stone and ride the Updraft up!
 */
export const plumbBob = (): Room => {
  const plumbCount = (n: number) => (n < 4 ? 1 : n < 6 ? 2 : 3);
  return {
    lay(b, r) {
      b.uses('stone');
      const k = plumbCount(b.n), flyers = b.n - k;
      const pitW = Math.round(Math.max(3.6, k * 0.95 + 1.4) * TILE);
      const lowW = Math.max(52, k * 28 + 10);
      const doneW = Math.max(52, flyers * 34 + 8);
      const y0 = b.y, pitY = y0 + 16;

      b.flatPx(crowd(b.n, 0.5)).flat(0.6).mark(r('pit'));
      const pitX = b.x;
      b.sign('ACT I: PLUMB-BOB', -0.6, 3.0);

      // Recessed spiked pit (0.4t drop so walking off y0 stays clear of spikes and immediately catches Updraft!)
      b.block(0, -16 / TILE, pitW / TILE, 22);
      b.add(Spikes, { x: pitX, y: pitY - 22, w: pitW });
      const lowX = pitX + pitW - lowW - 2;
      b.add(Button, { x: lowX, y: pitY, w: lowW, emits: r('low'), need: k, linger: 0.45, until: r('done') });
      b.mark(r('low'), lowX - pitX + lowW / 2);
      b.sign('DROP LIKE A ROCK!', (lowX - pitX + lowW / 2) / TILE, 3.8);
      b.add(Updraft, { x: pitX, y: pitY, w: pitW, h: 6.2 * TILE });
      b.gap(pitW / TILE);

      // 2.8t Sky-Deck behind tall 4.0t (160px) Toothed Crusher Gate (`low | done`) so floating Flyers clear the lintel cleanly!
      b.rise(2.8).mark(r('deck'));
      const deckY = b.y, gateH = 160;
      b.block(0, 30, 0.8, 30 - gateH / TILE);
      b.add(Mover, {
        x: b.x, y: deckY - gateH, w: 32, h: gateH, dy: -gateH + 6,
        when: `${r('low')} | ${r('done')}`, look: 'gate', speed: 440, returnSpeed: 700, crush: true,
      });
      b.mark(r('gate'), 16).flat(0.8);
      b.flatPx(4);
      button(b, r('done'), flyers, { latch: true, w: doneW });
      b.sign('HEAVE HO!', 2.6, 2.7);
      b.flat(10.0).mark(r('winch'), -20);

      // Celebratory circus aerialist low-G float-down back to y0!
      b.add(MoonZone, { x: b.x - 0.2 * TILE, y: deckY - 1.5 * TILE, w: 4.8 * TILE, h: 4.6 * TILE, gravity: 0.45 });
      b.rise(-1.4).flat(2.2).rise(-1.4).flat(2.4).mark(r('end'), -20);
    },
    *solve(bot, r) {
      const k = plumbCount(bot.n), flyers = bot.n - k, { w } = bot;
      const pitX = bot.at(r('pit')), deckX = bot.at(r('deck')), gateX = bot.at(r('gate'));
      const winchX = bot.at(r('winch')), endX = bot.at(r('end'));
      const y0 = bot.floorAt(r('pit')), pitY = y0 + 16, deckY = bot.floorAt(r('deck'));
      const lowBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('low'))!;
      const doneBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('done'))!;
      const gateSlab = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 6)!.slab;
      const done = () => bot.on(r('done'));
      const isFlyer = bot.role < flyers;
      const shaftCx = (pitX + deckX) / 2;

      yield* bot.lineUp(pitX - 24);

      if (isFlyer) {
        const fIdx = bot.role; // 0 = front-most flyer (rightmost on `done`), flyers-1 = rear-most flyer (leftmost on `done`, tied to front Plumb-Bob!)
        const doneSlot = flyers === 1
          ? doneBtn.props.x + 14
          : doneBtn.props.x + 16 + ((flyers - 1 - fIdx) / (flyers - 1)) * (doneBtn.width - 32);

        // Float up the LEFT side of the Updraft so the right side above `low` stays wide open for Plumb-Bobs!
        while (!done()) {
          if (bot.b.cx >= gateX + 16 && bot.b.bottom <= deckY + 4) {
            const d = doneSlot - bot.b.cx;
            if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          } else if (bot.on(r('low')) && gateSlab.bottom < deckY - 110 && bot.b.bottom <= deckY - 2) {
            bot.right = true;
          } else {
            const hoverX = Math.min(deckX - 24, pitX + 26 + (flyers - 1 - fIdx) * 18);
            const d = hoverX - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          }
          yield;
        }

        // `done` latched! Walk right along the Sky-Deck to winch Stone Plumb-Bobs >= 28px off the spikes!
        const pullX = winchX - fIdx * 28;
        while (!bot.mates.every((p) => p.body.bottom <= deckY + 8 && p.body.cx >= deckX + 4)) {
          const d = pullX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.idle(0.15 + fIdx * 0.08);
        yield* bot.go(endX, { through: true });
        return;
      }

      // Plumb-Bobs (roles flyers..n-1 -> slots k-1..0): pack tightly (`28px` apart) on `low` so every rope reaches Sky-Deck cleanly!
      const pIdx = bot.role - flyers; // 0 = front-most Plumb-Bob (slot k-1, rightmost on `low`)
      const lowSlot = lowBtn.props.x + lowBtn.width - 16 - pIdx * 28;

      yield* bot.until(() => Array.from({ length: flyers }, (_, i) => who(bot, i)).every((p) => p.body.cx > pitX - 10 && p.body.bottom < y0 - 52) || done());
      yield* bot.idle(pIdx * 0.12);

      while (bot.b.cx < lowSlot - 6 && !done()) { bot.right = true; yield; }
      while (!done()) {
        bot.action = true;
        yield;
      }
      // Stay Stone until Flyers winch us >= 28px clear above the pit floor (well above spike hitbox at pitY - 15)!
      while (bot.b.bottom > pitY - 28) {
        bot.action = true;
        yield;
      }
      // Release Stone! Float straight up in the Updraft and glide onto the 2.8t Sky-Deck!
      yield* rideShaft(bot, shaftCx, deckY, gateX + 54, () => bot.b.cx >= gateX + 20 && bot.b.bottom <= deckY + 4);
      const pullX = winchX - (flyers + pIdx) * 28;
      while (!bot.mates.every((p) => p.body.bottom <= deckY + 8 && p.body.cx >= deckX + 4)) {
        const d = pullX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.idle(0.15 + pIdx * 0.08);
      yield* bot.go(endX, { through: true });
    },
  };
};

/**
 * 2. Gale Dog: Steady Headwind `Gale(dir: -1, need: n, off: done)` blows across an `n + 2` button
 * (`w <= 256px < LEE 280px`) patrolled by `EvilLevi` (`rc: n >= 4`) before a Toothed Crusher Gate (`open | done`)
 * + `done` latch. Front player plants as a Stone windbreak on the right edge of the button (`280px` calm shadow)
 * while a sheltered teammate boops Evil Levi (`weight: 2`) onto the pad!
 */
export const galeDog = (): Room => ({
  lay(b, r) {
    b.uses('stone').uses('hold');
    const floor = b.y;
    const padW = 256; // <= 256px < LEE 280px: full button fits inside a single Stone player's calm shadow!

    b.flatPx(crowd(b.n, 0.8)).flat(0.8).mark(r('gale'));
    const galeX = b.x;
    b.sign('ACT II: STONE WALL', -0.6, 3.0);
    b.flat(0.5).mark(r('pad'));
    const padX = b.x;

    // `n + 2` button (w = 256 < LEE 280) patrolled by Evil Levi (rc at 4-7p)
    b.sign('BOOP THE DOG!', 2.6, 3.4);
    b.add(Button, { x: padX, y: floor, w: padW, emits: r('open'), need: b.n + 2, linger: 4.5, until: r('done') });
    b.add(EvilLevi, { x: padX + 6, to: padX + padW - 6, y: floor, startX: padX + 28, rc: b.n >= 4, speed: b.n >= 4 ? 114 : 68, lunge: false });
    b.flatPx(padW);

    // End the Gale 0.6t past the button, and place the Toothed Crusher Gate 7.8t (312px > LEE 280px!) past the button
    // so the closed gate never shelters anyone standing inside the Gale!
    const galeEnd = b.x + Math.round(0.6 * TILE);
    b.add(Gale, { x: galeX, y: floor - 260, w: galeEnd - galeX, h: 270, dir: -1, need: b.n, off: r('done') });
    b.flat(7.8);
    gate(b, `${r('open')} | ${r('done')}`, r('gate'), { crush: true, speed: 520, returnSpeed: 700 });
    b.flat(0.45);
    button(b, r('done'), 1, { latch: true, w: 56 });
    b.sign('SIT! STAY!', 0.6, 2.6);
    b.flat(3.0).mark(r('end'), -20);
  },
  *solve(bot, r) {
    const { w } = bot;
    const galeX = bot.at(r('gale')), padX = bot.at(r('pad')), gateX = bot.at(r('gate')), endX = bot.at(r('end'));
    const floor = bot.floorAt(r('pad'));
    const padBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('open'))!;
    const doneBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('done'))!;
    const gateSlab = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 6)!.slab;
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.x >= padX && e.props.to <= padX + padBtn.width)!;
    const done = () => bot.on(r('done'));
    const gateOpen = () => bot.on(r('open')) && gateSlab.bottom < floor - 64;
    const lead = who(bot, 0);
    // Front player plants as Stone at `padX + 184`, casting a 280px calm shadow back to `padX - 96`!
    const anchorX = padX + 184;
    const readyToAnchor = () => lead.body.cx >= anchorX;
    const anchored = () => lead.stone && lead.body.cx >= anchorX - 8;
    const packedForExit = () => bot.mates.every((p) => p.grounded && lead.body.cx - p.body.cx <= (bot.n - 1) * 32 + 12);
    const guardDist = levi.props.rc ? 52 : 42;
    const stillGuard = levi.props.rc ? 70 : 62;
    const leviDanger = (cx: number) => {
      if (!levi.awake) return false;
      const dx = levi.x - cx;
      return Math.abs(dx) < 38 || (Math.abs(dx) < guardDist && dx * levi.dir <= 0);
    };

    // Pack shoulder-to-shoulder right outside the Gale, wait for Evil Levi to start heading RIGHT so the march in is clear!
    yield* bot.lineUp(galeX - 18, undefined, 29);
    yield* bot.until(() => (levi.dir > 0 && levi.x < padX + 80) || done());
    bot.perched = true;

    if (bot.role === 0) {
      let planted = false;
      while (!done()) {
        if (gateOpen()) {
          // Stay Stone sheltering teammates until they pack right behind us, then surge out of the Gale together (`pack === n`)!
          if (!packedForExit() && bot.b.cx < padX + padBtn.width + 24) bot.action = true;
          else if (leviDanger(bot.b.cx) && bot.b.cx < padX + padBtn.width + 20) bot.action = true;
          else bot.right = true;
          if (bot.b.cx >= doneBtn.props.x + 16) break;
          yield;
          continue;
        }
        // Hold Stone while any rear teammate is Stone dodging Evil Levi so the front never backslides in the headwind!
        if (planted || readyToAnchor()) {
          planted = true;
          bot.action = true;
        } else if (leviDanger(bot.b.cx) || bot.mates.some((p) => p !== bot.p && p.stone)) {
          bot.action = true;
        } else {
          bot.right = true;
        }
        yield;
      }
      yield* bot.go(endX, { through: true });
      return;
    }

    if (bot.role === 1) {
      const speed = levi.props.speed ?? (levi.props.rc ? 114 : 68);
      const laneClear = () => bot.mates.every((p) => p === lead || p === bot.p || p.body.cx <= padX + 56);
      while (!done()) {
        if (gateOpen()) {
          if (bot.b.bottom < floor - 4 && bot.p.grounded) bot.right = true;
          else if (leviDanger(bot.b.cx) && bot.b.cx < padX + padBtn.width + 20) bot.action = true;
          else bot.right = true;
          yield;
          continue;
        }
        if (!anchored()) {
          if (leviDanger(bot.b.cx)) bot.action = true;
          else bot.right = true;
          yield;
          continue;
        }
        // Sheltered in Front Player's 280px Stone windbreak shadow!
        // A full jump holding Right drifts exact -72px left in the headwind over 0.55s -> launch when Levi's predicted x matches `cx - 72`!
        const boopSpot = lead.body.cx - 30;
        if (levi.awake) {
          const distNow = Math.abs(levi.x - bot.b.cx);
          const predLeviX = levi.x + levi.dir * speed * 0.55;
          const predLandX = bot.b.cx - 72;
          if (bot.p.grounded) {
            if (bot.b.bottom < floor - 4) {
              if (laneClear() && Math.abs(predLeviX - predLandX) < 18 && distNow > stillGuard) {
                bot.jump = true;
                bot.right = true;
              } else {
                bot.steer(Math.sign(boopSpot - bot.b.cx) || 1);
              }
            } else if (distNow < stillGuard) {
              // Go Stone BEFORE Bot.dodge() can trigger (`gap < 22`), so Evil Levi walks harmlessly through us!
              bot.action = true;
            } else if (laneClear() && Math.abs(bot.b.cx - boopSpot) <= 24 && Math.abs(predLeviX - predLandX) < 18) {
              bot.jump = true;
              bot.right = true;
            } else {
              const d = boopSpot - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            }
          } else {
            // ALWAYS hold Right in a headwind jump (never steer Left into -660 px/s wind!) for deterministic -72px landing!
            bot.jump = bot.b.vy < 0;
            bot.right = true;
          }
        } else {
          // Evil Levi is dazed (weight 2)! Pack tightly behind Front Player on the button!
          const standX = Math.max(padX + 24, lead.body.cx - 29);
          const d = standX - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        }
        yield;
      }
      yield* bot.go(endX, { through: true });
      return;
    }

    // Extra teammates (roles 2..n-1): huddle in until Front Player anchors at `padX + 184`, then wait safely in the
    // left half of the 280px windbreak shadow (`<= padX + 46`, well clear of Booper's `padX + 82` landing zone!),
    // and step onto the button the instant Evil Levi is dazed!
    const mySpot = padX + 46 - (bot.role - 2) * 28;
    while (!done()) {
      if (gateOpen()) {
        if (leviDanger(bot.b.cx) && bot.b.cx < padX + padBtn.width + 20) bot.action = true;
        else bot.right = true;
        yield;
        continue;
      }
      if (!anchored()) {
        if (leviDanger(bot.b.cx)) bot.action = true;
        else bot.right = true;
        yield;
        continue;
      }
      if (levi.awake && Math.abs(levi.x - bot.b.cx) < stillGuard) {
        bot.action = true;
      } else if (levi.awake) {
        const d = mySpot - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      } else {
        const packX = Math.max(padX + 16, lead.body.cx - bot.role * 28);
        const d = packX - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
      }
      yield;
    }
    yield* bot.go(endX, { through: true });
  },
});

/**
 * 3. Silent Fan: `anchors = Math.floor(n / 2)` walk past the OFF Updraft onto the `SinkPad` (`fan`, `need: anchors`)
 * underneath a `2.45t`-headroom ceiling to power the silent `Updraft` (`fan | done`) onto the `2.9t` (`-116px`)
 * Sky-Loft directly overhead (with Sleeping `EvilLevi` (`rc: n >= 4`) + `done` latch (`need: flyers`)).
 * Zero jumps anywhere in the room!
 */
export const silentFan = (): Room => {
  const anchorCount = (n: number) => Math.floor(n / 2);
  return {
    lay(b, r) {
      b.uses('stone');
      const anchors = anchorCount(b.n), flyers = b.n - anchors;
      const padW = Math.max(68, anchors * 34 + 14);
      const doneW = Math.max(52, flyers * 30 + 10);
      const floor = b.y, loftY = floor - 2.9 * TILE;

      b.flatPx(crowd(b.n, 0.5)).flat(0.6);

      // Left wall above the Updraft shaft so nobody can climb onto the Sky-Loft from outside
      const shaftX = b.x, shaftW = 2.0 * TILE;
      b.sign('ACT III: NO JUMPING!', -1.2, 2.8);
      b.block(-0.6, 30, 0.6, 30 - 2.45);
      b.mark(r('shaft'), shaftW / 2);
      b.add(Updraft, { x: shaftX, y: floor, w: shaftW, h: 4.6 * TILE, when: `${r('fan')} | ${r('done')}` });
      // Hatch slides LEFT into the left wall when powered (`fan | done`)
      b.add(Mover, { x: shaftX, y: loftY, w: shaftW, h: 18, dx: -shaftW, when: `${r('fan')} | ${r('done')}`, speed: 720, returnSpeed: 500, look: 'gate' });
      b.flat(2.0).flat(0.2);

      // SinkPad directly under the 2.45t-headroom Sky-Loft ceiling (`need: anchors`, `until: done`)
      const sinkX = b.x;
      b.sign('ROCK STEADY', padW / 2 / TILE, 1.8);
      b.mark(r('sink'), padW / 2);
      placeSinkPad(b, padW, r('fan'), { need: anchors, depth: 68, sinkSpeed: 18, perRider: 4, riseSpeed: 120, linger: 0.7, until: r('done') });

      // 2.9t (-116px) Sky-Loft extending RIGHT from shaftR directly above SinkPad (0.45t thick -> 2.45t = 98px headroom!)
      const shaftR = shaftX + shaftW;
      const doneL = shaftR + 44;
      const doneR = doneL + doneW;
      const loftR = Math.max(sinkX + padW + 0.4 * TILE, doneR + 0.5 * TILE);
      const loftW = loftR - shaftR;
      b.block((shaftR - b.x) / TILE, 2.9, loftW / TILE, 0.45);
      b.sign('SHHH... FLOATING!', (shaftR + 36 - b.x) / TILE, 2.9 + 2.3);
      b.add(Button, { x: doneL, y: loftY, w: doneW, emits: r('done'), need: flyers, latch: true });
      b.mark(r('done'), doneL + doneW / 2 - b.x);
      b.add(EvilLevi, { x: shaftR + 6, to: doneR, y: loftY, startX: shaftR + 22, sleep: true, rc: b.n >= 4, speed: b.n >= 4 ? 120 : 72, lunge: false });

      // Drop-off apron right of SinkPad/Sky-Loft -> Exit Toothed Crusher Gate (`done, stay: true`)
      const extraFloor = Math.max(1.8 * TILE, loftR + 1.6 * TILE - b.x);
      b.flatPx(extraFloor);
      gate(b, r('done'), r('gate'), { stay: true, crush: true });
      b.flat(2.6).mark(r('end'), -20);
    },
    *solve(bot, r) {
      const anchors = anchorCount(bot.n), flyers = bot.n - anchors, { w } = bot;
      const shaftX = bot.at(r('shaft')), endX = bot.at(r('end'));
      const floor = bot.floorAt(r('sink')), loftY = floor - 2.9 * TILE;
      const sinkPad = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('fan'))!;
      const doneBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('done'))!;
      const done = () => bot.on(r('done'));
      const isAnchor = bot.role < anchors; // Front `anchors` players (slots flyers..n-1) walk straight onto SinkPad!

      // Line up cleanly left of the Updraft (ZERO jumps anywhere in this room!)
      yield* bot.lineUp(shaftX - 54);

      if (isAnchor) {
        const aIdx = bot.role; // 0 = front-most anchor (rightmost on SinkPad), anchors-1 = rear-most anchor (leftmost on SinkPad, tied to front Flyer!)
        const padSlot = anchors === 1
          ? sinkPad.props.x + 26
          : sinkPad.props.x + 20 + ((anchors - 1 - aIdx) / (anchors - 1)) * (sinkPad.width - 40);

        // Walk cleanly onto SinkPad and hold Stone so we never sink into spikes even if Flyers take their time!
        while (!done()) {
          if (Math.abs(padSlot - bot.b.cx) > 6) bot.steer(Math.sign(padSlot - bot.b.cx));
          else bot.action = true;
          yield;
        }
        // Wait for locked SinkPad to automatically rise flush back to `floor` (ZERO jumps!)
        while (sinkPad.pad.y > floor + 1) yield;
        yield* bot.idle(0.12 + aIdx * 0.08);
        while (bot.b.cx < endX) { bot.right = true; yield; }
        return;
      }

      // Flyers (roles anchors..n-1 -> slots flyers-1..0): stand in the Updraft (never touch SinkPad!), float up silently, walk right past Sleeping Evil Levi onto `done`!
      const fIdx = bot.role - anchors; // 0 = front-most flyer (slot flyers-1, leftmost on `done` right over rear-most Anchor!)
      const doneSlot = flyers === 1
        ? doneBtn.props.x + 16
        : doneBtn.props.x + 16 + ((flyers - 1 - fIdx) / (flyers - 1)) * (doneBtn.width - 32);

      // Step into the Updraft shaft and float silently up once Anchors press SinkPad
      while (!done()) {
        if (bot.b.bottom <= loftY + 4) {
          const d = doneSlot - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        } else if (bot.on(r('fan'))) {
          if (bot.b.bottom > loftY - 6) {
            const d = shaftX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          } else {
            bot.right = true;
          }
        } else {
          const waitShaft = shaftX - 8 - fIdx * 16;
          const d = waitShaft - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
        yield;
      }

      // `done` latched! Walk silently right off the right end of the Sky-Loft onto the floor and straight through the open gate (ZERO jumps!)
      yield* bot.idle(0.15 + fIdx * 0.08);
      while (bot.b.cx < endX) { bot.right = true; yield; }
    },
  };
};

/**
 * 4. Ghost Winch: Standalone Rift room with tight entry spacing (`<= 115px < 150px` rope).
 * Front `Math.floor(n / 2)` enter Dim 1.
 * Stage 1 (`0 -> -3.0t`): Dim 0 rides Updraft up to `-3.0t` and winches Dim 1 across Dim 1's `4.6t` recessed spike
 * chasm through Dim 1's one-way lip onto `mid1` latch.
 * Stage 2 (`-3.0t -> -6.0t`): Exact mirror — Dim 1 rides Updraft up to `-6.0t` and winches Dim 0 across Dim 0's
 * `4.6t` spike chasm up to the Reunion `Rift(to: 0)`!
 */
export const ghostWinch = (): Room => {
  const away = (n: number) => Math.floor(n / 2);
  const LAUNCH = 2.8;
  const STAGE_W = 18.2;
  return {
    lay(b, r) {
      b.uses('stone');
      const a = away(b.n);
      const y0 = b.y, y1 = y0 - 3.0 * TILE, y2 = y0 - 6.0 * TILE;

      // Tight entry staging (`<= 115px` from Rift to Stage 1 start!)
      b.flatPx(crowd(b.n, 0.5)).flat(0.6);
      const riftX = b.x + 1.4 * TILE;
      b.sign('ACT IV: GHOST WINCH', -0.2, 3.2);
      b.block(0.2, 1.8, 2.4, 0.4, true);
      b.mark(r('rift'), 1.4 * TILE).add(Rift, { x: riftX, y: y0 - 1.8 * TILE, to: 1, room: a });
      b.flat(4.0); // riftX -> s1X is 2.6t = 104px <= 115px!

      const s1X = b.x;
      b.mark(r('s1'));

      // Stage 1 (0 -> -3.0t): Dim 0 has Updraft + 0.5t (-140px < 150px rope!) Winch Terrace so Tether.tug stays active all the way up!
      // Dim 1 has 4.6t recessed spike chasm + generous one-way lip + `mid1` latch!
      b.inDim(0, () => {
        b.add(Updraft, { x: s1X, y: y0, w: 2.2 * TILE, h: 4.8 * TILE });
        b.flat(2.2).rise(3.0).flat(0.8);
        b.rise(0.5).sign('PULL YOUR GHOSTS!', 3.2, 2.6).flat(12.6).rise(-0.5).flat(0.8);
        gate(b, r('mid1'), r('midGate'), { stay: true });
        b.flat(1.0);
      });
      b.inDim(1, () => {
        b.flat(LAUNCH);
        b.sign('STONE OVER SPIKES!', 1.2, 2.6);
        // 4.6t recessed spike chasm + continuous solid pit floor under the one-way deck so nobody can ever fall into void!
        b.block(0, -16 / TILE, STAGE_W - LAUNCH, 22);
        b.add(Spikes, { x: b.x, y: y0 - 6, w: 4.6 * TILE });
        b.gap(4.6);
        // Pure one-way landing deck from [6.0t..STAGE_W] + recovery step at +1.2t strictly past the 4.6t spikes (`>= 6.0t` from launch!)
        const deckW = STAGE_W - (LAUNCH + 3.2);
        b.block(-1.4, 3.0, deckW, 0.4, true);
        b.block(1.4, 1.2, Math.max(2.0, STAGE_W - LAUNCH - 6.2), 0.4, true);
        const midX = s1X + Math.round((LAUNCH + 5.6) * TILE);
        const midW = Math.max(56, a * 34 + 12);
        b.add(Button, { x: midX, y: y1, w: midW, emits: r('mid1'), need: a, latch: true });
        b.mark(r('mid1'), midX - b.x + midW / 2);
        const shelfStart = (midX + midW + 52 - b.x) / TILE;
        const shelfW = STAGE_W - (LAUNCH + 4.6) - shelfStart - 0.3;
        if (shelfW > 1) b.block(shelfStart, 3.5, shelfW, 0.4, true);
      });

      b.x = s1X + Math.round(STAGE_W * TILE);
      b.y = y1;
      const s2X = b.x;
      b.mark(r('s2'));

      // Stage 2 (-3.0t -> -6.0t): Exact mirror! Dim 1 has Updraft + 0.5t Winch Terrace, Dim 0 has 4.6t spike chasm + pure one-way deck!
      b.inDim(1, () => {
        b.add(Updraft, { x: s2X, y: y1, w: 2.2 * TILE, h: 4.8 * TILE });
        b.flat(2.2).rise(3.0).flat(0.8).rise(0.5).sign('NOW PULL THEM!', 3.2, 2.6).flat(13.6).rise(-0.5).flat(STAGE_W - 16.6);
      });
      b.inDim(0, () => {
        b.flat(LAUNCH);
        b.block(0, -16 / TILE, STAGE_W - LAUNCH, 22);
        b.add(Spikes, { x: b.x, y: y1 - 6, w: 4.6 * TILE });
        b.gap(4.6);
        // Pure one-way landing deck from [6.0t..STAGE_W] + recovery step at +1.2t strictly past the 4.6t spikes!
        const deckW = STAGE_W - (LAUNCH + 3.2);
        b.block(-1.4, 3.0, deckW, 0.4, true);
        b.block(1.4, 1.2, Math.max(2.0, STAGE_W - LAUNCH - 6.2), 0.4, true);
        b.block(1.4, 3.5, Math.max(1.5, deckW - 3.2), 0.4, true);
      });

      b.x = s2X + Math.round(STAGE_W * TILE);
      b.y = y2;

      // Reunion Rift (both dimensions meet at -6.0t -> everyone returns to Dim 0) + generous winch runway + gentle step-down back to y0
      b.flat(0.8).add(Rift, { x: b.x, y: y2, to: 0, h: 150 }).sign('REUNITED!', 1.2, 2.8).mark(r('home')).flat(9.0);
      b.rise(-2.0).flat(2.0).rise(-2.0).flat(2.0).rise(-2.0).flat(2.4).mark(r('end'), -20);
    },
    *solve(bot, r) {
      const a = away(bot.n), stay = bot.n - a, { w } = bot;
      const riftX = bot.at(r('rift')), s1X = bot.at(r('s1')), s2X = bot.at(r('s2'));
      const midGateX = bot.at(r('midGate')), homeX = bot.at(r('home')), endX = bot.at(r('end'));
      const y0 = bot.floorAt(r('s1')), y1 = y0 - 3.0 * TILE, y2 = y0 - 6.0 * TILE;
      const midBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('mid1'))!;
      const isDim1 = bot.role < a; // Front `a` players (slots stay..n-1) enter Dim 1!
      const mid1 = () => bot.on(r('mid1'));
      const dim1Crew = Array.from({ length: a }, (_, i) => who(bot, i));
      const dim0Crew = Array.from({ length: stay }, (_, i) => who(bot, a + i));
      const allSplit = () => dim1Crew.every((p) => p.body.dim === 1);
      const lipOffset = (LAUNCH + 3.2) * TILE; // 6.0t = left edge of the 2.0t one-way lip
      const allDim1AtY1 = () => dim1Crew.every((p) => p.body.bottom <= y1 + 6 && p.body.cx >= s1X + lipOffset);
      const allDim0AtY2 = () => dim0Crew.every((p) => p.body.bottom <= y2 + 6 && p.body.cx >= s2X + lipOffset);

      /** Helper: get winched up across a 4.6t recessed spike chasm at `stageX` from `baseY` to `topY = baseY - 120`. */
      const climbWinch = function* (stageX: number, baseY: number, topY: number, waitX: number, puller: typeof bot.p): Script {
        let rising = false, cooldown = 0;
        const chasmL = stageX + LAUNCH * TILE, chasmR = chasmL + 4.6 * TILE;
        while (bot.b.bottom > topY + 4 || bot.b.cx < stageX + lipOffset) {
          const overChasm = bot.b.cx > chasmL + 4 && bot.b.cx < chasmR + 24;
          const pullReady = puller.body.bottom <= topY + 6 && puller.body.cx >= stageX + 2.4 * TILE;
          // Hold Stone whenever over the spike chasm and falling close to spikes (`vy >= 0` catches fast falls 18px early!)
          if (overChasm && (bot.b.bottom > baseY - 4 || (bot.b.vy >= 0 && bot.b.bottom > baseY - 22))) {
            bot.action = true;
            rising = false;
          } else if (pullReady || !bot.p.grounded || bot.b.cx > chasmR) {
            // Once past the spikes, hop straight up through the +1.2t recovery step onto the upper one-way deck!
            bot.right = bot.b.cx < stageX + (STAGE_W - 1.5) * TILE;
            if (rising) {
              bot.jump = bot.b.vy < 0;
              if (bot.b.vy >= 0) rising = false;
            } else if (!bot.p.grounded && cooldown <= 0 && bot.b.bottom > topY - 8) {
              bot.jump = true;
              rising = true;
              cooldown = 28;
            } else if (bot.p.grounded && (bot.b.cx >= chasmL - 28 || bot.b.cx > chasmR)) {
              bot.jump = true;
              rising = true;
              cooldown = 28;
            }
          } else {
            const d = waitX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          if (cooldown > 0) cooldown--;
          yield;
        }
      };

      // Line up tightly right before the entry Rift (`<= 115px` staging!)
      yield* bot.lineUp(riftX - 36);

      if (isDim1) {
        const d1Idx = bot.role; // 0 = front-most Dim 1 (slot n-1), a-1 = back-most Dim 1 (slot stay, tied to Dim 0!)
        while (bot.b.dim === 0) yield* bot.hopTo(riftX);
        const waitS1 = s1X + 1.4 * TILE - (a - 1 - d1Idx) * 20;
        while (!allSplit()) {
          const d = waitS1 - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        // Stage 1 (Dim 1): get winched up over the 4.6t spike chasm onto Dim 1's -3.0t one-way lip!
        const s1Puller = d1Idx === a - 1 ? who(bot, a) : who(bot, d1Idx + 1);
        yield* climbWinch(s1X, y0, y1, waitS1, s1Puller);

        // Landed on Dim 1's -3.0t Mid-Deck! Hop onto the +0.5t winch shelf and walk right to pull remaining Dim 1 teammates up!
        const midPullX = s2X - 18;
        while (!allDim1AtY1()) {
          const d = midPullX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          if (bot.p.grounded && bot.b.bottom > y1 - 16 && bot.b.cx > midBtn.props.x + midBtn.width + 6) bot.jump = true;
          else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
        while (!mid1()) {
          // Assign button slots in current left-to-right x-order so teammates never fight over swapped spots!
          const order = [...dim1Crew].sort((u, v) => u.body.cx - v.body.cx).indexOf(bot.p);
          const midSlot = a === 1
            ? midBtn.props.x + midBtn.width / 2
            : midBtn.props.x + 16 + (order / (a - 1)) * (midBtn.width - 32);
          // If still perched on the +0.5t shelf right of `mid1`, walk left off the shelf down to y1 first!
          const targetX = bot.b.bottom < y1 - 4 ? midBtn.props.x + midBtn.width + 18 : midSlot;
          const d = targetX - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          yield;
        }

        // Stage 2 (Dim 1): wait until Dim 0 approaches Stage 2, then ride Updraft up to -6.0t Top-Deck + Winch Perch!
        yield* bot.until(() => dim0Crew.every((p) => p.body.cx >= s2X - 30) || allDim0AtY2());
        while (bot.b.bottom > y2 + 4 || bot.b.cx < s2X + 2.4 * TILE) {
          if (bot.b.cx < s2X + 0.5 * TILE) bot.right = true;
          else if (bot.b.bottom > y2 - 6) {
            const d = (s2X + 1.1 * TILE) - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          } else {
            bot.right = true;
          }
          yield;
        }
        // Walk right past Reunion Rift onto the long Reunion runway so ALL Dim 0 teammates get winched cleanly onto -6.0t!
        const perch2X = homeX + 260 - d1Idx * 28;
        while (!allDim0AtY2() || bot.b.dim === 1) {
          const d = perch2X - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          if (bot.p.grounded && bot.p.pushing && bot.b.bottom > y2 - 16) bot.jump = true;
          else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
        yield* bot.idle(0.15 + d1Idx * 0.08);
        yield* bot.go(endX, { through: true });
        return;
      }

      // Dim 0 (roles a..n-1 -> slots stay-1..0)
      const d0Idx = bot.role - a; // 0 = front-most Dim 0 (slot stay-1, tied to back-most Dim 1!)
      while (!allSplit()) {
        const waitX = riftX - 18 - d0Idx * 30;
        const d = waitX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }

      // Stage 1 (Dim 0): ride Dim 0's Updraft up to -3.0t Mid-Deck, hop cleanly up the +0.5t Winch Terrace, and winch Dim 1 up!
      while (bot.b.bottom > y1 + 4 || bot.b.cx < s1X + 2.4 * TILE) {
        if (bot.b.cx < s1X + 0.5 * TILE) bot.right = true;
        else if (bot.b.bottom > y1 - 6) {
          const d = (s1X + 1.1 * TILE) - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        } else {
          bot.right = true;
        }
        yield;
      }
      const perch1X = s1X + 15.0 * TILE - d0Idx * 28;
      while (!mid1()) {
        // Once all Dim 1 teammates are safely up on -3.0t, give slack near `mid1` so they can step straight onto `mid1`!
        const wantX = allDim1AtY1() ? midBtn.props.x + midBtn.width / 2 + 24 - d0Idx * 28 : perch1X;
        const d = wantX - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        if (!allDim1AtY1() && bot.p.grounded && bot.p.pushing && bot.b.bottom > y1 - 16) bot.jump = true;
        else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        yield;
      }
      while (bot.b.cx < midGateX + 24) { bot.right = true; yield; }

      // Stage 2 (Dim 0): wait on Stage 2 launch floor, then get winched up by Dim 1 through Dim 0's -6.0t one-way lip!
      const waitS2 = s2X + 1.4 * TILE - d0Idx * 20;
      const s2Puller = d0Idx === 0 ? who(bot, a - 1) : who(bot, a + d0Idx - 1);
      yield* climbWinch(s2X, y1, y2, waitS2, s2Puller);

      // Walk right along the Reunion deck to pull remaining Dim 0 teammates up, then exit!
      const pullTopX = homeX + 220 - (a + d0Idx) * 28;
      while (!allDim0AtY2()) {
        const d = pullTopX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        if (bot.p.grounded && bot.b.bottom > y2 - 16 && bot.b.cx > s2X + 8.6 * TILE && bot.b.cx < homeX - 24) bot.jump = true;
        else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        yield;
      }
      yield* bot.idle(0.15 + d0Idx * 0.08);
      yield* bot.go(endX, { through: true });
    },
  };
};

/**
 * 5. Echo Jetstream: Film everyone standing on `fan` (`need: n`) in the Echo Studio -> ride the Echo-powered
 * `Updraft` (`fan | done`) up `4.6t` onto the Sky-Runway with a Tailwind `Gale(dir: 1, push: 155, off: done)`,
 * Toothed Crusher Gate (`fan | done`), `done` latch, and `LeviLauncher` firing down the runway (front player
 * taps Stone to pop tennis balls like a riot shield!).
 */
export const echoJetstream = (): Room => ({
  lay(b, r) {
    b.uses('stone');
    const y0 = b.y;

    b.flatPx(crowd(b.n, 0.5)).flat(1.0);
    const studioX = b.x - 28;
    b.sign('ACT V: ACTION!', -0.4, 3.2);
    button(b, r('rec'), b.n, { live: true, stop: true }).flat(1.5);
    button(b, r('fan'), b.n, { linger: 0.9, until: r('done') }).flat(1.0);

    const shaftX = b.x, shaftW = 2.4 * TILE;
    b.mark(r('shaft'), shaftW / 2);
    b.add(Updraft, { x: shaftX, y: y0, w: shaftW, h: 6.2 * TILE, when: `${r('fan')} | ${r('done')}` });
    b.add(Echo, { x: studioX, y: y0 - 300, w: shaftX - studioX + 10, h: 310, seconds: lerpN(b.n, 8.0, 10.0), rec: r('rec') });
    b.flat(2.4);

    // 4.6t Sky-Runway
    b.rise(4.6).mark(r('runway'));
    const runY = b.y;
    b.flat(1.8);
    gate(b, `${r('fan')} | ${r('done')}`, r('gate'), { crush: true, returnSpeed: 650 });

    const galeStart = b.x;
    b.sign('STONE SHIELD UP!', 2.2, 2.8);
    b.add(Gale, { x: galeStart, y: runY - 220, w: 9.2 * TILE, h: 230, need: 1, dir: 1, push: 155, off: r('done') });
    b.flat(6.8);
    button(b, r('done'), 1, { latch: true, w: 56 });
    b.flat(0.9).mark(r('launcher'));
    b.add(LeviLauncher, { x: b.x, y: runY, dir: -1, range: 10.5 * TILE, every: 1.9, speed: 215, lob: 230 });
    b.sign('ACE SERVE!', 1.2, 2.6);
    b.flat(3.2);

    // Gentle step-down back to y0
    b.rise(-2.3).flat(2.0).rise(-2.3).flat(2.4).mark(r('end'), -20);
  },
  *solve(bot, r) {
    const { w } = bot;
    const shaftX = bot.at(r('shaft')), runwayX = bot.at(r('runway')), gateX = bot.at(r('gate'));
    const launchX = bot.at(r('launcher')), endX = bot.at(r('end'));
    const runY = bot.floorAt(r('runway'));
    const tape = w.entities.find((e): e is Echo => e instanceof Echo && e.props.rec === r('rec'))!;
    const gateSlab = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 6)!.slab;
    const launcher = w.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher && Math.abs(e.props.x - launchX) < 4)!;
    const done = () => bot.on(r('done'));

    const incomingBall = () => launcher.balls.some((ball) => {
      const dx = ball.x - bot.b.right;
      return dx > -18 && dx < 62 && ball.y + 12 > bot.b.y - 6;
    });

    while (bot.b.cx < launchX + 56 || bot.b.bottom > runY + 12) {
      if (bot.b.bottom > runY + 16 && !done()) {
        if (tape.mode !== 'play') {
          yield* bot.lineUp(bot.at(r('rec')) - 30 - bot.n * 18);
          yield* bot.hold(bot.spread(r('rec')), () => tape.mode === 'rec' || done());
          yield* bot.hold(bot.spread(r('fan')), () => tape.mode === 'play' || done());
        }
        yield* bot.go(shaftX - 58 - bot.role * 26, { tol: 10, max: 3 });
        yield* bot.until(() => done() || (tape.mode === 'play' && bot.on(r('fan')) && tape.left > 2.8));
        while (bot.b.bottom > runY + 4 && (bot.on(r('fan')) || done())) {
          if (bot.b.bottom > runY - 10) {
            const d = (shaftX + 12 - bot.role * 8) - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          } else {
            bot.right = true;
          }
          yield;
        }
        if (bot.b.bottom > runY + 16) continue;
      }

      if (bot.b.bottom > runY + 16 && done()) {
        yield* rideShaft(bot, shaftX, runY, runwayX + 24, () => bot.b.bottom <= runY + 4 && bot.b.cx >= runwayX + 8);
        continue;
      }

      if (bot.b.cx < gateX + 22) {
        if (bot.on(r('fan')) && gateSlab.bottom < runY - 64 && (done() || tape.left > 1.0)) {
          bot.right = true;
        } else {
          const waitX = gateX - 30 - bot.role * 24;
          if (bot.b.cx > gateX - 24) bot.left = true;
          else if (Math.abs(waitX - bot.b.cx) > 6) bot.steer(Math.sign(waitX - bot.b.cx));
        }
        yield;
        continue;
      }

      if (incomingBall()) {
        bot.action = true;
      } else if (bot.b.cx >= launchX - 42 && bot.b.cx < launchX + 54) {
        if (done() || bot.role === 0) {
          bot.right = true;
          if (bot.p.grounded && launchX - bot.b.right < 22) bot.jump = true;
          else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        } else {
          bot.right = true;
        }
      } else {
        bot.right = true;
      }
      yield;
    }

    yield* bot.idle(0.1 + bot.role * 0.06);
    yield* bot.go(endX, { through: true });
  },
});

/**
 * 6. Flip Trapeze (Finale): `Flipper({ need: n, emits: flip })`.
 * Sync jump on ground flips TEAL (`flip`) solid -> surge onto Socketed Flush Trampoline Crate #1 (`0 votes!`)
 * onto `4.2t` TEAL Balcony -> Solid Mid-Landing with `EvilLevi` (`rc: n >= 4`) + Socketed Flush Trampoline Crate #2 ->
 * boop Evil Levi & sync jump to flip PINK (`!flip`) solid -> surge onto Crate #2 (`0 votes!`) onto `8.4t` PINK Top Exit Deck!
 */
export const flipTrapeze = (): Room => ({
  lay(b, r) {
    b.uses('stone');
    const crateW = Math.max(100, Math.min(180, b.n * 24));
    const roomStart = b.x, y0 = b.y, y1 = y0 - 4.2 * TILE, y2 = y0 - 8.4 * TILE;

    // Ground staging
    b.sign('GRAND FINALE: TRAPEZE!', 0.4, 3.2);
    b.flatPx(crowd(b.n, 0.8)).flat(1.0);

    // Socketed Flush Trampoline Crate #1 (top flush at y0 -> 0 jumps = 0 Flipper votes!)
    const sock1X = b.x;
    b.sign('FLIP TEAL, NO JUMP!', -0.3, 2.8);
    b.mark(r('c1'));
    b.block(0, -60 / TILE, crateW / TILE, 22);
    b.add(Box, { x: sock1X, y: y0 + 60, w: crateW, h: 60, need: 99, bouncy: true });
    b.gap(crateW / TILE);

    // 4.2t TEAL Balcony (`flip`, one-way) over solid ground floor
    b.add(FlipBlock, { x: sock1X + 0.5 * TILE, y: y1, w: crateW + 3.7 * TILE, h: 22, when: r('flip'), tone: 1, oneWay: true });
    b.flat(4.2);

    // Solid Mid-Landing at 4.2t with EvilLevi (`rc: n >= 4`) + 0.8t solid buffer before Crate #2
    b.rise(4.2).mark(r('mid'));
    b.flatPx(crowd(b.n, 0.5));
    const leviX = b.x;
    b.sign('BOOP -> FLIP PINK!', 1.6, 2.8);
    b.mark(r('levi'));
    b.add(EvilLevi, { x: leviX + 6, to: leviX + 4.4 * TILE - 6, y: y1, startX: leviX + 2.4 * TILE, rc: b.n >= 4, speed: b.n >= 4 ? 116 : 68, lunge: false });
    b.flat(4.4).flat(0.8);

    // Socketed Flush Trampoline Crate #2 (top flush at y1 -> 0 jumps = 0 Flipper votes!)
    const sock2X = b.x;
    b.mark(r('c2'));
    b.block(0, -60 / TILE, crateW / TILE, 22);
    b.add(Box, { x: sock2X, y: y1 + 60, w: crateW, h: 60, need: 99, bouncy: true });
    b.gap(crateW / TILE);

    // 8.4t PINK Top Exit Balcony (`!flip`, one-way) over solid 4.2t floor
    b.add(FlipBlock, { x: sock2X + 0.5 * TILE, y: y2, w: crateW + 3.7 * TILE, h: 22, when: `!${r('flip')}`, tone: 0, oneWay: true });
    b.flat(4.2);

    // Solid 8.4t Top Exit Deck (wide enough for all 7 players to land comfortably!)
    b.rise(4.2).mark(r('top'));
    b.sign('TA-DA!!', 1.4, 2.8);
    const topDeckW = Math.max(3.6 * TILE, crowd(b.n, 1.5));
    b.flatPx(topDeckW).mark(r('end'), -20);

    // Flipper covers everything up to the solid 8.4t Exit Deck (stopping before checkpoint/exit)
    b.add(Flipper, { x: roomStart, y: y0 - 15 * TILE, w: (b.x - roomStart) - topDeckW + 24, h: 17 * TILE, need: b.n, emits: r('flip') });
  },
  *solve(bot, r) {
    const { w } = bot;
    const c1X = bot.at(r('c1')), midX = bot.at(r('mid')), leviX = bot.at(r('levi'));
    const c2X = bot.at(r('c2')), topX = bot.at(r('top')), endX = bot.at(r('end'));
    const y1 = bot.floorAt(r('mid')), y2 = bot.floorAt(r('top'));
    const flipper = w.entities.find((e): e is Flipper => e instanceof Flipper && e.props.emits === r('flip'))!;
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - y1) < 4)!;
    const allOnMid = () => bot.mates.every((p) => p.grounded && p.body.bottom <= y1 + 4 && p.body.cx >= midX + 8);
    const allOnTop = () => bot.mates.every((p) => p.grounded && p.body.bottom <= y2 + 4 && p.body.cx >= topX + 8);

    // Phase 1: Line up tightly before Crate #1 and sync-jump to flip TEAL (`flip`) SOLID!
    yield* bot.lineUp(c1X - 24, undefined, 30);
    while (!(yield* bot.agree(() => bot.on(r('flip'))))) {
      yield* bot.settle();
      yield* bot.sync();
      yield* bot.hop();
      yield* bot.idle(0.28);
    }

    // Phase 2: Surge tightly onto Socketed Flush Crate #1 (0 jumps, 0 votes!) onto 4.2t TEAL Balcony -> Solid Mid-Landing!
    yield* bot.lineUp(c1X - 20, undefined, 30);
    yield* bot.sync();
    while (!allOnMid()) {
      const target = midX + 24 + (bot.n - 1 - bot.role) * 28;
      if (bot.b.bottom <= y1 + 4 && bot.b.cx >= midX + 8) {
        const d = target - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      } else {
        bot.right = true;
      }
      yield;
    }

    // Phase 3: On Solid Mid-Landing! Front player boops Evil Levi (`rc: n >= 4`), while teammates hold Stone safely!
    const speed = levi.props.speed ?? (levi.props.rc ? 116 : 68);
    const margin = levi.props.rc ? 92 : 64;
    const boopWait = leviX + 1.8 * TILE;
    const crate2 = w.entities.find((e): e is Box => e instanceof Box && Math.abs(e.props.x - c2X) < 6)!;

    while (!(yield* bot.agree(() => !bot.on(r('flip')) && !flipper.due && levi.daze > 1.2 && bot.mates.every((p) => p.body.cx < c2X - 10)))) {
      if (bot.role === 0) {
        while (levi.awake) {
          const dist = Math.abs(levi.x - bot.b.cx);
          if (bot.p.grounded) {
            if (bot.b.bottom < y1 - 4) bot.right = true;
            else if (bot.b.cx > c2X - 38) bot.left = true;
            else if (bot.b.cx < leviX + 16) {
              bot.right = true;
              if (bot.p.pushing) bot.jump = true;
            }
            else if (dist < margin && levi.x < c2X - 44) bot.jump = true;
            else if (dist < 46) bot.action = true;
            else {
              const d = boopWait - bot.b.cx;
              if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            }
          } else {
            bot.jump = bot.b.vy < 0;
            const aim = Math.min(c2X - 48, levi.x + levi.dir * speed * (bot.b.vy < 0 ? 0.22 : 0.08));
            const d = aim - bot.b.cx;
            if (Math.abs(d) > 5 && !(Math.abs(d) < 24 && Math.sign(bot.b.vx) === Math.sign(d) && Math.abs(bot.b.vx) > 110)) {
              bot.steer(Math.sign(d));
            }
          }
          yield;
        }
      } else {
        const safeWait = midX + 16 + (bot.n - 1 - bot.role) * 28;
        while (levi.awake) {
          if (bot.p.grounded && bot.b.bottom < y1 - 4) bot.left = true;
          else if (Math.abs(levi.x - bot.b.cx) < 58) bot.action = true;
          else {
            const d = safeWait - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          }
          yield;
        }
      }

      // Evil Levi is dazed! Spread cleanly (30px apart, off any heads, safely left of Crate #2!) and sync-jump if still TEAL!
      const spot2 = c2X - 38 - bot.role * 30;
      const moveUntil = bot.w.time + 1.5;
      while (bot.w.time < moveUntil && (Math.abs(spot2 - bot.b.cx) > 6 || bot.b.bottom < y1 - 4) && levi.daze > 0.6) {
        if (bot.p.grounded && bot.b.bottom < y1 - 4) bot.left = true;
        else bot.steer(Math.sign(spot2 - bot.b.cx));
        yield;
      }
      yield* bot.settle();
      if (yield* bot.agree(() => bot.on(r('flip')) && !flipper.due && bot.mates.every((p) => p.body.cx < c2X - 10))) {
        yield* bot.sync();
        yield* bot.hop();
        yield* bot.idle(0.28);
      } else {
        yield* bot.idle(0.26);
      }
    }

    // Phase 4: PINK (`!flip`) is SOLID and Evil Levi is dazed! Surge onto Crate #2 (0 votes!) onto 8.4t PINK Top Exit Deck!
    yield* bot.sync();
    while (!allOnTop()) {
      const target = endX - 16 - bot.role * 30;
      if (bot.b.bottom <= y2 + 4 && bot.b.cx >= topX + 8) {
        const d = target - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      } else if (bot.b.bottom > y2 + 6 && bot.b.cx > c2X + (crate2.props.w ?? 100) - 4) {
        // Walk back left onto Crate #2 if anyone ever overshot underneath the PINK balcony!
        bot.left = true;
      } else {
        if (levi.awake && Math.abs(levi.x - bot.b.cx) < 48 && bot.b.bottom >= y1 - 4) bot.action = true;
        else bot.right = true;
      }
      yield;
    }
    yield* bot.go(endX, { through: true });
  },
});
