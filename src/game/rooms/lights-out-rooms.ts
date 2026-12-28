import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import type { Dim } from '../core/body.ts';
import type { Power } from '../core/powers.ts';
import { Box } from '../entities/box.ts';
import { Bramble } from '../entities/bramble.ts';
import { Button } from '../entities/button.ts';
import { CodeLock, RUNE_W } from '../entities/code-lock.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Gale } from '../entities/gale.ts';
import { Hat } from '../entities/hat.ts';
import { Ice } from '../entities/ice.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { Magpie } from '../entities/magpie.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { Watcher } from '../entities/watcher.ts';
import type { LevelBuilder } from '../level/builder.ts';
import { crowd, lerpN, share } from '../level/scale.ts';
import { heave } from './crates.ts';
import { arrival, bridge, button, gate } from './parts.ts';
import type { Stretch } from './rifts.ts';
import type { Room } from './room.ts';

const DEPTH = 80;
const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];
const wears = (bot: Bot, kind: Power) => bot.p.power === kind;

/** Face toward `x` and press action (hat power or hat stand). */
function* useAt(bot: Bot, x: number): Script {
  const s = Math.sign(x - bot.b.cx) || 1;
  for (let t = 0; t < 10 && bot.p.facing !== s; t++) { bot.steer(s); yield; }
  yield* bot.press();
}

