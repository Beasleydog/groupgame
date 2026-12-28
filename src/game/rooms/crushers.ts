import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Laser } from '../entities/laser.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { crowd } from '../level/scale.ts';
import { button } from './parts.ts';
import type { Room } from './room.ts';

const DEPTH = 80;
const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/** Place one SinkPad mounted over a spike pit of width `wPx`. Advances `b.x` by `wPx`. */
function placeSinkPad(b: Parameters<Room['lay']>[0], wPx: number, emits: string, o: { need?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {}) {
  const x = b.x, y = b.y;
  b.add(SinkPad, { x, y, w: wPx, emits, depth: DEPTH, ...o });
  b.add(Spikes, { x: x + 2, y: y + DEPTH, w: wPx - 4, off: o.until });
  b.block(0, -(DEPTH + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/**
 * Bot helper: juggle 2 (at 2–3p) or 3 (at 4–7p) SinkPads to keep the bridge/gate open while `done()` is false.
 * At 4–7p (`3` pads), H0 shuttles `0 <-> 1` and H1 shuttles `2 <-> 1` (adjacent 74px hops only — never a risky
 * 148px jump from a sunken pit!).
 */
function* jugglePads(bot: Bot, pads: SinkPad[], idx: number, done: () => boolean): Script {
  const two = pads.length === 2;
  const home = two ? idx : idx === 0 ? 0 : 2;
  let cur = home;
  yield* bot.go(pads[cur].pad.cx, { tol: 6, max: 3 });
  while (!done()) {
    const p = pads[cur];
    if (two) {
      if (p.sunk > 0.54) {
        cur = 1 - cur;
        yield* bot.hopTo(pads[cur].pad.cx);
        continue;
      }
    } else {
      // 3-pad waltz: home (0 or 2) <-> middle (1). Only move to middle if middle is empty & risen; return home once home is risen!
      if (cur === home) {
        const partnerHome = idx === 0 ? 2 : 0;
        const myTurn = idx === 0 ? p.sunk > 0.36 : p.sunk > 0.52;
        if (myTurn && pads[1].have === 0 && (pads[1].sunk < 0.25 || p.sunk > 0.66) && (pads[partnerHome].have > 0 || p.sunk > 0.64)) {
          cur = 1;
          yield* bot.hopTo(pads[cur].pad.cx);
          continue;
        }
      } else {
        // Currently on middle (1): hop back to our home pad as soon as home has fully risen (so middle frees up for our partner!)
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
 * Doorstop: there is NO button on the far side of the giant orange crusher gate. Boost the pushers onto the 3.2t
 * one-way steel grate, hold the ground button so the crusher lifts, heave the crate into the jaws, and let go:
 * CLANK! The crate physically wedges the crusher open so everyone walks underneath.
 */
export const doorstop = (): Room => {
  const holders = (n: number) => Math.max(1, Math.floor(n / 2));
  const pushers = (n: number) => Math.max(1, n - holders(n));
  return {
    lay(b, r) {
      b.uses('stack');
      const h = holders(b.n), p = pushers(b.n);
      const runway = Math.max(2.6, p * 0.85 + 1.0);
      const grateLeftTiles = runway + 2.9;
      b.flatPx(crowd(b.n, 0)).flat(0.6).sign('No button on\nthe far side...', -0.2, 4.2);
      button(b, r('hold'), h, { linger: 0, w: Math.max(52, h * 34 + 10) });
      const btnRight = b.x;
      b.flat(grateLeftTiles + 0.8);
      const gateX = b.x;
      const grateX = gateX - grateLeftTiles * TILE;
      b.mark(r('grate'), grateX - gateX).mark(r('gate'));
      // One-way steel grate at up = 3.0t (120px: 20px above solo jump, 16px margin for 1-step stack!)
      const grateW = grateLeftTiles + 2.2;
      b.block(-grateLeftTiles, 3.0, grateW, 0.35, true);
      // Crate sits on the grate with enough runway behind it for all pushers
      const crateX = grateX + Math.round(runway * TILE);
      b.mark(r('crate'), crateX - gateX);
      b.add(Box, { x: crateX, y: b.y - 3.0 * TILE, w: 68, h: 60, need: p });
      b.sign('Wedge it!', (crateX - gateX) / TILE - 0.3, 5.6);
      // Giant orange crusher gate + solid upper wall sealing above & behind the jaws
      b.add(Mover, { x: gateX, y: b.y - 204, w: 88, h: 204, dy: -196, when: r('hold'), crush: true, speed: 480, returnSpeed: 900, look: 'gate' });
      b.sign('CLANK!', 0.2, 6.2);
      b.block(0, 30, 3.0, 30 - 5.1);
      b.block(2.2, 30, 0.8, 30 - 3.0);
      // Make sure button stays clear of grate overhang
      if (grateX < btnRight + 8) b.mark(r('grate'), btnRight + 8 - gateX);
      b.flat(4.5).sign('Smooth.', -1.6, 3.2);
    },
    *solve(bot, r) {
      const h = holders(bot.n), { w } = bot;
      const grateX = bot.at(r('grate')), gateX = bot.at(r('gate')), floor = bot.floorAt(r('gate'));
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === bot.at(r('crate')))!.crate;
      const slab = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === gateX)!.slab;
      const wedged = () => crate.right >= gateX + 68;
      const onGrate = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - (floor - 120)) < 4 && p.body.cx >= grateX + 4;

      yield* bot.lineUp(grateX - 18);
      const stepSlot = who(bot, 0).slot;
      const pusherList = Array.from({ length: bot.n - h }, (_, i) => who(bot, h + i));

      if (bot.role < h) {
        // Role 0 acts as the stepping stone right outside the left edge of the grate until all pushers are up.
        if (bot.role === 0) {
          yield* bot.go(grateX - 18, { tol: 4, max: 2 });
          yield* bot.hold(grateX - 18, () => pusherList.every(onGrate) || wedged());
        } else {
          yield* bot.hold(bot.spread(r('hold'), bot.role, h), () => pusherList.every(onGrate) || wedged());
        }
        // Now hold the button until the crate is pushed squarely inside the jaws!
        yield* bot.hold(bot.spread(r('hold'), bot.role, h), wedged);
        // Step off! The crate wedges the crusher open, so stroll right underneath!
        yield* bot.idle(0.1 + bot.role * 0.1);
        yield* bot.go(gateX + 140 + bot.role * 24, { through: true });
      } else {
        const pIdx = bot.role - h;
        // Climb onto the 3.0t grate one by one using role 0 as the step.
        yield* bot.go(grateX - 64 - pIdx * 32, { max: 3 });
        yield* bot.until(() => pusherList.slice(0, pIdx).every(onGrate) && Math.abs(who(bot, 0).body.cx - (grateX - 18)) < 20);
        while (!onGrate(bot.p)) {
          yield* bot.mount(stepSlot);
          if (bot.b.bottom <= floor - 34) {
            yield* bot.hopTo(grateX + 38);
          }
          if (!onGrate(bot.p)) yield* bot.go(grateX - 60, { max: 2 });
          yield;
        }
        // Move behind the crate and wait for the crusher to open, then heave it into the jaws!
        yield* bot.go(crate.x - 24 - pIdx * 30, { max: 3 });
        yield* bot.until(() => slab.bottom < floor - 188);
        while (!wedged()) {
          if (bot.b.bottom < floor - 126) bot.steer(-1);
          else bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
          yield;
        }
        // Drop off the left edge of the grate, then walk right underneath the wedged crusher!
        yield* bot.go(grateX - 24, { max: 2 });
        yield* bot.until(() => bot.b.bottom >= floor - 4);
        yield* bot.idle(0.1 + pIdx * 0.12);
        yield* bot.go(gateX + 140 + bot.role * 24, { through: true });
      }
    },
  };
};

/**
 * Hot Seat: introduces SinkPads! Juggle hydraulic buttons mounted over spikes (2 pads at 2–3p, 3 pads requiring
 * any 2 lit at 4–7p) to keep a 6.2t flush bridge raised under a low ceiling while teammates heave a heavy crate
 * across to latch the far side.
 */
export const hotSeat = (): Room => {
  const holders = (n: number) => (n >= 4 ? 2 : 1);
  const padCount = (n: number) => (n >= 4 ? 3 : 2);
  return {
    lay(b, r) {
      const h = holders(b.n), pads = padCount(b.n), pushers = b.n - h;
      const padW = pads === 3 ? 56 : 64;
      b.flatPx(crowd(b.n, 0)).flat(0.6).sign(pads === 3 ? '3-pad waltz!' : 'Hot feet!', 0.2, 3.8);
      for (let i = 0; i < pads; i++) {
        b.mark(r('pad' + i), padW / 2);
        placeSinkPad(b, padW, r('p' + i), { linger: 0.58, sinkSpeed: 34, riseSpeed: 105, until: r('done') });
        if (i < pads - 1) b.flat(0.45);
      }
      // Staging bank for pushers + crate before the 6.2t pit
      const bank = Math.max(3.6, pushers * 0.75 + 2.2);
      b.flat(bank - 1.4).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 72, h: 60, need: pushers }).flat(1.4);
      const bridgeW = 6.2;
      b.mark(r('bridge')).sign("Don't drop us!", 1.2, 4.4);
      // Low ceiling (2.8t = 112px) prevents jump/throw crossing without the bridge
      b.block(-1.2, 26, bridgeW + 2.2, 26 - 2.8);
      const expr = pads === 2
        ? `${r('p0')} | ${r('p1')} | ${r('done')}`
        : `${r('p0')} & ${r('p1')} | ${r('p1')} & ${r('p2')} | ${r('p0')} & ${r('p2')} | ${r('done')}`;
      // Flush bridge rises straight up from beneath the pit to exact floor height (y = b.y) so the crate glides on
      b.add(Mover, { x: b.x, y: b.y + 140, w: bridgeW * TILE, h: 22, dy: -140, when: expr, speed: 650, returnSpeed: 900, slick: true, look: 'platform' });
      b.gap(bridgeW).flat(1.2);
      button(b, r('done'), b.n + 1, { boxes: true, latch: true, w: 96 }).sign('Floor is safe!', -0.4, 3.4).flat(2.4);
    },
    *solve(bot, r) {
      const h = holders(bot.n), count = padCount(bot.n), { w } = bot;
      const pads = Array.from({ length: count }, (_, i) => w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p' + i))!);
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === bot.at(r('crate')))!.crate;
      const bridgeX = bot.at(r('bridge')), floor = bot.floorAt(r('bridge'));
      const bridge = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === bridgeX)!.slab;
      const done = () => bot.on(r('done'));

      yield* bot.lineUp(pads[0].props.x - 16);
      // Rear `h` bots juggle the SinkPads; front `n - h` bots run past the pads and heave the crate!
      if (bot.role >= bot.n - h) {
        const idx = bot.role - (bot.n - h);
        // Wait so pushers clear the SinkPads first without weighing them down
        yield* bot.until(() => Array.from({ length: bot.n - h }, (_, i) => who(bot, i)).every((p) => p.body.x > pads[count - 1].pad.right + 4));
        yield* jugglePads(bot, pads, idx, done);
        yield* bot.idle(0.2);
        yield* bot.go(bot.at(r('done')) + 40, { through: true });
      } else {
        yield* bot.go(crate.x - 24 - bot.role * 30, { max: 3 });
        yield* bot.until(() => bridge.y <= floor + 2 || done());
        while (!done()) {
          if (bot.b.bottom < floor - 4) bot.steer(-1);
          else if (bridge.y <= floor + 4) bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
          else if (bot.b.right > bridgeX - 8) bot.steer(-1);
          yield;
        }
        yield* bot.idle(0.25 + bot.role * 0.1);
      }
    },
  };
};

/**
 * Bad Dog!: an awake Evil Levi (plus RC-Car Evil Levi at 4–7p) prowls a low 44px-laser crawlspace where nobody
 * can jump. Hold the Overpass button to open the orange Gate A, drop onto the 2.0t Bait Perch to lure Evil Levi(s)
 * onto the Trap Pen floor button, and SLAM Gate A shut to lock them inside — unlocking Gate B at the exit!
 */
export const badDog = (): Room => {
  const holders = (n: number) => Math.max(1, Math.floor(n / 2));
  const dogs = (n: number) => (n >= 4 ? 2 : 1);
  return {
    lay(b, r) {
      const h = holders(b.n), d = dogs(b.n);
      const penW = d === 2 ? 5.6 : 5.0;
      const overW = penW - 1.6;
      const topY = b.y;
      b.flatPx(crowd(b.n, 0)).flat(0.8).mark(r('entry'));
      const penLeft = b.x;
      // Opening (1.6t) with 2.0t Bait Perch (16px below entry = 80px above pen floor, inside EvilLevi's 95px lure range!)
      b.mark(r('perch'), 0.9 * TILE).sign('Bait perch', -0.4, 3.2);
      b.block(0.05, -0.4, 1.65, 0.35, true);
      // Overpass (oneWay at y = topY = 96px above pen floor — outside EvilLevi's 95px lure range!)
      b.block(1.6, 0, overW, 0.35, true);
      // Raised Control Booth (2.0t = 80px above Overpass, oneWay) so nobody ever steps on the Gate A button by accident when leaving!
      const btnW = Math.max(52, h * 34 + 8);
      const boothW = (btnW + 24) / TILE;
      const btnX = penLeft + 1.6 * TILE + Math.round((overW * TILE - btnW) / 2);
      const boothY = topY - 2.0 * TILE;
      b.block((btnX - 12 - penLeft) / TILE, 2.0, boothW, 0.35, true);
      b.add(Button, { x: btnX, y: boothY, w: btnW, emits: r('pen'), need: h, linger: 0 });
      b.mark(r('pen'), btnX - penLeft + btnW / 2).sign('SLAM IT!', (btnX - penLeft) / TILE - 0.1, 4.1);
      // Drop into Trap Pen + Vestibule + Crawlspace (2.4t = 96px lower than Overpass)
      b.rise(-2.4);
      const penY = b.y;
      b.sign(d === 2 ? 'Double kennel!' : 'Good boy!', 1.2, 2.0).flat(penW);
      // Floor button covering the Trap Pen counts caged Evil Levi(s)
      b.add(Button, { x: penLeft + 6, y: penY, w: penW * TILE - 12, emits: r('caged'), need: d, linger: 0.15 });
      b.mark(r('gateA'));
      // Orange Gate A retracts flush beneath the floor when open so it never blocks the Overpass or Control Booth!
      b.add(Mover, { x: b.x, y: penY - 96, w: 32, h: 96, dy: 98, when: r('pen'), crush: true, speed: 560, returnSpeed: 1000, look: 'gate' });
      b.flat(0.8);
      // Open-sky Vestibule (2.4t) + low-laser Crawlspace (6.4t)
      b.flat(2.4).mark(r('crawl')).sign('Heads down!', 1.4, 3.8);
      const crawlStart = b.x, crawlW = 6.4;
      b.block(0, 26, crawlW + 1.4, 26 - 2.2);
      b.flat(crawlW);
      const crawlEnd = b.x;
      b.add(Laser, { x: crawlEnd - 6, y: penY - 44, aim: 'left', range: crawlW * TILE - 8 });
      // Gate B unlocks ONLY when Evil Levi(s) are caged AND Gate A is slammed shut!
      b.mark(r('gateB'), 10);
      b.add(Mover, { x: crawlEnd + 10, y: penY - 88, w: 32, h: 88, dy: -82, when: `${r('caged')} & !${r('pen')}`, speed: 440, returnSpeed: 640, look: 'gate' });
      // Place Evil Levi(s) patrolling [penLeft + 6, crawlEnd - 6], starting inside the Crawlspace
      if (d === 1) {
        b.add(EvilLevi, { x: penLeft + 6, to: crawlEnd - 6, y: penY, startX: crawlStart + 2.4 * TILE, speed: 80, lunge: true });
      } else {
        b.add(EvilLevi, { x: penLeft + 6, to: crawlEnd - 6, y: penY, startX: crawlStart + 1.8 * TILE, speed: 84, lunge: true });
        b.add(EvilLevi, { x: penLeft + 6, to: crawlEnd - 6, y: penY, startX: crawlStart + 4.4 * TILE, speed: 124, rc: true, lunge: true });
      }
      b.flat(3.2);
    },
    *solve(bot, r) {
      const h = holders(bot.n), { w } = bot;
      const entryX = bot.at(r('entry')), perchX = bot.at(r('perch'));
      const gateAX = bot.at(r('gateA')), gateBX = bot.at(r('gateB')), penY = bot.floorAt(r('gateA'));
      const gateA = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === gateAX)!.slab;
      const gateB = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === gateBX)!.slab;
      const penBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('pen'))!;
      const levis = w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === penY && e.props.x < gateAX && e.props.to > gateAX);
      const allCaged = () => levis.every((e) => e.x + e.w / 2 < gateAX - 12) && bot.on(r('caged'));
      const locked = () => gateA.y <= penY - 92 && bot.on(`${r('caged')} & !${r('pen')}`);

      yield* bot.lineUp(entryX - 18);
      if (bot.role < h) {
        // Hop onto the Overpass, then up onto the 2.0t Control Booth to hold Gate A open
        // Front of queue (role 0) takes rightmost slot so holders never cross each other!
        const padSlot = h === 1 ? penBtn.props.x + penBtn.width / 2 : penBtn.props.x + penBtn.width - 18 - bot.role * ((penBtn.width - 36) / (h - 1));
        yield* bot.go(entryX - 10, { max: 2 });
        // Low hop across the 1.6t opening onto Overpass (y = 0)
        for (let t = 0; t < 24 && bot.b.cx < entryX + 76; t++) { bot.right = true; bot.jump = t < 5; yield; }
        yield* bot.walk(padSlot);
        while (bot.b.bottom > penBtn.props.y + 4 || !bot.p.grounded) {
          yield* bot.hopTo(padSlot);
        }
        yield* bot.hold(padSlot, allCaged);
        // Step off the Control Booth to the Overpass edge (never blocking teammates, never sprinting into the laser!)
        const offBtn = gateAX - 10;
        while (bot.b.cx < offBtn && bot.b.bottom < penY - 8) {
          bot.right = true;
          yield;
        }
      } else if (bot.role === h) {
        // Drop onto the 2.0t Bait Perch to lure every Evil Levi right into the Trap Pen!
        yield* bot.go(perchX, { tol: 6, max: 3 });
        yield* bot.hold(perchX, locked);
        // Short 16px hop back up onto Overpass (capped well below the 2.0t Control Booth!)
        while (bot.b.bottom > penY - 94 || bot.b.cx < entryX + 76) {
          bot.right = true;
          bot.jump = bot.p.grounded || (bot.b.vy < 0 && bot.b.bottom > penY - 122);
          yield;
        }
      } else {
        // Extra teammates wait safely left of the entry opening until Gate A has slammed shut!
        yield* bot.hold(entryX - 24 - (bot.role - h) * 30, locked);
        yield* bot.idle((bot.role - h - 1) * 0.25);
        yield* bot.go(entryX - 6, { max: 2 });
        // Clean hop onto the Overpass (y = 0) clear of the step-up edge so Bait is never blocked!
        yield* bot.hopTo(entryX + 116);
      }
      // Wait for Gate B to fully open AND all teammates to cross the entry opening before anyone runs into the Crawlspace!
      yield* bot.until(() => locked() && gateB.bottom <= penY - 56 && w.players.every((p) => p.body.cx > entryX + 56));
      yield* bot.idle(bot.role * 0.14);
      while (bot.b.bottom < penY - 2 || !bot.p.grounded) {
        const dropX = gateAX + 54;
        if (bot.b.bottom < penY - 12 || Math.abs(dropX - bot.b.cx) > 6) bot.steer(Math.sign(dropX - bot.b.cx) || 1);
        bot.jump = false;
        yield;
      }
      while (bot.b.cx < gateBX + 90) {
        bot.steer(1);
        bot.jump = false;
        yield;
      }
    },
  };
};

