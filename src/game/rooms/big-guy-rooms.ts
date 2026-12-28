import { PLAYER, TICK, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { BigGuy } from '../entities/big-guy.ts';
import { Button } from '../entities/button.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { FlipBlock, Flipper } from '../entities/flip.ts';
import { Gale } from '../entities/gale.ts';
import { Ice } from '../entities/ice.ts';
import { Laser } from '../entities/laser.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd, share } from '../level/scale.ts';
import { gate } from './parts.ts';
import type { Room } from './room.ts';

const TALL = 84;
const SINK_DEPTH = 80;
const guyWidth = (n: number) => Math.round(crowd(n, 3) + 24);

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

/** Float up an updraft shaft at `shaftCx` until feet are above `targetY`, then steer onto `landX`. */
function* rideShaft(bot: Bot, shaftCx: number, targetY: number, landX: number, stop: () => boolean): Script {
  while (bot.b.bottom > targetY + 2 && !stop()) {
    const d = shaftCx - bot.b.cx;
    if (Math.abs(d) > 6) bot.steer(Math.sign(d));
    yield;
  }
  while ((!bot.p.grounded || bot.b.bottom > targetY + 4) && !stop()) {
    const d = landX - bot.b.cx;
    if (Math.abs(d) > 5) bot.steer(Math.sign(d));
    yield;
  }
}

/** Standard boarding routine onto BigGuy from the left, front-to-back so nobody climbs over each other. */
function* boardBigGuy(bot: Bot, guy: BigGuy, lineX: number, spacing = 31): Generator<void, { place: number; seat: number; slack: number }, void> {
  const { n, slot, w } = bot, back = guy.back;
  const order = w.players.map((p) => p.slot).reverse();
  const place = order.indexOf(slot);
  const seat = ((n - 1) / 2 - place) * spacing;
  const slack = Math.max(22, (back.w - (n - 1) * spacing - 28) / 2 - 10);
  const seated = (s: number) => {
    const p = w.players[s], k = order.indexOf(s);
    return p.grounded && p.body.bottom === back.y && Math.abs(p.body.cx - (back.cx + ((n - 1) / 2 - k) * spacing)) < 18;
  };
  yield* bot.lineUp(lineX, order);
  yield* bot.go(lineX - place * 33, { max: 3 });
  yield* bot.settle();
  if (place) yield* bot.until(() => seated(order[place - 1]));
  // Climb onto BigGuy's back; for the last boarder, exit immediately once grounded on BigGuy so BigGuy never drifts during sync!
  while (!(bot.p.grounded && bot.b.bottom === back.y && bot.b.x >= back.x + 2 && bot.b.right <= back.right - 2)) {
    const target = place === n - 1 ? back.x + 28 : back.cx + seat;
    if (bot.b.bottom > back.y + 2) {
      yield* bot.go(target, { tol: 12, max: 1.8 });
    } else {
      const d = target - bot.b.cx;
      if (Math.abs(d) > 4) bot.steer(Math.sign(d));
      yield;
    }
  }
  if (place < n - 1) {
    for (let t = 0; t < 90 && bot.b.bottom === back.y && Math.abs(back.cx + seat - bot.b.cx) > 10; t++) {
      bot.steer(Math.sign(back.cx + seat - bot.b.cx));
      yield;
    }
  }
  yield* bot.sync();
  return { place, seat, slack };
}

/**
 * Safari Bus ("Wake & Herd"):
 * Ride BigGuy across a spiked yard to wake sleeping Evil Levi(s) (1 normal at 2–3p; 1 normal + 1 RC-car at 4–7p),
 * press the Giant Strip to retract the Pen Gate, herd all dogs right under BigGuy onto the Spike-floored Dog Pen
 * button so the Pen Gate slams shut behind them and unlocks the Exit Gate!
 */
export const safariBus = (): Room => ({
  lay(b, r) {
    const dogs = b.n >= 4 ? 2 : 1;
    const w = guyWidth(b.n);
    const yardTiles = w / TILE + (dogs === 2 ? 11.5 : 9.5);
    const penW = w + 136;

    b.flat(3.5).flatPx(crowd(b.n) * 0.4).mark(r('board'));
    b.sign(dogs === 2 ? 'Safari Bus!\nWake & herd BOTH Levis!' : 'Safari Bus!\nWake & herd Evil Levi!', -2.2, 5.4);
    const boardX = b.x, shoreY = b.y;
    const penY = shoreY + TILE; // Solid yard & pen floor (spiked so players cannot walk here)
    const trackY = penY - 8; // 8px-raised one-way steel track for BigGuy (92px < 95px EvilLevi lure range; BigGuy never presses penY button!)
    const penGateX = boardX + Math.round(yardTiles * TILE);
    const exitGateX = penGateX + penW;
    const totalW = exitGateX - boardX;

    // One-way track at trackY for BigGuy + solid spiked floor at penY underneath
    b.block(0, -(TILE - 8) / TILE, totalW / TILE, 0.2, true);
    b.add(Spikes, { x: boardX, y: penY - 22, w: totalW });
    b.block(0, -1, totalW / TILE, 900 / TILE);

    // BigGuy spawns on the track at boardX + 10 (Safari Bus Yellow!)
    b.add(BigGuy, { x: boardX + 10, y: trackY, w, h: TALL, hop: share(b.n, 0.6), tint: '#ffd166' });
    b.sign('Hop once to\nwake the dogs!', w / TILE + 2.4, 4.6);
    b.sign('Doggy Daycare', (penGateX - boardX) / TILE + 1.0, 5.0);

    // Sleeping Evil Levi(s) prowling [boardX + 16, exitGateX - 10] on penY
    if (dogs === 1) {
      b.add(EvilLevi, { x: boardX + 16, to: exitGateX - 10, y: penY, startX: boardX + w + 4.5 * TILE, sleep: true, speed: 82 });
    } else {
      b.add(EvilLevi, { x: boardX + 16, to: exitGateX - 10, y: penY, startX: boardX + w + 3.8 * TILE, sleep: true, speed: 84 });
      b.add(EvilLevi, { x: boardX + 16, to: exitGateX - 10, y: penY, startX: boardX + w + 7.5 * TILE, sleep: true, rc: true, speed: 122 });
    }

    // Giant Strip opens the Pen Gate so BigGuy & dogs can enter the Pen
    const stripX = penGateX - 116;
    b.add(Button, { x: stripX, y: trackY, w: 100, emits: r('strip'), need: b.n + 1, boxes: true, linger: 3.2 });
    b.mark(r('strip'), stripX - boardX + 50);

    // Pen Gate drops flush below penY while strip & !caged, then slams shut once dogs are caged!
    b.add(Mover, { x: penGateX, y: penY - 52, w: 32, h: 52, dy: 54, when: `${r('strip')} & !${r('caged')}`, speed: 540, returnSpeed: 420, look: 'gate' });
    b.mark(r('penGate'), penGateX - boardX);

    // Dog Pen floor button at penY: ONLY awake Evil Levis can stand on penY (players die to spikes; BigGuy is 8px above on trackY!)
    b.add(Button, { x: penGateX + 44, y: penY, w: penW - 56, emits: r('caged'), need: dogs, linger: 0, boxes: false, latch: false });

    b.x = exitGateX;
    b.mark(r('shore'));
    // Solid upper wall + Exit Gate on the exit shore (requires caged!)
    b.block(0, 30, 0.8, 30 - 3.6);
    b.add(Mover, { x: exitGateX, y: shoreY - 144, w: 32, h: 144, dy: -136, when: r('caged'), stay: false, speed: 460, returnSpeed: 1200, look: 'gate' });
    b.mark(r('exitGate'), 16);
    b.sign('Good boys!', 1.2, 4.2);
    b.flat(4.5);
  },
  *solve(bot, r) {
    const { w } = bot;
    const board = bot.at(r('board')), penGateX = bot.at(r('penGate')), shore = bot.at(r('shore'));
    const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy && Math.abs(e.props.x - board - 10) < 2)!;
    const back = guy.back;
    const levis = w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi && e.props.x >= board && e.props.to <= shore);
    const exitGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - shore) < 4)!.slab;
    const shoreY = bot.floorAt(r('shore'));

    const { place, seat, slack } = yield* boardBigGuy(bot, guy, board - 56);

    // Wake sleeping Evil Levi(s) with a single tiny hop from the front rider (does not make BigGuy hop unless n=2)
    let woke = false;
    while (!bot.on(r('caged'))) {
      if (!woke && levis.some((l) => l.asleep)) {
        if (place === 0 && bot.p.grounded) { bot.jump = true; woke = true; }
      }
      const allAwake = levis.every((l) => !l.asleep);
      const minDogX = Math.min(...levis.map((l) => l.x));
      const allNear = allAwake && minDogX > back.x - 10;
      const inPen = back.x > penGateX + 38;

      let lean = 0;
      if (!allAwake) {
        lean = 0;
      } else if (!inPen) {
        // Drive right to open the strip, wait if a dog lags behind, then pull squarely into the Pen!
        if (back.right < penGateX - 18) {
          lean = minDogX < back.x + 20 ? 0 : 1;
        } else if (!allNear && back.x < penGateX - 24) {
          lean = 0; // hold on openStrip while lagging dog catches up
        } else {
          lean = 1;
        }
      } else {
        // Parked inside the Pen: nudge toward the right end so all dogs trot onto the caged button!
        lean = back.right < shore - 14 ? 1 : 0;
      }

      const d = back.cx + seat + lean * slack - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (Math.abs(d) < 22 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;
      yield;
    }

    // Dogs are caged and Exit Gate is opening! Pull right up to the exit shore, then hop off and exit!
    while (back.right < shore - 12 || exitGate.bottom > shoreY - 70) {
      const lean = back.right < shore - 12 ? 1 : 0;
      const d = back.cx + seat + lean * slack - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (Math.abs(d) < 22 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;
      yield;
    }
    yield* bot.idle(place * 0.14);
    yield* bot.go(shore + 120, { through: true });
  },
});

