import { TILE, TICK } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { BigGuy } from '../entities/big-guy.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { Chaser } from '../entities/chaser.ts';
import { Escort } from '../entities/escort.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Gale } from '../entities/gale.ts';
import { Laser } from '../entities/laser.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { TeamBlock } from '../entities/team-block.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd, share } from '../level/scale.ts';
import { arrival } from './parts.ts';
import type { Room } from './room.ts';

const TALL = 84;
const guyW = (n: number) => Math.round(crowd(n, 3) + 24);
const leadSun = (n: number) => (n % 2 ? n - 1 : n - 2);
const leadMoon = (n: number) => (n % 2 ? n - 2 : n - 1);

/**
 * Room 1: Shotgun Crossfire.
 * Low 2.2t (88px) tunnel (11t) with an Orange Sun front laser (`off: done`), an Indigo Moon rear laser
 * (`off: !armed | done`, armed by an entry latch), and a Sleeping Evil Levi in the middle.
 * Line up Moon-in-back / Sun-in-front and tiptoe silently without jumping to `arrival(done)`.
 */
export const shotgunCrossfire = (): Room => ({
  lay(b, r) {
    b.uses('teams');
    const floor = b.y;
    const bayPx = Math.max(3 * TILE, crowd(b.n, 1));
    const arrW = Math.max(48, b.n * 36 + 8);

    // Staging area left of the rear Moon laser emitter
    b.flat(2).flatPx(crowd(b.n, 2)).mark(r('rear'));
    const rearX = b.x;
    b.sign('SUN IN FRONT\nMOON IN BACK', 0.2, 3.4);

    // Staging bay between rear emitter and tunnel entry latch so Moon rear-guard can step past rearX before arming
    b.flatPx(bayPx).mark(r('latch'));
    const latchX = b.x;
    b.add(Button, { x: latchX, y: floor, w: 48, emits: r('armed'), latch: true });

    // Low 2.2t (88px) tunnel (11t long) with Sleeping Evil Levi in the center
    b.sign('SHHH... LEVI\nIS NAPPING!', 3.2, 4.0);
    b.block(0, 30, 11, 30 - 2.2);
    b.add(EvilLevi, {
      x: latchX + 3.0 * TILE,
      to: latchX + 8.0 * TILE,
      startX: latchX + 5.5 * TILE,
      y: floor,
      sleep: true,
    });
    b.flat(11).mark(r('tunnelEnd'));

    // Arrival zone shuts off both lasers once everyone is through
    b.sign('ALL ABOARD!', 0.4, 3.2);
    arrival(b, r('done')).flat(0.8);
    const frontX = b.x;
    b.block(0, 1.6, 1, 1.6);
    b.add(Laser, {
      x: frontX - 6,
      y: floor - 20,
      aim: 'left',
      team: 0,
      range: frontX - 6 - (latchX - 10),
      off: r('done'),
    });
    b.add(Laser, {
      x: rearX,
      y: floor - 20,
      aim: 'right',
      team: 1,
      range: frontX - 6 - rearX,
      off: `!${r('armed')} | ${r('done')}`,
    });
    b.flat(3).mark(r('end'), -20);
    void arrW;
  },
  *solve(bot, r) {
    const { n, slot, w } = bot;
    const rearX = bot.at(r('rear')), latchX = bot.at(r('latch')), endX = bot.at(r('end'));
    // Front-most = Suns, back-most = Moons
    const suns = w.players.filter((p) => p.team === 0).map((p) => p.slot).reverse();
    const moons = w.players.filter((p) => p.team === 1).map((p) => p.slot).reverse();
    const order = [...suns, ...moons];
    const place = order.indexOf(slot);

    // Line up safely behind rearX
    yield* bot.lineUp(rearX - 24, order, 34);
    const floor = bot.floorAt(r('rear'));
    yield* bot.until(() => bot.p.grounded && Math.abs(bot.b.bottom - floor) < 2);
    yield* bot.sync();

    // March silently into the staging bay so the back-most Moon is cleanly right of rearX before front Sun hits latch
    const bayTarget = latchX - 20 - place * 31;
    while (Math.abs(bot.b.cx - bayTarget) > 4 || !bot.p.grounded || Math.abs(bot.b.bottom - floor) >= 2) {
      if (Math.abs(bot.b.bottom - floor) >= 2) {
        bot.left = true;
      } else {
        const d = bayTarget - bot.b.cx;
        if (Math.abs(d) > 3) bot.steer(Math.sign(d));
      }
      yield;
    }
    yield* bot.sync();

    // Tiptoe silently right in tight formation without jumping until everyone crosses arrival(done)
    const goal = bot.spread(r('done'), n - 1 - place, n);
    while (!bot.on(r('done'))) {
      const d = goal - bot.b.cx;
      if (d > 4) bot.right = true;
      else if (d < -10) bot.left = true;
      yield;
    }
    yield* bot.idle(0.15 + place * 0.08);
    yield* bot.go(endX, { through: true });
  },
});

/** Helper: board BigGuy in `order` (order[0] at front-most right seat). */
function* boardBigGuy(bot: Bot, board: number, guy: BigGuy, order: number[], spacing = 31): Script {
  const { n, slot, w } = bot, back = guy.back, place = order.indexOf(slot);
  const seat = ((n - 1) / 2 - place) * spacing;
  const seated = (s: number) => {
    const p = w.players[s], k = order.indexOf(s);
    return p.grounded && p.body.bottom === back.y && Math.abs(p.body.cx - back.cx - ((n - 1) / 2 - k) * spacing) < 12;
  };
  yield* bot.lineUp(board - 56, order);
  if (place) yield* bot.until(() => seated(order[place - 1]));
  yield* bot.go(back.cx + seat, { tol: 8 });
  yield* bot.sync();
  yield* bot.idle(0.15);
}

/**
 * Room 2: Fire Drill.
 * BigGuy across 20t spikes facing twin alternating far-shore horizontal lasers (`y = floor - 62`,
 * Sun `on: 4.5, pause: 8.5, phase: 0`; Moon `on: 4.5, pause: 8.5, phase: 6.5` -> 2.0s swap windows)
 * plus a mid-trench blinking neutral downward laser. Swap Sun/Moon shotgun mid-ride!
 */
