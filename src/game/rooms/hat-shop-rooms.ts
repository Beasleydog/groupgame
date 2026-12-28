import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import type { Power } from '../core/powers.ts';
import { Ball } from '../entities/ball.ts';
import { Blaze } from '../entities/blaze.ts';
import { Box } from '../entities/box.ts';
import { Bramble } from '../entities/bramble.ts';
import { Button } from '../entities/button.ts';
import { Cauldron } from '../entities/cauldron.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Hat } from '../entities/hat.ts';
import { Hoop } from '../entities/hoop.ts';
import { Ice } from '../entities/ice.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Trough } from '../entities/trough.ts';
import { crowd, share } from '../level/scale.ts';
import { bridge, gate } from './parts.ts';
import type { Room } from './room.ts';

const wears = (bot: Bot, kind: Power) => bot.p.power === kind;

/** Bots: look towards x, then use whatever hat we have (or poke a stand). */
function* use(bot: Bot, x: number): Script {
  const s = Math.sign(x - bot.b.cx) || 1;
  while (bot.p.facing !== s) { bot.steer(s); yield; }
  yield* bot.press();
}

/** Bots: go to a hat stand at `standX` and swap until wearing `want`. */
function* swapHat(bot: Bot, standX: number, want: Power): Script {
  const stand = bot.w.entities.find((e): e is Hat => e instanceof Hat && Math.abs(e.props.x - standX) < 4)!;
  while (!wears(bot, want) && stand.state.has === want) {
    yield* bot.go(standX - 16, { tol: 6, max: 4 });
    yield* use(bot, standX);
    yield* bot.idle(0.25);
  }
}