/**
 * Flip Escalator ("Giant Escalator"):
 * 3-step ascending Pink/Teal FlipBlock staircase driven by BigGuy's group jump!
 * Each group jump launches BigGuy 85px while FLIP_DELAY (0.22s) materializes the next 56px-higher FlipBlock
 * right beneath his feet. Reach Step 3 to press the Giant Scale and latch the Exit Gate!
 */
export const flipEscalator = (): Room => ({
  lay(b, r) {
    const w = guyWidth(b.n);
    const stepH = 1.6; // 64px per step (< 85px BigGuy jump peak; Step 3 at -192px is unreachable from Step 0!)
    const stepW = w / TILE + 2.4;
    const dx = 2.0; // 80px step offset
    const apronW = w / TILE + 1.2; // wide enough so BigGuy jumps straight up through Step 3 without bonking his head!
    const pitTiles = dx * 3 + apronW - stepW; // spikes pit between Step 0 and Step 3's solid cliff

    b.flat(3.0).flatPx(crowd(b.n) * 0.4).mark(r('board'));
    b.sign('Giant Escalator!\nHop to flip steps!', -1.8, 5.4);
    const x0 = b.x, floor = b.y;

    // Flipper sits strictly above floor - 76 so ground boarding jumps NEVER trigger it, only riders on BigGuy!
    const totalFlipW = (dx * 3 + apronW + 1.0) * TILE;
    b.add(Flipper, { x: x0 - 16, y: floor - 10 * TILE, w: totalFlipW + 32, h: 10 * TILE - 76, need: share(b.n, 0.6), emits: r('flip') });

    // Step 0: solid floor at 0t where BigGuy starts (Escalator Lavender!)
    b.add(BigGuy, { x: x0 + 10, y: floor, w, h: TALL, hop: share(b.n, 0.6), tint: '#b892ff' });
    b.sign('Going up!', dx * 2 + 0.6, stepH * 2 + 3.2);
    b.mark(r('s0'));
    b.flat(stepW);

    // Step 1: Teal (when: flip, oneWay) at -1.6t
    b.add(FlipBlock, { x: x0 + Math.round(dx * TILE), y: floor - Math.round(stepH * TILE), w: Math.round(stepW * TILE), h: 20, when: r('flip'), tone: 1, oneWay: true });
    b.mark(r('s1'), Math.round(dx * TILE) - Math.round(stepW * TILE));

    // Step 2: Pink (when: !flip, oneWay) at -3.2t
    b.add(FlipBlock, { x: x0 + Math.round(dx * 2 * TILE), y: floor - Math.round(stepH * 2 * TILE), w: Math.round(stepW * TILE), h: 20, when: `!${r('flip')}`, tone: 0, oneWay: true });
    b.mark(r('s2'), Math.round(dx * 2 * TILE) - Math.round(stepW * TILE));

    // Spikes below Steps 1–2 at +1t (recoverable by driving left & hopping back onto Step 0!)
    b.spikes(pitTiles);

    // Step 3: Teal FlipBlock apron (phases out during Jump 2 so riders can NEVER snag early!) + solid deck at -4.8t
    b.add(FlipBlock, { x: b.x - Math.round(apronW * TILE), y: floor - Math.round(stepH * 3 * TILE), w: Math.round(apronW * TILE), h: 20, when: `${r('flip')} | ${r('open')}`, tone: 1, oneWay: true });
    b.rise(stepH * 3).mark(r('s3'));
    b.flat(0.8);
    b.sign('Heavyweight VIP', -0.2, 4.4);
    b.add(Button, { x: b.x, y: b.y, w: 96, emits: r('open'), need: b.n + 1, boxes: true, latch: true });
    b.mark(r('open'), 48).flatPx(96).flat(1.0);
    gate(b, r('open'), r('gate'), { stay: true });

    // Gentle 3-step descent back to standard floor height with a playful ice slide finish!
    b.flat(1.4).rise(-stepH).flat(2.0).rise(-stepH).flat(2.0).rise(-stepH);
    b.add(Ice, { x: b.x, y: b.y, w: 2.0 * TILE }).flat(2.0);
  },
  *solve(bot, r) {
    const { w } = bot;
    const board = bot.at(r('board')), openX = bot.at(r('open')), gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('board'));
    const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy && Math.abs(e.props.x - board - 10) < 2)!;
    const back = guy.back;
    const y1 = floor - Math.round(1.6 * TILE);
    const y2 = floor - Math.round(3.2 * TILE);
    const y3 = floor - Math.round(4.8 * TILE);

    const { place, seat, slack } = yield* boardBigGuy(bot, guy, board - 56);

    const stepXs = [board + Math.round(2.0 * TILE), board + Math.round(4.0 * TILE), board + Math.round(6.0 * TILE)];
    const stepYs = [y1, y2, y3];
    let air = 0;

    while (!bot.on(r('open'))) {
      // Determine current step level (0, 1, 2, or 3)
      const lvl = back.bottom <= y3 + 6 ? 3 : back.bottom <= y2 + 6 ? 2 : back.bottom <= y1 + 6 ? 1 : 0;
      const grounded = w.physics.groundUnder(back) !== null;
      const allGrounded = w.players.every((p) => !p.present || (p.grounded && p.body.bottom === back.y));

      let lean = 0;
      let wantJump = false;

      if (lvl === 3) {
        // On Step 3! Drive right onto the Giant Scale!
        lean = back.right < openX + 44 ? 1 : 0;
      } else {
        const minX = stepXs[lvl] + 4;
        const maxX = stepXs[lvl] + 72;
        // If we fell into the spikes pit (below floor), drive left & hop back onto Step 0!
        if (back.bottom > floor + 4) {
          lean = -1;
          wantJump = grounded && allGrounded && back.x <= board + 120;
        } else if (back.x < minX) {
          lean = 1;
        } else if (back.x > maxX) {
          lean = -1;
        } else {
          // Squarely within the next step's wide landing zone! Jump together to flip & ascend!
          lean = 0;
          wantJump = grounded && allGrounded;
        }
      }

      const d = back.cx + seat + lean * slack - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (Math.abs(d) < 22 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;

      if (air > 0) {
        air -= TICK;
        bot.jump = bot.b.vy < 0;
      } else if (wantJump && back.bottom > stepYs[Math.min(lvl, 2)] + 4) {
        bot.jump = true;
        air = 0.85;
      }
      yield;
    }

    // Gate is latched open! Dismount right onto Step 3 and stroll out down the steps!
    yield* bot.idle(0.18 + place * 0.12);
    yield* bot.go(gateX + 100, { through: true });
  },
});