export const fireDrill = (): Room => {
  const extra = (n: number) => guyW(n) / TILE + 1;
  return {
    lay(b, r) {
      b.uses('teams');
      const w = guyW(b.n), lead = extra(b.n), tiles = 20 + lead, floor = b.y;
      b.flat(4.5).flatPx(crowd(b.n, 1)).mark(r('board'));
      const board = b.x;
      b.sign('CALL SHOTGUN!', -2.8, 3.6);
      b.sign('SWAP SEATS!', lead + 6.8, 4.8);
      b.add(BigGuy, {
        x: board + 10,
        y: floor + TILE,
        w,
        h: TALL,
        hop: share(b.n, 0.6),
        endX: board + tiles * TILE,
        emits: r('there'),
      });
      // Mid-trench blinking neutral downward laser
      b.add(Laser, {
        x: board + (lead + 10) * TILE,
        y: floor - 7 * TILE,
        aim: 'down',
        on: 1.3,
        pause: (w + 100) / 150 + 2.2,
        phase: 2.0,
      });
      b.spikes(tiles).mark(r('shore'));
      const shore = b.x;
      // Overhead far-shore emitter pillar leaving 1.5t (60px) exit clearance underneath
      b.block(1.5, 32, 1, 29.6);
      b.block(1.5, 2.4, 1, 0.9);
      const safeLine = board + 10 + w + 36;
      const sunX = shore + 1.5 * TILE - 6;
      const moonX = shore + 1.5 * TILE - 38;
      // Twin alternating horizontal team lasers at y = floor - 62 (2.0s swap windows!)
      b.add(Laser, {
        x: sunX,
        y: floor - 62,
        aim: 'left',
        team: 0,
        range: sunX - safeLine,
        on: 4.5,
        pause: 8.5,
        phase: 0,
        off: r('there'),
      });
      b.add(Laser, {
        x: moonX,
        y: floor - 62,
        aim: 'left',
        team: 1,
        range: moonX - safeLine,
        on: 4.5,
        pause: 8.5,
        phase: 6.5,
        off: r('there'),
      });
      b.sign('NICE DRIVING!', 2.2, 3.6);
      b.add(Bumper, { x: shore + 2.8 * TILE, y: floor - 3.8 * TILE, r: 20, power: 660, color: '#ff922b', when: r('there') });
      b.flat(4.5).mark(r('end'), -20);
    },
    *solve(bot, r) {
      const { n, slot, w } = bot;
      const board = bot.at(r('board')), shore = bot.at(r('shore'));
      const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy && Math.abs(e.props.x - board - 10) < 2)!;
      const back = guy.back;
      const sunFront = leadSun(n), moonFront = leadMoon(n);
      const rest = w.players.map((p) => p.slot).filter((s) => s !== sunFront && s !== moonFront).reverse();
      const baseOrder = [sunFront, moonFront, ...rest];

      yield* boardBigGuy(bot, board, guy, baseOrder, 31);

      const beams = w.entities.filter((e): e is Laser => e instanceof Laser && e.props.aim === 'down' && e.props.x > board && e.props.x < shore);
      const slack = Math.max(22, (back.w - (n - 1) * 31 - 28) / 2 - 10);

      while (back.right < shore - 6) {
        const ct = w.time % 13.0;
        const wantMoon = ct >= 4.5 && ct < 11.0;
        const front = wantMoon ? moonFront : sunFront;
        const second = wantMoon ? sunFront : moonFront;
        const pFront = w.players[front], pSecond = w.players[second];
        const swapped = pFront.body.cx >= pSecond.body.cx + 18 && pFront.grounded;
        const waitBeam = beams.some((l) => l.props.x > back.right - 10 && l.props.x < back.right + 80 && !bot.clear(l, (back.w + 90) / 125));
        const lean = !swapped || waitBeam ? 0 : 1;

        const myPlace = slot === front ? 0 : slot === second ? 1 : 2 + rest.indexOf(slot);
        const seat = ((n - 1) / 2 - myPlace) * 31;
        const tx = back.cx + seat + lean * slack;

        if (slot === front && !swapped) {
          // Hop cleanly right over the outgoing shotgun partner!
          if (bot.p.grounded && bot.b.cx < pSecond.body.cx + 16) {
            bot.jump = true;
            bot.right = true;
          } else if (!bot.p.grounded) {
            bot.jump = bot.b.vy < 0 && bot.b.bottom > back.y - 46;
            const d = tx - bot.b.cx;
            if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          } else {
            const d = tx - bot.b.cx;
            if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          }
        } else {
          const d = tx - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (Math.abs(d) < 22 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;
        }
        yield;
      }
      const exitIdx = baseOrder.indexOf(slot);
      yield* bot.idle(exitIdx * 0.14);
    },
  };
};

/** Helper: assemble 2-high or 3-high totems `[base, top]` or `[base, mid, top]` and walk them across a TeamBlock bridge. */
function* crossTotemBridge(
  bot: Bot,
  edge: number,
  far: number,
  groups: number[][],
  landBase: number,
  landStep: number,
): Script {
  const { slot, w } = bot;
  const gIdx = groups.findIndex((g) => g.includes(slot));
  const grp = groups[gIdx];
  const tier = grp.indexOf(slot); // 0 = base, 1 = mid/top, 2 = top (in 3-stack)
  const fromFront = groups.length - 1 - gIdx;
  const baseSlot = grp[0];
  const stackX = edge - 36 - fromFront * 108;

  // Build deterministic lineup order (front-most group first: base in front, riders behind)
  const lineOrder: number[] = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const g = groups[i];
    lineOrder.push(...g);
  }
  yield* bot.lineUp(edge - 36, lineOrder, 36);
  yield* bot.sync();

  // Move each group cleanly to its own assembly station
  const prepX = tier === 0 ? stackX : stackX - 40 - (tier - 1) * 34;
  yield* bot.go(prepX, { tol: 6, max: 4 });
  yield* bot.settle();
  yield* bot.sync();

  // Tier 1 mounts Base (tier 0)
  if (tier === 1) {
    yield* bot.mount(baseSlot, -1);
    const baseBody = w.players[baseSlot].body;
    for (let k = 0; k < 18 && Math.abs(baseBody.cx - bot.b.cx) > 3; k++) {
      bot.steer(Math.sign(baseBody.cx - bot.b.cx));
      yield;
    }
    bot.perched = true;
  } else {
    yield* bot.idle(0.1);
  }
  yield* bot.sync();

  // Tier 2 (odd n 3-stack!) mounts Tier 1
  if (tier === 2) {
    const midSlot = grp[1];
    yield* bot.mount(midSlot, -1);
    const midBody = w.players[midSlot].body;
    for (let k = 0; k < 18 && Math.abs(midBody.cx - bot.b.cx) > 3; k++) {
      bot.steer(Math.sign(midBody.cx - bot.b.cx));
      yield;
    }
    bot.perched = true;
  } else {
    if (tier === 1) bot.perched = true;
    yield* bot.idle(0.1);
  }
  yield* bot.sync();

  // Cross the flat TeamBlock bridge together (pure horizontal walk so 3-stacks carry cleanly under team lasers!)
  const dest = far + landBase + gIdx * landStep;
  if (tier === 0) {
    yield* bot.idle(fromFront * 0.25);
    while (bot.b.cx < dest) {
      bot.right = true;
      yield;
    }
    yield* bot.walk(dest);
  } else {
    bot.perched = true;
    const base = w.players[baseSlot];
    while (!(base.body.cx >= dest - 8 && Math.abs(base.body.vx) < 8)) {
      yield;
    }
  }
  yield* bot.sync();

  // Dismount cleanly to the RIGHT onto solid ground (never left back over the TeamBlock pit!)
  bot.perched = false;
  if (tier === 0) {
    yield* bot.until(() => w.physics.loadOn(bot.b).size === 0);
  } else {
    while (true) {
      const u = w.physics.groundUnder(bot.b);
      if (bot.p.grounded && (!u || !(u.owner instanceof Object && 'slot' in u.owner))) break;
      bot.right = true;
      yield;
    }
  }
  yield* bot.settle();
  yield* bot.sync();
}