/** Place one SinkPad mounted over a spike pit of width `wPx`. Advances `b.x` by `wPx`. */
function placeSinkPad(
  b: LevelBuilder,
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
 * Bot helper: juggle 2 (at 2–3p or 1 juggler) or 3 (at 4–7p with 2 jugglers) SinkPads while `done()` is false.
 * At 3 pads, H0 shuttles `0 <-> 1` and H1 shuttles `2 <-> 1` (adjacent hops only).
 */
function* jugglePads(bot: Bot, pads: SinkPad[], idx: number, done: () => boolean): Script {
  const two = pads.length === 2;
  const home = two ? idx : idx === 0 ? 0 : 2;
  let cur = home;
  yield* bot.go(pads[cur].pad.cx, { tol: 6, max: 3 });
  while (!done()) {
    const p = pads[cur];
    if (two) {
      if (p.sunk > 0.52) {
        cur = 1 - cur;
        yield* bot.hopTo(pads[cur].pad.cx);
        continue;
      }
    } else {
      if (cur === home) {
        const partnerHome = idx === 0 ? 2 : 0;
        const myTurn = idx === 0 ? p.sunk > 0.36 : p.sunk > 0.52;
        if (myTurn && pads[1].have === 0 && (pads[1].sunk < 0.25 || p.sunk > 0.66) && (pads[partnerHome].have > 0 || p.sunk > 0.64)) {
          cur = 1;
          yield* bot.hopTo(pads[cur].pad.cx);
          continue;
        }
      } else {
        if (pads[home].sunk < 0.08 || p.sunk > 0.56) {
          cur = home;
          yield* bot.hopTo(pads[cur].pad.cx);
          continue;
        }
      }
    }
    const d = pads[cur].pad.cx - bot.b.cx;
    if (Math.abs(d) > 6) bot.steer(Math.sign(d));
    yield;
  }
}

/**
 * 1. Don't Wake the Dog: 2 (2–3p) or 3 (4–7p) SinkPads safely 2.6t left of Sleeping Evil Levi's wake zone power a
 * silent Updraft up to the 5.0t Attic. Runners tiptoe past Sleeping Levi without jumping, float silently into the
 * Attic, and heave Box(need: runners) onto the `done` latch to lock the SinkPads & Updraft safe and open the Exit Gate!
 */
export const dontWakeTheDog = (): Room => {
  const holders = (n: number) => (n >= 4 ? 2 : 1);
  const padCount = (n: number) => (n >= 4 ? 3 : 2);
  const ATTIC_UP = 5.0;
  return {
    lay(b, r) {
      const h = holders(b.n), pads = padCount(b.n), runners = b.n - h;
      const padW = pads === 3 ? 56 : 64;
      const floor = b.y;

      b.flatPx(crowd(b.n, 0)).flat(0.6);
      b.sign('QUIET SHIFT', 0.4, 2.8);
      for (let i = 0; i < pads; i++) {
        b.mark(r('pad' + i), padW / 2);
        placeSinkPad(b, padW, r('p' + i), { linger: 0.72, sinkSpeed: 32, riseSpeed: 115, until: r('done') });
        if (i < pads - 1) b.flat(0.45);
      }

      // 2.6t safety buffer so SinkPad hops NEVER enter Sleeping Evil Levi's wake zone (x - 40)!
      b.flat(2.6).mark(r('leviL'));
      const leviL = b.x;
      b.sign("SHHH! LEVI'S NAPPING", 1.3, 2.6);
      b.flat(2.2).mark(r('shaft'));
      const shaftX = b.x;
      const shaftW = 2.0 * TILE;
      const fanExpr = pads === 2
        ? `${r('p0')} | ${r('p1')} | ${r('done')}`
        : `${r('p0')} & ${r('p1')} | ${r('p1')} & ${r('p2')} | ${r('p0')} & ${r('p2')} | ${r('done')}`;
      // Silent Updraft lifts runners smoothly above the 5.0t Attic lip (h = 6.0t -> targetY = floor - 216 < floor - 200)
      b.add(Updraft, { x: shaftX, y: floor, w: shaftW, h: 6.0 * TILE, when: fanExpr, speed: 340 });
      // Sleeping Evil Levi snoozes right along the approach and under the shaft
      b.add(EvilLevi, { x: leviL, to: shaftX + shaftW, y: floor, startX: leviL + 1.3 * TILE, sleep: true, speed: 88, lunge: true });
      b.flatPx(shaftW);

      // Rise 5.0t into the Attic!
      b.rise(ATTIC_UP).mark(r('attic'));
      const stage = Math.max(2.2, runners * 0.7 + 0.25);
      b.flat(stage).mark(r('crate'));
      b.sign('SHOVE QUIETLY', 0.8, 2.8);
      b.add(Box, { x: b.x, y: b.y, w: 64, h: 60, need: runners });
      b.flat(2.8);
      button(b, r('done'), b.n + 1, { boxes: true, latch: true, w: 84 });
      b.flat(0.6);
      gate(b, r('done'), r('gate'), { stay: true });
      b.flat(1.2).rise(-ATTIC_UP);
      b.sign('GOOD DOG', 0.8, 2.3);
      b.add(Ice, { x: b.x + 0.3 * TILE, y: b.y, w: 1.8 * TILE });
      b.flat(2.5).mark(r('end'), -20);
    },
    *solve(bot, r) {
      const h = holders(bot.n), count = padCount(bot.n), runners = bot.n - h, { w } = bot;
      const pads = Array.from({ length: count }, (_, i) => w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p' + i))!);
      const shaftX = bot.at(r('shaft')), atticX = bot.at(r('attic')), crateX = bot.at(r('crate')), endX = bot.at(r('end'));
      const floor = bot.floorAt(r('shaft')), atticY = bot.floorAt(r('attic'));
      const done = () => bot.on(r('done'));
      const fanOn = () => bot.on(count === 2
        ? `${r('p0')} | ${r('p1')} | ${r('done')}`
        : `${r('p0')} & ${r('p1')} | ${r('p1')} & ${r('p2')} | ${r('p0')} & ${r('p2')} | ${r('done')}`);
      const runnerList = Array.from({ length: runners }, (_, i) => who(bot, i));
      const inAttic = (p: typeof bot.p) => p.grounded && p.body.bottom <= atticY + 4 && p.body.cx >= atticX + 4;

      /** Ride the silent Updraft straight onto the 5.0t Attic without EVER pressing jump! */
      const rideSilentUpdraft = function* (): Script {
        while (!inAttic(bot.p)) {
          bot.jump = false;
          if (bot.b.bottom > atticY - 6) {
            const target = shaftX + 40;
            if (Math.abs(target - bot.b.cx) > 6) bot.steer(Math.sign(target - bot.b.cx));
          } else {
            bot.right = true;
          }
          yield;
        }
      };

      yield* bot.lineUp(pads[0].props.x - 18);

      if (bot.role >= runners) {
        // Holders juggle the SinkPads 2.6t left of Sleeping Evil Levi's wake zone!
        const hIdx = bot.role - runners;
        const jIdx = h === 2 ? 1 - hIdx : 0;
        yield* bot.hold(pads[0].props.x - 24 - hIdx * 30, () => done() || runnerList.every((p) => p.body.x > pads[count - 1].pad.right + 12));
        yield* jugglePads(bot, pads, jIdx, done);
        // Wait for our SinkPad to lock flush before walking gently past Sleeping Levi (zero jumps!)
        yield* bot.until(() => bot.p.grounded && bot.b.bottom <= floor + 3);
        yield* bot.idle(0.15 + hIdx * 0.25);
        yield* rideSilentUpdraft();
        yield* bot.go(endX, { through: true });
        return;
      }

      // Runners cross the SinkPads one by one (allowed to hop here: 2.6t left of Sleeping Levi!), then tiptoe past Sleeping Levi!
      const rIdx = bot.role;
      yield* bot.hold(pads[0].props.x - 18 - rIdx * 30, () => rIdx === 0 || who(bot, rIdx - 1).body.cx > pads[count - 1].pad.right + 16 || done());
      while (bot.b.cx <= pads[count - 1].pad.right + 16) {
        yield* bot.go(pads[count - 1].pad.right + 28, { max: 3 });
      }
      // Wait quietly left of Sleeping Levi until holders have powered the Updraft (no jumping!)
      const waitX = shaftX - 24 - rIdx * 32;
      while (!done() && !fanOn()) {
        bot.jump = false;
        const d = waitX - bot.b.cx;
        if (Math.abs(d) > 8 && bot.b.cx > pads[count - 1].pad.right + 14) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.idle(rIdx * 0.25);
      yield* rideSilentUpdraft();
      // Heave Box(need: runners) onto `done` latch!
      yield* heave(bot, crateX, () => done());
      yield* bot.idle(0.2 + rIdx * 0.08);
      yield* bot.go(endX, { through: true });
    },
  };
};

/**
 * 2. Spotlight Patrol: an always-on Updraft lifts Upper crew (including the Fire-Hat wearer!) onto a 4.2t catwalk
 * where their 340px lantern shines straight down onto the Lower corridor.
 * Stage 1: Upper burns Bramble 1 & holds `u1` lifting Lower Crusher 1 -> Lower pushes Box(need: lo) onto `mid`
 *          (opening the Upper Divider Gate).
 * Stage 2: Upper burns Bramble 2 & holds `u2` lighting Lower RC-Car Evil Levi & lifting Crusher 2 -> Lower latches
 *          `done` (sliding open the Upper Drop-Hatch + Exit Gate!).
 */
export const spotlightPatrol = (): Room => {
  const hiCount = (n: number) => Math.max(1, Math.floor(n / 2));
  const loCount = (n: number) => n - hiCount(n);
  const CAT_UP = 4.2; // 168px: well inside Fire-Hat's 340px spotlight!
  return {
    lay(b, r) {
      const hi = hiCount(b.n), lo = loCount(b.n);
      const floor = b.y, catY = floor - CAT_UP * TILE;
      const hiBtnW = Math.max(52, hi * 34 + 6);
      const doneW = Math.max(52, lo * 34 + 8);

      b.flatPx(crowd(b.n, 0)).flat(0.6);

      // Always-on Updraft (1.4t = 56px wide): Upper crew stops in it to rise to 4.2t; Lower crew walks straight past!
      const fanX = b.x;
      b.mark(r('fan'), 28);
      b.add(Updraft, { x: fanX, y: floor, w: 1.4 * TILE, h: 5.2 * TILE, speed: 300 });
      b.flat(1.4);

      const z0 = b.x;
      b.mark(r('z0'));

      // Lower Corridor layout coordinates (relative to z0)
      // Extra staging room so every Lower player stands well clear of the 1.4t Updraft!
      const loStage = Math.max(3.2, lo * 0.85 + 1.2);
      const boxX = z0 + Math.round(loStage * TILE);
      const c1X = boxX + Math.round(2.4 * TILE);
      const midX = c1X + Math.round(1.5 * TILE);
      const midW = 80;
      const leviL = midX + midW + Math.round(0.4 * TILE);
      const leviR = leviL + Math.round(4.6 * TILE);
      const c2X = leviR + Math.round(0.3 * TILE);
      const doneX = c2X + Math.round(1.5 * TILE);
      const doneRight = doneX + doneW;

      // Upper Catwalk layout coordinates (relative to z0), aligned directly over Lower action!
      const b1X = z0 + Math.round(1.3 * TILE);
      const u1X = Math.max(b1X + 44 + 24, c1X - Math.round((hiBtnW - 44) / 2));
      const divX = Math.max(u1X + hiBtnW + 24, midX + Math.round(midW / 2));
      const b2X = divX + 32 + Math.round(1.1 * TILE);
      const u2X = Math.max(b2X + 44 + 24, Math.round((leviL + c2X) / 2) - Math.round(hiBtnW / 2));
      const hatchX = Math.max(u2X + hiBtnW + 24, doneRight + 12);
      const hatchW = 2.0 * TILE;
      const corrEnd = hatchX + hatchW;

      // Solid Upper Catwalk floor [z0 .. hatchX] + sliding Drop-Hatch [hatchX .. corrEnd] + sealed right wall
      const catTiles = (hatchX - z0) / TILE;
      b.block(0, CAT_UP, catTiles, 0.35);
      b.add(Mover, {
        x: hatchX, y: catY, w: hatchW, h: 14, dx: hatchW,
        when: r('done'), stay: true, slick: true, speed: 520, look: 'floor',
      });
      b.mark(r('hatch'), hatchX - z0 + hatchW / 2);
      b.block((corrEnd - z0) / TILE, 30, 0.8, 30 - CAT_UP);

      // Upper Stage 1: Bramble 1 (wall above) -> u1 Button -> Upper Divider Gate (wall above)
      b.sign('SPOTLIGHT CREW', 0.4, CAT_UP + 2.4);
      b.sign('STAY IN THE BEAM', 1.6, 2.3);
      b.mark(r('b1'), b1X - z0);
      b.add(Bramble, { x: b1X, y: catY, w: 44, h: 120 });
      b.block((b1X - z0) / TILE, 30, 44 / TILE, 30 - (CAT_UP + 3.0));
      b.add(Button, { x: u1X, y: catY, w: hiBtnW, emits: r('u1'), need: hi, until: r('done') });
      b.mark(r('u1'), u1X - z0 + hiBtnW / 2);
      b.add(Mover, { x: divX, y: catY - 120, w: 32, h: 120, dy: -114, when: `${r('mid')} | ${r('done')}`, stay: true, look: 'gate', speed: 400 });
      b.block((divX - z0) / TILE, 30, 32 / TILE, 30 - (CAT_UP + 3.0));
      b.mark(r('div'), divX - z0 + 16);

      // Upper Stage 2: Bramble 2 (wall above) -> u2 Button
      b.mark(r('b2'), b2X - z0);
      b.add(Bramble, { x: b2X, y: catY, w: 44, h: 120 });
      b.block((b2X - z0) / TILE, 30, 44 / TILE, 30 - (CAT_UP + 3.0));
      b.add(Button, { x: u2X, y: catY, w: hiBtnW, emits: r('u2'), need: hi, until: r('done') });
      b.mark(r('u2'), u2X - z0 + hiBtnW / 2);
      b.sign('LIGHT HIM UP!', (u2X - z0) / TILE + 0.5, CAT_UP + 2.4);
      b.sign('DROP IN!', (hatchX - z0) / TILE + 0.8, CAT_UP + 2.4);

      // Lower Corridor floor + Box + Crusher 1 + mid latch + RC-Car Evil Levi + Crusher 2 + done latch + Exit Gate
      b.mark(r('box'), boxX - z0);
      b.add(Box, { x: boxX, y: floor, w: 64, h: 60, need: lo });

      // Crushers (h: 80, dy: -74) retract flush with the Catwalk underside (floor - 154) so they never poke through!
      // Crusher 1 locks lifted once `mid` latches so Lower crew isn't squashed when Upper moves on to Stage 2.
      b.mark(r('c1'), c1X - z0);
      b.add(Mover, { x: c1X, y: floor - 80, w: 44, h: 80, dy: -74, when: `${r('u1')} | ${r('mid')} | ${r('done')}`, crush: true, speed: 500, returnSpeed: 840, look: 'gate' });
      b.block((c1X - z0) / TILE, CAT_UP - 0.35, 44 / TILE, CAT_UP - 0.35 - 2.0);

      b.add(Button, { x: midX, y: floor, w: midW, emits: r('mid'), need: b.n + 1, boxes: true, latch: true });
      b.mark(r('mid'), midX - z0 + midW / 2);

      b.sign('BEEP BEEP!', (leviL + leviR) / 2 / TILE - z0 / TILE, 2.3);
      b.add(EvilLevi, { x: leviL + 6, to: leviR - 6, y: floor, startX: Math.round((leviL + leviR) / 2), speed: 96, rc: true, lunge: false });
      b.mark(r('leviL'), leviL - z0).mark(r('leviR'), leviR - z0);

      b.mark(r('c2'), c2X - z0);
      b.add(Mover, { x: c2X, y: floor - 80, w: 44, h: 80, dy: -74, when: `${r('u2')} | ${r('done')}`, crush: true, speed: 500, returnSpeed: 840, look: 'gate' });
      b.block((c2X - z0) / TILE, CAT_UP - 0.35, 44 / TILE, CAT_UP - 0.35 - 2.0);

      b.add(Button, { x: doneX, y: floor, w: doneW, emits: r('done'), need: lo, latch: true });
      b.mark(r('done'), doneX - z0 + doneW / 2);

      // Lay Lower floor all the way to corrEnd, then Exit Gate + exit runout
      b.flatPx(corrEnd - z0);
      gate(b, r('done'), r('gate'), { stay: true });
      b.flat(2.4).mark(r('end'), -20);
    },
    *solve(bot, r) {
      const hi = hiCount(bot.n), lo = loCount(bot.n), { w } = bot;
      const fanX = bot.at(r('fan')), z0 = bot.at(r('z0')), boxX = bot.at(r('box'));
      const c1X = bot.at(r('c1')), c2X = bot.at(r('c2')), b1X = bot.at(r('b1')), b2X = bot.at(r('b2'));
      const divX = bot.at(r('div')), hatchX = bot.at(r('hatch')), endX = bot.at(r('end'));
      const floor = bot.floorAt(r('z0')), catY = floor - CAT_UP * TILE;

      const u1Btn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('u1'))!;
      const u2Btn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('u2'))!;
      const doneBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('done'))!;
      const bramble1 = w.entities.find((e): e is Bramble => e instanceof Bramble && e.props.x === b1X)!;
      const bramble2 = w.entities.find((e): e is Bramble => e instanceof Bramble && e.props.x === b2X)!;
      const c1 = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === c1X)!.slab;
      const c2 = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === c2X)!.slab;
      const divGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - divX) < 4)!;
      const hatch = w.entities.find((e): e is Mover => e instanceof Mover && e.props.look === 'floor' && e.props.when === r('done'))!;
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === boxX)!.crate;

      const mid = () => bot.on(r('mid'));
      const done = () => bot.on(r('done'));
      const onCat = (p: typeof bot.p) => p.grounded && p.body.bottom <= catY + 4 && p.body.cx >= z0 + 4;

      // Put the Fire-Hat wearer first in Upper crew (and line up cleanly before the always-on Updraft!)
      const fireSlot = yield* bot.decide(() => w.players.find((p) => p.power === 'fire')?.slot ?? w.players[bot.n - 1].slot);
      const others = w.players.map((p) => p.slot).filter((s) => s !== fireSlot).reverse();
      // Order front-to-back: Lower crew first (walks straight past Updraft), then Fire-Hat + remaining Upper crew!
      const loSlots = others.slice(0, lo);
      const hiSlots = [fireSlot, ...others.slice(lo)];
      const lineOrder = [...loSlots, ...hiSlots];
      yield* bot.lineUp(fanX - 42, lineOrder);

      const isUpper = hiSlots.includes(bot.slot);
      if (isUpper) {
        const uIdx = hiSlots.indexOf(bot.slot);
        // Wait until all Lower crew has walked past the Updraft so nobody collides in the air shaft
        yield* bot.until(() => loSlots.every((s) => w.players[s].body.cx > z0 + 18) || done());
        yield* bot.idle(uIdx * 0.25);
        // Float straight up the always-on Updraft onto the 4.2t Catwalk!
        while (!onCat(bot.p) && !done()) {
          if (bot.b.bottom > catY - 6) {
            const d = fanX - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          } else {
            bot.right = true;
          }
          yield;
        }
        // Burn Bramble 1 (Fire Hat wearer)
        if (wears(bot, 'fire')) {
          while (!bramble1.state.gone) {
            if (!bramble1.state.lit) {
              yield* bot.walk(b1X - 34);
              yield* useAt(bot, b1X);
              yield* bot.idle(0.35);
            } else yield;
          }
        } else {
          yield* bot.until(() => bramble1.state.gone);
        }
        // Hold u1 until Lower pushes Box onto `mid` (opening Upper Divider Gate)
        const u1Slot = hi === 1
          ? u1Btn.props.x + u1Btn.width / 2
          : u1Btn.props.x + u1Btn.width - 18 - (uIdx / (hi - 1)) * (u1Btn.width - 36);
        yield* bot.hold(u1Slot, () => (mid() && divGate.slab.bottom < catY - 60) || done());
        // Burn Bramble 2 (Fire Hat wearer)
        if (wears(bot, 'fire')) {
          while (!bramble2.state.gone) {
            if (!bramble2.state.lit) {
              yield* bot.walk(b2X - 34);
              yield* useAt(bot, b2X);
              yield* bot.idle(0.35);
            } else yield;
          }
        } else {
          yield* bot.until(() => bramble2.state.gone);
        }
        // Hold u2 to illuminate Lower RC-Car Evil Levi & lift Crusher 2 until Lower latches `done`!
        const u2Slot = hi === 1
          ? u2Btn.props.x + u2Btn.width / 2
          : u2Btn.props.x + u2Btn.width - 18 - (uIdx / (hi - 1)) * (u2Btn.width - 36);
        yield* bot.hold(u2Slot, () => done() && hatch.state.gone);
        // Drop down through the open Drop-Hatch and exit!
        yield* bot.idle(uIdx * 0.12);
        while (bot.b.bottom < floor - 6) {
          const d = hatchX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.go(endX, { through: true });
        return;
      }

      // Lower crew: sprint cleanly past the 1.4t Updraft into the Lower Corridor!
      const lIdx = loSlots.indexOf(bot.slot);
      yield* bot.idle(lIdx * 0.12);
      while (bot.b.cx < z0 + 52) {
        bot.right = true;
        yield;
      }
      // Wait for Upper to lift Crusher 1, then heave Box(need: lo) onto `mid`!
      const stageX = Math.max(z0 + 48, boxX - 24 - lIdx * 30);
      yield* bot.go(stageX, { tol: 8, max: 3 });
      yield* bot.until(() => c1.bottom < floor - 66 || mid() || done());
      while (!mid() && !done()) {
        if (bot.b.bottom < floor - 4) bot.steer(-1);
        else if (c1.bottom < floor - 64 || crate.right > c1.right) bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
        yield;
      }
      // Stage right of Crusher 1 (wait until Upper lifts Crusher 2 and lights up RC-Car Evil Levi!)
      yield* bot.go(c1.right + 18, { tol: 12, max: 3 });
      yield* bot.until(() => (c2.bottom < floor - 66 && bot.on(r('u2'))) || done());
      yield* bot.idle(lIdx * 0.35);

      // Cross RC-Car Evil Levi + lifted Crusher 2 cleanly and latch `done`!
      const doneSlot = lo === 1
        ? doneBtn.props.x + doneBtn.width / 2
        : doneBtn.props.x + doneBtn.width - 18 - (lIdx / (lo - 1)) * (doneBtn.width - 36);
      yield* bot.go(doneSlot, { tol: 8, max: 6 });
      yield* bot.hold(doneSlot, done);
      yield* bot.idle(0.25 + lIdx * 0.08);
      yield* bot.go(endX, { through: true });
    },
  };
};

