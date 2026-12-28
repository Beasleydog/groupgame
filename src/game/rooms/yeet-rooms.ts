import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Ball } from '../entities/ball.ts';
import { Bells } from '../entities/bells.ts';
import { Box } from '../entities/box.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { Catapult } from '../entities/catapult.ts';
import { DanceFloor } from '../entities/dance-floor.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Hoop } from '../entities/hoop.ts';
import { Key } from '../entities/key.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Spitter } from '../entities/spitter.ts';
import { Stomper } from '../entities/stomper.ts';
import { crowd, share } from '../level/scale.ts';
import { heave } from './crates.ts';
import { sail, stepOff } from './flights.ts';
import { bridge, button, gate } from './parts.ts';
import type { Room } from './room.ts';

const SINK_DEPTH = 80;
const BALL_R = 22;
const RING = 104;
const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/** A pit with a bridge that retracts into the RIGHT bank (so twin pits never have a bridge sticking into Pit 1!). */
function rightBridge(b: Parameters<Room['lay']>[0], tiles: number, when: string, o: Partial<ConstructorParameters<typeof Mover>[0]> = {}) {
  const w = tiles * TILE;
  b.add(Mover, { x: b.x + w, y: b.y + 1, w, h: 22, dx: -w, when, speed: 420, returnSpeed: 900, slick: true, look: 'platform', ...o });
  return b.gap(tiles);
}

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

/**
 * Grab `flyer` waiting at `flyerX`, carry them to `releaseX`, face right, and throw.
 * Stops early if `abort()` becomes true.
 */
function* grabAndThrow(
  bot: Bot,
  flyer: Bot['p'],
  flyerX: number,
  releaseX: number,
  abort: () => boolean,
  grabTol = 12,
): Script {
  const grabX = flyerX - 30;
  yield* bot.go(grabX, { tol: 5, max: 3 });
  yield* bot.until(() => (flyer.grounded && Math.abs(flyer.body.cx - flyerX) < grabTol && Math.abs(flyer.body.vx) < 12) || abort());
  if (abort()) return;
  while (bot.p.facing < 0 && !abort()) { bot.right = true; yield; }
  yield* bot.idle(0.06);
  while (!bot.p.holding && !abort()) {
    if (bot.b.bottom < flyer.body.bottom - 4) { bot.left = true; yield; }
    else if (flyer.body.x - bot.b.right > 6 && bot.b.cx < releaseX + 4) { bot.right = true; yield; }
    else if (bot.b.cx > flyer.body.cx - 8) { bot.left = true; yield; }
    else if (bot.p.facing < 0) { bot.right = true; yield; }
    else yield* bot.press();
  }
  if (abort()) return;
  while (Math.abs(bot.b.cx - releaseX) > 6 && !abort()) {
    bot.steer(Math.sign(releaseX - bot.b.cx));
    yield;
  }
  while (bot.p.facing < 0 && !abort()) { bot.right = true; yield; }
  if (bot.p.holding && !abort()) yield* bot.press();
}

/**
 * 1. Skip the Pond: push a Trampoline Crate onto a cliff-edge `set` pad against a stop-curb under a 4.4t ceiling.
 * At 4–7p, teammates hold the near button to open the Far Loft's Crusher Shutter. Throw a friend onto the
 * Trampoline Crate so their throw velocity (vx = 440) skips them onto the 4.6t Far Loft — a walk-bounce falls short!
 */
export const skipThePond = (): Room => ({
  lay(b, r) {
    b.uses('throw');
    const holdNeed = b.n >= 4 ? b.n - 2 : 0;
    const crateNeed = share(b.n, 0.6);
    const holdW = holdNeed ? Math.max(88, holdNeed * 30 + 8) : 0;
    const bankTiles = holdNeed ? Math.max(11.6, holdW / TILE + 7.4) : 9.4;

    b.flatPx(crowd(b.n, 0.4)).flat(bankTiles);
    const edge = b.x, floor = b.y;
    b.mark(r('edge'));

    // Anti-cheat 4.4t ceiling over the approach & launch zone (edge - 9.0t .. edge - 2.7t)
    b.block(-9.0, 30, 6.3, 30 - 4.4);

    // Near hold button at 4–7p: behind the throw release point so all n - 2 holders contribute cleanly
    if (holdNeed) {
      const holdRight = edge - Math.round(7.0 * TILE);
      const holdX = holdRight - holdW;
      b.add(Button, { x: holdX, y: floor, w: holdW, emits: r('hold'), need: holdNeed, linger: 0.45, until: r('over') });
      b.mark(r('hold'), holdX - edge + holdW / 2);
    }

    // Cliff-edge `set` pad (w = 108) backed by a 0.3t x 0.45t stop-curb right at `edge`
    const curbW = Math.round(0.3 * TILE); // 12px
    const padW = 108;
    const setX = edge - curbW - padW;
    b.add(Button, { x: setX, y: floor, w: padW, emits: r('set'), need: b.n + 1, boxes: true, linger: 0.25, until: r('over') });
    b.mark(r('set'), setX - edge + padW / 2);
    b.block(-0.3, 0.45, 0.3, 0.45);

    // Trampoline Crate starts left of the set pad with runway behind it
    const crateStart = edge - Math.round(6.6 * TILE);
    b.add(Box, { x: crateStart, y: floor, w: 108, h: 60, need: crateNeed, bouncy: true });
    b.mark(r('crate'), crateStart - edge);
    b.sign('Push to the edge!', -5.5, 2.8);
    b.sign('Skip your friend!', -1.4, 3.0);

    // 4.5t Pit with permanent bridge on `over`
    bridge(b, 4.5, r('over'), { stay: true });

    // Far Loft at up = 4.6t, w = 3.4t, solid wall + bottom 3.0t gate, top 7.6t roof, Crusher Shutter, and `over` latch
    const farX = b.x;
    const loftW = 3.4, loftUp = 4.6;
    b.mark(r('loft'));
    // Solid wall between bottom 3.0t gate and 4.6t loft floor
    b.block(0, loftUp, loftW, loftUp - 3.0);
    // Top 7.6t roof extending to sky (3.0t headroom inside loft)
    b.block(0, 30, loftW, 30 - 7.6);
    // Bottom 3.0t pass-through gate (retracts downward into the floor so it never pokes up through the 4.6t Far Loft!)
    b.add(Mover, { x: farX, y: floor - 120, w: 32, h: 120, dy: 120, when: r('over'), stay: true, look: 'gate', speed: 380 });
    // Crusher Shutter guarding the loft entrance
    const shutterWhen = holdNeed ? `${r('set')} & ${r('hold')} | ${r('over')}` : `${r('set')} | ${r('over')}`;
    b.add(Mover, { x: farX, y: floor - Math.round(7.6 * TILE), w: 28, h: 120, dy: -114, when: shutterWhen, crush: true, look: 'gate', speed: 520, returnSpeed: 760 });
    // `over` latch at the back of the Far Loft
    const overX = farX + Math.round(loftW * TILE) - 60;
    b.add(Button, { x: overX, y: floor - Math.round(loftUp * TILE), w: 52, emits: r('over'), need: 1, latch: true });
    b.mark(r('over'), overX - farX + 26);
    b.sign('10 / 10 landing!', 1.8, loftUp + 2.2);
    // Victory Parachute: once `over` latches, low-G stardust floats the skipped superstar gently down 4.6t to the exit!
    b.add(MoonZone, { x: farX + Math.round((loftW - 0.6) * TILE), y: floor - Math.round(7.4 * TILE), w: Math.round(3.4 * TILE), h: Math.round(7.4 * TILE), gravity: 0.4, when: r('over') });

    b.flat(loftW + 2.8);
  },
  *solve(bot, r) {
    const holdNeed = bot.n >= 4 ? bot.n - 2 : 0;
    const edge = bot.at(r('edge')), crateStart = bot.at(r('crate')), loftX = bot.at(r('loft'));
    const overX = bot.at(r('over')), floor = bot.floorAt(r('edge'));
    const loftY = floor - Math.round(4.6 * TILE);
    const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
    const over = () => bot.on(r('over'));
    const setReady = () => bot.on(r('set')) && crate.right >= edge - 18;
    const holdBtn = holdNeed ? bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('hold'))! : null;

    // Phase 1: Line up left of the crate and push the Trampoline Crate snugly against the cliff-edge stop-curb!
    yield* bot.lineUp(crateStart - 22);
    yield* heave(bot, crateStart, () => setReady() || over());
    yield* bot.sync();

    // Release spot calibrated so thrown flyer lands on front half of the Trampoline Crate (~edge - 30) with vx ~ 410!
    const releaseX = edge - 256;
    const flyerSpot = releaseX + 28;
    const flyer = who(bot, 0);
    const onLoft = (p: typeof bot.p) => p.grounded && p.body.bottom <= loftY + 4 && p.body.cx >= loftX + 8;

    // Phase 2: Role 0 = Flyer, Role 1 = Thrower, Roles 2..n-1 = Hold button (at 4–7p) or idle spectators (at 3p)
    if (bot.role === 0) {
      while (!over()) {
        if (onLoft(bot.p)) {
          yield* bot.go(overX, { tol: 6, max: 3 });
          break;
        }
        yield* bot.go(flyerSpot, { tol: 4, max: 3 });
        yield* bot.until(() => bot.p.heldBy !== null || over());
        if (over()) break;
        yield* bot.until(() => bot.p.heldBy === null || over());
        if (over()) break;
        // Hold right all the way through the Trampoline Crate skip onto the 4.6t Far Loft!
        while (!onLoft(bot.p) && !over()) {
          bot.right = true;
          if (bot.p.grounded && bot.b.bottom >= floor - 4 && bot.b.cx < edge - 120) break;
          yield;
        }
        yield;
      }
      // Step off the right end of the Far Loft down to the exit floor
      yield* stepOff(bot, loftX + Math.round(3.4 * TILE) + 20);
      yield* bot.idle(0.2);
      return;
    }

    if (bot.role === 1) {
      while (!over()) {
        yield* bot.go(releaseX - 18, { tol: 6, max: 3 });
        yield* bot.until(() => (!holdNeed || bot.on(r('hold'))) && setReady() || over());
        if (over()) break;
        yield* grabAndThrow(bot, flyer, flyerSpot, releaseX, over);
        yield* bot.idle(1.5);
      }
    } else if (holdNeed && holdBtn) {
      const idx = bot.role - 2;
      const spot = holdNeed === 1
        ? holdBtn.props.x + holdBtn.width / 2
        : holdBtn.props.x + holdBtn.width - 18 - (idx / (holdNeed - 1)) * (holdBtn.width - 36);
      yield* bot.hold(spot, over);
    } else {
      yield* bot.hold(releaseX - 70 - (bot.role - 2) * 32, over);
    }

    // Everyone crosses once bridge & bottom gate open!
    yield* bot.until(over);
    yield* bot.idle(0.45 + bot.role * 0.12);
    // Hop right onto the bridge (jumping cleanly over the Trampoline Crate? Wait: avoid bouncing into the roof, wait — bridge is at floor!)
    // Actually, crate sits on `set` right before `edge`! Everyone walks/bounces OVER the crate? Wait: bouncing off crate goes to -244px and lands ON the Far Loft or across the pit!
    // Let's check: walking onto the Trampoline Crate bounces you right onto the bridge or past the crate — even simpler, jump over or bounce across!
    yield* bot.go(loftX + Math.round(3.4 * TILE) + 50, { through: true });
  },
});