function placeSinkPad(
  b: Parameters<Room['lay']>[0],
  wPx: number,
  emits: string,
  depth: number,
  o: { need?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const x = b.x, y = b.y;
  b.add(SinkPad, { x, y, w: wPx, emits, depth, ...o });
  b.add(Spikes, { x: x + 2, y: y + depth, w: wPx - 4, off: o.until });
  b.block(0, -(depth + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/**
 * Fire Brigade: Water hat at entrance + heavy crate through a low-ceilinged double-Blaze corridor split by a
 * bramble-choked stone island onto a crate-only latch button flush with the exit gate.
 * Fire burns the bramble, Water douses both blazes from the stone island and button, pushers heave the crate.
 */
export const fireBrigade = (): Room => ({
  lay(b, r) {
    const b1W = 4.6, islandW = 1.4, b2W = 4.6, btnW = 2.4;
    const need = b.n <= 3 ? 1 : b.n - 2;
    b.flatPx(crowd(b.n, 0.5)).flat(1.0);
    b.sign('Water on Tap!', -0.4, 3.8);
    b.mark(r('stand')).add(Hat, { x: b.x, y: b.y, kind: 'water' }).flat(1.5);
    b.sign('Douse & Push!', 0.4, 3.8);
    b.mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 60, h: 60, need }).flat(3.8);

    // 2.7t low solid ceiling spanning Blaze 1 -> Stone Island -> Blaze 2 -> Button, flush with exit gate.
    b.block(0, 30, b1W + islandW + b2W + btnW, 30 - 2.7);
    b.mark(r('b1')).add(Blaze, { x: b.x, y: b.y, w: b1W * TILE, out: 3.0 }).flat(b1W);
    b.mark(r('island'), (islandW * TILE) / 2).mark(r('bush')).add(Bramble, { x: b.x, y: b.y, w: 56, h: 108 }).flat(islandW);
    b.mark(r('b2')).add(Blaze, { x: b.x, y: b.y, w: b2W * TILE, out: 3.0 }).flat(b2W);
    b.add(Button, { x: b.x, y: b.y, w: btnW * TILE, emits: r('open'), need: b.n + 1, boxes: true, latch: true });
    b.mark(r('open'), (btnW * TILE) / 2).flat(btnW);
    gate(b, r('open'), r('gate'), { stay: true }).flat(2.5);
  },
  *solve(bot, r) {
    const standX = bot.at(r('stand')), crateStart = bot.at(r('crate')), b1X = bot.at(r('b1'));
    const islandX = bot.at(r('island')), bushX = bot.at(r('bush')), b2X = bot.at(r('b2'));
    const gateX = bot.at(r('gate'));
    const crate = bot.w.entities.find((e): e is Box => e instanceof Box && Math.abs(e.props.x - crateStart) < 4)!.crate;
    const b1 = bot.w.entities.find((e): e is Blaze => e instanceof Blaze && Math.abs(e.props.x - b1X) < 4)!;
    const b2 = bot.w.entities.find((e): e is Blaze => e instanceof Blaze && Math.abs(e.props.x - b2X) < 4)!;
    const bush = bot.w.entities.find((e): e is Bramble => e instanceof Bramble && Math.abs(e.props.x - bushX) < 4)!;
    const open = () => bot.on(r('open'));

    // Pick roles cleanly before lining up: whoever has fire keeps fire; first hatless player takes water.
    const roles = yield* bot.decide(() => {
      const fireSlot = bot.w.players.find((p) => p.power === 'fire')?.slot ?? bot.w.players[bot.n - 1].slot;
      const waterSlot = bot.w.players.find((p) => p.power === 'water')?.slot
        ?? [...bot.w.players].reverse().find((p) => p.slot !== fireSlot && !p.power)?.slot
        ?? bot.w.players.find((p) => p.slot !== fireSlot)!.slot;
      const pushSlots = bot.n === 2
        ? [fireSlot]
        : bot.w.players.filter((p) => p.slot !== fireSlot && p.slot !== waterSlot).map((p) => p.slot).reverse();
      return { fireSlot, waterSlot, pushSlots };
    });

    const { fireSlot, waterSlot, pushSlots } = roles;
    const isFire = bot.slot === fireSlot, isWater = bot.slot === waterSlot;
    const pushIdx = pushSlots.indexOf(bot.slot);
    const fireP = bot.w.players[fireSlot], waterP = bot.w.players[waterSlot];

    // Order queue so Water & Fire are at the front, pushers neatly behind the crate.
    const order = [waterSlot, fireSlot, ...pushSlots.filter((s) => s !== fireSlot && s !== waterSlot)];
    yield* bot.lineUp(standX - 18, order);

    if (isWater) {
      yield* swapHat(bot, standX, 'water');
      // Hop over the crate onto the open floor right of the crate (safely left of Blaze 1!).
      yield* bot.go(crate.right + 30, { tol: 8, max: 5 });
      yield* bot.go(b1X - 24, { tol: 6, max: 3 });
      while (!bush.state.gone || (bot.n === 2 && fireP.body.right > b1X - 12)) {
        if (b1.left < 1.3) yield* use(bot, b1X + 40);
        yield;
      }
      // Fresh splash on Blaze 1, then run onto the Stone Island and immediately douse Blaze 2 for Fire!
      yield* use(bot, b1X + 40);
      yield* bot.go(islandX - 4, { tol: 6, max: 4 });
      yield* use(bot, b2X + 40);
      // On the Stone Island: keep Blaze 1 (left) and Blaze 2 (right) doused until crate nears the island.
      while (!open() && crate.right < bushX - 30) {
        if (b1.left < 1.8) { yield* use(bot, b1X); yield* bot.idle(0.15); }
        else if (b2.left < 1.8) { yield* use(bot, b2X + 40); yield* bot.idle(0.15); }
        else yield;
      }
      if (!open()) {
        // Top off Blaze 1 AND Blaze 2 so the whole pusher train clears Blaze 1 safely while Water moves to Button.
        yield* use(bot, b1X);
        yield* bot.idle(0.48);
        yield* use(bot, b2X + 40);
        yield* bot.go(gateX - 54, { tol: 8, max: 4 });
        while (!open()) {
          if (b2.left < 1.6) yield* use(bot, b2X);
          yield;
        }
      }
      yield* bot.idle(0.3);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    if (isFire) {
      yield* bot.until(() => waterP.power === 'water' && waterP.body.x > crate.right + 10);
      yield* bot.go(crate.right + 24, { tol: 8, max: 5 });
      yield* bot.until(() => b1.left > 1.8);
      // Run across doused Blaze 1 to the Bramble and light it!
      yield* bot.go(bushX - 30, { tol: 6, max: 4 });
      while (!bush.state.lit) {
        if (b1.left < 0.7 && bot.b.right > b1X && bot.b.x < bushX) yield;
        else { yield* use(bot, bushX + 20); yield* bot.idle(0.45); }
      }
      if (bot.n === 2) {
        // 2p: Fire returns behind the crate to push it through!
        yield* bot.until(() => b1.left > 1.5);
        yield* bot.go(crate.x - 24, { tol: 8, max: 5 });
        yield* bot.until(() => bush.state.gone && waterP.body.cx >= bushX - 10 && b1.left > 1.8);
        while (!open()) {
          const safeAhead = (bot.b.right < b1X - 4 || bot.b.x > bushX + 4 || b1.left > 0.2)
            && (bot.b.right < b2X - 4 || b2.left > 0.2);
          if (safeAhead) bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
          yield;
        }
      } else {
        // 3–7p: wait right beside the island until Water douses Blaze 2, then sprint straight to the exit gate!
        yield* bot.until(() => bush.state.gone && b2.left > 1.8);
        yield* bot.go(gateX - 24, { tol: 6, max: 5 });
        yield* bot.until(open);
      }
      yield* bot.idle(0.3);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    // Pushers (3–7p): stay well clear behind crate until Water & Fire have hopped over it, then push once Water is on Island!
    const stageX = crateStart - 56 - pushIdx * 32;
    yield* bot.hold(stageX, () => bush.state.gone && waterP.body.cx >= bushX - 10 && b1.left > 2.0);
    while (!open()) {
      if (bot.b.right < crate.x + 4) bot.right = true;
      else bot.left = true;
      yield;
    }
    yield* bot.idle(0.25 + pushIdx * 0.08);
    yield* bot.go(gateX + 56, { through: true });
  },
});

/**
 * Sky Serve: Roll the heavy beach ball to the tee, push a Trampoline Crate flush against the pit-edge curb,
 * hold the hydraulic SinkPad (4–7p) to slide back the hoop lid, and Wind-blow the ball off the Trampoline Crate
 * into the sky Hoop!
 */
export const skyServe = (): Room => {
  // Exact tick-verified Wind -> Trampoline Crate -> Sky Hoop coordinates:
  // BLOW hits crate top (h=60) at dx=373; post-bounce arc swishes Hoop (y=floor-240, w=130) at dx=373+230=603.
  const SIZE = 52, RING = 130, HIGH = 240, BOUNCE_DX = 373, HOOP_DX = 230, PIT = 7.5;
  const CRATE_W = 96, CRATE_H = 60, CURB_W = 16;
  return {
    lay(b, r) {
      b.uses('hat');
      const hasLid = b.n >= 4;
      const crateNeed = b.n <= 3 ? 1 : share(b.n - 2, 0.6);

      b.flatPx(crowd(b.n, 0.5)).flat(1.0).mark(r('ball'));
      const ballX = b.x, floor = b.y;
      b.flat(3.6).mark(r('tee'));
      const teeX = b.x;
      b.sign('Fore!!', -0.4, 3.6);

      b.add(Ball, { x: ballX + SIZE / 2, y: floor, size: SIZE, need: share(b.n, 0.5), tee: teeX });

      if (hasLid) {
        // Placed 3.4t right of tee so Wind's 190px gust from tee-74 (+116px) never hits the SinkPad operator!
        b.flat(3.4);
        b.sign('Hold Lid!', -0.3, 3.6);
        b.mark(r('sink'), 32);
        placeSinkPad(b, 64, r('lid'), 84, { need: 1, sinkSpeed: 30, perRider: 12, riseSpeed: 140, linger: 0.75, until: r('in') });
      }
      // Trampoline Crate starts well left of bounce point (dx=208..304 vs bounce=373) so it MUST be pushed to curb!
      const crateStartX = teeX + 208;
      b.flatPx(crateStartX - b.x);
      b.mark(r('crate')).add(Box, { x: b.x, y: floor, w: CRATE_W, h: CRATE_H, need: crateNeed, bouncy: true });

      const curbX = teeX + BOUNCE_DX + CRATE_W / 2;
      b.flatPx(curbX - b.x);
      b.mark(r('curb')).block(0, CURB_W / TILE, CURB_W / TILE, CURB_W / TILE).flatPx(CURB_W);

      b.mark(r('pit'));
      bridge(b, PIT, r('in'), { stay: true });
      b.mark(r('far'));

      const hoopX = teeX + BOUNCE_DX + HOOP_DX - RING / 2, hoopY = floor - HIGH;
      b.add(Hoop, { x: hoopX, y: hoopY, w: RING, board: 78, emits: r('in') });
      if (hasLid) {
        b.add(Mover, { x: hoopX - 6, y: hoopY - 22, w: RING + 12, h: 18, dy: -140, when: `${r('lid')} | ${r('in')}`, speed: 650, returnSpeed: 500, look: 'gate' });
      }

      b.sign('Swish!', 0.2, 3.6).flat(1.2);
      gate(b, r('in'), r('gate'), { stay: true }).flat(2.5);
    },
    *solve(bot, r) {
      const hasLid = bot.n >= 4;
      const ballStart = bot.at(r('ball')), teeX = bot.at(r('tee')), crateStart = bot.at(r('crate'));
      const curbX = bot.at(r('curb')), pitX = bot.at(r('pit')), farX = bot.at(r('far')), gateX = bot.at(r('gate'));
      const floor = bot.floorAt(r('tee'));

      const ball = bot.w.entities.find((e): e is Ball => e instanceof Ball && e.props.tee === teeX)!;
      const crate = bot.w.entities.find((e): e is Box => e instanceof Box && Math.abs(e.props.x - crateStart) < 4)!.crate;
      const sink = hasLid ? bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('lid'))! : null;
      const lidSlab = hasLid ? bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === `${r('lid')} | ${r('in')}`)!.slab : null;
      const bridgeSlab = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('in') && e.props.look === 'platform')!.slab;
      const scored = () => bot.on(r('in'));
      const crateSet = () => curbX - crate.right <= 2;

      const roles = yield* bot.decide(() => {
        const windSlot = bot.w.players.find((p) => p.power === 'wind')?.slot ?? bot.w.players[bot.n - 1].slot;
        const others = bot.w.players.filter((p) => p.slot !== windSlot).map((p) => p.slot).reverse();
        const padSlot = hasLid ? others[0] : -1;
        const pushSlots = hasLid ? others.slice(1) : others;
        return { windSlot, padSlot, pushSlots };
      });

      const { windSlot, padSlot, pushSlots } = roles;
      const isWind = bot.slot === windSlot, isPad = bot.slot === padSlot;
      const pushIdx = pushSlots.indexOf(bot.slot);
      const allNonWind = bot.w.players.filter((p) => p.slot !== windSlot);

      yield* bot.lineUp(ballStart - 16);

      // Phase 1: Roll heavy beach ball onto tee together.
      while (!ball.state.teed) {
        const d = ball.skin.x - bot.b.right;
        if (d > -4) bot.right = true;
        else bot.left = true;
        yield;
      }

      // Phase 2: Push Trampoline Crate flush against the pit-edge curb.
      if (isWind) {
        // Wind stages behind tee while crate gets positioned.
        yield* bot.go(teeX - 74, { tol: 8, max: 4 });
        yield* bot.until(() => crateSet() || scored());
        // Shoot once crate is flush, everybody is clear of the ball's flight path, and hoop lid (4–7p) is open!
        while (!scored()) {
          if (Math.abs(bot.b.cx - (teeX - 74)) > 8) yield* bot.go(teeX - 74, { tol: 6, max: 2 });
          const clear = bot.w.players.every((p) => p === bot.p || p.body.right < teeX - 88 || p.body.x > teeX + 60);
          const lidReady = !hasLid || (bot.on(r('lid')) && lidSlab!.y <= floor - HIGH - 150 && sink!.sunk < 0.35);
          if (clear && lidReady && crateSet() && ball.resting && Math.abs(ball.skin.cx - teeX) < 8 && bot.w.physics.groundUnder(ball.skin)) {
            yield* use(bot, teeX);
            yield* bot.idle(2.0);
          }
          yield;
        }
      } else if (isPad) {
        // 4–7p SinkPad operator: wait LEFT of Wind until pushers finish positioning the crate & retreat, then run SinkPad!
        const stageX = teeX - 116;
        const safeX = sink!.props.x - 24;
        const padCx = sink!.props.x + sink!.width / 2;
        const pushersClear = () => pushSlots.every((s) => bot.w.players[s].body.right < teeX - 82);
        yield* bot.go(stageX, { tol: 8, max: 4 });
        yield* bot.hold(stageX, () => (crateSet() && pushersClear()) || scored());
        if (!scored()) yield* bot.go(safeX, { tol: 8, max: 4 });
        let resting = false;
        while (!scored()) {
          if (sink!.sunk > 0.65) resting = true;
          if (resting && sink!.sunk < 0.14) resting = false;
          const wantOn = !resting;
          const dest = wantOn ? padCx : safeX;
          const d = dest - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (!wantOn && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
        if (bot.b.bottom > floor + 2) yield* bot.hopTo(safeX);
      } else {
        // Crate pushers: hop cleanly past the teed ball first (spaced out so nobody hops onto the bouncy crate!),
        // then lean right together to push Trampoline Crate flush against the curb, then retreat left of tee!
        const waitX = teeX - 148 - pushIdx * 32;
        const pastTeeX = teeX + 100 - pushIdx * 28;
        yield* bot.go(pastTeeX, { tol: 12, max: 5 });
        while (!crateSet() && !scored()) {
          if (bot.b.right < crate.x + 4) bot.right = true;
          else bot.left = true;
          yield;
        }
        if (!scored()) {
          yield* bot.go(waitX, { tol: 10, max: 5 });
          yield* bot.hold(waitX, scored);
        }
      }

      // Phase 3: Wait for bridge to dock, then bounce over the Trampoline Crate onto the bridge and out the gate!
      yield* bot.until(() => scored() && bridgeSlab.x >= pitX - 4);
      yield* bot.idle(0.15 + bot.role * 0.24);
      // Cross the bouncy crate smoothly: toggle jump cleanly when approaching crate, then sail onto the bridge!
      let hopTick = 0;
      while (bot.b.cx < farX + 10) {
        if (bot.b.cx >= curbX + 10) {
          bot.right = true;
          yield;
        } else if (!bot.p.grounded) {
          bot.right = true;
          bot.jump = bot.b.vy < 0;
          yield;
        } else if (bot.b.right >= crate.x - 24) {
          bot.right = true;
          bot.jump = hopTick++ % 4 === 0;
          yield;
        } else {
          hopTick = 0;
          bot.right = true;
          yield;
        }
      }
      yield* bot.go(gateX + 56, { through: true });
      void allNonWind;
    },
  };
};

/**
 * Dog Wash: Placed after hatsOff() with Water + Spark stands at entrance.
 * Water hoses Evil Levi into the fiery right-corner pad (need: 2); Spark zaps him for an 8.4s super-daze
 * (normal 4.2s boop is too short for the recessed slow bridge under the 2.8t roof!).
 * Far side: Water + Spark power the Trough, and at 4–7p teammates stack onto a 3.0t one-way balcony!
 */
export const dogWash = (): Room => {
  const YARD = 5.0, PIT = 7.0, RECESS = 160, BRIDGE_SPEED = 74;
  return {
    lay(b, r) {
      const hasBalc = b.n >= 4;
      const balcNeed = b.n >= 5 ? 2 : 1;
      const balcW = 3.6, balcBtnW = balcNeed >= 2 ? 84 : 52;

      b.flatPx(crowd(b.n, 0.5)).flat(0.8);
      b.sign('Dog Wash!', -0.2, 3.8);
      b.mark(r('waterStand')).add(Hat, { x: b.x, y: b.y, kind: 'water' }).flat(1.6);
      b.mark(r('sparkStand')).add(Hat, { x: b.x, y: b.y, kind: 'spark' }).flat(1.6);

      // 5.0t yard with Evil Levi (no lunge) + right-corner Button(need: 2) covered by Blaze(out: 2.3).
      const yardX = b.x, yardW = YARD * TILE, floor = b.y;
      const padW = 68, padX = yardX + yardW - padW;
      b.mark(r('yard'));
      b.sign('Sit, Levi!', 1.2, 3.8);
      b.add(EvilLevi, { x: yardX, to: yardX + yardW, y: floor, startX: yardX + 2.2 * TILE, lunge: false, speed: 64 });
      b.add(Button, { x: padX, y: floor, w: padW, need: 2, emits: r('pad'), until: r('on') });
      b.mark(r('pad'), yardW - padW / 2);
      b.add(Blaze, { x: padX, y: floor, w: padW, out: 2.3 });
      b.mark(r('blaze'), yardW - padW);
      b.flat(YARD);

      // 7.0t pit under 2.8t solid roof with slow recessed Mover bridge (extend = 5.95s > 4.2s normal boop!).
      const pitX = b.x, pitW = PIT * TILE;
      b.mark(r('pit'));
      b.block(0, 30, PIT, 30 - 2.8);
      b.add(Mover, {
        x: pitX - pitW - RECESS, y: floor + 1, w: pitW, h: 22, dx: pitW + RECESS,
        when: `${r('pad')} | ${r('on')}`, speed: BRIDGE_SPEED, returnSpeed: 420, slick: true, look: 'platform',
      });
      b.gap(PIT).mark(r('far'));

      // Far side: Trough(w: 220, emits: on) + optional 3.0t one-way balcony (right of Trough inlet!) at 4–7p + exit gate.
      b.flat(1.0);
      b.sign(hasBalc ? 'VIP Dog Wash!' : 'Shockingly Clean!', 0.4, hasBalc ? 5.2 : 3.6);
      b.mark(r('gutter')).add(Trough, { x: b.x, y: floor, w: 220, emits: r('on') });
      if (hasBalc) {
        b.uses('stack');
        b.block(2.0, 3.0, balcW, 0.45, true);
        const btnX = b.x + Math.round((2.0 + balcW / 2) * TILE - balcBtnW / 2);
        b.add(Button, { x: btnX, y: floor - 3.0 * TILE, w: balcBtnW, need: balcNeed, emits: r('balc') });
        b.mark(r('balc'), btnX - b.x + balcBtnW / 2);
      }
      b.flatPx(220).flat(1.6);
      gate(b, hasBalc ? `${r('on')} & ${r('balc')}` : r('on'), r('gate'), { stay: true });
      // Soapy freshly-mopped Dog Wash exit slide!
      b.sign('Wet Floor!', 0.4, 3.4);
      b.add(Ice, { x: b.x + 8, y: b.y, w: 2.2 * TILE });
      b.flat(2.5);
    },
    *solve(bot, r) {
      const hasBalc = bot.n >= 4;
      const balcNeed = bot.n >= 5 ? 2 : 1;
      const waterStand = bot.at(r('waterStand')), sparkStand = bot.at(r('sparkStand'));
      const yardX = bot.at(r('yard')), padX = bot.at(r('pad')), blazeX = bot.at(r('blaze'));
      const pitX = bot.at(r('pit')), farX = bot.at(r('far')), gutterX = bot.at(r('gutter')), gateX = bot.at(r('gate'));
      const floor = bot.floorAt(r('yard'));
      const balcX = hasBalc ? bot.at(r('balc')) : 0;

      const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.x - yardX) < 4)!;
      const blaze = bot.w.entities.find((e): e is Blaze => e instanceof Blaze && Math.abs(e.props.x - blazeX) < 4)!;
      const bridgeSlab = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === `${r('pad')} | ${r('on')}`)!.slab;
      const trough = bot.w.entities.find((e): e is Trough => e instanceof Trough && e.props.emits === r('on'))!;
      const exitGate = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - (gateX - 16)) < 4)!;

      const wired = () => bot.on(r('on'));
      const gateOpen = () => exitGate.state.gone;

      yield* bot.lineUp(waterStand - 18);

      // Roles: role 0 = Water, role 1 = Spark, role 2 = balcony base (4–7p), roles 3..(2+balcNeed) = balcony climbers.
      const isWater = bot.role === 0, isSpark = bot.role === 1;
      const waterP = bot.w.players[bot.n - 1], sparkP = bot.w.players[bot.n - 2];

      // Phase 1: Equip Water & Spark hats; everyone else waits safely left of Spark's stand (never near Evil Levi!).
      if (isWater) {
        yield* swapHat(bot, waterStand, 'water');
      } else if (isSpark) {
        yield* bot.until(() => waterP.power === 'water');
        yield* swapHat(bot, sparkStand, 'spark');
      } else {
        yield* bot.hold(sparkStand - 24 - (bot.role - 2) * 30, () => waterP.power === 'water' && sparkP.power === 'spark');
      }
      yield* bot.sync();

      // Phase 2: Water hoses Levi onto the corner pad; Spark zaps him for 8.4s super-daze; everyone crosses slow bridge!
      const bridgeReady = () => bridgeSlab.right >= pitX + 150 && (levi.daze > 1.8 || wired());
      if (isWater) {
        // Hose Levi rightward until he sits dizzy on the corner pad!
        while (!(levi.x >= padX - 20 && levi.daze > 0)) {
          const target = Math.max(yardX - 24, Math.min(blazeX - 58, levi.x - 86));
          if (Math.abs(bot.b.cx - target) > 10) yield* bot.go(target, { tol: 8, max: 1.5 });
          yield* use(bot, levi.x + 20);
          yield* bot.idle(0.45);
        }
        // Step back to blazeX - 112 (130px Water reach hits Blaze at blazeX..blazeX+18 WITHOUT touching Levi at blazeX+24!)
        yield* bot.go(blazeX - 112, { tol: 6, max: 3 });
        yield* bot.until(() => levi.daze >= 5.0 && sparkP.body.cx < blazeX - 125);
        while (!bridgeReady()) {
          if (levi.x < padX - 20 || levi.daze <= 0.1) {
            const target = Math.max(yardX - 24, Math.min(blazeX - 58, levi.x - 86));
            yield* bot.go(target, { tol: 8, max: 1.5 });
            yield* use(bot, levi.x + 20);
            yield* bot.idle(0.45);
          } else yield;
        }
        // Douse Blaze from blazeX - 112 so we NEVER overwrite Spark's 8.4s super-daze on Levi!
        yield* use(bot, blazeX + 10);
      } else if (isSpark) {
        yield* bot.go(yardX - 30, { tol: 8, max: 3 });
        yield* bot.until(() => levi.x >= padX - 22 && levi.daze > 0 && waterP.body.cx < blazeX - 102);
        // Step safely left of Blaze (blazeX - 30: toes stay 16px clear of Blaze, 84px reach easily hits Levi!) and ZAP!
        yield* bot.go(blazeX - 30, { tol: 4, max: 3 });
        while (levi.daze < 5.0) {
          yield* use(bot, levi.x + 20);
          yield* bot.idle(0.45);
        }
        // Retreat behind Water (blazeX - 144) so Water has a clear line of sight to douse Blaze!
        yield* bot.go(blazeX - 144, { tol: 8, max: 3 });
        yield* bot.hold(blazeX - 144, () => bridgeReady() && blaze.left > 1.4);
      } else {
        const waitX = Math.max(waterStand - 30 - (bot.role - 2) * 29, blazeX - 174 - (bot.role - 2) * 29);
        yield* bot.hold(waitX, () => bridgeReady() && blaze.left > 1.4);
      }

      // Walk smoothly out onto the extending bridge (braking cleanly before the moving nose!) and across to the far side!
      while (bot.b.x < farX + 4) {
        const docked = bridgeSlab.right >= farX - 2;
        const maxSafe = bridgeSlab.right - 36;
        const want = docked ? farX + 36 : Math.min(farX + 36, Math.max(blazeX - 24, maxSafe));
        const d = want - bot.b.cx;
        if (docked) bot.right = true;
        else if (d > 6 && !(d < 34 && bot.b.vx > 80)) bot.right = true;
        else if (d < -10) bot.left = true;
        yield;
      }

      // Phase 3: Far side — Water + Spark clear the bridge exit completely, wire the Trough, then wait by the gate!
      if (isWater) {
        yield* bot.go(gutterX + 68, { tol: 8, max: 4 });
        while (!wired()) {
          if (trough.wet < 2.5) yield* use(bot, gutterX + 120);
          else break;
          yield* bot.idle(0.25);
        }
        yield* bot.go(gateX - 24, { tol: 8, max: 4 });
        yield* bot.until(gateOpen);
      } else if (isSpark) {
        yield* bot.go(gutterX + 34, { tol: 8, max: 4 });
        while (!wired()) {
          if (trough.wet > 0.4) yield* use(bot, gutterX + 120);
          yield* bot.idle(0.25);
        }
        yield* bot.go(gateX - 54, { tol: 8, max: 4 });
        yield* bot.until(gateOpen);
      } else if (hasBalc) {
        const baseSlot = bot.n - 1 - 2; // role 2
        const baseX = balcX - 22;
        const balcY = floor - 3.0 * TILE;
        const isBase = bot.role === 2;
        const climbIdx = bot.role - 3; // 0..balcNeed-1
        const isClimber = climbIdx >= 0 && climbIdx < balcNeed;

        if (isBase) {
          yield* bot.go(baseX, { tol: 4, max: 4 });
          yield* bot.hold(baseX, gateOpen);
        } else if (isClimber) {
          const baseP = bot.w.players[baseSlot];
          const mySpot = balcX + (balcNeed === 1 ? 0 : (climbIdx === 0 ? 18 : -18));
          yield* bot.go(baseX - 48 - climbIdx * 30, { tol: 8, max: 4 });
          yield* bot.until(() => (baseP.grounded && Math.abs(baseP.body.cx - baseX) < 10) || gateOpen());
          if (climbIdx > 0) {
            const firstClimber = bot.w.players[bot.n - 1 - 3];
            yield* bot.until(() => firstClimber.body.bottom <= balcY + 4 || gateOpen());
          }
          while (!gateOpen()) {
            if (bot.b.bottom > balcY + 6) {
              yield* bot.mount(baseSlot);
              if (bot.b.bottom <= floor - PLAYER.h + 2) {
                yield* bot.hopTo(mySpot);
                bot.perched = true;
              }
            } else {
              const d = mySpot - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
              yield;
            }
          }
          bot.perched = false;
        } else {
          // Extra players (6–7p) walk past bridge exit and park cleanly at farX + 26 + extraIdx * 28 (left of climbers)!
          const extraIdx = bot.role - 3 - balcNeed;
          yield* bot.go(farX + 24 + extraIdx * 28, { tol: 10, max: 5 });
          yield* bot.hold(farX + 24 + extraIdx * 28, gateOpen);
        }
      }

      yield* bot.idle(0.2 + bot.role * 0.08);
      yield* bot.go(gateX + 56, { through: true });
    },
  };
};