/**
 * 3. Magpie Blackout: Magpie swoops down and steals the Fire Hat up to a caged 5.5t nest -> instant blackout while
 * Levi's Tennis Ball Launcher (lob: 250, max ball center height 53px) fires out of the dark! Huddle behind the h: 64
 * Trampoline Crate SWAT shield (330px huddle light + blocks 100% of tennis balls!), push it onto the `cage` latch,
 * bounce up to reclaim the Fire Hat, burn the Bramble, and drop `rise(-5.5)` to exit!
 */
export const magpieBlackout = (): Room => {
  const NEST_UP = 5.5;
  return {
    lay(b, r) {
      const floor = b.y, nestY = floor - NEST_UP * TILE;
      const need = share(b.n, 0.5);

      // Staging bank left of the SWAT shield crate
      b.flatPx(crowd(b.n, 1)).flat(0.6);
      const crateX = b.x;
      b.mark(r('crate'));
      b.sign('GET BEHIND IT!', -0.4, 2.9);
      // w: 80 (> Bot.dodge horizon), h: 64 (> max tennis ball center 53px + full overlap margin), bouncy: true!
      b.add(Box, { x: crateX, y: floor, w: 80, h: 64, need, bouncy: true });
      b.flat(5.6);

      // `cage` latch right under the 5.5t one-way landing deck
      const cageX = b.x;
      b.sign('BOING TO NEST ^', 0.4, 2.7);
      button(b, r('cage'), b.n + 1, { boxes: true, latch: true, w: 88 });
      b.flat(0.3);

      // Levi's Tennis Ball Launcher firing out of the dark (lob: 250 -> max center height 53px, 100% blocked by h: 64 crate!)
      const launchX = b.x;
      b.mark(r('launcher'));
      b.add(LeviLauncher, { x: launchX, y: floor, dir: -1, lob: 250, speed: 190, every: 2.2, range: 13 * TILE });
      b.flat(1.5);

      // Solid wall rises 5.5t right behind the launcher -> ONLY way out is bouncing up to the 5.5t Nest Deck!
      const wallX = b.x;
      // One-way landing deck extending left over the `cage` latch so players bounce up cleanly through it
      const deckLeft = cageX - Math.round(0.4 * TILE);
      b.block((deckLeft - wallX) / TILE, NEST_UP, (wallX - deckLeft) / TILE, 0.4, true);
      b.mark(r('deck'), deckLeft - wallX + Math.round(1.4 * TILE));

      // Rise 5.5t onto the Caged Nest + Bramble Exit!
      b.rise(NEST_UP);
      // Cage Gate right at the start of the solid Nest Deck (opens permanently when `cage` latches!)
      gate(b, r('cage'), r('cageGate'), { stay: true });
      b.flat(1.6).mark(r('nest'));
      const nestX = b.x;
      b.sign('GIVE IT BACK!', -0.2, 2.5);
      const reach = Math.round(nestX - crateX + 3.0 * TILE);
      b.add(Hat, { x: nestX, y: nestY, kind: 'fire', bare: true });
      b.add(Magpie, { x: nestX, y: nestY, reach });
      b.flat(1.8).mark(r('bush'));
      b.block(0, 30, 1.4, 27);
      b.add(Bramble, { x: b.x + 2, y: nestY, w: 52, h: 120 });
      b.flat(2.4);
      // Celebratory glowing stardust float-down after burning the Bramble!
      b.add(MoonZone, { x: b.x - 0.3 * TILE, y: nestY - 1.5 * TILE, w: 2.8 * TILE, h: (NEST_UP + 1.5) * TILE, gravity: 0.42 });
      b.sign('FLOAT HOME', 0.4, 1.6);
      b.rise(-NEST_UP).flat(2.5).mark(r('end'), -20);
    },
    *solve(bot, r) {
      const { w } = bot;
      const crateStart = bot.at(r('crate')), deckX = bot.at(r('deck')), nestX = bot.at(r('nest'));
      const bushX = bot.at(r('bush')), endX = bot.at(r('end'));
      const floor = bot.floorAt(r('crate')), nestY = bot.floorAt(r('nest'));
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const bird = w.entities.find((e): e is Magpie => e instanceof Magpie && e.props.x === nestX)!;
      const nest = w.entities.find((e): e is Hat => e instanceof Hat && e.props.x === nestX)!;
      const bush = w.entities.find((e): e is Bramble => e instanceof Bramble && Math.abs(e.props.x - bushX) < 4)!;
      const caged = () => bot.on(r('cage'));
      const onDeck = (p: typeof bot.p) => p.grounded && p.body.bottom <= nestY + 4 && p.body.cx >= deckX - 80;

      // Line up safely behind the SWAT shield Trampoline Crate!
      yield* bot.lineUp(crateStart - 22);

      // Wait briefly if Magpie is currently swooping to steal the Fire Hat
      yield* bot.until(() => !bird.busy || caged());

      // Phase 1: Huddle tightly behind the h: 64 Trampoline Crate SWAT shield and push it onto `cage` latch!
      yield* heave(bot, crateStart, () => caged());

      // Phase 2: Bounce up one by one off the Trampoline Crate onto the 5.5t Nest Deck!
      const climberOrder = Array.from({ length: bot.n }, (_, i) => who(bot, i));
      const myIdx = bot.role;
      yield* bot.until(() => myIdx === 0 || onDeck(climberOrder[myIdx - 1]) || bush.state.gone);

      while (!onDeck(bot.p)) {
        if (bot.p.grounded && Math.abs(bot.b.bottom - floor) < 4) {
          const approach = crate.x - 24;
          if (Math.abs(bot.b.cx - approach) > 14) {
            bot.steer(Math.sign(approach - bot.b.cx));
            yield;
            continue;
          }
          bot.jump = true;
          bot.right = true;
          yield;
          for (let t = 0; t < 35 && bot.b.vy > -750 && !onDeck(bot.p); t++) {
            bot.jump = bot.b.vy < 0;
            bot.steer(Math.sign(crate.cx - bot.b.cx));
            yield;
          }
        }
        while ((!bot.p.grounded || bot.b.vy < 0) && !onDeck(bot.p)) {
          const d = deckX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        yield;
      }

      // Phase 3: Role 0 reclaims the Fire Hat from the Nest and burns the Bramble; others wait cleanly behind!
      if (myIdx === 0) {
        yield* bot.until(() => bird.state.full || !w.players.some((p) => p.power === 'fire') || wears(bot, 'fire'));
        while (!wears(bot, 'fire') && nest.state.has === 'fire') {
          yield* bot.walk(nestX - 16);
          yield* useAt(bot, nestX);
          yield* bot.idle(0.25);
        }
        while (!bush.state.gone) {
          if (!bush.state.lit) {
            yield* bot.walk(bushX - 36);
            yield* useAt(bot, bushX);
            yield* bot.idle(0.35);
          } else yield;
        }
      } else {
        const waitSpot = Math.max(deckX - 24, nestX - 40 - myIdx * 24);
        while (!bush.state.gone) {
          if (Math.abs(waitSpot - bot.b.cx) > 10) bot.steer(Math.sign(waitSpot - bot.b.cx));
          yield;
        }
      }
      yield* bot.idle(myIdx * 0.1);
      yield* bot.go(endX, { through: true });
    },
  };
};

/**
 * 4. Phantom Lanterns (Stretch inside `rift`): Dark.radius ignores `dim`, so aligned teammates across the rift
 * brighten each other up to 330px!
 * Stage 1: Dim 0 juggles `SinkPad A` pair aligned horizontally with Dim 1's Crusher 1 + RC-Car Evil Levi -> Dim 1 latches `d1`.
 * Stage 2: Dim 1 juggles `SinkPad B` pair aligned horizontally with Dim 0's Crusher 2 + RC-Car Evil Levi -> Dim 0 latches `d0`.
 * `d0 & d1` opens both Exit Gates!
 */
export const phantomLanterns = (): Stretch => {
  const away = (n: number) => Math.floor(n / 2);
  const home = (n: number) => n - away(n);
  const layout = (n: number) => {
    const n0 = home(n), n1 = away(n);
    const stage = Math.round(Math.max(2.0, n0 * 0.85) * TILE);
    const d1W = Math.max(52, n1 * 32 + 8);
    const d0W = Math.max(52, n0 * 32 + 8);
    const x1 = stage;
    const x2 = x1 + Math.round(7.6 * TILE) + d1W;
    const gateX = x2 + Math.round(8.0 * TILE) + d0W;
    const totalW = gateX + Math.round(2.8 * TILE);
    return { n0, n1, x1, x2, d1W, d0W, gateX, totalW };
  };

  return {
    width: (n) => layout(n).totalW,
    lay(b, d, r) {
      const n = b.n, L = layout(n);
      const startX = b.x, floor = b.y;
      const padW = 64;

      if (d === 0) {
        // Dim 0: Zone 1 SinkPad A pair (aligned with Dim 1 Crusher 1 + RC-Car Evil Levi!)
        b.flatPx(L.x1 + Math.round(1.0 * TILE));
        b.sign('SHINE ACROSS!', 1.2, 2.8);
        b.mark(r('a0'), padW / 2);
        placeSinkPad(b, padW, r('a0'), { linger: 0.72, sinkSpeed: 32, riseSpeed: 115, until: r('d1') });
        b.flat(0.45);
        b.mark(r('a1'), padW / 2);
        placeSinkPad(b, padW, r('a1'), { linger: 0.72, sinkSpeed: 32, riseSpeed: 115, until: r('d1') });

        // Flat over to Zone 2 Crusher 2
        b.flatPx((startX + L.x2 + Math.round(0.8 * TILE)) - b.x);
        const c2X = b.x;
        b.sign('FOLLOW THE GLOW', 2.2, 2.8);
        b.mark(r('c2'));
        b.add(Mover, {
          x: c2X, y: floor - 120, w: 44, h: 120, dy: -114,
          when: `${r('b0')} | ${r('b1')} | ${r('d0')}`, crush: true, speed: 500, returnSpeed: 840, look: 'gate',
        });
        b.block(0, 30, 44 / TILE, 27);
        b.flatPx(44).flat(0.6);

        // Zone 2 RC-Car Evil Levi + d0 latch
        const levi2L = b.x;
        b.add(EvilLevi, { x: levi2L + 6, to: levi2L + Math.round(4.4 * TILE) - 6, y: floor, startX: levi2L + Math.round(2.2 * TILE), speed: 96, rc: true, lunge: false });
        b.flat(4.4).flat(0.5);
        button(b, r('d0'), L.n0, { latch: true, w: L.d0W });

        // Exit Gate (`d0 & d1`)
        b.flatPx((startX + L.gateX) - b.x);
        gate(b, `${r('d0')} & ${r('d1')}`, r('gate0'), { stay: true });
        b.flatPx((startX + L.totalW) - b.x);
      } else {
        // Dim 1: Zone 1 Crusher 1 + RC-Car Evil Levi + d1 latch
        b.flatPx(L.x1 + Math.round(1.0 * TILE));
        const c1X = b.x;
        b.sign('GHOST LIGHT!', 2.2, 2.8);
        b.mark(r('c1'));
        b.add(Mover, {
          x: c1X, y: floor - 120, w: 44, h: 120, dy: -114,
          when: `${r('a0')} | ${r('a1')} | ${r('d1')}`, crush: true, speed: 500, returnSpeed: 840, look: 'gate',
        });
        b.block(0, 30, 44 / TILE, 27);
        b.flatPx(44).flat(0.6);

        const levi1L = b.x;
        b.add(EvilLevi, { x: levi1L + 6, to: levi1L + Math.round(4.4 * TILE) - 6, y: floor, startX: levi1L + Math.round(2.2 * TILE), speed: 96, rc: true, lunge: false });
        b.flat(4.4).flat(0.5);
        button(b, r('d1'), L.n1, { latch: true, w: L.d1W });

        // Zone 2 SinkPad B pair (aligned with Dim 0 Crusher 2 + RC-Car Evil Levi!)
        b.flatPx((startX + L.x2 + Math.round(0.8 * TILE)) - b.x);
        b.sign('YOUR TURN!', 1.2, 2.8);
        b.mark(r('b0'), padW / 2);
        placeSinkPad(b, padW, r('b0'), { linger: 0.72, sinkSpeed: 32, riseSpeed: 115, until: r('d0') });
        b.flat(0.45);
        b.mark(r('b1'), padW / 2);
        placeSinkPad(b, padW, r('b1'), { linger: 0.72, sinkSpeed: 32, riseSpeed: 115, until: r('d0') });

        // Exit Gate (`d0 & d1`)
        b.flatPx((startX + L.gateX) - b.x);
        gate(b, `${r('d0')} & ${r('d1')}`, r('gate1'), { stay: true });
        b.flatPx((startX + L.totalW) - b.x);
      }
    },
    *solve(bot, d: Dim, place: number, r) {
      const { w } = bot;
      const floor = bot.floorAt(r('c1'));
      const d1 = () => bot.on(r('d1'));
      const d0 = () => bot.on(r('d0'));
      const both = () => bot.on(`${r('d0')} & ${r('d1')}`);

      /** Run under a lifted Crusher, hop over the RC-Car Evil Levi, and hold the latch button. */
      const crossGauntlet = function* (crusherX: number, latchName: string, done: () => boolean): Script {
        const crusher = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === crusherX && e.dim === d)!.slab;
        const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.dim === d && e.props.x > crusherX)!;
        const btn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === latchName)!;
        const slot = bot.n === 1
          ? btn.props.x + btn.width / 2
          : btn.props.x + 18 + (place / (bot.n - 1)) * (btn.width - 36);
        const stageX = crusherX - 24 - (bot.n - 1 - place) * 30;
        yield* bot.go(stageX, { tol: 8, max: 3 });
        yield* bot.until(() => crusher.bottom < floor - 68 || done());
        yield* bot.idle((bot.n - 1 - place) * 0.16);
        while (!done()) {
          const dist = slot - bot.b.cx;
          if (Math.abs(dist) > 6) bot.steer(Math.sign(dist));
          if (levi.awake && bot.p.grounded && Math.abs(bot.b.bottom - floor) < 4) {
            const gap = levi.area.x - bot.b.right;
            const margin = levi.dir < 0 ? 84 : 44;
            if (dist > 0 && gap > -12 && gap < margin) bot.jump = true;
          } else if (!bot.p.grounded && bot.b.vy < 0) {
            bot.jump = true;
          }
          yield;
        }
      };

      if (d === 0) {
        // Stage 1: Dim 0 juggles SinkPad A pair (place === 0 juggles; others huddle right beside pad1 for 330px phantom light!)
        const padsA = [
          w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('a0'))!,
          w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('a1'))!,
        ];
        if (place === 0) {
          yield* jugglePads(bot, padsA, 0, d1);
          while (bot.b.bottom > floor + 2) { bot.right = true; bot.jump = bot.p.grounded || bot.b.vy < 0; yield; }
        } else {
          // Cross past SinkPad A cleanly and stand right beside it to cast phantom light without sinking the pads!
          yield* bot.go(padsA[1].pad.right + 22 + (place - 1) * 30, { tol: 8, max: 4 });
          yield* bot.hold(padsA[1].pad.right + 22 + (place - 1) * 30, d1);
        }
        // Stage 2: Cross Dim 0's Crusher 2 + RC-Car Evil Levi onto `d0` Latch!
        yield* crossGauntlet(bot.at(r('c2')), r('d0'), d0);
        yield* bot.until(both);
        yield* bot.idle(0.4);
      } else {
        // Stage 1: Cross Dim 1's Crusher 1 + RC-Car Evil Levi onto `d1` Latch!
        yield* crossGauntlet(bot.at(r('c1')), r('d1'), d1);
        // Stage 2: Dim 1 juggles SinkPad B pair (place === 0 juggles; others huddle beside pad1!)
        const padsB = [
          w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('b0'))!,
          w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('b1'))!,
        ];
        if (place === 0) {
          yield* jugglePads(bot, padsB, 0, d0);
          while (bot.b.bottom > floor + 2) { bot.right = true; bot.jump = bot.p.grounded || bot.b.vy < 0; yield; }
        } else {
          yield* bot.go(padsB[1].pad.right + 22 + (place - 1) * 30, { tol: 8, max: 4 });
          yield* bot.hold(padsB[1].pad.right + 22 + (place - 1) * 30, d0);
        }
        yield* bot.until(both);
        yield* bot.idle(0.4);
      }
    },
  };
};