/**
 * Room 3: Double Decker.
 * Mutual Totem!
 * - Leg 1: 7.5t Sun TeamBlock(0) bridge under a 4.0t ceiling + 2 downward Moon lasers (Moon rides on Sun; at odd n, 3-high S->S->M!).
 * - Mid-Island: always-on Updraft (`h: 5.6t`) lifting everyone to the `+4.5t` Upper Landing.
 * - Upper Landing: invert stacks! (At odd n, 3-high M->S->S!).
 * - Leg 2: 7.5t Moon TeamBlock(1) bridge under a 4.0t ceiling + 2 downward Sun lasers.
 */
export const doubleDecker = (): Room => {
  const numGroups = (n: number) => Math.floor(n / 2);
  return {
    lay(b, r) {
      b.uses('stack');
      const g = numGroups(b.n);
      const floor = b.y;

      // Staging for Leg 1
      b.flat(2).flatPx(g * 116 + 70).mark(r('edge1'));
      const edge1 = b.x;
      b.sign('DOUBLE DECKER!\nMOON ON TOP', -3.6, 3.6);
      b.add(Escort, { x: edge1 + 3.75 * TILE, y: floor, mode: 'ride' });
      // Leg 1 ceiling (4.0t) + 2 downward Moon lasers + Sun TeamBlock(0) bridge
      b.block(0, 30, 7.5, 30 - 4.0);
      b.add(Laser, { x: edge1 + 2.4 * TILE, y: floor - 4.0 * TILE + 12, aim: 'down', team: 1 });
      b.add(Laser, { x: edge1 + 5.1 * TILE, y: floor - 4.0 * TILE + 12, aim: 'down', team: 1 });
      b.add(TeamBlock, { x: edge1, y: floor, w: 7.5 * TILE, h: 28, team: 0 }).gap(7.5);

      // Mid-Island landing + always-on Updraft (h: 5.6t)
      b.mark(r('mid')).flat(3.6);
      const fanX = b.x, fanW = 2.4 * TILE;
      b.sign('NEXT STOP:\nUPPER DECK', -2.8, 4.2);
      b.add(Updraft, { x: fanX, y: floor, w: fanW, h: 5.6 * TILE });
      b.mark(r('fan'), fanW / 2).flatPx(fanW);

      // Upper Landing (+4.5t): invert stacks!
      b.rise(4.5).mark(r('upper'));
      const upperY = b.y;
      // High-sky pinball bumper above the Mid-Island Updraft catches joyous over-jumpers onto Upper Deck!
      b.add(Bumper, { x: fanX + fanW / 2, y: upperY - 3.8 * TILE, r: 18, power: 580, color: '#ff2ec4' });
      b.flat(2.0).flatPx(g * 116 + 70).mark(r('edge2'));
      const edge2 = b.x;
      b.sign('SWITCH SEATS!\nSUN ON TOP', -3.6, 3.6);

      // Leg 2 ceiling (4.0t above upperY) + 2 downward Sun lasers + Moon TeamBlock(1) bridge
      b.block(0, 30, 7.5, 30 - 4.0);
      b.add(Laser, { x: edge2 + 2.4 * TILE, y: upperY - 4.0 * TILE + 12, aim: 'down', team: 0 });
      b.add(Laser, { x: edge2 + 5.1 * TILE, y: upperY - 4.0 * TILE + 12, aim: 'down', team: 0 });
      b.add(TeamBlock, { x: edge2, y: upperY, w: 7.5 * TILE, h: 28, team: 1 }).gap(7.5);

      // Far Upper Shore + gentle step down back to floor height
      b.mark(r('far2')).flat(2.2).flatPx(g * 76);
      b.sign('VIP SEATING!', -2.6, 3.4);
      b.rise(-2.25).flat(2.0).rise(-2.25).flat(2.5).mark(r('end'), -20);
    },
    *solve(bot, r) {
      const { n } = bot;
      const g = numGroups(n);
      const edge1 = bot.at(r('edge1')), mid = bot.at(r('mid')), fanX = bot.at(r('fan'));
      const upperX = bot.at(r('upper')), edge2 = bot.at(r('edge2')), far2 = bot.at(r('far2')), endX = bot.at(r('end'));
      const upperY = bot.floorAt(r('upper'));

      // Build Leg 1 groups: S->M pairs, plus S->S->M triple at odd n
      const leg1: number[][] = [];
      for (let i = 0; i < g; i++) {
        if (n % 2 === 1 && i === g - 1) leg1.push([2 * i, n - 1, 2 * i + 1]);
        else leg1.push([2 * i, 2 * i + 1]);
      }
      // Build Leg 2 groups: M->S pairs, plus M->S->S triple at odd n
      const leg2: number[][] = [];
      for (let i = 0; i < g; i++) {
        if (n % 2 === 1 && i === g - 1) leg2.push([2 * i + 1, n - 1, 2 * i]);
        else leg2.push([2 * i + 1, 2 * i]);
      }

      // Cross Leg 1 (land on Mid-Island [mid + 44 .. mid + 116], strictly left of fan)
      yield* crossTotemBridge(bot, edge1, mid, leg1, 44, 36);

      // Float up the always-on Updraft onto Upper Landing (+4.5t)
      yield* bot.idle(bot.role * 0.25);
      while (!(bot.p.grounded && bot.b.bottom <= upperY + 4 && bot.b.cx >= upperX + 24)) {
        if (bot.b.bottom > upperY - 6) {
          // Stay inside the updraft column until lifted above upperY
          const d = fanX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        } else {
          bot.right = true;
        }
        yield;
      }
      yield* bot.go(upperX + 54 + bot.slot * 28, { tol: 12, max: 3 });
      yield* bot.sync();

      // Cross Leg 2 with inverted totems!
      yield* crossTotemBridge(bot, edge2, far2, leg2, 48, 44);
      yield* bot.idle(bot.role * 0.12);
      yield* bot.go(endX, { through: true });
    },
  };
};

const TOLL_DEPTH = 44;

/** Helper: place a shallow SinkPad inside the Toll Plaza Left Wing (above BigGuy's headroom). */
function placeWingSinkPad(
  b: Parameters<Room['lay']>[0],
  x: number,
  y: number,
  wPx: number,
  emits: string,
  until: string,
) {
  b.add(SinkPad, {
    x,
    y,
    w: wPx,
    emits,
    depth: TOLL_DEPTH,
    linger: 1.15,
    sinkSpeed: 22,
    perRider: 12,
    riseSpeed: 125,
    until,
  });
  b.add(Spikes, { x: x + 2, y: y + TOLL_DEPTH, w: wPx - 4, off: until });
}