/**
 * Full Wardrobe (Grand Finale — ALL 4 HATS!):
 * Entering with Water + Spark, Fire stand at entrance + 8.2t Cauldron lifting to an 8.2t Balcony directly OVER
 * a 2.7t-ceiling Lower Gauntlet (Blaze + RC-Car Evil Levi + Bramble + 1.2t gap + Trough).
 * Upper Balcony: Wind stand + heavy Ball + Hoop(hoop) + wire-gated Drop-Hatch.
 * At 2–3p, players swap cleanly through all 4 hats; at 4–7p, Upper Crew scores Hoop in parallel while
 * Water + Fire + Spark clear the Lower Gauntlet!
 */
export const fullWardrobe = (): Room => {
  const UP = 8.2, CAULD_W = 4.0, SIZE = 52, RING = 130, HOOP_HIGH = 80, BLOW_FAR = 384;
  return {
    lay(b, r) {
      const ballNeed = b.n <= 3 ? 1 : Math.max(1, b.n - 3);
      b.flatPx(crowd(b.n, 0.5)).flat(1.0);
      b.sign('Full Wardrobe!', -0.4, 3.8);
      b.mark(r('fireStand')).add(Hat, { x: b.x, y: b.y, kind: 'fire' }).flat(1.5);

      // 8.2t Cauldron (328px, 7p tower-proof!) + 1.6t safe buffer before Blaze so Water stands outside steam!
      b.sign('Steam Lift!', 0.6, 3.6);
      b.mark(r('pot'), (CAULD_W * TILE) / 2);
      b.add(Cauldron, { x: b.x, y: b.y, w: CAULD_W * TILE, up: UP * TILE }).flat(CAULD_W).flat(1.6);

      const gauntX = b.x, floor = b.y, balcY = floor - UP * TILE;
      b.mark(r('gaunt'));

      // Upper Balcony directly OVER the Lower Gauntlet:
      // - 2.2t one-way landing lip extending left over the buffer & right side of Cauldron
      // - 15.0t solid deck (bottom at 2.7t = low roof over Blaze/RC-Levi/Bramble/Trough, top at 8.2t = Balcony floor!)
      // - 2.0t Drop-Hatch at [15.0t..17.0t] opening when `wire` is ON so nobody can skip the Lower Gauntlet!
      b.block(-2.2, UP, 2.2, 0.45, true);
      b.block(0, UP, 15.0, UP - 2.7);
      b.add(Mover, {
        x: gauntX + 15.0 * TILE, y: balcY, w: 2.0 * TILE, h: 18, dx: -2.0 * TILE,
        when: r('wire'), stay: true, speed: 500, look: 'gate',
      });
      b.mark(r('hatch'), 16.0 * TILE);
      // Runway Spotlight: once Lower Crew wires the Trough, the Drop-Hatch illuminates with slow-mo low-G!
      b.add(MoonZone, {
        x: gauntX + 14.8 * TILE, y: balcY - 88, w: 2.4 * TILE, h: UP * TILE + 88,
        gravity: 0.45, when: r('wire'),
      });
      b.sign('VIP Loft!', 1.2, UP + 3.6);
      b.sign('Drop In!', 15.2, UP + 3.4);

      // Upper Balcony contents: Wind stand + Ball(need) + Hoop(emits: hoop)
      const windX = gauntX + 0.8 * TILE;
      const ballX = gauntX + 4.0 * TILE;
      const teeX = gauntX + 5.6 * TILE;
      const hoopX = teeX + BLOW_FAR - RING / 2;
      b.mark(r('windStand'), windX - gauntX);
      b.mark(r('ball'), ballX - gauntX);
      b.mark(r('tee'), teeX - gauntX);
      b.add(Hat, { x: windX, y: balcY, kind: 'wind' });
      b.add(Ball, { x: ballX, y: balcY, size: SIZE, need: ballNeed, tee: teeX });
      b.add(Hoop, { x: hoopX, y: balcY - HOOP_HIGH, w: RING, board: 78, emits: r('hoop') });

      // Lower Gauntlet under 2.7t roof: Blaze(4.5t) + RC-Car EvilLevi(3.0t) + Bramble(60x108) + 1.2t gap + Trough(5.5t)
      b.mark(r('blaze')).add(Blaze, { x: b.x, y: floor, w: 4.5 * TILE, out: 3.0 }).flat(4.5);
      b.mark(r('levi'), 1.5 * TILE).add(EvilLevi, { x: b.x, y: floor, to: b.x + 3.0 * TILE, rc: true }).flat(3.0);
      b.mark(r('bush')).add(Bramble, { x: b.x, y: floor, w: 60, h: 108 }).flat(1.5);
      b.mark(r('gap')).gap(1.2);
      b.flat(0.8);
      b.mark(r('gutter')).add(Trough, { x: b.x, y: floor, w: 5.5 * TILE, emits: r('wire') }).flat(6.0);

      // Exit Gate: requires BOTH Upper Hoop AND Lower Live Wire!
      gate(b, `${r('hoop')} & ${r('wire')}`, r('gate'), { stay: true });
      b.sign('Strike a Pose!', 0.3, 3.4).flat(2.5);
    },
    *solve(bot, r) {
      const fireStand = bot.at(r('fireStand')), potX = bot.at(r('pot')), gauntX = bot.at(r('gaunt'));
      const windStand = bot.at(r('windStand')), ballStart = bot.at(r('ball')), teeX = bot.at(r('tee'));
      const hatchX = bot.at(r('hatch')), blazeX = bot.at(r('blaze')), bushX = bot.at(r('bush'));
      const gapX = bot.at(r('gap')), gutterX = bot.at(r('gutter')), gateX = bot.at(r('gate'));
      const floor = bot.floorAt(r('pot')), balcY = floor - UP * TILE;

      const pot = bot.w.entities.find((e): e is Cauldron => e instanceof Cauldron && Math.abs(e.props.x + e.props.w / 2 - potX) < 4)!;
      const ball = bot.w.entities.find((e): e is Ball => e instanceof Ball && e.props.tee === teeX)!;
      const blaze = bot.w.entities.find((e): e is Blaze => e instanceof Blaze && Math.abs(e.props.x - blazeX) < 4)!;
      const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.x - (blazeX + 4.5 * TILE)) < 4)!;
      const bush = bot.w.entities.find((e): e is Bramble => e instanceof Bramble && Math.abs(e.props.x - bushX) < 4)!;
      const trough = bot.w.entities.find((e): e is Trough => e instanceof Trough && e.props.emits === r('wire'))!;
      const hatch = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('wire'))!.slab;

      const hoopDone = () => bot.on(r('hoop'));
      const wireDone = () => bot.on(r('wire'));
      const allDone = () => bot.on(`${r('hoop')} & ${r('wire')}`);
      const onBalc = (p = bot.p) => p.body.bottom <= balcY + 6 && p.body.cx >= gauntX - 24;

      // Helper to float up the Cauldron steam onto the 8.2t Balcony.
      const rideSteamUp = function* (landX: number): Script {
        while (!onBalc()) {
          if (pot.steam || !bot.p.grounded) {
            if (bot.b.bottom < balcY + 12) bot.right = true;
            else {
              const d = potX - bot.b.cx;
              if (Math.abs(d) > 10) bot.steer(Math.sign(d));
            }
          } else {
            const d = potX - bot.b.cx;
            if (Math.abs(d) > 10) bot.steer(Math.sign(d));
          }
          yield;
        }
        yield* bot.go(landX, { tol: 10, max: 3 });
      };

      // Assign roles cleanly based on current hats!
      const roles = yield* bot.decide(() => {
        const waterSlot = bot.w.players.find((p) => p.power === 'water')?.slot ?? bot.w.players[bot.n - 1].slot;
        const sparkSlot = bot.w.players.find((p) => p.power === 'spark')?.slot
          ?? bot.w.players.find((p) => p.slot !== waterSlot)!.slot;
        const free = bot.w.players.filter((p) => p.slot !== waterSlot && p.slot !== sparkSlot).map((p) => p.slot).reverse();
        // At 2p: sparkSlot swaps spark -> fire -> wind -> fire -> spark!
        // At 3p: free[0] takes fire -> rides up -> swaps fire -> wind -> fire -> clears lower!
        // At 4–7p: free[0] takes fire (stays lower), free.slice(1) ride up to Upper Balcony!
        const fireSlot = bot.n === 2 ? sparkSlot : free[0];
        const upperSlots = bot.n <= 3 ? [fireSlot] : free.slice(1);
        return { waterSlot, sparkSlot, fireSlot, upperSlots };
      });

      const { waterSlot, sparkSlot, fireSlot, upperSlots } = roles;
      const fireP = bot.w.players[fireSlot];
      const isWater = bot.slot === waterSlot, isFire = bot.slot === fireSlot;
      const upperIdx = upperSlots.indexOf(bot.slot);
      const isUpper = upperIdx >= 0;

      yield* bot.lineUp(fireStand - 18);

      // --- 2p & 3p FLOW (sequential balcony then lower gauntlet) ---
      if (bot.n <= 3) {
        // Step 1: Fire takes Fire hat (at 2p, Spark swaps spark -> fire at entrance stand).
        if (isFire) {
          yield* swapHat(bot, fireStand, 'fire');
          yield* bot.go(potX, { tol: 8, max: 4 });
        } else if (isWater) {
          // Water stands safely LEFT of the Cauldron grate (outside steam, still within Water's 130px reach of pot!).
          yield* bot.go(pot.props.x - 18, { tol: 8, max: 4 });
        } else {
          // 3p Spark waits left of Fire stand until Upper Balcony is scored!
          yield* bot.go(fireStand - 44, { tol: 8, max: 4 });
        }

        // Step 2: Boil Cauldron and send Fire up to the 8.2t Balcony to score Hoop!
        if (isFire) {
          while (!onBalc()) {
            if (!pot.steam) {
              if (Math.abs(bot.b.cx - potX) > 10) yield* bot.go(potX, { tol: 8, max: 2 });
              if (!pot.hot) { yield* use(bot, potX + 20); yield* bot.idle(0.35); }
              else yield;
            } else {
              yield* rideSteamUp(windStand + 20);
            }
          }
          // On Balcony: swap fire -> wind, roll ball to tee, blow into Hoop, swap wind -> fire, drop down Cauldron!
          yield* swapHat(bot, windStand, 'wind');
          yield* bot.go(ballStart - 34, { tol: 8, max: 4 });
          while (!ball.state.teed) {
            if (ball.skin.x - bot.b.right > -4) bot.right = true;
            else bot.left = true;
            yield;
          }
          while (!hoopDone()) {
            yield* bot.go(teeX - 74, { tol: 8, max: 3 });
            if (ball.resting && Math.abs(ball.skin.cx - teeX) < 8 && bot.w.physics.groundUnder(ball.skin)) {
              yield* use(bot, teeX);
              yield* bot.idle(1.5);
            }
            yield;
          }
          yield* swapHat(bot, windStand, 'fire');
          // Drop back down the left Cauldron shaft to ground floor!
          while (bot.b.bottom < floor - 4) {
            bot.left = true;
            yield;
          }
          yield* bot.idle(0.15);
        } else if (isWater) {
          // Water stays LEFT of the Cauldron grate (outside steam!), splashes pot once Fire lights it, then waits!
          while (!hoopDone() || fireP.body.bottom < floor - 20) {
            if (!hoopDone() && !onBalc(fireP) && pot.hot && !pot.steam && fireP.grounded && Math.abs(fireP.body.cx - potX) < 60) {
              if (Math.abs(bot.b.cx - (pot.props.x - 18)) > 8) yield* bot.go(pot.props.x - 18, { tol: 6, max: 2 });
              yield* use(bot, potX);
              yield* bot.idle(0.6);
            } else {
              if (Math.abs(bot.b.cx - (pot.props.x - 18)) > 12) yield* bot.go(pot.props.x - 18, { tol: 8, max: 2 });
              yield;
            }
          }
        } else {
          // 3p Spark waits patiently left of Cauldron until Fire returns from Balcony.
          yield* bot.until(() => hoopDone() && fireP.body.bottom >= floor - 6 && fireP.power === 'fire');
        }

        // Step 3: Clear Lower Gauntlet (Blaze -> RC-Levi -> Bramble)!
        if (isWater) {
          yield* bot.go(blazeX - 24, { tol: 6, max: 4 });
          // Keep Blaze doused while Fire crosses to boot RC-Levi & burn Bramble!
          while (!bush.state.gone || !levi.state.gone) {
            if (blaze.left < 1.6) yield* use(bot, blazeX + 40);
            yield;
          }
          if (bot.n === 2) {
            // 2p: Keep Blaze doused while Fire runs back to entrance stand to swap fire -> spark!
            while (!wears(bot, 'water') || fireP.power !== 'spark' || fireP.body.x < blazeX - 60) {
              if (blaze.left < 1.6) yield* use(bot, blazeX + 40);
              yield;
              if (fireP.power === 'spark' && fireP.body.cx >= blazeX - 70) break;
            }
          }
          // Fresh splash on Blaze, then cross to Trough!
          yield* use(bot, blazeX + 40);
          yield* bot.go(gutterX + 26, { tol: 8, max: 6 });
          while (!wireDone()) {
            if (trough.wet < 2.2) yield* use(bot, gutterX + 180);
            yield* bot.idle(0.3);
          }
        } else if (isFire) {
          yield* bot.go(blazeX - 58, { tol: 8, max: 4 });
          yield* bot.until(() => blaze.left > 1.8);
          // Cross doused Blaze to RC-Levi's left edge, boot RC-Levi with Fire, then burn Bramble!
          while (!levi.state.gone) {
            const spot = Math.min(bushX - 36, Math.max(blazeX + 120, levi.x - 56));
            if (Math.abs(bot.b.cx - spot) > 10) yield* bot.go(spot, { tol: 8, max: 1.5 });
            if (Math.abs(levi.x - bot.b.cx) < 82) { yield* use(bot, levi.x + 10); yield* bot.idle(0.45); }
            else yield;
          }
          yield* bot.go(bushX - 30, { tol: 6, max: 4 });
          while (!bush.state.lit) { yield* use(bot, bushX + 20); yield* bot.idle(0.45); }
          yield* bot.until(() => bush.state.gone);
          if (bot.n === 2) {
            // 2p: Run back across doused Blaze to entrance stand, swap fire -> spark, then cross to Trough!
            yield* bot.until(() => blaze.left > 1.6);
            yield* bot.go(fireStand - 16, { tol: 8, max: 5 });
            yield* swapHat(bot, fireStand, 'spark');
            yield* bot.go(blazeX - 54, { tol: 8, max: 4 });
            yield* bot.until(() => blaze.left > 1.6);
            yield* bot.go(gutterX + 68, { tol: 8, max: 6 });
            while (!wireDone()) {
              if (trough.wet > 0.4) yield* use(bot, gutterX + 180);
              yield* bot.idle(0.3);
            }
          } else {
            // 3p: Fire already did its job — hop the 1.2t gap and wait by the Exit Gate!
            yield* bot.go(gateX - 28, { tol: 8, max: 5 });
            yield* bot.until(allDone);
          }
        } else {
          // 3p Spark: wait until Bramble & RC-Levi are gone and Blaze is doused, then cross to Trough and zap!
          yield* bot.go(blazeX - 64, { tol: 8, max: 4 });
          yield* bot.until(() => bush.state.gone && levi.state.gone && blaze.left > 1.8);
          yield* bot.go(gutterX + 68, { tol: 8, max: 6 });
          while (!wireDone()) {
            if (trough.wet > 0.4) yield* use(bot, gutterX + 180);
            yield* bot.idle(0.3);
          }
        }

        yield* bot.until(allDone);
        yield* bot.idle(0.25 + bot.role * 0.08);
        yield* bot.go(gateX + 56, { through: true });
        return;
      }

      // --- 4–7p PARALLEL FLOW: Upper Crew scores Hoop while Water + Fire + Spark clear Lower Gauntlet! ---
      const upperAllUp = () => upperSlots.every((s) => onBalc(bot.w.players[s]));

      if (isUpper) {
        const myPotX = potX + (upperIdx - (upperSlots.length - 1) / 2) * 28;
        yield* bot.go(myPotX, { tol: 8, max: 5 });
        yield* rideSteamUp(ballStart - 24 - upperIdx * 30);

        // Upper leader (upperIdx === 0) grabs Wind hat on the Balcony!
        const windUpper = upperIdx === 0;
        const upperWindP = bot.w.players[upperSlots[0]];
        if (windUpper) {
          yield* swapHat(bot, windStand, 'wind');
        } else {
          yield* bot.hold(ballStart - 26 - upperIdx * 30, () => upperWindP.power === 'wind');
        }

        // All Upper Crew roll heavy Ball(need = n - 3) onto tee together!
        while (!ball.state.teed) {
          if (ball.skin.x - bot.b.right > -4) bot.right = true;
          else bot.left = true;
          yield;
        }

        // Upper leader blows Ball into Hoop while other upper teammates step clear left of Wind!
        if (windUpper) {
          while (!hoopDone()) {
            yield* bot.go(teeX - 74, { tol: 8, max: 3 });
            const clear = upperSlots.every((s) => s === bot.slot || bot.w.players[s].body.right < teeX - 88);
            if (clear && ball.resting && Math.abs(ball.skin.cx - teeX) < 8 && bot.w.physics.groundUnder(ball.skin)) {
              yield* use(bot, teeX);
              yield* bot.idle(1.5);
            }
            yield;
          }
        } else {
          const waitX = Math.max(gauntX + 8, teeX - 116 - (upperIdx - 1) * 30);
          yield* bot.hold(waitX, hoopDone);
        }

        // Wait near the Drop-Hatch until Lower Crew wires the Trough and opens the hatch!
        yield* bot.go(hatchX - 60 - upperIdx * 24, { tol: 10, max: 5 });
        yield* bot.until(() => wireDone() && hatch.right <= gauntX + 15.0 * TILE + 6);
        yield* bot.idle(upperIdx * 0.14);
        // Drop down the open hatch shaft onto the safe Trough zone and exit!
        while (bot.b.bottom < floor - 6) {
          const d = hatchX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.idle(0.15);
        yield* bot.go(gateX + 56, { through: true });
        return;
      }

      // Lower Crew (4–7p): Fire takes Fire hat, Water + Fire boil Cauldron for Upper Crew, then all 3 clear Lower Gauntlet!
      if (isFire) {
        yield* swapHat(bot, fireStand, 'fire');
      }

      // Boil Cauldron until all Upper Crew reach the 8.2t Balcony AND leftover steam clears (so Fire/Spark never float up!).
      // Fire stands well LEFT of Cauldron grate (body.right <= pot.x - 12), Water stands RIGHT on the 1.6t buffer!
      while (!upperAllUp() || pot.steam > 0) {
        const upperReady = upperSlots.every((s) => {
          const p = bot.w.players[s];
          return onBalc(p) || (p.grounded && p.body.right > pot.props.x + 2 && p.body.x < pot.props.x + pot.props.w - 2);
        });
        if (isFire) {
          if (Math.abs(bot.b.cx - (pot.props.x - 30)) > 5) yield* bot.go(pot.props.x - 30, { tol: 4, max: 3 });
          if (upperReady && !pot.hot && !pot.steam) { yield* use(bot, potX); yield* bot.idle(0.45); }
          else yield;
        } else if (isWater) {
          const waterWait = pot.props.x + pot.props.w + 28;
          if (Math.abs(bot.b.cx - waterWait) > 5) yield* bot.go(waterWait, { tol: 4, max: 3 });
          if (upperReady && pot.hot && !pot.steam) { yield* use(bot, potX); yield* bot.idle(0.6); }
          else yield;
        } else {
          // Spark waits just left of Fire while Cauldron boils.
          if (Math.abs(bot.b.cx - (pot.props.x - 68)) > 10) yield* bot.go(pot.props.x - 68, { tol: 8, max: 3 });
          yield;
        }
      }

      // Parallel Lower Gauntlet: Water douses Blaze, Fire boots RC-Levi & burns Bramble, all 3 jump 1.2t gap & wire Trough!
      if (isWater) {
        yield* bot.go(blazeX - 22, { tol: 6, max: 3 });
        while (!bush.state.gone || !levi.state.gone) {
          if (blaze.left < 1.6) yield* use(bot, blazeX + 40);
          yield;
        }
        // Keep Blaze doused while Spark crosses too, then follow across to wet the Trough!
        const sparkP = bot.w.players[sparkSlot];
        while (sparkP.body.x < blazeX + 4.5 * TILE - 12) {
          if (blaze.left < 1.5) yield* use(bot, blazeX + 40);
          yield;
        }
        yield* use(bot, blazeX + 40);
        yield* bot.go(gutterX + 26, { tol: 8, max: 6 });
        while (!wireDone()) {
          if (trough.wet < 2.2) yield* use(bot, gutterX + 180);
          yield* bot.idle(0.3);
        }
      } else if (isFire) {
        yield* bot.go(blazeX - 54, { tol: 8, max: 4 });
        yield* bot.until(() => blaze.left > 1.8);
        while (!levi.state.gone) {
          const spot = Math.min(bushX - 36, Math.max(blazeX + 120, levi.x - 56));
          if (Math.abs(bot.b.cx - spot) > 10) yield* bot.go(spot, { tol: 8, max: 1.5 });
          if (Math.abs(levi.x - bot.b.cx) < 82) { yield* use(bot, levi.x + 10); yield* bot.idle(0.45); }
          else yield;
        }
        yield* bot.go(bushX - 30, { tol: 6, max: 4 });
        while (!bush.state.lit) { yield* use(bot, bushX + 20); yield* bot.idle(0.45); }
        yield* bot.until(() => bush.state.gone);
        yield* bot.go(gateX - 24, { tol: 8, max: 5 });
      } else {
        // Spark waits for RC-Levi & Bramble to clear, crosses doused Blaze + 1.2t gap, and zaps the wet Trough!
        yield* bot.go(blazeX - 60, { tol: 8, max: 4 });
        yield* bot.until(() => bush.state.gone && levi.state.gone && blaze.left > 1.8);
        yield* bot.go(gutterX + 68, { tol: 8, max: 6 });
        while (!wireDone()) {
          if (trough.wet > 0.4) yield* use(bot, gutterX + 180);
          yield* bot.idle(0.3);
        }
      }

      void gapX;
      yield* bot.until(allDone);
      yield* bot.idle(0.25 + bot.role * 0.08);
      yield* bot.go(gateX + 56, { through: true });
    },
  };
};