/**
 * 5. Storm Lantern: push an h: 76 Trampoline Crate through a 160px-tall need: Infinity Headwind (off: done) -> half
 * bounce onto the calm 5.0t Storm Loft (`loft` lifts the Crusher) -> pushers shove the crate flush into a 76px-deep
 * recessed pit (`done` kills Headwind & turns ON upper Tailwind dir: 1, push: 250) -> everyone cannonballs 10t off
 * the flush Trampoline Crate over a 6.5t abyss!
 */
export const stormLantern = (): Room => {
  const loftNeed = (n: number) => Math.max(1, Math.floor(n / 2));
  const pushNeed = (n: number) => n - loftNeed(n);
  const LOFT_UP = 5.0; // 200px (above the 160px-tall Headwind!)
  return {
    lay(b, r) {
      const loft = loftNeed(b.n), push = pushNeed(b.n);
      const floor = b.y, loftY = floor - LOFT_UP * TILE;
      const loftBtnW = Math.max(52, loft * 34 + 8);
      const loftW = Math.max(3.6, loft * 1.1 + 1.4);

      // Staging behind the h: 76 Trampoline Crate
      b.flatPx(crowd(b.n, 1)).flat(0.6);
      const crateX = b.x;
      b.mark(r('crate'));
      b.sign('HOLD THE SHIELD!', -0.4, 3.0);
      b.add(Box, { x: crateX, y: floor, w: 84, h: 76, need: push, bouncy: true });
      b.flat(2.0);

      // 160px-tall need: Infinity Headwind begins here (`off: done`)
      const windX = b.x;
      b.mark(r('wind'));

      // 8.6t (> LEE 280px!) headwind corridor so the closed Crusher never shelters the entrance!
      // Calm 5.0t Storm Loft sits near the right end of the approach (right before the Crusher).
      const loftX = windX + Math.round(5.0 * TILE);
      b.block((loftX - windX) / TILE, LOFT_UP, loftW, 0.4, true);
      const loftBtnX = loftX + Math.round((loftW * TILE - loftBtnW) / 2);
      b.add(Button, { x: loftBtnX, y: loftY, w: loftBtnW, emits: r('loft'), need: loft, until: r('done') });
      b.mark(r('loft'), loftBtnX - windX + loftBtnW / 2);
      b.sign('EYE OF THE STORM', (loftBtnX - windX + loftBtnW / 2) / TILE, LOFT_UP + 2.2);

      b.flat(8.6);
      const crushX = b.x;
      b.mark(r('crusher'));
      // Crusher (h: 88, dy: -82) retracts below floor - 170 so it never blocks the 5.0t (200px) Storm Loft!
      b.add(Mover, {
        x: crushX, y: floor - 88, w: 44, h: 88, dy: -82,
        when: `${r('loft')} | ${r('done')}`, crush: true, speed: 500, returnSpeed: 840, look: 'gate',
      });
      // Solid seal above Crusher [floor - 172 .. floor - 88]: blocks jumping over Crusher while staying below Storm Loft!
      b.block(0, 4.3, 44 / TILE, 2.1);
      // 6.2t (> LEE 280px from pit center!) past Crusher so Crusher NEVER shelters the Tailwind cannonball!
      b.flatPx(44).flat(6.2);

      // 76px-deep Recessed Pit (2.4t = 96px wide for the 84x76 Trampoline Crate -> settles EXACTLY flush at y = floor!)
      const pitX = b.x;
      b.sign('SOCKET IT!', -0.4, 2.7);
      b.mark(r('pit'), 48);
      b.block(0, -76 / TILE, 2.4, 20);
      b.add(Button, { x: pitX + 4, y: floor + 76, w: 88, emits: r('done'), need: b.n + 1, boxes: true, latch: true });
      b.gap(2.4);

      // 0.4t solid pit-wall lip (stops crate snugly in the pit!)
      b.flat(0.4);
      const abyssX = b.x;
      b.sign('FULL SEND!', -0.6, 3.1);
      b.mark(r('abyss'));

      // 160px-tall need: Infinity Headwind covers [windX .. abyssX + 16] (`off: done`)
      b.add(Gale, { x: windX, y: floor - 160, w: abyssX + 16 - windX, h: 160, dir: -1, need: Infinity, off: r('done') });

      // 6.5t Abyss with Upper Tailwind (`dir: 1, push: 250, when: done`)!
      const abyssW = 6.5 * TILE;
      b.add(Gale, {
        x: pitX - 24, y: floor - 300, w: (abyssX + abyssW + 60) - (pitX - 24), h: 278,
        dir: 1, need: 1, push: 250, when: r('done'), tint: '#9be8ff',
      });
      b.gap(6.5).mark(r('far'));
      b.sign('NAILED IT!', 1.2, 2.6);
      b.flatPx(crowd(b.n, 1)).flat(2.0).mark(r('end'), -20);
    },
    *solve(bot, r) {
      const loft = loftNeed(bot.n), { w } = bot;
      const crateStart = bot.at(r('crate')), loftCenter = bot.at(r('loft')), crushX = bot.at(r('crusher'));
      const pitCenter = bot.at(r('pit')), farX = bot.at(r('far')), endX = bot.at(r('end'));
      const floor = bot.floorAt(r('crate')), loftY = floor - LOFT_UP * TILE;
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const crusher = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === crushX)!.slab;
      const loftBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('loft'))!;
      const done = () => bot.on(r('done'));
      const onLoft = (p: typeof bot.p) => p.grounded && p.body.bottom <= loftY + 4 && p.body.cx >= loftCenter - 110;

      /** Cannonball 10t off the flush Trampoline Crate through the Upper Tailwind over the 6.5t abyss! */
      const cannonball = function* (): Script {
        // Back up slightly left of the pit first so we hit the flush Trampoline Crate at full sprint speed (vx = 265)!
        const pitLeft = pitCenter - 48;
        if (bot.b.cx > pitLeft - 36 && bot.b.cx < pitCenter + 40 && bot.b.bottom >= floor - 4) {
          while (bot.b.cx > pitLeft - 48) { bot.left = true; yield; }
        }
        while (bot.b.x < farX + 16) {
          bot.right = true;
          yield;
        }
      };

      // Clean one-by-one cannonball order: Pushers first (already at the pit!), then Loft crew!
      const order = [
        ...Array.from({ length: bot.n - loft }, (_, i) => who(bot, loft + i)),
        ...Array.from({ length: loft }, (_, i) => who(bot, i)),
      ];
      const turnIdx = order.indexOf(bot.p);
      const waitMyTurn = function* (): Script {
        const parkX = pitCenter - 76 - turnIdx * 30;
        while (turnIdx > 0 && order[turnIdx - 1].body.x < farX + 8) {
          const d = parkX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          yield;
        }
      };

      yield* bot.lineUp(crateStart - 22);

      // Phase 1: Everyone pushes the Trampoline Crate through the 160px Headwind up beneath the calm 5.0t Storm Loft!
      yield* heave(bot, crateStart, (c) => c.cx >= loftCenter - 20 || done());

      const isLoft = bot.role < loft;
      if (isLoft) {
        const lIdx = bot.role;
        const spot = loft === 1
          ? loftBtn.props.x + loftBtn.width / 2
          : loftBtn.props.x + loftBtn.width - 18 - (lIdx / (loft - 1)) * (loftBtn.width - 36);
        // Hold our own spaced slot behind the crate while waiting for previous Loft teammate to land, then bounce up!
        while (!(lIdx === 0 || onLoft(who(bot, lIdx - 1)) || done())) {
          const waitSpot = crate.x - 24 - lIdx * 30;
          if (Math.abs(waitSpot - bot.b.cx) > 8) bot.steer(Math.sign(waitSpot - bot.b.cx));
          yield;
        }
        while (!onLoft(bot.p) && !done()) {
          if (bot.p.grounded && Math.abs(bot.b.bottom - floor) < 4) {
            const approach = crate.x - 24;
            if (Math.abs(bot.b.cx - approach) > 14) {
              yield* bot.go(approach, { tol: 10, max: 1.5 });
              continue;
            }
            bot.jump = true;
            bot.right = true;
            yield;
            for (let t = 0; t < 35 && bot.b.vy > -750 && !onLoft(bot.p) && !done(); t++) {
              bot.jump = bot.b.vy < 0;
              bot.steer(Math.sign(crate.cx - bot.b.cx));
              yield;
            }
          }
          while ((!bot.p.grounded || bot.b.vy < 0) && !onLoft(bot.p) && !done()) {
            const d = spot - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
          yield;
        }
        // Hold Storm Loft button until pushers drop the Trampoline Crate flush into the 76px pit (`done`)!
        while (!done()) {
          if (Math.abs(spot - bot.b.cx) > 8) bot.steer(Math.sign(spot - bot.b.cx));
          yield;
        }
        // Step past both the Storm Loft and the Crusher seal (`crushX + 60`) so nobody lands on the -172 seal!
        while (bot.b.bottom < floor - 4 || !bot.p.grounded) {
          if (bot.b.cx < crushX + 60) bot.right = true;
          else if (bot.b.cx > pitCenter - 130) bot.left = true;
          yield;
        }
        yield* waitMyTurn();
        yield* cannonball();
        const landX = farX + 48 + (bot.n - 1 - turnIdx) * 32;
        yield* bot.go(landX, { tol: 10, max: 3 });
        yield* bot.until(() => w.players.every((p) => !p.present || p.body.cx >= farX + 8));
        yield* bot.go(endX, { through: true });
        return;
      }

      // Pushers: shelter behind the crate while Loft crew bounces up, then shove crate under lifted Crusher into the pit!
      const pIdx = bot.role - loft;
      while (!done()) {
        if (bot.on(r('loft')) && crusher.bottom < floor - 68) {
          if (bot.b.bottom < floor - 4) bot.steer(-1);
          else bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
        } else {
          // Stay sheltered behind ALL Loft players (well inside 280px LEE!) so Loft players never crowd or stand on heads!
          const safeX = crate.x - 24 - (loft + pIdx) * 30;
          const d = safeX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        }
        yield;
      }
      // Wait for crate to settle flush in the pit, then cannonball across one by one!
      yield* bot.until(() => Math.abs(crate.y - floor) <= 2);
      yield* waitMyTurn();
      yield* cannonball();
      // Park right-to-left on the far bank so incoming cannonballers never land on anyone's head!
      const landX = farX + 48 + (bot.n - 1 - turnIdx) * 32;
      yield* bot.go(landX, { tol: 10, max: 3 });
      yield* bot.until(() => w.players.every((p) => !p.present || p.body.cx >= farX + 8));
      yield* bot.go(endX, { through: true });
    },
  };
};