/**
 * Chomp Corridor: holders cycle a SinkPad ON -> OFF -> ON to alternate 3 orange crushers (C1 & C3 open ON,
 * C2 opens OFF) while runners sprint cubby-to-cubby and stack onto a 3.2t balcony (3–7p; floor at 2p) to hit
 * the Master Latch!
 */
export const chompCorridor = (): Room => {
  const holders = (n: number) => (n >= 4 ? 2 : 1);
  return {
    lay(b, r) {
      const h = holders(b.n), runners = b.n - h;
      if (b.n >= 3) b.uses('stack');
      const padW = h === 2 ? 92 : 64;
      const cubbyW = Math.max(2.3, runners * 0.72 + 0.5);
      const crushW = 1.1;
      b.flatPx(crowd(b.n, 0)).flat(0.6).sign('ON -> OFF -> ON!', -0.3, 3.8);
      b.mark(r('pad'), padW / 2);
      placeSinkPad(b, padW, r('hold'), { need: h, linger: 0.12, sinkSpeed: 24, perRider: 0, riseSpeed: 180, until: r('done') });
      b.flat(Math.max(2.6, runners * 0.8 + 0.9));
      // Solid ceiling over the entire 3-crusher corridor
      const corrW = crushW * 3 + cubbyW * 2;
      b.block(0, 26, corrW, 26 - 3.0);
      const addCrusher = (name: string, when: string) => {
        b.mark(r(name));
        b.add(Mover, { x: b.x, y: b.y - 120, w: crushW * TILE, h: 120, dy: -114, when, crush: true, speed: 540, returnSpeed: 760, look: 'gate' });
        b.flat(crushW);
      };
      addCrusher('c1', `${r('hold')} | ${r('done')}`);
      b.mark(r('cub1'), cubbyW * TILE / 2).sign('Safe!', 0.4, 2.4).flat(cubbyW);
      addCrusher('c2', `!${r('hold')} | ${r('done')}`);
      b.mark(r('cub2'), cubbyW * TILE / 2).sign('Still safe!', 0.2, 2.4).flat(cubbyW);
      addCrusher('c3', `${r('hold')} | ${r('done')}`);
      // Far side: floor latch at 2p; 3.0t one-way balcony latch at 3–7p (requires stacking!)
      if (b.n <= 2) {
        b.flat(1.0);
        button(b, r('done'), 1, { latch: true }).sign('Hit it!', -0.3, 3.2).flat(2.0);
      } else {
        b.flat(0.9).mark(r('balc')).sign('Stack up!', 0.4, 5.2);
        b.block(0.4, 3.0, 2.2, 0.35, true);
        b.add(Button, { x: b.x + 0.9 * TILE, y: b.y - 3.0 * TILE, w: 48, emits: r('done'), need: 1, latch: true });
        b.mark(r('done'), 1.5 * TILE);
        b.flat(2.8);
      }
    },
    *solve(bot, r) {
      const h = holders(bot.n), runners = bot.n - h, { w } = bot;
      const pad = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('hold'))!;
      const c1X = bot.at(r('c1')), c2X = bot.at(r('c2')), c3X = bot.at(r('c3'));
      const floor = bot.floorAt(r('c1'));
      const c1 = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === c1X)!.slab;
      const c2 = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === c2X)!.slab;
      const c3 = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === c3X)!.slab;
      const done = () => bot.on(r('done'));
      const runnerList = () => Array.from({ length: runners }, (_, i) => who(bot, i));

      yield* bot.lineUp(pad.props.x - 18);
      if (bot.role >= runners) {
        // Holders operate the SinkPad in 3 clean phases: ON (for C1) -> OFF (for C2) -> ON (for C3)
        const hIdx = bot.role - runners;
        // Front holder (hIdx === 0) takes the RIGHT side of the pad; rear holder (hIdx === 1) takes the LEFT side — zero crossing!
        const offX = h === 2 && hIdx === 0 ? pad.pad.right + 22 : pad.props.x - 24;
        const onX = h === 2 ? (hIdx === 0 ? pad.props.x + 64 : pad.props.x + 26) : pad.pad.cx;
        // Wait until all runners have cleared past the SinkPad into the C1 staging bank
        yield* bot.hold(pad.props.x - 24 - hIdx * 30, () => done() || runnerList().every((p) => p.body.cx > pad.pad.right + 4));
        // Rear holder (hIdx === 1) lets front holder (hIdx === 0) cross first so they never tangle in the pit!
        if (h === 2 && hIdx === 1) yield* bot.until(() => done() || who(bot, runners).body.cx > pad.props.x + 40);
        while (!done()) {
          const rs = runnerList();
          const pastC3 = rs.every((p) => p.body.x > c3.right + 6);
          // Stay ON through C1 until all runners clear C1, OFF through C2 until all clear C2, ON through C3 until all clear C3!
          const wantOn = !pastC3 && (rs.some((p) => p.body.cx < c1.right + 4) || rs.every((p) => p.body.cx > c2.right + 4));
          const targetX = wantOn && pad.sunk < 0.78 ? onX : offX;
          const d = targetX - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (targetX === offX && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
        if (bot.b.bottom > floor + 2) yield* bot.hopTo(offX);
        yield* bot.until(() => c1.bottom < floor - 60 && c2.bottom < floor - 60 && c3.bottom < floor - 60);
        yield* bot.go(c3.right + 80 + hIdx * 24, { through: true });
      } else {
        const rIdx = bot.role;
        const slotIn = (left: number, right: number, rank: number) => {
          const pad = 22, span = Math.max(0, right - left - pad * 2);
          return runners === 1 ? (left + right) / 2 : right - pad - (rank / (runners - 1)) * span;
        };
        // Cross SinkPad cleanly (never stopping left of the pad!), then wait for holders themselves to lift C1!
        yield* bot.idle(rIdx * 0.14);
        while (bot.b.cx <= pad.pad.right + 8) {
          yield* bot.go(c1X - 28 - rIdx * 26, { max: 3 });
        }
        const holdersOn = () => Array.from({ length: h }, (_, i) => who(bot, runners + i)).every((p) => p.body.cx >= pad.props.x && p.body.cx <= pad.pad.right);
        yield* bot.until(() => runnerList().every((p) => p.body.cx > pad.pad.right) && holdersOn() && c1.bottom < floor - 64);
        // Rank runners by current X so nobody ever crosses inside a cubby!
        const rank1 = runnerList().filter((p) => p.body.cx > bot.b.cx || (p.body.cx === bot.b.cx && p.slot > bot.slot)).length;
        const t1 = slotIn(c1.right, c2.x, rank1);
        yield* bot.walk(t1);
        while (!(c2.bottom < floor - 64 && runnerList().every((p) => p.body.cx > c1.right + 4))) {
          const d = t1 - bot.b.cx; if (Math.abs(d) > 4) bot.steer(Math.sign(d)); yield;
        }
        const rank2 = runnerList().filter((p) => p.body.cx > bot.b.cx || (p.body.cx === bot.b.cx && p.slot > bot.slot)).length;
        const t2 = slotIn(c2.right, c3.x, rank2);
        yield* bot.walk(t2);
        while (!(c3.bottom < floor - 64 && runnerList().every((p) => p.body.cx > c2.right + 4))) {
          const d = t2 - bot.b.cx; if (Math.abs(d) > 4) bot.steer(Math.sign(d)); yield;
        }
        yield* bot.walk(c3.right + 34 + (runners - 1 - rank2) * 20);
        if (bot.n <= 2) {
          yield* bot.go(bot.at(r('done')), { max: 3 });
          yield* bot.until(done);
        } else {
          const balcX = bot.at(r('balc'));
          const step = who(bot, 0);
          if (rIdx === 0) {
            yield* bot.hold(balcX + 6, done);
          } else if (rIdx === 1) {
            yield* bot.until(() => Math.abs(step.body.cx - (balcX + 6)) < 16 || done());
            while (!done()) {
              yield* bot.mount(step.slot);
              if (bot.b.bottom <= floor - 34) yield* bot.hopTo(balcX + 46);
              if (bot.b.bottom <= floor - 116) yield* bot.go(bot.at(r('done')), { max: 3 });
              else yield* bot.go(balcX - 34, { max: 2 });
              yield;
            }
          } else {
            yield* bot.hold(balcX + 42 + (rIdx - 2) * 16, done);
          }
        }
        yield* bot.idle(0.2 + rIdx * 0.1);
      }
    },
  };
};