/**
 * Giant Doorstop ("Giant Doorstop"):
 * Hop BigGuy up onto the 1.7t (68px) one-way steel grate to press the Giant Switch (lifting Crusher A while
 * keeping Lower Gate B shut), drive BigGuy into Crusher A's jaws against the Stop Wall, then bail off left
 * before the 2.4s timer expires: Crusher A CLANKS onto BigGuy, Lower Gate B drops, and everyone walks underneath!
 */
export const giantDoorstop = (): Room => ({
  lay(b, r) {
    const w = guyWidth(b.n);
    b.flat(3.0).flatPx(crowd(b.n) * 0.4).mark(r('board'));
    b.sign('Giant Doorstop!\nPark him in the jaws!', -1.8, 5.4);
    const boardX = b.x, floor = b.y;

    // BigGuy spawns cleanly on floor before the 1.7t grate (Industrial Tangerine!)
    b.add(BigGuy, { x: boardX + 10, y: floor, w, h: TALL, hop: share(b.n, 0.6), tint: '#ff9f43' });

    const grateX = boardX + 10 + w + 16;
    const liftX = grateX + 20;
    const liftRight = liftX + 96;
    const crusherX = liftRight + w - 24;
    const grateEnd = crusherX + 88;
    const grateW = grateEnd - grateX;

    b.mark(r('grate'), grateX - boardX);
    b.mark(r('crusher'), crusherX - boardX);
    b.mark(r('gateB'), grateEnd - boardX);

    // 1.7t (68px) one-way steel grate (12px thick -> 56px headroom underneath!)
    b.block((grateX - boardX) / TILE, 1.7, grateW / TILE, 0.3, true);

    // Giant Switch on the grate
    b.add(Button, { x: liftX, y: floor - 68, w: 96, emits: r('lift'), need: b.n + 1, boxes: true, linger: 2.4 });

    // Crusher A (orange crusher gate)
    b.add(Mover, { x: crusherX, y: floor - 216, w: 88, h: 216, dy: -204, when: r('lift'), crush: true, speed: 520, returnSpeed: 900, look: 'gate' });
    b.sign('Hold the door!', (crusherX - boardX) / TILE - 0.6, 6.2);

    // Solid Stop Wall from 1.7t up to sky so BigGuy parks squarely inside Crusher A's jaws
    b.block((grateEnd - boardX) / TILE, 30, 0.8, 30 - 1.7);

    // Lower Gate B drops flush into the floor ONLY when !lift (so you must wedge Crusher A with BigGuy!)
    b.add(Mover, { x: grateEnd, y: floor - 68, w: 32, h: 68, dy: 70, when: `!${r('lift')}`, speed: 180, returnSpeed: 900, look: 'gate' });

    // Wonder gag: slick Ice belly-slide underpass right beneath BigGuy's wedged grate!
    b.add(Ice, { x: grateX, y: floor, w: grateW + 32 });
    b.flatPx(grateEnd - boardX + 32);
    b.sign('Thanks, buddy!', 0.6, 4.2);
    b.flat(4.0);
  },
  *solve(bot, r) {
    const { w } = bot;
    const board = bot.at(r('board')), grateX = bot.at(r('grate'));
    const crusherX = bot.at(r('crusher')), gateBX = bot.at(r('gateB')), floor = bot.floorAt(r('board'));
    const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy && Math.abs(e.props.x - board - 10) < 2)!;
    const back = guy.back;
    const crusher = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - crusherX) < 4)!.slab;
    const gateB = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - gateBX) < 4)!.slab;
    const grateY = floor - 68;
    const wedged = () => back.bottom <= grateY + 2 && (back.right >= gateBX - 12 || (back.right >= crusherX + 40 && guy.aboard < bot.n));

    const { place, seat, slack } = yield* boardBigGuy(bot, guy, board - 56);

    let air = 0;
    while (!wedged()) {
      const onGrate = back.bottom <= grateY + 2;
      const grounded = w.physics.groundUnder(back) !== null;
      const allGrounded = w.players.every((p) => !p.present || (p.grounded && p.body.bottom === back.y));

      let lean = 0;
      let wantJump = false;

      if (!onGrate) {
        // Drive under the left end of the grate, then hop up onto the 1.7t grate!
        if (back.x < grateX + 6) lean = 1;
        else wantJump = grounded && allGrounded;
      } else {
        // On the grate! Wait for Crusher A to lift clear of riders before driving into the jaws!
        lean = crusher.bottom < floor - 196 ? 1 : 0;
      }

      const d = back.cx + seat + lean * slack - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (Math.abs(d) < 22 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;

      if (air > 0) {
        air -= TICK;
        bot.jump = bot.b.vy < 0;
      } else if (wantJump) {
        bot.jump = true;
        air = 0.85;
      }
      yield;
    }

    // BigGuy is wedged inside the jaws! Bail off LEFT off BigGuy and off the grate onto floor!
    while (bot.b.bottom < floor - 4 || bot.b.cx > grateX - 18) {
      bot.steer(-1);
      yield;
    }
    // Wait until lift expires, Crusher A clanks onto BigGuy, and Lower Gate B drops below floor!
    yield* bot.until(() => !bot.on(r('lift')) && gateB.y >= floor - 6);
    yield* bot.idle(0.1 + place * 0.08);
    // Walk straight right along the flat underpass (never jumping up through the one-way grate!)
    while (bot.b.cx < gateBX + 110) {
      bot.right = true;
      yield;
    }
  },
});