/** Helper: juggle 2 (at 2-3p) or 3 (at 4-7p) SinkPads until `done()`. */
function* juggleWingPads(bot: Bot, pads: SinkPad[], idx: number, done: () => boolean): Script {
  const two = pads.length === 2;
  const home = two ? 1 - idx : idx === 0 ? 0 : 2;
  let cur = home;
  yield* bot.go(pads[cur].pad.cx, { tol: 6, max: 4 });
  while (!done()) {
    const p = pads[cur];
    if (two) {
      if (p.sunk > 0.5) {
        cur = 1 - cur;
        yield* bot.hopTo(pads[cur].pad.cx);
        continue;
      }
    } else if (cur === home) {
      const partnerHome = idx === 0 ? 2 : 0;
      const myTurn = idx === 0 ? p.sunk > 0.34 : p.sunk > 0.5;
      if (myTurn && pads[1].have === 0 && (pads[1].sunk < 0.25 || p.sunk > 0.64) && (pads[partnerHome].have > 0 || p.sunk > 0.62)) {
        cur = 1;
        yield* bot.hopTo(pads[cur].pad.cx);
        continue;
      }
    } else if (pads[home].sunk < 0.1 || p.sunk > 0.54) {
      cur = home;
      yield* bot.hopTo(pads[cur].pad.cx);
      continue;
    }
    const d = pads[cur].pad.cx - bot.b.cx;
    if (Math.abs(d) > 5) bot.steer(Math.sign(d));
    yield;
  }
}

/**
 * Room 4: Toll Plaza.
 * Drive BigGuy (Sun shotgun, Leg 1 Sun Laser at `floor - 56`) to a mid-spike Toll Gate -> hop up onto
 * the `up = 3.2t` (`floor - 128`) Hub:
 * - Left Wing (`4.2t`, Sun-only behind `TeamBlock(1)` wall): juggles shallow `SinkPad`s (`depth: 44`,
 *   2 pads at 2-3p, 3 pads at 4-7p) lifting the Right Wing's Toothed Crusher!
 * - Right Wing (`3.2t`, Moon-only behind `TeamBlock(0)` wall): dodges Evil Levi (`rc: n >= 4`) and hits
 *   the Master Toll Latch (floor at 2-3p; `3.0t` Moon balcony at 4-7p -> `b.uses('stack')`).
 * Return to BigGuy, swap to **Moon shotgun** for Leg 2 Moon Laser (starts `1.5t` past gate) + blinking
 * overhead downward laser to Shore!
 */