/**
 * The Vault (Finale): combines SinkPad juggling, RC-Car Evil Levi, and a Reverse Doorstop!
 * Holders juggle SinkPads over spikes to lift the giant crusher gate (with NO far button), while runners cross
 * into RC-Car Evil Levi's vault, climb the overhead grate (2.2t at 2p; 3.2t stack at 3–7p), and shove the crate
 * LEFT back into the crusher's jaws so the jugglers can finally let go and walk under!
 */
export const theVault = (): Room => {
  const holders = (n: number) => (n >= 4 ? 2 : 1);
  const padCount = (n: number) => (n >= 4 ? 3 : 2);
  const pushersNeed = (n: number) => (n <= 2 ? 1 : Math.max(1, n - holders(n) - 1));
  return {
    lay(b, r) {
      const h = holders(b.n), pads = padCount(b.n), need = pushersNeed(b.n), runners = b.n - h;
      const deckUp = b.n === 2 ? 2.2 : 3.0;
      if (b.n >= 3) b.uses('stack');
      const padW = pads === 3 ? 56 : 64;
      b.flatPx(crowd(b.n, 0)).flat(0.6);
      for (let i = 0; i < pads; i++) {
        b.mark(r('pad' + i), padW / 2);
        placeSinkPad(b, padW, r('p' + i), { linger: 0.58, sinkSpeed: 34, riseSpeed: 105 });
        if (i < pads - 1) b.flat(0.45);
      }
      b.flat(Math.max(2.4, runners * 0.85 + 1.1)).mark(r('gate'));
      const gateX = b.x;
      const expr = pads === 2
        ? `${r('p0')} | ${r('p1')}`
        : `${r('p0')} & ${r('p1')} | ${r('p1')} & ${r('p2')} | ${r('p0')} & ${r('p2')}`;
      const gateH = Math.round(deckUp * TILE) + 84;
      // Giant orange crusher gate + solid left stop-wall above deckUp so the crate wedges dead center in the jaws
      b.add(Mover, { x: gateX, y: b.y - gateH, w: 88, h: gateH, dy: -(gateH - 8), when: expr, crush: true, speed: 500, returnSpeed: 900, look: 'gate' });
      b.sign('THE VAULT', -0.4, deckUp + 3.4);
      b.block(-0.7, 30, 0.7, 30 - deckUp);
      b.block(-0.7, 30, 2.9, 30 - (deckUp + 2.1));
      b.flat(2.2);
      // Vault interior with RC-Car Evil Levi prowling below and one-way grate + Doorstop Crate above!
      const runway = Math.max(2.8, need * 0.85 + 1.0);
      const vaultW = Math.max(6.8, runway + 3.4);
      const vaultStart = b.x;
      // Overhead steel mezzanine: solid under the crate (nobody can head-butt the crate from below!) + one-way climbing apron at the right end!
      const grateW = 2.2 + vaultW - 0.8;
      const apronW = Math.min(2.2, runway - 0.3);
      b.block(-2.2, deckUp, grateW - apronW, 0.35, false);
      b.block(-2.2 + grateW - apronW, deckUp, apronW, 0.35, true);
      const crateX = b.n === 2
        ? vaultStart + Math.round(1.2 * TILE)
        : vaultStart + Math.round((vaultW - 0.8 - runway - 1.7) * TILE);
      b.mark(r('crate'), crateX - vaultStart);
      b.mark(r('grateEnd'), Math.round((vaultW - 0.8) * TILE));
      b.add(Box, { x: crateX, y: b.y - Math.round(deckUp * TILE), w: 68, h: 60, need });
      b.sign('Reverse doorstop!', (crateX - vaultStart) / TILE - 0.2, deckUp + 2.5);
      // RC-Car Evil Levi patrols the vault floor, leaving a safe alcove at the right edge for climbing/stacking!
      b.add(EvilLevi, { x: vaultStart + 22, to: vaultStart + (vaultW - 1.6) * TILE, y: b.y, startX: vaultStart + Math.min((vaultW - 1.8) * TILE, 140), speed: 108, rc: true, lunge: false });
      b.flat(vaultW + 1.8).mark(r('out')).sign('HEIST COMPLETE!', -2.4, 3.8);
    },
    *solve(bot, r) {
      const h = holders(bot.n), count = padCount(bot.n), runners = bot.n - h, { w } = bot;
      const pads = Array.from({ length: count }, (_, i) => w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p' + i))!);
      const gateX = bot.at(r('gate')), grateEnd = bot.at(r('grateEnd')), outX = bot.at(r('out')), floor = bot.floorAt(r('gate'));
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === bot.at(r('crate')))!.crate;
      const slab = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === gateX)!.slab;
      const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && e.props.x > gateX)!;
      const deckY = floor - Math.round((bot.n === 2 ? 2.2 : 3.0) * TILE);
      const wedged = () => crate.x <= gateX + 20;
      const onGrate = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - deckY) < 4 && p.body.cx >= gateX + 20;
      const hopLevi = (dir: number) => {
        const d = levi.x - bot.b.cx;
        if (levi.awake && bot.p.grounded && Math.abs(bot.b.bottom - floor) < 4 && Math.sign(d) === dir && Math.abs(d) < 76) bot.jump = true;
      };

      yield* bot.lineUp(pads[0].props.x - 18);
      if (bot.role >= runners) {
        // Front holder (role = runners) takes idx = 1 (starts on pad 2, furthest right); rear holder takes idx = 0 (pad 0)!
        const idx = h === 2 ? 1 - (bot.role - runners) : 0;
        yield* bot.hold(pads[0].props.x - 24 - (bot.role - runners) * 30, () => Array.from({ length: runners }, (_, i) => who(bot, i)).every((p) => p.body.cx > pads[count - 1].pad.right + 6));
        yield* jugglePads(bot, pads, idx, wedged);
        // Walk/hop cleanly off ALL SinkPads onto the solid bank before crossing through the vault!
        while (bot.b.cx < gateX - 24) {
          bot.steer(1);
          if (bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
        yield* bot.idle(0.25 + idx * 0.12);
        while (bot.b.cx < outX) {
          bot.steer(1);
          hopLevi(1);
          if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
      } else {
        // Wait before the gate until holders are actively holding the SinkPads and the gate is fully lifted!
        yield* bot.idle(bot.role * 0.14);
        while (bot.b.cx <= pads[count - 1].pad.right + 8) {
          yield* bot.go(gateX - 18 - bot.role * 26, { max: 3 });
        }
        yield* bot.until(() => Array.from({ length: runners }, (_, i) => who(bot, i)).every((p) => p.body.cx > pads[count - 1].pad.right) && pads.filter((p) => p.have > 0).length >= h && slab.bottom < floor - 80);
        const safeRight = grateEnd + 18;
        while (bot.b.cx < gateX + 104 || (bot.n > 2 && bot.b.cx < safeRight - 36)) {
          bot.steer(1);
          hopLevi(1);
          if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
        if (bot.n === 2) {
          // 2p: run past the right end of the solid 2.2t mezzanine, hop LEFT onto the top, and push the crate LEFT into the jaws!
          const jumpX = grateEnd + 20;
          while (bot.b.cx < jumpX - 8) {
            bot.steer(1);
            hopLevi(1);
            if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
            yield;
          }
          while (!onGrate(bot.p)) {
            yield* bot.go(jumpX, { tol: 6, max: 2 });
            yield* bot.hopTo(grateEnd - 36);
          }
          // Push crate LEFT into the crusher jaws!
          while (!wedged()) {
            if (bot.b.bottom < deckY - 6) bot.steer(1);
            else bot.steer(-1);
            yield;
          }
          yield* bot.go(outX, { max: 4 });
        } else {
          const pushList = Array.from({ length: runners - 1 }, (_, i) => who(bot, i + 1));
          const booster = who(bot, 0);
          const boostX = grateEnd + 12;
          if (bot.role === 0) {
            // Ground booster stands right at the right edge of the grate until all pushers climb up!
            while (!wedged()) {
              if (pushList.every(onGrate)) {
                const d = outX - bot.b.cx;
                if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              } else {
                const d = boostX - bot.b.cx;
                if (Math.abs(d) > 5) bot.steer(Math.sign(d));
              }
              yield;
            }
            yield* bot.go(outX, { max: 3 });
          } else {
            const pIdx = bot.role - 1;
            // Climb onto booster's head (approaching from the RIGHT!) and hop LEFT onto the 3.0t grate!
            yield* bot.go(boostX + 36 + pIdx * 28, { max: 3 });
            yield* bot.until(() => pushList.slice(0, pIdx).every(onGrate) && Math.abs(booster.body.cx - boostX) < 16 && booster.grounded);
            while (!onGrate(bot.p)) {
              yield* bot.mount(booster.slot, 1);
              if (bot.b.bottom <= floor - 34) {
                yield* bot.hopTo(grateEnd - 44);
              }
              if (!onGrate(bot.p)) yield* bot.go(boostX + 38, { max: 2 });
              yield;
            }
            // Already right of the crate on the grate — heave straight LEFT into the jaws (recover if ever left of crate)!
            while (!wedged()) {
              if (bot.b.bottom < deckY - 6) bot.steer(1);
              else if (bot.b.cx < crate.x + 12) yield* bot.hopTo(Math.min(grateEnd - 18, crate.right + 24));
              else bot.steer(-1);
              yield;
            }
            // Walk right off the grate and out to the exit!
            yield* bot.go(outX, { max: 4 });
          }
        }
      }
    },
  };
};