/**
 * 6. Red-Eye Gallery (Finale): Watcher (shut: lerpN(n, 3.8, 4.4), open: 1.35, off: safe) watches over a split
 * CodeLock (length: Math.max(4, n)). ▲ ● hang over the Left Hold Plate (linger: 1.0 so hops don't drop teammates!),
 * while ■ ★ hang over the 6.0t Right Bridge (when: hold | open). Solve the code between blinks to open the
 * `stay: true` Exit Gate and reach `arrival(safe)`!
 */
export const redEyeGallery = (): Room => {
  const leftNeed = (n: number) => Math.max(1, Math.floor(n / 2));
  const SETTLE = 0.95;
  return {
    lay(b, r) {
      const left = leftNeed(b.n), floor = b.y;
      b.flatPx(crowd(b.n, 0)).flat(0.8);
      const watchStart = b.x;
      b.sign('RED LIGHT. GREEN LIGHT.', -0.8, 3.0);
      b.mark(r('watchStart'));

      // Left Hold Plate (w: 204px, linger: 1.0) with ▲ (0) and ● (1) overhead
      const plateX = b.x;
      const plateW = 204;
      b.sign('HOLD & CALL!', 2.4, 3.8);
      b.add(Button, { x: plateX, y: floor, w: plateW, emits: r('hold'), need: left, linger: 1.0, until: r('open') });
      b.mark(r('hold'), plateW / 2).flatPx(plateW);
      b.flat(0.6);

      // 6.0t Right Bridge (when: hold | open) with ■ (2) and ★ (3) overhead
      const bridgeX = b.x;
      b.sign("DON'T BLINK!", 2.8, 3.8);
      b.mark(r('bridge'));
      bridge(b, 6.0, `${r('hold')} | ${r('open')}`, { speed: 520, returnSpeed: 800 });
      b.flat(0.8);

      // CodeLock blocks: ▲ ● over Left Hold Plate; ■ ★ over 6.0t Right Bridge
      const xs = [
        plateX + 20,          // ▲ center: plateX + 46
        plateX + 128,         // ● center: plateX + 154
        bridgeX + 38,         // ■ center: bridgeX + 64
        bridgeX + 158,        // ★ center: bridgeX + 184
      ];
      xs.forEach((x, i) => b.mark(r(`rune${i}`), x - b.x + RUNE_W / 2));
      b.add(CodeLock, {
        xs,
        y: floor - 86,
        zone: { x: watchStart - 40, w: (bridgeX + 6.0 * TILE + 80) - (watchStart - 40) },
        length: Math.max(4, b.n),
        emits: r('open'),
      });

      // Exit Gate (`stay: true`) + Arrival (`safe`)
      gate(b, r('open'), r('gate'), { stay: true });
      b.flat(0.5);
      arrival(b, r('safe'));
      const watchEnd = b.x;
      b.add(Watcher, {
        x: watchStart, y: floor - 700, w: watchEnd - watchStart, h: 700,
        shut: lerpN(b.n, 3.8, 4.4), open: 1.35, off: r('safe'),
      });
      b.sign('BLINKED FIRST!', 0.6, 2.6);
      b.flat(2.0).mark(r('end'), -20);
    },
    *solve(bot, r) {
      const left = leftNeed(bot.n), right = bot.n - left, { w } = bot;
      const watchStart = bot.at(r('watchStart')), bridgeX = bot.at(r('bridge')), endX = bot.at(r('end'));
      const eye = w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.off === r('safe'))!;
      const lock = w.entities.find((e): e is CodeLock => e instanceof CodeLock && e.props.emits === r('open'))!;
      const plat = w.entities.find((e): e is Mover => e instanceof Mover && e.props.look === 'platform' && e.props.when === `${r('hold')} | ${r('open')}`)!.slab;
      const spots = [0, 1, 2, 3].map((i) => bot.at(r(`rune${i}`)));
      const safe = () => bot.on(r('safe'));
      const open = () => bot.on(r('open'));

      // Line up cleanly OUTSIDE the Watcher's gaze before entering!
      yield* bot.lineUp(watchStart - 22);

      const inner = (function* (): Script {
        const isRight = bot.role < right;
        if (isRight) {
          // Right Bridge Crew (roles 0..right-1, sorted front-to-back so zero crossing!)
          const rIdx = bot.role;
          let homeX: number;
          let myRunes: number[];
          if (right === 1) {
            homeX = spots[2]; myRunes = [2, 3];
          } else if (rIdx === 0) {
            homeX = spots[3]; myRunes = [3];
          } else if (rIdx === right - 1) {
            homeX = spots[2]; myRunes = [2];
          } else {
            // Extra right crew park cleanly between ■ (64) and ★ (184)
            homeX = spots[3] - rIdx * 38; myRunes = [];
          }

          // Walk onto Left Hold Plate (extending the bridge!), then move out onto the 6.0t Right Bridge once extended!
          const lipX = bridgeX - 20 - rIdx * 28;
          yield* bot.walk(lipX);
          yield* bot.until(() => (plat.x >= bridgeX - 4 && bot.on(r('hold'))) || open());
          yield* bot.walk(homeX);

          while (!lock.state.done) {
            const next = lock.code[lock.at];
            if (myRunes.includes(next)) {
              const target = spots[next];
              if (Math.abs(bot.b.cx - target) > 8) {
                bot.steer(Math.sign(target - bot.b.cx));
              } else if (lock.armed && !eye.active && eye.left > 1.1) {
                yield* bot.hop();
                yield* bot.idle(0.14);
              }
            } else if (Math.abs(bot.b.cx - homeX) > 10) {
              bot.steer(Math.sign(homeX - bot.b.cx));
            }
            yield;
          }
        } else {
          // Left Hold Plate Crew (roles right..n-1, sorted front-to-back!)
          const lIdx = bot.role - right;
          let homeX: number;
          let myRunes: number[];
          if (left === 1) {
            homeX = spots[0]; myRunes = [0, 1];
          } else if (lIdx === 0) {
            homeX = spots[1]; myRunes = [1];
          } else if (lIdx === left - 1) {
            homeX = spots[0]; myRunes = [0];
          } else {
            // Middle left holder stands cleanly between ▲ (46) and ● (154)
            homeX = Math.round((spots[0] + spots[1]) / 2); myRunes = [];
          }

          yield* bot.walk(homeX);
          while (!lock.state.done) {
            const next = lock.code[lock.at];
            if (myRunes.includes(next)) {
              const target = spots[next];
              if (Math.abs(bot.b.cx - target) > 8) {
                bot.steer(Math.sign(target - bot.b.cx));
              } else if (lock.armed && !eye.active && eye.left > 1.1) {
                yield* bot.hop();
                yield* bot.idle(0.14);
              }
            } else if (Math.abs(bot.b.cx - homeX) > 10) {
              bot.steer(Math.sign(homeX - bot.b.cx));
            }
            yield;
          }
        }

        // Code solved! Wait briefly for Exit Gate to open, then walk into `arrival(safe)`!
        yield* bot.until(open);
        yield* bot.idle(0.35);
        const safeSpot = bot.spread(r('safe'));
        while (!safe()) {
          const d = safeSpot - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          yield;
        }
      })();

      // Freeze whenever Watcher is open or about to open (matching `watched()`!)
      const inside = () => bot.b.right > eye.props.x - 20;
      for (;;) {
        const freeze = inside() && !safe() && (eye.active || eye.left < SETTLE);
        if (freeze && bot.p.grounded) {
          yield;
          continue;
        }
        if (inner.next().done) break;
        yield;
      }
      yield* bot.go(endX, { through: true });
    },
  };
};