export const tollPlaza = (): Room => {
  const extra = (n: number) => guyW(n) / TILE + 1;
  return {
    lay(b, r) {
      if (b.n >= 4) b.uses('stack');
      const w = guyW(b.n), lead = extra(b.n), floor = b.y;
      const leg1 = 8, leg2 = 16, tiles = lead + leg1 + leg2;
      const hubUp = 3.2, hubY = floor - hubUp * TILE; // floor - 128
      const wingUp = 4.2, wingY = floor - wingUp * TILE; // floor - 168 (leaves 10px+ headroom over BigGuy riders!)
      const roofUp = 9.0; // sealed ceiling above Hub wings

      // Staging + BigGuy
      b.flat(4.5).flatPx(crowd(b.n, 1)).mark(r('board'));
      const board = b.x;
      b.sign('EXACT CHANGE\nAHEAD!', -2.8, 3.6);
      const gateX = board + (lead + leg1) * TILE;
      const shore = board + tiles * TILE;

      b.add(BigGuy, {
        x: board + 10,
        y: floor + TILE,
        w,
        h: TALL,
        hop: share(b.n, 0.6),
        endX: shore,
        emits: r('there'),
      });

      // Mid-spike Toll Gate (blocks BigGuy until `toll` latches, then retracts downward flush into spike floor!)
      b.mark(r('gate'), gateX - board);
      b.add(Mover, {
        x: gateX,
        y: hubY,
        w: 32,
        h: hubUp * TILE + TILE,
        dy: hubUp * TILE + TILE,
        when: r('toll'),
        stay: true,
        speed: 360,
        look: 'wall',
      });

      // Leg 1 Sun Laser (`floor - 56`, off when `toll` latches)
      const safeLine = board + 10 + w + 36;
      b.add(Laser, {
        x: gateX - 6,
        y: floor - 56,
        aim: 'left',
        team: 0,
        range: gateX - 6 - safeLine,
        off: r('toll'),
      });

      // Center Hub (`oneWay: true` at `3.2t` over BigGuy & Toll Gate): [gateX - 2.6t .. gateX + 0.8t]
      // Split into Left Pad (1.0t) + Open Center Drop Hatch (1.4t = 56px!) + Right Pad (1.0t) so both teams drop straight onto BigGuy!
      const hubL = gateX - 2.6 * TILE;
      const hubR = gateX + 0.8 * TILE;
      b.mark(r('hub'), (hubL + hubR) / 2 - board);
      b.block((hubL - board) / TILE, hubUp, 1.0, 0.4, true);
      b.block((hubR - 1.0 * TILE - board) / TILE, hubUp, 1.0, 0.4, true);

      // Left Wing (Sun-only behind TeamBlock(1) wall at hubL, step up 1.0t to wingY = floor - 168)
      const padCount = b.n >= 4 ? 3 : 2;
      const padW = padCount === 3 ? 54 : 56;
      const padGap = padCount === 3 ? 14 : 16;
      const padsSpan = padCount * padW + (padCount - 1) * padGap;
      const wingW = Math.round(0.4 * TILE) + padsSpan + Math.round(0.6 * TILE);
      const wingL = hubL - wingW;

      // Solid step wall & tray underneath Left Wing SinkPads (bottom at floor - 90, clear above BigGuy riders at floor - 80!)
      b.sign('SUN TOLL BOOTH', (wingL - board) / TILE + 0.6, wingUp + 3.0);
      const trayTopUp = (floor - (wingY + TOLL_DEPTH + 20)) / TILE; // (168 - 64)/40 = 2.6t -> bottom at 2.6 - 0.35 = 2.25t = floor - 90!
      b.block((wingL - board) / TILE, trayTopUp, wingW / TILE, 0.35);
      // Left end wall & ceiling above Left Wing
      b.block((wingL - board) / TILE - 0.5, roofUp, 0.5, roofUp - trayTopUp + 0.35);
      b.block((wingL - board) / TILE, roofUp, (hubL - wingL) / TILE, 0.5);
      // Solid floor strips on Left Wing around SinkPads (sealed down to tray so nobody walks under the apron into spikes!)
      const pitWallH = wingUp - trayTopUp; // 1.6t: seals from wingY (-168) down to tray top (-104)
      b.block((wingL - board) / TILE, wingUp, 0.4, pitWallH);
      const padsStartX = wingL + Math.round(0.4 * TILE);
      for (let i = 0; i < padCount; i++) {
        const px = padsStartX + i * (padW + padGap);
        b.mark(r('sp' + i), px + padW / 2 - board);
        placeWingSinkPad(b, px, wingY, padW, r('p' + i), r('toll'));
        if (i < padCount - 1) {
          b.block((px + padW - board) / TILE, wingUp, padGap / TILE, pitWallH);
        }
      }
      b.block((padsStartX + padsSpan - board) / TILE, wingUp, 0.6, pitWallH);
      // TeamBlock(1) wall: solid to Moon, pass-through to Sun!
      b.add(TeamBlock, {
        x: hubL - 22,
        y: floor - (roofUp - 0.5) * TILE,
        w: 22,
        h: (roofUp - 0.5 - wingUp) * TILE,
        team: 1,
      });

      const liftSig = padCount === 2
        ? `${r('p0')} | ${r('p1')} | ${r('toll')}`
        : `${r('p0')} & ${r('p1')} | ${r('p1')} & ${r('p2')} | ${r('p0')} & ${r('p2')} | ${r('toll')}`;

      // Right Wing (Moon-only behind TeamBlock(0) wall at hubR, at hubY = floor - 128)
      const rightStart = hubR;
      const crushX = rightStart + Math.round(1.2 * TILE);
      const arenaL = crushX + 32 + Math.round(0.4 * TILE);
      const arenaW = 4.9 * TILE;
      const rightEnd = arenaL + arenaW;

      // Solid Right Wing floor (bottom at floor - 110, plenty of headroom above BigGuy riders at floor - 80!)
      b.block((rightStart - board) / TILE, hubUp, (rightEnd - rightStart) / TILE, 0.45);
      // Right outer wall & roof sealing Right Wing
      b.block((rightEnd - board) / TILE, roofUp, 0.5, roofUp - hubUp + 0.45);
      b.block((rightStart - board) / TILE, roofUp, (rightEnd - rightStart + 0.5 * TILE) / TILE, 0.5);
      // TeamBlock(0) wall: solid to Sun, pass-through to Moon!
      b.add(TeamBlock, {
        x: rightStart,
        y: floor - (roofUp - 0.5) * TILE,
        w: 22,
        h: (roofUp - 0.5 - hubUp) * TILE,
        team: 0,
      });
      // Toothed Crusher gate inside Right Wing lifted by Left Wing SinkPads
      b.mark(r('crush'), crushX + 16 - board);
      b.block((crushX - board) / TILE, roofUp - 0.5, 0.8, roofUp - 0.5 - hubUp - 3.0);
      b.add(Mover, {
        x: crushX,
        y: hubY - 120,
        w: 32,
        h: 120,
        dy: -116,
        when: liftSig,
        crush: true,
        speed: 420,
        returnSpeed: 420,
        look: 'gate',
      });

      // Evil Levi toll-booth attendant patrolling Right Wing (upgrades to RC-Car on wheels at 4–7p!)
      b.sign(b.n >= 4 ? 'TOLL GUARD\nON WHEELS!' : 'PAY THE TOLL!', (arenaL - board) / TILE + 0.4, hubUp + 4.3);
      b.add(EvilLevi, {
        x: arenaL + 4,
        to: arenaL + 3.1 * TILE,
        startX: arenaL + 1.8 * TILE,
        y: hubY,
        rc: b.n >= 4,
        speed: b.n >= 4 ? 100 : 66,
        lunge: false,
      });
      b.sign('MOON SHOTGUN!', (gateX - board) / TILE + 9.2, 3.8);
      b.add(Bumper, { x: gateX + 13.0 * TILE, y: floor - 4.8 * TILE, r: 20, power: 660, color: '#ffd43b', when: r('toll') });

      // Master Toll Latch: on floor at 2-3p; on a 3.0t (120px) Moon balcony at 4-7p (requires 2-Moon stack!)
      const latchW = 52;
      const latchX = rightEnd - latchW - 10;
      if (b.n >= 4) {
        const balcUp = hubUp + 3.0; // 120px above hubY!
        b.block((rightEnd - 1.9 * TILE - board) / TILE, balcUp, 1.9, 0.35, true);
        b.add(Button, { x: latchX, y: floor - balcUp * TILE, w: latchW, emits: r('toll'), latch: true });
      } else {
        b.add(Button, { x: latchX, y: hubY, w: latchW, emits: r('toll'), latch: true });
      }
      b.mark(r('toll'), latchX + latchW / 2 - board);
      b.mark(r('nook'), arenaL + 3.45 * TILE - board);

      // Blinking neutral overhead downward laser on Leg 2 (clear right of Right Wing!)
      b.add(Laser, {
        x: gateX + 10.5 * TILE,
        y: floor - 7 * TILE,
        aim: 'down',
        on: 1.3,
        pause: (w + 100) / 150 + 2.2,
        phase: 1.5,
      });

      // Spikes trench + Far Shore with Leg 2 Moon Laser (starts 1.5t past gate!)
      b.spikes(tiles).mark(r('shore'));
      b.block(1.5, 32, 1, 29.6);
      b.block(1.5, 2.4, 1, 0.9);
      const moonEmitX = shore + 1.5 * TILE - 6;
      b.add(Laser, {
        x: moonEmitX,
        y: floor - 56,
        aim: 'left',
        team: 1,
        range: moonEmitX - (gateX + 1.5 * TILE),
        off: r('there'),
      });
      b.flat(4.5).mark(r('end'), -20);
    },
    *solve(bot, r) {
      const { n, slot, w } = bot;
      const board = bot.at(r('board')), gateX = bot.at(r('gate')), shore = bot.at(r('shore'));
      const hubX = bot.at(r('hub')), crushX = bot.at(r('crush')), tollX = bot.at(r('toll')), nookX = bot.at(r('nook'));
      const floor = bot.floorAt(r('board'));
      const hubY = floor - 3.2 * TILE;
      const wingY = floor - 4.2 * TILE;
      const balcY = hubY - 3.0 * TILE;

      const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy && Math.abs(e.props.x - board - 10) < 2)!;
      const back = guy.back;
      const sunFront = leadSun(n);
      const orderSun = [sunFront, ...w.players.map((p) => p.slot).filter((s) => s !== sunFront).reverse()];

      const padCount = n >= 4 ? 3 : 2;
      const pads = Array.from({ length: padCount }, (_, i) =>
        w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p' + i))!,
      );
      const crusher = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - crushX) < 4)!.slab;
      const tollGate = w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('toll') && e.props.look === 'wall')!.slab;
      const beams = w.entities.filter((e): e is Laser => e instanceof Laser && e.props.aim === 'down' && e.props.x > gateX && e.props.x < shore);
      const toll = () => bot.on(r('toll'));

      // Phase 1: Board BigGuy with Sun shotgun and drive to the mid-spike Toll Gate!
      yield* boardBigGuy(bot, board, guy, orderSun, 31);
      const slack = Math.max(22, (back.w - (n - 1) * 31 - 28) / 2 - 10);
      const place1 = orderSun.indexOf(slot);
      const seat1 = ((n - 1) / 2 - place1) * 31;
      while (back.right < gateX - 2) {
        const d = back.cx + seat1 + slack - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (Math.abs(d) < 22 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;
        yield;
      }
      // Stop BigGuy smoothly at the Toll Gate
      yield* bot.idle(0.2);

      // Phase 2: Hop up from BigGuy's back onto the 3.2t Center Hub (Suns onto Left Pad, Moons onto Right Pad)!
      // Order: place1 = 1, 2, ..., n-1 first (right behind SunFront, never blocked!), and SunFront (place1 = 0) LAST!
      const isSun = bot.p.team === 0;
      const hubTarget = isSun ? gateX - 2.05 * TILE : gateX + 0.35 * TILE;
      const jumpSpot = gateX - 1.5 * TILE;
      const hopOrder = [...orderSun.slice(1), orderSun[0]];
      const hopIdx = hopOrder.indexOf(slot);
      if (hopIdx > 0) {
        const prev = hopOrder[hopIdx - 1];
        yield* bot.until(() => w.players[prev].body.bottom <= hubY + 4 && w.players[prev].grounded);
      }
      while (!(bot.p.grounded && bot.b.bottom <= hubY + 4)) {
        if (bot.p.grounded && bot.b.bottom > hubY + 4) {
          const d = jumpSpot - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          else bot.jump = true;
        } else {
          bot.jump = bot.b.vy < 0;
          if (bot.b.bottom < floor - 72) {
            const d = hubTarget - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
        }
        yield;
      }
      yield* bot.sync();

      // Phase 3: Team split in the Hub!
      // Order Suns left-to-right (so leftmost Suns go LEFT into Left Wing first, never blocked by extra Suns!)
      // Order Moons right-to-left (so rightmost Moons go RIGHT into Right Wing first, never blocked by extra Moons!)
      const { suns, moons } = yield* bot.decide(() => ({
        suns: w.players.filter((p) => p.team === 0).sort((a, b) => a.body.cx - b.body.cx).map((p) => p.slot),
        moons: w.players.filter((p) => p.team === 1).sort((a, b) => b.body.cx - a.body.cx).map((p) => p.slot),
      }));

      if (isSun) {
        const sIdx = suns.indexOf(slot);
        // First 1 Sun (at 2-3p) or 2 Suns (at 4-7p) juggle the Left Wing SinkPads!
        const jugglers = padCount === 3 ? 2 : 1;
        if (sIdx < jugglers) {
          // Hop up 1.0t step onto Left Wing (passes straight through TeamBlock(1)!)
          while (!(bot.p.grounded && bot.b.bottom <= wingY + 4 && bot.b.cx < gateX - 2.7 * TILE) && !toll()) {
            const targetX = pads[sIdx === 0 ? 0 : padCount - 1].pad.cx;
            bot.left = bot.b.cx > targetX;
            if (bot.p.grounded && bot.b.bottom > wingY + 4 && bot.b.cx < gateX - 2.6 * TILE + 28) bot.jump = true;
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
            yield;
          }
          if (!toll()) {
            // Leftmost juggler (sIdx 0) takes leftmost home pad (jIdx 0 -> pad 0), 2nd juggler takes rightmost home pad (jIdx 1 -> pad 2) -> zero crossing!
            const jIdx = padCount === 3 ? sIdx : 0;
            yield* juggleWingPads(bot, pads, jIdx, toll);
          }
          // Step off SinkPad safely back right onto Left Wing apron
          while (bot.b.bottom > wingY + 2 && bot.b.cx < gateX - 2.6 * TILE) {
            bot.right = true;
            bot.jump = bot.p.grounded || bot.b.vy < 0;
            yield;
          }
        } else if (sIdx === jugglers) {
          // Extra Sun #1 waits comfortably on Center Hub Left Pad
          yield* bot.hold(gateX - 2.3 * TILE, toll);
        } else {
          // Extra Sun #2 (at 7p) hops up onto the Left Wing right apron so the Left Pad never crowds!
          while (!(bot.p.grounded && bot.b.bottom <= wingY + 4 && bot.b.cx < gateX - 2.65 * TILE) && !toll()) {
            bot.left = bot.b.cx > gateX - 2.9 * TILE;
            if (bot.p.grounded && bot.b.bottom > wingY + 4 && bot.b.cx < gateX - 2.6 * TILE + 28) bot.jump = true;
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
            yield;
          }
          yield* bot.hold(gateX - 2.85 * TILE, toll);
        }
      } else {
        // Moons pass through TeamBlock(0) into Right Wing, wait for Toothed Crusher to lift, dodge Evil Levi, hit Toll Latch!
        const mIdx = moons.indexOf(slot);
        const needMoons = n >= 4 ? 2 : 1;
        const wingLevi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - hubY) < 4 && e.props.x > crushX);
        if (mIdx < needMoons) {
          yield* bot.go(crushX - 24 - mIdx * 30, { tol: 6, max: 4 });
          yield* bot.until(() => crusher.bottom <= hubY - 90 || toll());
          if (mIdx === 1) yield* bot.until(() => w.players[moons[0]].body.cx >= nookX - 24 || toll());
          if (wingLevi) yield* bot.until(() => toll() || wingLevi.daze > 0.8 || (wingLevi.x > crushX + 95 && wingLevi.dir > 0));

          if (n < 4) {
            // Floor latch at 2-3p!
            yield* bot.go(tollX, { tol: 8, max: 6 });
            yield* bot.until(toll);
          } else {
            // 4-7p: both Moons cross past RC Evil Levi into the safe stacking nook under the 3.0t Moon balcony!
            const nookSlot = mIdx === 0 ? nookX + 18 : nookX - 10;
            yield* bot.go(nookSlot, { tol: 6, max: 8 });
            yield* bot.until(() => moons.slice(0, 2).every((s) => w.players[s].body.cx >= nookX - 24) || toll());
            if (mIdx === 0) {
              // Base Moon stands right beneath the 3.0t balcony edge
              yield* bot.hold(tollX - 24, toll);
            } else {
              // Climber Moon mounts Base Moon (from whichever side is open!) and hops up onto the 3.0t Moon balcony!
              const baseMoon = moons[0];
              while (!toll()) {
                if (bot.p.grounded && bot.b.bottom <= balcY + 4) {
                  const d = tollX - bot.b.cx;
                  if (Math.abs(d) > 5) bot.steer(Math.sign(d));
                  yield;
                  continue;
                }
                const bm = w.players[baseMoon].body;
                if (Math.abs(bm.cx - (tollX - 24)) > 20) { yield; continue; }
                yield* bot.mount(baseMoon, bot.b.cx > bm.cx + 4 ? 1 : -1);
                if (toll()) break;
                // Jump right onto the 3.0t Moon balcony!
                bot.perched = false;
                yield* bot.hopTo(tollX);
                yield;
              }
            }
          }
        } else {
          // Extra Moon (at 6-7p) waits cleanly on Center Hub Right Pad (safely right of drop hatch, well left of mIdx 0/1!)
          const waitX = gateX + 0.18 * TILE;
          while (!toll()) {
            const d = waitX - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            yield;
          }
        }
      }

      // Phase 4: Everyone returns to Center Hub and drops through the open Center Drop Hatch onto BigGuy in **Moon Shotgun** order!
      // First bring everyone back near the Center Drop Hatch (no crowding on a single pixel!), THEN pick dropOrder!
      yield* bot.until(() => toll() && tollGate.y >= floor + 20);

      if (bot.b.bottom <= hubY + 4) {
        if (isSun) {
          const gatherX = bot.b.bottom <= wingY + 4 ? gateX - 2.85 * TILE : gateX - 2.25 * TILE;
          if (bot.b.cx < gatherX - 24) yield* bot.go(gatherX, { tol: 22, max: 6 });
        } else if (bot.b.cx > gateX + 1.5 * TILE) {
          yield* bot.go(gateX + 0.9 * TILE, { tol: 28, max: 6 });
        }
      }
      const { dropOrder, shotgunMoon } = yield* bot.decide(() => {
        const sMoon = w.players
          .filter((p) => p.team === 1)
          .sort((a, b) => b.body.cx - a.body.cx)[0].slot;
        const rest = w.players
          .filter((p) => p.slot !== sMoon)
          .sort((a, b) => {
            const aDown = a.body.bottom > hubY + 8 ? 0 : 1;
            const bDown = b.body.bottom > hubY + 8 ? 0 : 1;
            return aDown - bDown || Math.abs(a.body.cx - hubX) - Math.abs(b.body.cx - hubX);
          })
          .map((p) => p.slot);
        return { dropOrder: [...rest, sMoon], shotgunMoon: sMoon };
      });
      const dropIdx = dropOrder.indexOf(slot);
      const place2 = n - 1 - dropIdx; // dropOrder[0] -> leftmost back seat (n-1); shotgunMoon -> front shotgun seat (0)!
      const seat2 = ((n - 1) / 2 - place2) * 31;
      const seated2 = (s: number) => {
        const p = w.players[s], k = n - 1 - dropOrder.indexOf(s);
        return p.grounded && p.body.bottom === back.y && Math.abs(p.body.cx - (back.cx + ((n - 1) / 2 - k) * 31)) < 16;
      };

      if (dropIdx > 0) {
        // Hold still where we staged (shotgunMoon stays >= gateX + 16 so BigGuy stays 100% parked!)
        const holdX = slot === shotgunMoon ? Math.max(bot.b.cx, gateX + 0.65 * TILE) : bot.b.cx;
        while (!seated2(dropOrder[dropIdx - 1])) {
          const d = holdX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          yield;
        }
      }
      // Walk into the open Center Drop Hatch (`hubX`), then steer cleanly onto our empty seat inside BigGuy's back!
      while (bot.b.bottom < back.y - 4) {
        if (bot.b.bottom <= hubY + 4) {
          const d = hubX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        } else if (bot.p.grounded) {
          // Landed on a seated teammate's head: step straight off onto empty BigGuy deck!
          bot.steer(bot.b.cx < back.right - 34 ? 1 : -1);
        } else {
          const tx = Math.max(back.x + 24, Math.min(back.right - 24, back.cx + seat2));
          const d = tx - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        }
        yield;
      }
      // Keep tracking our live seat on BigGuy until everyone is aboard!
      while (!w.players.every((p) => p.grounded && p.body.bottom === back.y) || Math.abs(bot.b.cx - (back.cx + seat2)) > 10) {
        const d = back.cx + seat2 - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.sync();
      yield* bot.idle(0.15);

      // Phase 5: Drive BigGuy across Leg 2 (Moon shotgun!) past the blinking downward laser to Shore!
      while (back.right < shore - 6) {
        const waitBeam = beams.some((l) => l.props.x > back.right - 10 && l.props.x < back.right + 80 && !bot.clear(l, (back.w + 90) / 125));
        const lean = waitBeam ? 0 : 1;
        const d = back.cx + seat2 + lean * slack - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (Math.abs(d) < 22 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;
        yield;
      }
      yield* bot.idle(place2 * 0.14);
    },
  };
};