/**
 * 2. Doggy Bounce: throw a friend across Pit 1 to wake Sleeping Evil Levi mid-flight and boop-skip off his fluffy
 * head across Pit 2 while he sits dizzy (weight 2) on the `dog` button. At 3–7p, teammates hold the near SinkPad
 * so the Far Crusher Gate lifts open in time!
 */
export const doggyBounce = (): Room => ({
  lay(b, r) {
    b.uses('throw');
    const sinkNeed = b.n >= 3 ? b.n - 2 : 0;
    const sinkW = sinkNeed ? Math.max(64, sinkNeed * 30 + 10) : 0;

    b.flatPx(crowd(b.n, 0.4)).flat(0.6);
    if (sinkNeed) {
      b.mark(r('near'), sinkW / 2);
      placeSinkPad(b, sinkW, r('near'), {
        need: sinkNeed,
        sinkSpeed: 24,
        perRider: 4,
        riseSpeed: 120,
        linger: 0.9,
        until: r('over'),
      });
      b.flat(1.6);
    } else {
      b.flat(2.4);
    }

    const floor = b.y;
    b.mark(r('edge'));
    b.sign('Boop the snoot!', -0.6, 3.0);

    // Pit 1 (4.8t, permanent bridge on `over`)
    const pit1Start = b.x;
    bridge(b, 4.8, r('over'), { stay: true });

    // Dog Island (2.4t = 96px): `dog` button (need: 2, w: 80) + Sleeping Evil Levi centered on island
    const islandLeft = b.x;
    const islandW = 2.4;
    const islandCenter = islandLeft + Math.round((islandW * TILE) / 2);
    b.sign('Shhh... trampoline dog', 1.2, 3.0);
    b.add(Button, { x: islandCenter - 40, y: floor, w: 80, emits: r('dog'), need: 2, linger: 0.6, until: r('over') });
    b.add(EvilLevi, { x: islandLeft + 4, to: islandLeft + Math.round(islandW * TILE) - 4, y: floor, sleep: true, startX: islandCenter, speed: 58, lunge: false });
    b.mark(r('island'), Math.round((islandW * TILE) / 2)).flat(islandW);

    // Pit 2 (2.6t, permanent bridge retracting into Far Bank so it never sticks into Pit 1!)
    rightBridge(b, 2.6, r('over'), { stay: true });

    // Far bank: 1.0t landing + Far Crusher Gate + `over` latch
    b.flat(1.0);
    const gateX = b.x;
    b.mark(r('gate'));
    b.block(0, 30, 0.8, 30 - 3.0);
    const gateWhen = b.n <= 2 ? `${r('dog')} | ${r('over')}` : `${r('dog')} & ${r('near')} | ${r('over')}`;
    b.add(Mover, { x: gateX, y: floor - 120, w: 32, h: 120, dy: -114, when: gateWhen, crush: true, look: 'gate', speed: 540, returnSpeed: 760 });
    b.flat(1.4);
    button(b, r('over'), 1, { latch: true }).sign('Good boy!', 0.4, 2.8);
    // Victory Low-G Hop: once `over` latches, the whole dog-island crossing becomes floaty so everybody bounds right over Levi!
    b.add(MoonZone, { x: pit1Start, y: floor - Math.round(3.6 * TILE), w: Math.round((4.8 + islandW + 2.6) * TILE), h: Math.round(3.6 * TILE), gravity: 0.48, when: r('over') });
    b.flat(2.4);
  },
  *solve(bot, r) {
    const sinkNeed = bot.n >= 3 ? bot.n - 2 : 0;
    const edge = bot.at(r('edge')), overX = bot.at(r('over')), gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('edge'));
    const pad = sinkNeed ? bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('near'))! : null;
    const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - floor) < 4 && Math.abs(e.props.startX! - bot.at(r('island'))) < 10)!;
    const over = () => bot.on(r('over'));
    const flyer = who(bot, 0), thrower = who(bot, 1);

    const lineX = pad ? pad.props.x - 18 : edge - 24;
    yield* bot.lineUp(lineX);

    const flyerSpot = edge - 14;
    const releaseX = edge - 4;

    if (bot.role === 0) {
      // Flyer: cross SinkPad onto launch strip, wait to be thrown, hold right through Levi boop-skip & open Crusher Gate!
      yield* bot.go(flyerSpot, { tol: 4, max: 4 });
      while (!over()) {
        if (bot.b.cx > gateX - 48) {
          yield* bot.go(overX, { tol: 6, max: 3 });
          break;
        }
        yield* bot.until(() => bot.p.heldBy !== null || over());
        if (over()) break;
        yield* bot.until(() => bot.p.heldBy === null || over());
        if (over()) break;
        while (!over()) {
          bot.right = true;
          if (bot.p.grounded && bot.b.cx > gateX - 54) break;
          yield;
        }
        yield;
      }
      yield* bot.idle(0.25);
      return;
    }

    if (bot.role === 1) {
      // Thrower: cross SinkPad onto launch strip, wait for SinkPad holders (at 3–7p), then throw Flyer from cliff edge!
      yield* bot.idle(0.14);
      yield* bot.go(edge - 44, { tol: 4, max: 4 });
      while (!over()) {
        if (bot.b.bottom < floor - 4) { bot.left = true; yield; continue; }
        yield* bot.until(() => (flyer.grounded && Math.abs(flyer.body.cx - flyerSpot) < 12 && (!sinkNeed || bot.on(r('near')))) || over());
        if (over()) break;
        yield* grabAndThrow(bot, flyer, flyerSpot, releaseX, over, 14);
        yield* bot.idle(1.8);
      }
    } else if (sinkNeed && pad) {
      // SinkPad Holders: wait for Thrower & Flyer to clear past SinkPad, then step on SinkPad (refreshing if ever too deep)!
      const idx = bot.role - 2;
      const safeX = pad.props.x - 22 - idx * 28;
      const padSlot = sinkNeed === 1
        ? pad.pad.cx
        : pad.props.x + pad.width - 18 - (idx / (sinkNeed - 1)) * (pad.width - 36);
      const frontClear = () => flyer.body.x > pad.pad.right + 4 && thrower.body.x > pad.pad.right + 4;
      yield* bot.hold(safeX, () => frontClear() || over());
      let resting = false;
      while (!over()) {
        if (pad.sunk > 0.68) resting = true;
        if (resting && pad.sunk < 0.14) resting = false;
        const dest = resting ? safeX : padSlot;
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (resting && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }
      if (bot.b.bottom > floor + 2) yield* bot.hopTo(safeX);
    }

    // Everyone crosses the bridges cleanly, hopping over Evil Levi if he woke back up!
    yield* bot.until(over);
    yield* bot.idle(0.55 + bot.role * 0.14);
    while (bot.b.cx < overX + 36) {
      bot.right = true;
      if (levi.awake && bot.p.grounded && levi.x > bot.b.cx && levi.x - bot.b.right < 54) bot.jump = true;
      else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
      yield;
    }
  },
});