/**
 * Shield Convoy ("Laser Umbrella"):
 * BigGuy shields two horizontal lasers fired from the exit turret. Drive BigGuy past the SinkPad(s) into the
 * Parking Bay so both the Updraft shaft and SinkPads sit safely in his laser shadow!
 * - 2–3p: hold 1 SinkPad to open Hatch & power Updraft, float to 5.2t Penthouse, hit Master Latch.
 * - 4–7p: hold 2 SinkPads (`s0` powers Updraft, `s1` opens Hatch) while 2 flyers float to 5.2t Penthouse and
 *   1-step stack onto the 8.2t Crown Shelf to hit Master Latch!
 */
export const shieldConvoy = (): Room => ({
  lay(b, r) {
    const two = b.n >= 4;
    const w = guyWidth(b.n);
    const n0 = two ? Math.floor((b.n - 2) / 2) : 1;
    const n1 = two ? Math.ceil((b.n - 2) / 2) : 0;
    const w0 = Math.max(68, n0 * 34 + 18);
    const w1 = two ? Math.max(68, n1 * 34 + 18) : 0;
    if (two) b.uses('stack');

    b.flat(2.8).flatPx(crowd(b.n) * 0.4).mark(r('entry'));
    b.sign('Laser Umbrella!\nPark Big Guy in the bay!', -1.6, 5.4);
    const roomX = b.x, floor = b.y;

    // Left shaft wall above ground headroom (2.4t..30t) blocks climbing up outside the shaft
    b.block(-0.5, 30, 0.5, 30 - 2.4);

    // Updraft shaft (0t..2.2t) + sliding Hatch at 5.2t
    const shaftW = 2.2 * TILE;
    b.add(Updraft, { x: roomX, y: floor, w: shaftW, h: 6.2 * TILE, when: `${r('s0')} & !${r('open')}` });
    b.add(Mover, {
      x: roomX, y: floor - 5.2 * TILE, w: shaftW, h: 18, dx: shaftW,
      when: two ? `${r('s1')} | ${r('open')}` : `${r('s0')} | ${r('open')}`,
      speed: 700, returnSpeed: 500, look: 'gate',
    });
    b.mark(r('updraft'), shaftW / 2);

    // BigGuy starts at roomX + 2.4t (Shield Cobalt-Blue! Clear of Updraft, immediately shielding the left side, strictly left of SinkPads!)
    const guyStartX = roomX + Math.round(2.4 * TILE);
    b.add(BigGuy, { x: guyStartX, y: floor, w, h: TALL, hop: share(b.n, 0.6), tint: '#4ea8de' });
    b.mark(r('guyStart'), guyStartX - roomX);

    // Floor up to s0 (strictly right of BigGuy's starting right edge so SinkPads are in the laser until BigGuy moves!)
    b.flatPx(Math.round(2.4 * TILE) + w + 16);
    b.mark(r('s0'), w0 / 2);
    placeSinkPad(b, w0, r('s0'), { need: n0, linger: 0.9, sinkSpeed: 18, perRider: 4, riseSpeed: 140, until: r('open') });

    if (two) {
      b.flat(0.6);
      b.mark(r('s1'), w1 / 2);
      placeSinkPad(b, w1, r('s1'), { need: n1, linger: 0.9, sinkSpeed: 18, perRider: 4, riseSpeed: 140, until: r('open') });
    }

    // Parking Bay right of last SinkPad: wide enough for BigGuy with 24px buffer
    b.flat(0.4).mark(r('park'));
    b.sign('Valet Parking', 0.4, 4.2);
    b.flatPx(w + 20);
    const turretX = b.x;

    // Solid 5.2t Penthouse ceiling spanning from right edge of Updraft to turretX
    const ceilW = (turretX - (roomX + shaftW)) / TILE;
    b.block((roomX + shaftW - turretX) / TILE, 5.2, ceilW, 0.45);

    if (!two) {
      // 2–3p: Master Latch sits right on the 5.2t Penthouse
      const openX = roomX + Math.round(4.4 * TILE);
      b.add(Button, { x: openX, y: floor - 5.2 * TILE, w: 52, emits: r('open'), need: 1, latch: true });
      b.sign('Lasers OFF!', (openX - turretX) / TILE - 0.8, 7.4);
      b.mark(r('open'), openX - turretX + 26);
    } else {
      // 4–7p: Ceiling lip (+2.4t above 5.2t = 7.6t) + 8.2t one-way Crown Shelf requiring 1-step stack!
      const lipX = roomX + shaftW;
      b.block((lipX - turretX) / TILE, 30, 2.0, 30 - 7.6);
      b.block((lipX + 2.0 * TILE - turretX) / TILE, 8.2, 3.2, 0.45, true);
      const openX = lipX + Math.round(3.4 * TILE);
      b.add(Button, { x: openX, y: floor - 8.2 * TILE, w: 52, emits: r('open'), need: 1, latch: true });
      b.sign('Stack for\nthe off switch!', (openX - turretX) / TILE - 1.2, 10.6);
      b.mark(r('open'), openX - turretX + 26);
    }

    // Dual horizontal Lasers fired left from turretX (stopped cleanly by BigGuy's 84px body!)
    const beamRange = turretX - (roomX - 4 * TILE);
    b.add(Laser, { x: turretX, y: floor - 22, aim: 'left', range: beamRange, off: r('open') });
    b.add(Laser, { x: turretX, y: floor - 60, aim: 'left', range: beamRange, off: r('open') });

    // Tall 148px Exit Gate (142px open headroom > 84+36=120px so players easily walk over BigGuy & out!)
    b.block(0, 30, 0.8, 30 - 3.7);
    b.add(Mover, { x: turretX, y: floor - 148, w: 32, h: 148, dy: -142, when: r('open'), stay: true, look: 'gate', speed: 380 });
    b.mark(r('gate'), 16).flat(3.8);
  },
  *solve(bot, r) {
    const { w } = bot;
    const two = bot.n >= 4;
    const n0 = two ? Math.floor((bot.n - 2) / 2) : 1;
    const n1 = two ? Math.ceil((bot.n - 2) / 2) : 0;
    const entry = bot.at(r('entry')), updraftX = bot.at(r('updraft')), guyStartX = bot.at(r('guyStart'));
    const parkX = bot.at(r('park')), openX = bot.at(r('open')), gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('entry')), pentY = floor - 5.2 * TILE, crownY = floor - 8.2 * TILE;

    const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy && Math.abs(e.props.x - guyStartX) < 2)!;
    const back = guy.back;
    const s0 = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('s0'))!;
    const s1 = two ? w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('s1'))! : null;
    const hatch = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.y - pentY) < 4)!.slab;
    const open = () => bot.on(r('open'));
    const parked = () => back.x >= parkX - 4;

    // Phase 1: Board BigGuy and drive him all the way into the Parking Bay!
    const { seat, slack } = yield* boardBigGuy(bot, guy, guyStartX - 56);
    while (!parked()) {
      const d = back.cx + seat + slack - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (Math.abs(d) < 22 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;
      yield;
    }

    // Dismount LEFT off BigGuy onto the massive safe solid floor LEFT of s0!
    // Leftmost riders on BigGuy (seat = 0, 1, ...) land first and walk furthest left — ZERO traffic jam or crossing!
    const dismountX = s0.props.x - 18 - (bot.n - 1 - bot.seat) * 32;
    while (bot.b.bottom < floor - 4 || bot.b.right > dismountX) {
      bot.steer(-1);
      if (bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
      yield;
    }
    yield* bot.sync();

    // Phase 2: Leftmost players (seat < flyers) are the flyers (already closest to Updraft!);
    // rightmost players (seat >= flyers) are the SinkPad holders (already closest to s0 & s1!) — ZERO crossing!
    const flyers = two ? 2 : 1;
    const flyerList = Array.from({ length: flyers }, (_, i) => w.players[i]);
    const flyersUp = () => flyerList.every((p) => p.body.bottom <= pentY + 6 && p.body.cx >= entry + 2.2 * TILE);

    if (bot.seat < flyers) {
      const fIdx = bot.seat;
      // Wait grounded on the safe floor just RIGHT of the Updraft shaft (never crossing Updraft early!)
      const waitX = entry + 2.2 * TILE + 26 + fIdx * 34;
      yield* bot.go(waitX, { tol: 10, max: 5 });
      yield* bot.until(() => (bot.on(r('s0')) && hatch.x >= entry + 2.2 * TILE - 10) || open());
      yield* bot.idle(fIdx * 0.14);
      const landX = two ? entry + 4.8 * TILE + (fIdx === 0 ? 10 : -24) : openX;
      yield* rideShaft(bot, updraftX, pentY, landX, open);

      if (!two) {
        while (!open()) {
          if (bot.b.bottom > pentY + 12) yield* rideShaft(bot, updraftX, pentY, openX, open);
          yield* bot.go(openX, { tol: 6, max: 3 });
          yield;
        }
      } else {
        const baseX = entry + 4.7 * TILE;
        const base = w.players[0];
        if (fIdx === 0) {
          // Flyer 0 stands at baseX on the 5.2t Penthouse as the stepping stone for Flyer 1!
          while (!open()) {
            if (bot.b.bottom > pentY + 12) yield* rideShaft(bot, updraftX, pentY, baseX, open);
            const d = baseX - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            yield;
          }
        } else {
          // Flyer 1 mounts Flyer 0 and hops up onto the 8.2t Crown Shelf to hit Master Latch!
          yield* bot.until(() => (base.grounded && base.body.bottom <= pentY + 4 && Math.abs(base.body.cx - baseX) < 12) || open());
          while (!open()) {
            if (bot.b.bottom > pentY + 12) { yield* rideShaft(bot, updraftX, pentY, baseX - 38, open); continue; }
            if (bot.b.bottom <= crownY + 4) {
              yield* bot.go(openX, { tol: 6, max: 3 });
              break;
            }
            yield* bot.mount(base.slot);
            if (bot.b.bottom <= pentY - 34) yield* bot.hopTo(openX);
            yield;
          }
        }
      }

      // If on the 8.2t Crown Shelf (4–7p), walk RIGHT off its right edge onto the 5.2t Penthouse first!
      while (two && bot.b.bottom <= crownY + 8) {
        bot.steer(1);
        yield;
      }
      // Drop back down through the open Hatch shaft and exit!
      while (bot.b.bottom < floor - 4) {
        const d = updraftX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.idle(0.15 + fIdx * 0.1);
      yield* bot.go(gateX + 70, { through: true });
      return;
    }

    // Pad Holders (seat >= flyers):
    // Rightmost seats (highest seat = closest to s0) take s1 (furthest right pad) so nobody crosses!
    const fromRight = bot.n - 1 - bot.seat; // 0 = rightmost holder
    const isS1 = two && fromRight < n1;
    const isS0 = !two ? fromRight === 0 : fromRight >= n1;

    if (!isS0 && !isS1) {
      // Spare teammate at 3p waits safely well left of s0 (clear of s0 holder and flyer!) until open!
      yield* bot.hold(s0.props.x - 84, open);
      yield* bot.idle(0.15);
      yield* bot.go(gateX + 70, { through: true });
      return;
    }

    const myPad = isS0 ? s0 : s1!;
    const crewCount = isS0 ? n0 : n1;
    const idxInPad = isS1 ? fromRight : (two ? fromRight - n1 : fromRight);
    const padSlot = crewCount === 1
      ? myPad.pad.cx
      : myPad.props.x + myPad.width - 18 - (idxInPad / (crewCount - 1)) * (myPad.width - 36);
    // Every holder's safe resting spot is on the wide solid floor strictly LEFT of s0 (ordered left-to-right, zero crossing!)
    const safeX = s0.props.x - 24 - fromRight * 30;
    const flyersReady = () => flyerList.every((p) => p.grounded && p.body.cx <= entry + 2.2 * TILE + 88);

    // Wait safely off the pads until flyers reach the Updraft shaft (so pads stay flush until needed!)
    yield* bot.hold(safeX, () => flyersReady() || open());
    let resting = false;
    while (!open()) {
      const needLift = !flyersUp();
      if (myPad.sunk > 0.64) resting = true;
      if (resting && myPad.sunk < 0.14) resting = false;
      const wantOn = needLift && !resting;
      const dest = wantOn ? padSlot : safeX;
      const d = dest - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (bot.b.bottom > floor + 2 && (!wantOn || (isS1 && bot.b.cx < s0.pad.right + 4))) {
        bot.jump = bot.p.grounded || bot.b.vy < 0;
      }
      yield;
    }
    if (bot.b.bottom > floor + 2) yield* bot.hopTo(safeX);
    yield* bot.idle(0.18 + fromRight * 0.08);
    yield* bot.go(gateX + 70, { through: true });
  },
});