/**
 * Room 5: Shotgun Finale (Act 7 Finale).
 * Chaser + BigGuy across 28t spikes:
 * - Beat 1 (0..5.5t): laser-free 1.2t wall hop
 * - Beat 2 (5.5..14t): Headwind Gale (`dir: -1, need: n`) huddle!
 * - Beat 3 (14..18t): calm seat-swap stretch
 * - Beat 4 (18..28t): Tailwind Gale (`dir: 1, push: 110`) + blinking overhead downward beam
 * All under alternating Sun/Moon front lasers (`on: 5.0, pause: 9.0, phase: 0 / 7.0` -> 2.0s swap windows)!
 */
export const shotgunFinale = (): Room => {
  const extra = (n: number) => guyW(n) / TILE + 1;
  return {
    lay(b, r) {
      b.uses('teams');
      const w = guyW(b.n), lead = extra(b.n), tiles = 28 + lead, floor = b.y;
      const startAt = b.x;

      b.flat(4.5).flatPx(crowd(b.n, 1)).mark(r('board'));
      const board = b.x;
      const x0 = board + lead * TILE;
      b.sign('ROAD TRIP\nFINALE!', -2.8, 3.6);
      b.sign('HOP TOGETHER!', lead + 0.5, 3.8);
      b.sign('HUDDLE UP!', lead + 7.8, 4.8);
      b.sign('SWAP SHOTGUN!', lead + 14.3, 4.8);
      b.sign('FULL SPEED!', lead + 19.6, 4.8);

      b.add(BigGuy, {
        x: board + 10,
        y: floor + TILE,
        w,
        h: TALL,
        hop: share(b.n, 0.6),
        endX: board + tiles * TILE,
        emits: r('there'),
      });

      // Beat 1 (0..5.5t): laser-free 1.2t wall hop at 1.8t
      b.block(lead + 1.8, 1.2 - 1, 1, 1.2);
      b.mark(r('wall'), (lead + 1.8) * TILE);

      // Beat 2 (5.5..14t): Headwind Gale huddle (need: n)
      b.add(Gale, {
        x: x0 + 5.5 * TILE,
        y: floor - 280,
        w: 8.5 * TILE,
        h: 270,
        need: b.n,
        dir: -1,
      });
      b.mark(r('headStart'), (lead + 5.5) * TILE);
      b.mark(r('headEnd'), (lead + 14.0) * TILE);

      // Beat 4 (18..28t): Tailwind Gale (push: 110) + blinking overhead beam
      b.add(Gale, {
        x: x0 + 18.0 * TILE,
        y: floor - 280,
        w: 10.0 * TILE,
        h: 270,
        need: 1,
        dir: 1,
        push: 110,
      });
      b.mark(r('tailStart'), (lead + 18.0) * TILE);
      b.add(Laser, {
        x: x0 + 23.0 * TILE,
        y: floor - 7 * TILE,
        aim: 'down',
        on: 1.3,
        pause: (w + 100) / 150 + 2.2,
        phase: 1.0,
      });

      b.spikes(tiles).mark(r('shore'));
      const shore = b.x;

      // Far-shore alternating Sun/Moon horizontal lasers (y = floor - 62, starting right after Beat 1 at 5.5t!)
      b.block(1.5, 32, 1, 29.6);
      b.block(1.5, 2.4, 1, 0.9);
      const laserStart = x0 + 5.5 * TILE;
      const sunX = shore + 1.5 * TILE - 6;
      const moonX = shore + 1.5 * TILE - 38;
      b.add(Laser, {
        x: sunX,
        y: floor - 62,
        aim: 'left',
        team: 0,
        range: sunX - laserStart,
        on: 5.0,
        pause: 9.0,
        phase: 0,
        off: r('there'),
      });
      b.add(Laser, {
        x: moonX,
        y: floor - 62,
        aim: 'left',
        team: 1,
        range: moonX - laserStart,
        on: 5.0,
        pause: 9.0,
        phase: 7.0,
        off: r('there'),
      });

      b.sign('MADE IT!!', 2.2, 3.6);
      b.add(Bumper, { x: shore + 2.4 * TILE, y: floor - 4.0 * TILE, r: 20, power: 680, color: '#ffd43b', when: r('there') });
      b.add(Bumper, { x: shore + 3.9 * TILE, y: floor - 4.6 * TILE, r: 20, power: 680, color: '#ff2ec4', when: r('there') });
      b.flat(4.5).mark(r('end'), -20);

      // Act 7 Chaser sweeping from behind!
      b.add(Chaser, {
        x: startAt - 560 - b.n * 60,
        startAt: startAt + 60,
        endAt: b.x + 20,
        speed: Math.max(44, 82 - 6 * b.n),
        top: floor - 1400,
        bottom: floor + 900,
      });
    },
    *solve(bot, r) {
      const { n, slot, w } = bot;
      const board = bot.at(r('board')), shore = bot.at(r('shore')), wallX = bot.at(r('wall'));
      const headStart = bot.at(r('headStart')), headEnd = bot.at(r('headEnd')), tailStart = bot.at(r('tailStart'));
      const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy && Math.abs(e.props.x - board - 10) < 2)!;
      const back = guy.back;

      const sunFront = leadSun(n), moonFront = leadMoon(n);
      const rest = w.players.map((p) => p.slot).filter((s) => s !== sunFront && s !== moonFront).reverse();
      const baseOrder = [sunFront, moonFront, ...rest];

      // Tight 28px shoulder-to-shoulder spacing keeps dx = 0px (<< 12px!) for the Beat 2 headwind huddle!
      yield* boardBigGuy(bot, board, guy, baseOrder, 29);

      const beams = w.entities.filter((e): e is Laser => e instanceof Laser && e.props.aim === 'down' && e.props.x > board && e.props.x < shore);
      const slack = Math.max(20, (back.w - (n - 1) * 28 - 28) / 2 - 12);
      let air = 0;

      while (back.right < shore - 6) {
        const ct = w.time % 14.0;
        const wantMoon = ct >= 5.0 && ct < 12.0;
        const safeForCurrent = wantMoon ? 14.0 - ct : ct < 5.0 ? 7.0 - ct : 21.0 - ct;
        const front = wantMoon ? moonFront : sunFront;
        const second = wantMoon ? sunFront : moonFront;
        const pFront = w.players[front], pSecond = w.players[second];

        // Only swap when front two riders are outside the Beat 2 headwind (calm Beat 1, Beat 3, or Tailwind Beat 4)
        const frontInHeadwind = pFront.body.cx >= headStart + 4 && pFront.body.x <= headEnd + 4;
        const swapped = pFront.body.cx >= pSecond.body.cx + 16 && pFront.grounded;

        // Before entering Beat 2 headwind, brake early if current shield would expire mid-headwind!
        const waitHeadwind = back.right >= headStart - 75 && back.right < headStart - 4 && safeForCurrent < 4.5;
        const waitBeam = beams.some((l) => l.props.x > back.right - 10 && l.props.x < back.right + 80 && !bot.clear(l, (back.w + 90) / 125));
        const lean = (!swapped && !frontInHeadwind) || waitHeadwind || waitBeam ? 0 : 1;

        const myPlace = slot === front ? 0 : slot === second ? 1 : 2 + rest.indexOf(slot);
        const seat = ((n - 1) / 2 - myPlace) * 28;
        const tx = back.cx + seat + lean * slack;

        const nearWall = wallX >= back.right - 2 && wallX - back.right < 44;
        if (air > 0) {
          air -= TICK;
          bot.jump = bot.b.vy < 0;
        } else if (nearWall && !waitBeam && !waitHeadwind && w.physics.groundUnder(back) && w.players.every((p) => !p.present || p.grounded)) {
          bot.jump = true;
          air = 0.9;
        } else if (slot === front && !swapped && !frontInHeadwind) {
          // Hop cleanly right over outgoing shotgun partner!
          if (bot.p.grounded && bot.b.cx < pSecond.body.cx + 16) {
            bot.jump = true;
            bot.right = true;
          } else if (!bot.p.grounded) {
            bot.jump = bot.b.vy < 0 && bot.b.bottom > back.y - 46;
            const d = tx - bot.b.cx;
            if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          } else {
            const d = tx - bot.b.cx;
            if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          }
        } else {
          // Whenever ANY part of BigGuy overlaps Beat 2 headwind, everybody locks tightly shoulder-to-shoulder!
          const groupInHead = back.right >= headStart - 8 && back.x <= headEnd + 8;
          const inTail = bot.b.cx >= tailStart - 8 && bot.b.x <= shore;
          const d = tx - bot.b.cx;
          if (groupInHead) {
            // Press tightly together into the huddle: push right whenever behind or near tx!
            if (d > -2) bot.right = true;
            else if (d < -10) bot.left = true;
          } else if (inTail) {
            // Actively brace left against +110 tailwind push so nobody slides off BigGuy's nose!
            if (d < 3) bot.left = true;
            else if (d > 12) bot.right = true;
          } else {
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            if (Math.abs(d) < 22 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;
          }
        }
        yield;
      }
      const exitIdx = baseOrder.indexOf(slot);
      yield* bot.idle(exitIdx * 0.14);
    },
  };
};