/**
 * 3. Alley-Oop: throw a friend across Pit 1 onto the Sunken Header Island (1.0t below floor), kick the beach ball
 * onto their head, and jump together over the Bells line on the bonk to pop the Hoop lid open!
 */
export const alleyOop = (): Room => ({
  lay(b, r) {
    b.uses('throw');
    const bellsNeed = Math.max(1, b.n - 1);
    const leftW = Math.max(4.4 * TILE, crowd(bellsNeed, 1.8));
    const bankStart = b.x;
    const floor = b.y;

    b.flatPx(leftW);
    const ballX = b.x;
    b.mark(r('ball')).add(Ball, { x: ballX, y: floor });
    b.sign('Alley-oop!', -1.8, 3.2);
    // Bells line covers the full near bank up to behind the ball so all n - 1 near-bank players jump together!
    b.add(Bells, { x: bankStart, y: floor, w: Math.max(140, ballX - BALL_R - 18 - bankStart), need: bellsNeed, emits: r('air') });

    // Pit 1 (4.8t, bridge on `in`): near edge at ballX + 1.0t so island center lands at exact ballX + 6.55t!
    // Small anti-cheat lintel at 5.0t over Pit 1 blocks high running jump-kicks from bypassing the Header, while passing normal throws & standing kicks cleanly!
    b.flat(1.0).mark(r('edge'));
    b.block(2.0, 12, 2.2, 12 - 5.0);
    bridge(b, 4.8, r('in'), { stay: true });

    // Sunken Header Island (1.5t wide, 1.0t below b.y, center at ballX + 6.55t = edge + 5.55t)
    const islandW = 1.5;
    const islandStart = b.x;
    b.rise(-1.0);
    b.sign('Use your head!', 0.75, 4.0);
    b.mark(r('island'), Math.round((islandW * TILE) / 2)).flat(islandW);
    b.rise(1.0);

    // Pit 2 (3.0t, bridge retracting into Far Bank so it never sticks into Pit 1!)
    rightBridge(b, 3.0, r('in'), { stay: true });

    // Hoop at cx = islandCenter + 3.55t, y = floor - 96, w = 104, with Lid Mover (`air | in`)
    const islandCenter = ballX + 6.55 * TILE;
    const hoopCx = islandCenter + 3.55 * TILE;
    b.add(Hoop, { x: hoopCx - RING / 2, y: floor - 96, w: RING, emits: r('in'), floor });
    b.sign('SWISH!', (hoopCx - b.x) / TILE, 4.6);
    b.add(Mover, { x: hoopCx - RING / 2 - 8, y: floor - 96 - 26, w: RING + 10, h: 14, dy: -150, when: `${r('air')} | ${r('in')}`, look: 'gate', speed: 560, returnSpeed: 420 });
    // Swish Celebration! Once the ball scores, low-G stardust lifts the Header effortlessly out of the sunken island!
    b.add(MoonZone, { x: islandStart - Math.round(0.4 * TILE), y: floor - Math.round(3.0 * TILE), w: Math.round((islandW + 3.6) * TILE), h: Math.round(4.0 * TILE), gravity: 0.46, when: r('in') });

    b.flatPx(Math.max(80, hoopCx + RING / 2 + 24 - b.x));
    gate(b, r('in'), r('gate'), { stay: true }).flat(2.6);
  },
  *solve(bot, r) {
    const ballX = bot.at(r('ball')), islandX = bot.at(r('island')), gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('ball')), islandY = floor + TILE;
    const ball = bot.w.entities.find((e): e is Ball => e instanceof Ball && Math.abs(e.props.x - ballX) < 2)!;
    const won = () => bot.on(r('in'));
    const header = who(bot, 0);
    const onIsland = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - islandY) <= 4 && Math.abs(p.body.cx - islandX) < 46;

    const flyerSpot = ballX - 74;
    const releaseX = ballX - 52;
    const kickX = ballX - BALL_R - PLAYER.w / 2 - 6;

    yield* bot.lineUp(flyerSpot);

    if (bot.role === 0) {
      // Header: get thrown from well behind the ball (so action grabs instead of kicking!) onto the Sunken Header Island!
      while (!onIsland(bot.p) && !won()) {
        yield* bot.go(flyerSpot, { tol: 4, max: 3 });
        yield* bot.until(() => bot.p.heldBy !== null || onIsland(bot.p) || won());
        if (won() || onIsland(bot.p)) break;
        yield* bot.until(() => bot.p.heldBy === null || won());
        if (won()) break;
        // Hold right through the throw onto the Sunken Header Island, nudging to center once steering returns!
        while (!bot.p.grounded && !won()) {
          if (bot.p.thrown > 0 || bot.b.cx < islandX - 4) bot.right = true;
          else if (bot.b.cx > islandX + 6) bot.left = true;
          yield;
        }
        yield;
      }
      while (!won()) {
        const d = islandX - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
      // Hop cleanly out of the 1.0t sunken island onto the extended Pit 2 bridge and exit!
      yield* bot.idle(0.5);
      yield* bot.hopTo(islandX + 54);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    if (bot.role === 1) {
      // Thrower -> Kicker + Jumper!
      while (!onIsland(header) && !won()) {
        yield* grabAndThrow(bot, header, flyerSpot, releaseX, () => onIsland(header) || won());
        yield* bot.idle(0.9);
      }
      // Wait for Header to settle dead center, kick the ball, then hop right on the bonk so Bells opens the Lid!
      while (!won()) {
        yield* bot.go(kickX, { tol: 4, max: 2 });
        if (bot.p.facing < 0) { bot.right = true; yield; continue; }
        const ready = ball.resting && Math.abs(bot.b.cx - kickX) < 8 && bot.p.grounded && Math.abs(bot.b.vx) < 6 && onIsland(header) && Math.abs(header.body.cx - islandX) < 10;
        if (ready) {
          yield* bot.press();
          // Wait until ball approaches the Header's head, then jump on the bonk!
          yield* bot.until(() => won() || !ball.flying || ball.skin.cx > islandX - 42);
          if (!won() && ball.flying) yield* bot.hop();
          yield* bot.until(() => won() || !ball.flying);
        }
        yield;
      }
      yield* bot.idle(0.55);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    // Roles 2..n-1: hold spots over the Bells line and jump together on the bonk!
    const spot = kickX - 28 - (bot.role - 1) * 32;
    while (!won()) {
      yield* bot.hold(spot, () => won() || (ball.flying && ball.skin.cx > islandX - 42));
      if (!won() && ball.flying) {
        yield* bot.hop();
        yield* bot.until(() => won() || !ball.flying);
      }
      yield;
    }
    yield* bot.idle(0.55 + bot.role * 0.1);
    yield* bot.go(gateX + 56, { through: true });
  },
});

/**
 * 4. VIP Booth: a rapid-fire Spitter sprays shots across a 2-round DanceFloor. Throw 1 DJ (2–3p) or 2 DJs (4–7p)
 * up onto the overhead 3.0t one-way DJ Booth to press the `dj` button, slamming the Blast Shield down to block the
 * shots — then everybody (both DJs upstairs and dancers downstairs!) dances together to unlock the exit!
 */
export const vipBooth = (): Room => ({
  lay(b, r) {
    b.uses('throw');
    const djNeed = b.n >= 4 ? 2 : 1;
    const danceW = Math.max(Math.round(9.4 * TILE), crowd(b.n, 3.6));
    const boothW = Math.max(Math.round(3.4 * TILE), djNeed * 52 + 36);
    const btnW = Math.max(56, djNeed * 38 + 12);
    const floor = b.y;

    // Entry runway + rapid-fire Spitter shooting RIGHT across the DanceFloor
    b.flat(2.4);
    const spitterX = b.x;
    b.mark(r('spitter'));
    b.add(Spitter, { x: spitterX, y: floor, dir: 1, range: danceW + 5 * TILE, every: 1.05, speed: 220, phase: -1.2 });
    b.flat(1.8);

    // Blast Shield Mover right past the Spitter: raised (54px headroom) until `dj | done`, slams flush to floor to block shots!
    const shieldX = b.x;
    b.mark(r('shield'));
    b.add(Mover, { x: shieldX, y: floor - 170, w: 28, h: 116, dy: 54, when: `${r('dj')} | ${r('done')}`, look: 'gate', speed: 680, returnSpeed: 520 });
    b.flat(1.4);

    // DanceFloor (2 rounds) + overhead 3.0t one-way DJ Booth on the right half of the DanceFloor (plenty of throw runway!)
    const danceX = b.x;
    const djCx = danceX + danceW - Math.round(boothW / 2) - 20;
    b.add(DanceFloor, { x: danceX, y: floor, w: danceW, rounds: 2, emits: r('done') });
    b.mark(r('floor'), Math.round(danceW / 2));
    b.sign('Throw DJs up!', -4.8, 3.0);

    const boothX = djCx - Math.round(boothW / 2);
    b.block((boothX - danceX) / TILE, 3.0, boothW / TILE, 0.35, true);
    const btnX = djCx - Math.round(btnW / 2);
    b.add(Button, { x: btnX, y: floor - Math.round(3.0 * TILE), w: btnW, emits: r('dj'), need: djNeed, linger: 0.4, until: r('done') });
    b.sign('VIP Seating', danceW / TILE + 0.4, 3.8);
    // VIP Rave! The instant the dance finishes (`done`), the whole VIP club erupts into a low-G stardust rave with neon ceiling disco bumpers!
    b.add(MoonZone, { x: danceX, y: floor - Math.round(6.2 * TILE), w: danceW, h: Math.round(6.2 * TILE), gravity: 0.5, when: r('done') });
    b.add(Bumper, { x: danceX + Math.round(danceW * 0.28), y: floor - Math.round(5.4 * TILE), r: 20, power: 680, color: '#ff2ec4', when: r('done') });
    b.add(Bumper, { x: danceX + Math.round(danceW * 0.56), y: floor - Math.round(5.4 * TILE), r: 20, power: 680, color: '#00f5ff', when: r('done') });
    b.mark(r('dj'), djCx - danceX);

    b.flatPx(danceW).flat(1.0);
    gate(b, r('done'), r('gate'), { stay: true }).flat(2.2);
  },
  *solve(bot, r) {
    const djNeed = bot.n >= 4 ? 2 : 1;
    const spitterX = bot.at(r('spitter')), shieldX = bot.at(r('shield')), djX = bot.at(r('dj')), gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('spitter')), boothY = floor - Math.round(3.0 * TILE);
    const spitter = bot.w.entities.find((e): e is Spitter => e instanceof Spitter && Math.abs(e.props.x - spitterX) < 2)!;
    const club = bot.w.entities.find((e): e is DanceFloor => e instanceof DanceFloor && e.props.emits === r('done'))!;
    const done = () => bot.on(r('done'));
    const onBooth = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - boothY) <= 4 && Math.abs(p.body.cx - djX) < 70;
    const safeFromShots = () => bot.on(r('dj')) || !spitter.shots.some((s) => s.x > shieldX - 10 && s.x < bot.b.x + 8 && bot.b.x - s.x < 36);

    // Cross safely over the Spitter & under the Blast Shield onto the DanceFloor (pausing/jumping if catching a shot from behind!)
    const crossIn = function* (destX: number): Script {
      while (bot.b.cx < destX - 10 && !done()) {
        const ahead = spitter.shots.find((s) => s.x > bot.b.right - 4 && s.x - bot.b.right < 56);
        const behind = spitter.shots.find((s) => s.x < bot.b.x + 6 && bot.b.x - s.x < 46);
        if ((ahead || behind) && bot.p.grounded && bot.b.cx > spitterX + 44) {
          bot.jump = true;
          bot.right = !ahead;
          yield;
          continue;
        }
        if (bot.b.cx < spitterX + 46) {
          // Hop cleanly over the 42px Spitter body
          bot.right = true;
          if (bot.p.grounded && spitterX - bot.b.right < 26 && spitterX - bot.b.right > -30) bot.jump = true;
          else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        } else {
          bot.right = true;
          if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        }
        yield;
      }
    };

    yield* bot.lineUp(spitterX - 24);
    yield* bot.idle(bot.role * 0.16);

    // Throw onto a 3.0t (120px) platform travels ~169px horizontally; throw nearest DJ FIRST so nobody ever crosses in line!
    // Line order (left to right): [extra dancers..., Thrower (role=djNeed), DJ(role=djNeed-1), ..., DJ(role=0)]
    // Throw order: role = djNeed - 1 FIRST (lands on right slot djX + 18), then role = 0 SECOND (lands on left slot djX - 18)!
    const throwOrder = djNeed === 2 ? [1, 0] : [0];
    const djSlot = (orderIdx: number) => (djNeed === 1 ? djX : djX + (orderIdx === 0 ? 18 : -18));
    const releaseFor = (orderIdx: number) => djSlot(orderIdx) - 166;
    const flyerFor = (orderIdx: number) => releaseFor(orderIdx) + 28;

    if (bot.role < djNeed) {
      const orderIdx = throwOrder.indexOf(bot.role);
      const mySpot = djSlot(orderIdx);
      const myFlyerSpot = flyerFor(orderIdx);
      const prevDj = orderIdx > 0 ? who(bot, throwOrder[orderIdx - 1]) : null;
      // Front DJ (orderIdx 1 at 4–7p) stands slightly ahead while Thrower tosses the nearer DJ first!
      yield* crossIn(myFlyerSpot + orderIdx * 42);
      if (prevDj) yield* bot.until(() => onBooth(prevDj) || done());
      while (!onBooth(bot.p) && !done()) {
        while ((Math.abs(bot.b.cx - myFlyerSpot) > 8 || !bot.p.grounded) && bot.p.heldBy === null && !onBooth(bot.p) && !done()) {
          if (Math.abs(bot.b.cx - myFlyerSpot) > 6) yield* bot.go(myFlyerSpot, { tol: 5, max: 1.5 });
          else yield;
        }
        if (done() || onBooth(bot.p)) break;
        yield* bot.until(() => bot.p.heldBy !== null || Math.abs(bot.b.cx - myFlyerSpot) > 16 || onBooth(bot.p) || done());
        if (done() || onBooth(bot.p) || bot.p.heldBy === null) continue;
        yield* bot.until(() => bot.p.heldBy === null || done());
        if (done()) break;
        while (!bot.p.grounded && !done()) {
          if (bot.p.thrown <= 0) {
            const d = mySpot - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
        yield;
      }
      // Stand on DJ Booth button and dance every round with the club!
      while (!done()) {
        if (Math.abs(bot.b.cx - mySpot) > 10) yield* bot.walk(mySpot);
        if (!club.state.done && bot.p.emote?.id !== club.wants) bot.p.react(bot.w, club.wants);
        yield;
      }
      // Drop off the right side of the DJ Booth and head out!
      while (bot.b.bottom < floor - 4) { bot.right = true; yield; }
      yield* bot.idle(0.2);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    if (bot.role === djNeed) {
      // Thrower: cross in, throw DJ(s) in front-of-thrower order up onto the 3.0t DJ Booth!
      yield* crossIn(releaseFor(0) - 8);
      for (let ti = 0; ti < throwOrder.length; ti++) {
        const target = who(bot, throwOrder[ti]);
        const fSpot = flyerFor(ti), rSpot = releaseFor(ti);
        while (!onBooth(target) && !done()) {
          yield* bot.go(fSpot - 30, { tol: 6, max: 2 });
          yield* bot.until(() => (target.grounded && Math.abs(target.body.cx - fSpot) < 22 && safeFromShots()) || onBooth(target) || done());
          if (onBooth(target) || done()) break;
          yield* grabAndThrow(bot, target, fSpot, rSpot, () => onBooth(target) || done(), 24);
          yield* bot.idle(0.6);
        }
      }
    } else {
      // Extra dancers: cross in and wait safely left of Thrower (never blocking Thrower or DJs!) while Blast Shield drops!
      const extraIdx = bot.role - djNeed - 1;
      const waitX = Math.max(shieldX + 36, releaseFor(1) - 48 - extraIdx * 32);
      yield* crossIn(waitX);
    }

    // Downstairs dancers: once Blast Shield is down (`dj`), stand on DanceFloor in arrival order (no crossing!) and emote!
    const floorCx = bot.at(r('floor'));
    const downCount = bot.n - djNeed;
    const downIdx = bot.role - djNeed;
    const danceSpot = floorCx + ((downCount - 1) / 2 - downIdx) * 32;
    while (!done()) {
      if (!bot.on(r('dj'))) { yield; continue; }
      if (Math.abs(bot.b.cx - danceSpot) > 12 && bot.p.grounded) yield* bot.go(danceSpot, { tol: 8, max: 1.5 });
      if (!club.state.done && bot.p.grounded && Math.abs(bot.b.vx) < 20 && bot.p.emote?.id !== club.wants) bot.p.react(bot.w, club.wants);
      yield;
    }
    yield* bot.idle(0.35 + bot.role * 0.08);
    yield* bot.go(gateX + 56, { through: true });
  },
});

/**
 * 5. Slingshot Squad: trigger the Stomper to catapult 2 flyers 8.2t up onto Sky Ledge A (at 2p, Bait triggers the
 * Stomper from the right and sprints onto the Catapult pad with their partner!), hold the ground button at 3–7p to
 * open Sky Ledge B's Crusher Shutter, and throw across the 5.6t Sky Gap to latch `over`!
 */
export const slingshotSquad = (): Room => ({
  lay(b, r) {
    b.uses('throw');
    const holdNeed = b.n >= 3 ? b.n - 2 : 0;
    const holdW = holdNeed ? Math.max(56, holdNeed * 30 + 10) : 0;
    const pad = 96;
    const catW = Math.round(4.4 * TILE) + pad;
    const up = 8.2;

    b.flatPx(crowd(b.n, 0.5)).flat(1.5);
    const sX = b.x, floor = b.y;
    b.mark(r('trap'));
    b.sign('Wait for it...', -0.8, 3.0);
    b.add(Stomper, { x: sX, y: floor, emits: r('hit'), rest: 0.8 });
    b.add(Catapult, { x: sX, y: floor, w: catW, pad, lift: up * TILE + 60, when: r('hit') });
    b.mark(r('pad'), catW - pad / 2).flatPx(catW);

    // Small buffer before Sky Ledge A if 6–7p need wider ground hold button under Sky Ledge A
    const preGap = b.n >= 6 ? 1.2 : 0.2;
    b.flat(preGap);

    // Sky Ledge A (up = 8.2t, w = 3.6t, one-way) with solid wall + bottom 3.0t gate (`over`, `stay: true`)
    const ledgeAX = b.x;
    const ledgeAW = 3.6;
    b.mark(r('ledgeA'));
    b.block(0, up, ledgeAW, 0.4, true);
    b.sign('Sky Yeet!', 1.8, up + 2.2);
    // Solid wall (3.0t .. 8.2t) + bottom 3.0t gate at the right edge of Sky Ledge A
    const wallX = ledgeAX + Math.round((ledgeAW - 0.8) * TILE);
    b.block(ledgeAW - 0.8, up, 0.8, up - 3.0);
    b.add(Mover, { x: wallX, y: floor - 120, w: 32, h: 120, dy: -114, when: r('over'), stay: true, look: 'gate', speed: 380 });
    b.mark(r('gate'), wallX - ledgeAX);

    // Ground hold button (at 3–7p) under Sky Ledge A left of the bottom gate
    if (holdNeed) {
      const holdX = wallX - 10 - holdW;
      b.add(Button, { x: holdX, y: floor, w: holdW, emits: r('hold'), need: holdNeed, linger: 0.45, until: r('over') });
      b.mark(r('hold'), holdX - ledgeAX + holdW / 2);
    }

    b.flat(ledgeAW);

    // 5.6t Sky Gap (pit below with permanent bridge on `over` so falling short never skips the bottom gate!)
    bridge(b, 5.6, r('over'), { stay: true });

    // Sky Ledge B (up = 8.2t, w = 3.0t) with Crusher Shutter (at 3–7p) + `over` latch
    const ledgeBX = b.x;
    const ledgeBW = 3.0;
    b.mark(r('ledgeB'));
    b.block(0, up, ledgeBW, 0.45);
    if (holdNeed) {
      // Roof at 11.7t (3.5t headroom) + Crusher Shutter guarding Sky Ledge B
      b.block(0, 30, ledgeBW, 30 - (up + 3.5));
      b.add(Mover, { x: ledgeBX, y: floor - Math.round((up + 3.5) * TILE), w: 28, h: Math.round(3.5 * TILE), dy: -Math.round(3.5 * TILE) + 6, when: `${r('hold')} | ${r('over')}`, crush: true, look: 'gate', speed: 540, returnSpeed: 760 });
    }
    const overX = ledgeBX + Math.round(ledgeBW * TILE) - 56;
    b.add(Button, { x: overX, y: floor - Math.round(up * TILE), w: 50, emits: r('over'), need: 1, latch: true });
    b.mark(r('over'), overX - ledgeBX + 25);
    b.sign('Cloud 9!', 1.5, up + 2.4);
    // Cloud-9 Parachute! Once `over` latches, low-G stardust covers the 8.2t sky descent so both flyers glide down like parachuters!
    b.add(MoonZone, { x: ledgeAX + Math.round(ledgeAW * TILE), y: floor - Math.round((up + 2.6) * TILE), w: Math.round((5.6 + ledgeBW + 2.4) * TILE), h: Math.round((up + 2.6) * TILE), gravity: 0.38, when: r('over') });

    b.flat(ledgeBW + 2.6);
  },
  *solve(bot, r) {
    const holdNeed = bot.n >= 3 ? bot.n - 2 : 0;
    const sX = bot.at(r('trap')), padX = bot.at(r('pad'));
    const ledgeAX = bot.at(r('ledgeA')), ledgeBX = bot.at(r('ledgeB')), overX = bot.at(r('over'));
    const floor = bot.floorAt(r('trap')), skyY = floor - Math.round(8.2 * TILE);
    const stomper = bot.w.entities.find((e): e is Stomper => e instanceof Stomper && e.props.x === sX)!;
    const holdBtn = holdNeed ? bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('hold'))! : null;
    const over = () => bot.on(r('over'));

    const ledgeARight = ledgeAX + Math.round(3.6 * TILE);
    const onLedgeA = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - skyY) <= 4 && p.body.cx >= ledgeAX - 4 && p.body.cx <= ledgeARight + 4;
    const onLedgeB = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - skyY) <= 4 && p.body.cx >= ledgeBX + 4;
    const flyer = who(bot, 0), thrower = who(bot, 1);

    yield* bot.lineUp(sX - 80);

    // 2p: Role 0 waits on Catapult pad; Role 1 triggers Stomper from the RIGHT (`sX + 3.0t`) and sprints onto Catapult pad!
    // 3–7p: Roles 0 & 1 wait on Catapult pad; Role 2 triggers Stomper from the LEFT (`sX - 36`) then joins Ground Holders!
    if (bot.role < 2) {
      const myPadX = bot.role === 0 ? padX + 20 : padX - 20;
      const mySkySpot = bot.role === 0 ? ledgeARight - 22 : ledgeARight - 58;

      if (bot.n === 2 && bot.role === 1) {
        // Wait for partner to reach Catapult pad first, then trigger Stomper from right (`sX + 3.0t`) and sprint onto pad!
        yield* bot.go(sX + 3.6 * TILE, { tol: 10, max: 4 });
        yield* bot.until(() => (flyer.grounded && Math.abs(flyer.body.cx - (padX + 20)) < 16) || onLedgeA(bot.p) || over());
        while (!onLedgeA(bot.p) && !over()) {
          if (!bot.p.grounded && bot.b.vy < -500) {
            yield* sail(bot);
            continue;
          }
          if (stomper.mode === 'up') {
            // Walk left to sX + 3.0t (sX + 120, inside Stomper's right nose zone [sX - 46, sX + 126]!)
            if (bot.b.x > sX + 122) bot.left = true;
            else bot.right = true;
          } else {
            // Stomper triggered! Sprint immediately onto Catapult pad beside partner!
            const d = myPadX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
      } else {
        // Ride Catapult up onto Sky Ledge A!
        while (!onLedgeA(bot.p) && !onLedgeB(bot.p) && !over()) {
          if (!bot.p.grounded && bot.b.vy < -500) {
            while (!bot.p.grounded && !over()) {
              const d = mySkySpot - bot.b.cx;
              if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              yield;
            }
            continue;
          }
          if (Math.abs(bot.b.cx - myPadX) > 10) yield* bot.go(myPadX, { tol: 6, max: 3 });
          yield;
        }
      }

      // Now BOTH Role 0 & Role 1 are on Sky Ledge A! Throw Role 0 across the 5.6t Sky Gap onto Sky Ledge B!
      const flyerSpot = ledgeARight - 22;
      const releaseX = ledgeARight - 8;

      if (bot.role === 0) {
        while (!over()) {
          if (onLedgeB(bot.p)) {
            yield* bot.go(overX, { tol: 6, max: 3 });
            break;
          }
          yield* bot.walk(flyerSpot);
          yield* bot.until(() => bot.p.heldBy !== null || onLedgeB(bot.p) || over());
          if (over() || onLedgeB(bot.p)) break;
          yield* bot.until(() => bot.p.heldBy === null || over());
          if (over()) break;
          while (!bot.p.grounded && !over()) { bot.right = true; yield; }
          yield;
        }
        yield* stepOff(bot, ledgeBX + Math.round(3.0 * TILE) + 20);
        yield* bot.idle(0.2);
        return;
      } else {
        while (!over()) {
          yield* bot.walk(ledgeARight - 58);
          yield* bot.until(() => (onLedgeA(flyer) && (!holdNeed || bot.on(r('hold')))) || over());
          if (over()) break;
          yield* grabAndThrow(bot, flyer, flyerSpot, releaseX, over);
          yield* bot.idle(1.5);
        }
        // Drop off Sky Ledge A onto the extended 5.6t bridge and walk out!
        yield* bot.idle(0.5);
        yield* stepOff(bot, ledgeARight + 24);
        yield* bot.go(ledgeBX + Math.round(3.0 * TILE) + 40, { through: true });
        return;
      }
    }

    // 3–7p Ground Holders (roles 2..n-1):
    const hIdx = bot.role - 2;
    const holdSpot = holdNeed === 1
      ? holdBtn!.props.x + holdBtn!.width / 2
      : holdBtn!.props.x + holdBtn!.width - 18 - (hIdx / (holdNeed - 1)) * (holdBtn!.width - 36);
    const bothUp = () => (onLedgeA(flyer) || onLedgeB(flyer)) && onLedgeA(thrower);
    const flyersOnPad = () => flyer.grounded && thrower.grounded && flyer.body.x > sX + 4.4 * TILE - 4 && thrower.body.x > sX + 4.4 * TILE - 4;
    const needLaunch = () => !over() && !bothUp() && (flyer.body.bottom >= floor - 4 || thrower.body.bottom >= floor - 4);

    if (hIdx === 0) {
      // Role 2: trigger Stomper until both flyers are up on Sky Ledge A (re-triggering from right if anyone ever drops back down!), then hold `hold`!
      yield* bot.go(sX - 78, { tol: 8, max: 3 });
      yield* bot.until(() => flyersOnPad() || bothUp() || over());
      while (!over()) {
        // If accidentally launched onto Sky Ledge A while crossing the Catapult pad, step right back off left to the floor!
        if (bot.b.bottom < floor - 40) {
          bot.left = true;
          yield;
          continue;
        }
        if (needLaunch()) {
          if (bot.b.cx < sX) {
            if (stomper.mode === 'up') {
              if (bot.b.right < sX - 24) bot.right = true;
            } else if (bot.b.right > sX - 50) {
              bot.left = true;
            }
          } else {
            // Already right of Stomper: trigger from the RIGHT edge (`sX + 122`) and step back right!
            if (stomper.mode === 'up') {
              if (bot.b.x > sX + 120) bot.left = true;
            } else if (bot.b.x < sX + 148) {
              bot.right = true;
            }
          }
          yield;
          continue;
        }
        if (Math.abs(bot.b.cx - holdSpot) > 10) yield* bot.go(holdSpot, { tol: 6, max: 4 });
        else {
          const d = holdSpot - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          yield;
        }
      }
    } else {
      // Remaining Ground Holders wait well left of Role 2 until both flyers launch, then walk onto `hold`!
      yield* bot.hold(sX - 134 - (hIdx - 1) * 34, () => bothUp() || over());
      yield* bot.idle(hIdx * 0.14);
      while (!over()) {
        if (bot.b.bottom < floor - 40) { bot.left = true; yield; continue; }
        if (Math.abs(bot.b.cx - holdSpot) > 10) yield* bot.go(holdSpot, { tol: 6, max: 4 });
        else {
          const d = holdSpot - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          yield;
        }
      }
    }

    yield* bot.until(over);
    yield* bot.idle(0.55 + hIdx * 0.12);
    yield* bot.go(ledgeBX + Math.round(3.0 * TILE) + 40, { through: true });
  },
});

/**
 * 6. Bucket Brigade (Key Finale): two-stage throw relay across twin 4.8t pits via a 2.0t Middle Island!
 * - 2p: throw to Middle Island (`b1` latch opens Pit 1 bridge), cross, throw across Pit 2 to Key + `over` latch.
 * - 3–4p: SinkPad (`need: n - 2`) opens the Far Crusher Shutter; relay 1 flyer across both pits to Key + `over` (need: 1).
 * - 5–7p: SinkPad (`need: n - 3`) opens the Far Crusher Shutter; relay TWO flyers one-by-one across the bare Middle Island
 *   to grab the Key and press `over` (`need: 2`) together!
 */
export const bucketBrigade = (): Room => ({
  lay(b, r) {
    b.uses('throw');
    const two = b.n === 2;
    const sinkNeed = two ? 0 : b.n >= 5 ? b.n - 3 : b.n - 2;
    const overNeed = b.n >= 5 ? 2 : 1;
    const sinkW = sinkNeed ? Math.max(60, sinkNeed * 28 + 8) : 0;

    b.flatPx(crowd(b.n, 0.3)).flat(0.4);
    const floor = b.y;

    if (sinkNeed) {
      b.mark(r('sink'), sinkW / 2);
      placeSinkPad(b, sinkW, r('sink'), {
        need: sinkNeed,
        sinkSpeed: 18,
        perRider: 4,
        riseSpeed: 130,
        linger: 0.85,
        until: r('over'),
      });
      b.flat(1.6);
    } else {
      b.flat(2.4);
    }

    b.mark(r('edge1'));
    b.sign('Relay launch!', -0.8, 3.0);
    const pit1X = b.x;
    // Pit 1 (4.8t): at 2p bridged on `b1 | over`, at 3–7p bridged on `over`
    bridge(b, 4.8, two ? `${r('b1')} | ${r('over')}` : r('over'), { stay: true });

    // 2.0t Middle Island (`b1` latch at 2p; bare catcher island at 3–7p)
    const midLeft = b.x;
    b.mark(r('mid'), TILE);
    b.sign('Catch & toss!', 1.0, 3.0);
    if (two) {
      b.add(Button, { x: midLeft + 16, y: floor, w: 48, emits: r('b1'), need: 1, latch: true });
      b.mark(r('b1'), 40);
    }
    b.flat(2.0).mark(r('edge2'));

    // Pit 2 (4.8t, bridge retracts into Far Bank so it never sticks into Pit 1!)
    rightBridge(b, 4.8, r('over'), { stay: true });

    // Far Bank: Crusher Shutter (3–7p, 3.6t tall clearance so thrown arcs sail right through!) + Key + `over` latch
    if (sinkNeed) {
      b.flat(0.3).mark(r('shutter'));
      const shutterX = b.x;
      b.block(0, 30, 0.7, 30 - 3.6);
      b.add(Mover, { x: shutterX, y: floor - Math.round(3.6 * TILE), w: 28, h: Math.round(3.6 * TILE), dy: -Math.round(3.6 * TILE) + 6, when: `${r('sink')} | ${r('over')}`, crush: true, look: 'gate', speed: 560, returnSpeed: 760 });
      b.flat(0.75);
    } else {
      b.flat(1.2);
    }

    const overW = overNeed === 2 ? 64 : 52;
    b.add(Key, { x: b.x + Math.round(overW / 2), y: floor - 36 });
    b.sign('VIP Delivery!', 0.6, 3.2);
    button(b, r('over'), overNeed, { latch: true, w: overW });
    // Victory Relay Bubble: once the Key & `over` latch fire, float across both 4.8t bridges to the locked Exit!
    b.add(MoonZone, { x: pit1X, y: floor - Math.round(3.6 * TILE), w: Math.round(11.6 * TILE), h: Math.round(3.6 * TILE), gravity: 0.45, when: r('over') });
    b.flat(1.5);
  },
  *solve(bot, r) {
    const two = bot.n === 2;
    const sinkNeed = two ? 0 : bot.n >= 5 ? bot.n - 3 : bot.n - 2;
    const overNeed = bot.n >= 5 ? 2 : 1;
    const edge1 = bot.at(r('edge1')), midX = bot.at(r('mid')), edge2 = bot.at(r('edge2')), overX = bot.at(r('over'));
    const floor = bot.floorAt(r('edge1'));
    const pad = sinkNeed ? bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('sink'))! : null;
    const shutterX = sinkNeed ? bot.at(r('shutter')) : edge2 + Math.round(4.8 * TILE);
    const over = () => bot.on(r('over'));
    const onMid = (p: typeof bot.p) => p.grounded && p.body.cx >= edge1 + 4.8 * TILE + 2 && p.body.cx <= edge2 - 2;
    const onFar = (p: typeof bot.p) => p.grounded && p.body.x > shutterX + 32;

    const lineX = pad ? pad.props.x - 16 : edge1 - 24;
    yield* bot.lineUp(lineX);

    // 2p: Role 1 throws Role 0 to Middle Island -> `b1` latch -> Role 1 crosses -> throws Role 0 to Far Bank -> Key + `over`!
    if (two) {
      const flyer = who(bot, 0);
      if (bot.role === 0) {
        yield* bot.go(edge1 - 22, { tol: 4, max: 3 });
        yield* bot.until(() => bot.p.heldBy !== null || onMid(bot.p));
        yield* bot.until(() => bot.p.heldBy === null || onMid(bot.p));
        while (!bot.p.grounded) {
          if (bot.p.thrown <= 0) bot.steer(Math.sign(midX - bot.b.cx));
          yield;
        }
        yield* bot.go(midX + 16, { tol: 6, max: 2 });
        yield* bot.until(() => bot.on(r('b1')));
        yield* bot.until(() => bot.p.heldBy !== null || onFar(bot.p));
        yield* bot.until(() => bot.p.heldBy === null || onFar(bot.p));
        while (!bot.p.grounded) { bot.right = true; yield; }
        yield* bot.go(overX, { tol: 6, max: 3 });
        yield* bot.until(over);
      } else {
        yield* grabAndThrow(bot, flyer, edge1 - 22, edge1 - 20, () => onMid(flyer) || over());
        yield* bot.until(() => bot.on(r('b1')) || over());
        yield* bot.idle(0.5);
        yield* bot.go(midX - 18, { tol: 5, max: 3 });
        yield* grabAndThrow(bot, flyer, midX + 16, edge2 - 14, () => onFar(flyer) || over(), 16);
        yield* bot.until(over);
        yield* bot.idle(0.5);
      }
      return;
    }

    // 3–7p Bucket Brigade!
    // Roles:
    //   0 .. overNeed - 1 : Far Flyers (1 at 3–4p, 2 at 5–7p)
    //   overNeed          : Middle-Thrower (throws Flyer 1 to Mid, then gets thrown to Mid by Role overNeed+1, then catches & throws Flyers to Far!)
    //   overNeed + 1 .. n-1 : SinkPad Holders (Role overNeed+1 is also the Near-Bank Relay Thrower!)
    const midThrowerRole = overNeed;
    const nearRelayRole = overNeed + 1;
    const midThrower = who(bot, midThrowerRole);
    const flyer0 = who(bot, 0);
    const flyer1 = overNeed === 2 ? who(bot, 1) : null;
    const overSlot = (i: number) => (overNeed === 1 ? overX : overX + (i === 0 ? -12 : 12));

    const launchFlyerSpot = edge1 - 20;
    const launchRelease = edge1 - 20;
    const midCatchSpot = midX + 16;
    const midThrowerSpot = midX - 20;

    // Land gently on the 2.0t Middle Island after being thrown from Near Bank
    const landOnMid = function* (targetX: number): Script {
      while (!bot.p.grounded && !over()) {
        if (bot.p.thrown <= 0) {
          const d = targetX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
        yield;
      }
      if (!over()) yield* bot.walk(targetX);
    };

    if (bot.role === 0) {
      // Far Flyer 1: thrown by Middle-Thrower to Mid -> thrown by Middle-Thrower to Far -> grab Key & stand on `over`!
      yield* bot.go(launchFlyerSpot, { tol: 4, max: 4 });
      yield* bot.until(() => bot.p.heldBy !== null || onMid(bot.p) || over());
      yield* bot.until(() => bot.p.heldBy === null || onMid(bot.p) || over());
      if (!onMid(bot.p) && !over()) yield* landOnMid(midCatchSpot);
      yield* bot.until(() => bot.p.heldBy !== null || onFar(bot.p) || over());
      yield* bot.until(() => bot.p.heldBy === null || onFar(bot.p) || over());
      while (!bot.p.grounded && !over()) { bot.right = true; yield; }
      yield* bot.hold(overSlot(0), over);
      return;
    }

    if (overNeed === 2 && bot.role === 1) {
      // Far Flyer 2 (5–7p): wait just left of SinkPad until Flyer 1 is already across Pit 2, then walk/hop cleanly to launchFlyerSpot!
      const waitX = pad!.props.x - 18;
      yield* bot.hold(waitX, () => (onMid(midThrower) && onFar(flyer0)) || over());
      while (bot.p.heldBy === null && !onMid(bot.p) && !over()) {
        if (Math.abs(bot.b.cx - launchFlyerSpot) > 6) {
          const blocked = bot.p.grounded && bot.b.cx < launchFlyerSpot - 20 &&
            bot.w.players.some((p) => p !== bot.p && p.present && p.body.cx > bot.b.cx && p.body.cx - bot.b.cx < 44);
          if (blocked) {
            yield* bot.hopTo(Math.min(launchFlyerSpot, bot.b.cx + 76));
          } else {
            yield* bot.go(launchFlyerSpot, { tol: 4, max: 1.5 });
          }
        }
        yield;
      }
      yield* bot.until(() => bot.p.heldBy === null || onMid(bot.p) || over());
      if (!onMid(bot.p) && !over()) yield* landOnMid(midCatchSpot);
      yield* bot.until(() => bot.p.heldBy !== null || onFar(bot.p) || over());
      yield* bot.until(() => bot.p.heldBy === null || onFar(bot.p) || over());
      while (!bot.p.grounded && !over()) { bot.right = true; yield; }
      yield* bot.hold(overSlot(1), over);
      return;
    }

    const shutterMover = sinkNeed ? bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - shutterX) < 4)! : null;
    const shutterOpen = () => !shutterMover || shutterMover.slab.bottom <= floor - 110;

    if (bot.role === midThrowerRole) {
      // Middle-Thrower:
      // 1) Cross SinkPad and throw Flyer 1 onto Middle Island
      yield* bot.idle(0.15);
      yield* grabAndThrow(bot, flyer0, launchFlyerSpot, launchRelease, () => onMid(flyer0) || over());
      yield* bot.until(() => onMid(flyer0) || over());
      // 2) Step onto launchFlyerSpot and get thrown onto Middle Island by Near-Bank Relay Thrower!
      yield* bot.go(launchFlyerSpot, { tol: 4, max: 3 });
      yield* bot.until(() => bot.p.heldBy !== null || onMid(bot.p) || over());
      yield* bot.until(() => bot.p.heldBy === null || onMid(bot.p) || over());
      if (!onMid(bot.p) && !over()) yield* landOnMid(midThrowerSpot);
      // Helper: grab flyer on Middle Island FIRST, walk to edge2 - 14, THEN wait for shutter to open and throw immediately!
      const tossFromMid = function* (target: typeof flyer0): Script {
        while (!onFar(target) && !over()) {
          yield* bot.walk(midThrowerSpot);
          yield* bot.until(() => onMid(target) || onFar(target) || over());
          if (onFar(target) || over()) break;
          while (bot.p.facing < 0 && !over()) { bot.right = true; yield; }
          yield* bot.idle(0.05);
          while (!bot.p.holding && !onFar(target) && !over()) {
            if (target.body.x - bot.b.right > 10 && bot.b.cx < edge2 - 14) { bot.right = true; yield; }
            else yield* bot.press();
          }
          if (onFar(target) || over()) break;
          while (Math.abs(bot.b.cx - (edge2 - 14)) > 5 && !over()) {
            bot.steer(Math.sign(edge2 - 14 - bot.b.cx));
            yield;
          }
          while (bot.p.facing < 0 && !over()) { bot.right = true; yield; }
          yield* bot.until(() => (bot.on(r('sink')) && shutterOpen()) || over());
          if (bot.p.holding && !over()) yield* bot.press();
          yield* bot.idle(1.2);
        }
      };
      // 3) Throw Flyer 1 across Pit 2!
      yield* tossFromMid(flyer0);
      // 4) At 5–7p, catch Flyer 2 on Middle Island and throw Flyer 2 across Pit 2 too!
      if (flyer1) yield* tossFromMid(flyer1);
      yield* bot.until(over);
      yield* bot.idle(0.5);
      return;
    }

    // SinkPad Holders (roles nearRelayRole .. n - 1):
    // Keep safeX tightly parked right behind the SinkPad (never left of pad.x - 38) so PACK = 795px leash NEVER pulls Flyer 1 back!
    const hIdx = bot.role - nearRelayRole;
    const safeX = Math.max(pad!.props.x - 38, pad!.props.x - 24 - (hIdx - 1) * 28);
    const padSlot = sinkNeed === 1
      ? pad!.pad.cx
      : pad!.props.x + pad!.width - 15 - (hIdx / (sinkNeed - 1)) * (pad!.width - 30);
    // Only press SinkPad once Middle-Thrower has grabbed a flyer (or while a flyer is crossing Pit 2 / shutter)!
    const wantShutter = () =>
      !over() &&
      onMid(midThrower) &&
      (midThrower.holding !== null ||
        (!onFar(flyer0) && flyer0.body.cx > edge2 - 20) ||
        (!!flyer1 && !onFar(flyer1) && flyer1.body.cx > edge2 - 20));

    if (bot.role === nearRelayRole) {
      // Near-Bank Relay Thrower + Rightmost SinkPad Holder!
      // Wait until Flyer 1 is on Mid, then throw Middle-Thrower onto Mid!
      yield* bot.hold(pad!.props.x - 14, () => (onMid(flyer0) && midThrower.grounded && Math.abs(midThrower.body.cx - launchFlyerSpot) < 16) || onMid(midThrower) || over());
      if (!onMid(midThrower) && !over()) {
        yield* grabAndThrow(bot, midThrower, launchFlyerSpot, launchRelease, () => onMid(midThrower) || over());
        yield* bot.until(() => onMid(midThrower) || over());
      }
      // Stand off SinkPad until Middle-Thrower picks up Flyer 1, then step onto SinkPad!
      while (!onFar(flyer0) && !over()) {
        const wantOn = wantShutter();
        const dest = wantOn ? padSlot : edge1 - 44;
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (!wantOn && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }
      // At 5–7p: step LEFT off SinkPad so Flyer 2 walks freely onto launchFlyerSpot first, then step behind Flyer 2 and throw!
      if (flyer1 && !over()) {
        yield* bot.until(() => (flyer1.grounded && Math.abs(flyer1.body.cx - launchFlyerSpot) < 16) || onMid(flyer1) || onFar(flyer1) || over());
        while (bot.b.bottom > floor + 2 && !over()) {
          bot.right = true;
          bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
        while (!onMid(flyer1) && !onFar(flyer1) && !over()) {
          if (bot.b.bottom < floor - 4) { bot.left = true; yield; continue; }
          yield* grabAndThrow(bot, flyer1, launchFlyerSpot, launchRelease, () => onMid(flyer1) || onFar(flyer1) || over(), 16);
          yield* bot.idle(0.9);
        }
        while (!over()) {
          const wantOn = wantShutter();
          const dest = wantOn ? padSlot : edge1 - 44;
          const d = dest - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (!wantOn && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
      }
      if (bot.b.bottom > floor + 2) yield* bot.hopTo(edge1 - 44);
      yield* bot.until(over);
      yield* bot.idle(0.55);
      return;
    }

    // Remaining SinkPad Holders: wait off SinkPad until Middle-Thrower picks up a flyer, then step on cleanly!
    yield* bot.hold(safeX, () => wantShutter() || over());
    while (!over()) {
      const wantOn = wantShutter();
      const dest = wantOn ? padSlot : safeX;
      const d = dest - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (!wantOn && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
      yield;
    }
    if (bot.b.bottom > floor + 2) yield* bot.hopTo(safeX);
    yield* bot.idle(0.55 + hIdx * 0.12);
  },
});