/**
 * Gale Convoy ("Eye of the Storm"):
 * Built to run inside `chase(...)`: ride BigGuy across a spiked run through a headwind Gale (huddling shoulder-to-
 * shoulder on BigGuy's back so the wind doesn't blow anyone off!), hop a 1.2t wall, time a blinking downward Laser,
 * hop a final 1.2t wall, and reach shore ahead of the Chaser!
 */
export const galeConvoy = (): Room => {
  const extra = (n: number) => guyWidth(n) / TILE + 1;
  return {
    lay(b, r) {
      const w = guyWidth(b.n), lead = extra(b.n), tiles = 22 + lead;
      b.flat(3.5).flatPx(crowd(b.n) * 0.4).mark(r('board'));
      b.sign('EYE OF THE STORM!\nHuddle on his back!', -2.0, 5.6);
      const boardX = b.x, shoreY = b.y;

      b.add(BigGuy, { x: boardX + 10, y: shoreY + TILE, w, h: TALL, hop: share(b.n, 0.6), endX: boardX + tiles * TILE, emits: r('there'), tint: '#ffbe0b' });
      // Headwind Gale on tiles 1..9 (need: n -> riders must huddle tight on BigGuy's back!)
      b.add(Gale, { x: boardX + (lead + 1) * TILE, y: shoreY - 260, w: 8 * TILE, h: 270, need: b.n, tint: '#7fd8ff' });
      b.sign('HOLD ON TIGHT!', lead + 3.0, 5.6);
      // 1.2t wall at 11.5, blinking downward Laser at 15.5, 1.2t wall at 19.5
      b.block(lead + 11.5, 0.2, 1, 1.2);
      b.sign('Laser! Wait for it...', lead + 12.6, 5.4);
      b.add(Laser, { x: boardX + (lead + 15.5) * TILE, y: shoreY - 7 * TILE, aim: 'down', on: 1.3, pause: (w + 90) / 150 + 2.1, phase: 15.5 });
      b.block(lead + 19.5, 0.2, 1, 1.2);

      b.spikes(tiles).mark(r('shore'));
      b.sign('Safe & sound!', 0.6, 4.4);
      b.flat(4);
    },
    *solve(bot, r) {
      const { w } = bot, board = bot.at(r('board')), shore = bot.at(r('shore'));
      const lead = extra(bot.n);
      const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy && Math.abs(e.props.x - board - 10) < 2)!;
      const back = guy.back;
      const walls = [11.5, 19.5].map((x) => board + (lead + x) * TILE);
      const beams = w.entities.filter((e): e is Laser => e instanceof Laser && e.props.aim === 'down' && e.props.x > board && e.props.x < shore);
      const gale = w.entities.find((e): e is Gale => e instanceof Gale && e.props.x > board && e.props.x < shore)!;

      // Tight 29px seat spacing keeps everyone shoulder-to-shoulder (dx = 1px <= 12px) inside the Gale!
      const { place, seat, slack } = yield* boardBigGuy(bot, guy, board - 56, PLAYER.w + 1);

      let air = 0;
      while (back.right < shore - 6) {
        const inWind = bot.b.right > gale.props.x - 16 && bot.b.x < gale.props.x + gale.props.w + 16;
        const wait = beams.some((l) => l.props.x > back.right - 10 && l.props.x < back.right + 80 && !bot.clear(l, (back.w + 80) / 125));
        const lean = wait ? 0 : 1;
        const wall = walls.find((x) => x >= back.right - 2 && x - back.right < 44);

        const target = back.cx + seat + lean * slack;
        const d = target - bot.b.cx;
        if (inWind) {
          // Inside the Gale: hold right to fight the wind and stay tightly huddled near BigGuy's front;
          // release right briefly if ahead of target so wind drifts us gently back (never press left!).
          if (d > -6) bot.right = true;
        } else {
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (Math.abs(d) < 24 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;
        }

        if (air > 0) {
          air -= TICK;
          bot.jump = bot.b.vy < 0;
        } else if (wall !== undefined && !wait && w.physics.groundUnder(back) && w.players.every((p) => !p.present || p.grounded)) {
          bot.jump = true;
          air = 0.9;
        }
        yield;
      }
      yield* bot.idle(place * 0.14);
    },
  };
};
