import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Ball } from '../entities/ball.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { FlipBlock, Flipper } from '../entities/flip.ts';
import { Gale } from '../entities/gale.ts';
import { Hoop } from '../entities/hoop.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd } from '../level/scale.ts';
import { heave } from './crates.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

const R = 22, RING = 104;
const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

function placeSinkPad(
  b: Parameters<Room['lay']>[0],
  wPx: number,
  emits: string,
  o: { need?: number; depth?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const x = b.x, y = b.y, depth = o.depth ?? 80;
  b.add(SinkPad, { x, y, w: wPx, emits, depth, ...o });
  b.add(Spikes, { x: x + 2, y: y + depth, w: wPx - 4, off: o.until });
  b.block(0, -(depth + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/**
 * Windbreak ("Trampoline Crate Backdraft"):
 * Push a heavy Trampoline Crate into an unbeatable headwind to shelter behind it, bounce high into the backdraft
 * so the storm slingshots half the crew left onto the solid West Balcony to open the Mid-Storm Gate, then heave
 * the crate through onto the East Storm-Off Latch.
 */
export const windbreak = (): Room => {
  const westOf = (n: number) => Math.floor(n / 2);
  const pushOf = (n: number) => n - westOf(n);
  return {
    lay(b, r) {
      const westNeed = westOf(b.n), pushNeed = pushOf(b.n);
      const westW = Math.max(56, westNeed * 34 + 12);

      b.flatPx(crowd(b.n, 0.4));
      b.sign('Gale warning:\nbring a crate!', -1.2, 5.2);
      const x0 = b.x, topY = b.y;

      // Solid left curtain wall at x = 0 (-5.4t..-30t relative to lower floor = -4.6t..-30t relative to topY)
      b.block(0, 30, 0.5, 30 - 4.6);
      // Solid West Balcony (oneWay: false) at x = 0..4.2t, top at floor - 5.4t (topY - 4.6t)
      b.block(0, 4.6, 4.2, 0.5, false);
      b.sign('VIP seating!', 0.9, 7.6);
      const westBtnX = x0 + Math.round(2.35 * TILE - westW / 2);
      b.add(Button, { x: westBtnX, y: topY - 4.6 * TILE, w: westW, emits: r('west'), need: westNeed, linger: 0.45, until: r('open') });
      b.mark(r('west'), westBtnX - x0 + westW / 2);
      b.mark(r('lip'), 4.2 * TILE);

      // Floor drops 0.8t at x = 4.2t so the crate can never be shoved left under the West Balcony
      b.flat(4.2).rise(-0.8);
      const stormX = b.x, floor = b.y;

      // Lower floor runway behind the Trampoline Crate (always within LEE = 7.0t and clear of West Balcony side wall!)
      const behind = Math.max(1.4, pushNeed * 0.72);
      b.flat(behind).mark(r('crate'));
      const crateStart = b.x;
      b.add(Box, { x: crateStart, y: floor, w: 96, h: 72, bouncy: true, need: pushNeed });

      // Two-zone Storm Gale: full-height wall of wind from crate center onward + high-altitude backdraft back to lipX
      // so players can cleanly hop onto the left lip of the Trampoline Crate, then get slingshotted back onto West Balcony!
      const wallStart = crateStart + 1.0 * TILE;
      b.add(Gale, { x: wallStart, y: floor - 9.5 * TILE, w: 15.0 * TILE, h: 9.7 * TILE, need: Infinity, dir: -1, push: 330, tint: '#7fd8ff', off: r('open') });
      b.add(Gale, { x: stormX, y: floor - 9.5 * TILE, w: wallStart - stormX, h: 5.5 * TILE, need: Infinity, dir: -1, push: 330, tint: '#7fd8ff', off: r('open') });
      // Wonder payoff: slamming the Storm-Off Latch flips the storm into a joyful mint victory tailwind!
      b.add(Gale, { x: x0 + 0.6 * TILE, y: floor - 9.5 * TILE, w: 18.0 * TILE, h: 9.7 * TILE, need: Infinity, dir: 1, push: 185, tint: '#7be08a', when: r('open') });

      // Mid-Storm Gate at x = 15.6t (11.4t right of stormX so the backdraft sky past crate left lip is unsheltered even at 7p!)
      const toMid = 11.4 - behind;
      b.flat(toMid);
      gate(b, `${r('west')} | ${r('open')}`, r('mid'));

      // East Storm-Off Latch (boxes: true, latch: true) + permanent Exit Gate
      b.flat(1.8);
      button(b, r('open'), b.n + 1, { boxes: true, latch: true, w: 96 }).flat(0.8);
      gate(b, r('open'), r('exit'), { stay: true }).rise(0.8).flat(2.0);
    },
    *solve(bot, r) {
      const westNeed = westOf(bot.n);
      const lipX = bot.at(r('lip')), crateStart = bot.at(r('crate'));
      const westX = bot.at(r('west')), exitX = bot.at(r('exit'));
      const floor = bot.floorAt(r('crate')), balcY = floor - 5.4 * TILE;
      const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const open = () => bot.on(r('open'));
      const onBalc = (p: typeof bot.p) => p.grounded && p.body.bottom <= balcY + 4 && p.body.cx <= lipX - 6;

      yield* bot.lineUp(lipX - 18);

      if (bot.role < westNeed) {
        // West Balcony crew (front `westNeed` players): walk in the crate's lee, stagger-bounce into the backdraft onto West Balcony, and hold `west`!
        const wIdx = bot.role;
        const spotW = westX + (wIdx - (westNeed - 1) / 2) * 30;
        const ahead = Array.from({ length: wIdx }, (_, i) => who(bot, i));
        if (wIdx > 0) yield* bot.hold(lipX - 24 - wIdx * 30, () => ahead.every(onBalc) || open());
        while (!onBalc(bot.p) && !open()) {
          if (bot.p.grounded && bot.b.bottom >= floor - 44) {
            const approach = crate.x - 22;
            if (Math.abs(bot.b.cx - approach) > 14) yield* bot.walk(approach);
            bot.jump = true; yield;
            for (let t = 0; t < 35 && bot.b.vy > -750 && !open(); t++) {
              bot.jump = bot.b.vy < 0;
              bot.steer(Math.sign(crate.x + 22 - bot.b.cx));
              yield;
            }
          }
          // Ride the -940 launch + backdraft immediately left onto West Balcony!
          while ((!bot.p.grounded || bot.b.vy < 0) && !open()) {
            const d = spotW - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            yield;
          }
          yield;
        }
        while (!open()) {
          const d = spotW - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        // Storm is OFF and Exit Gate is permanently open: drop off West Balcony right lip and walk out!
        while (bot.b.bottom < floor - 4) { bot.right = true; yield; }
        yield* bot.idle(0.15 + wIdx * 0.08);
        yield* bot.go(exitX + 56, { through: true });
      } else {
        // Pushers (rear `pushNeed` players): wait calmly left of lip until West Balcony opens MidGate, then heave crate straight onto `open`!
        const pIdx = bot.role - westNeed;
        const waitX = lipX - 24 - (westNeed + pIdx) * 30;
        yield* bot.hold(waitX, () => bot.on(r('west')) || open());
        yield* heave(bot, crateStart, () => open());
        yield* bot.idle(0.25 + pIdx * 0.08);
        yield* bot.go(exitX + 56, { through: true });
      }
    },
  };
};

/**
 * Boomerang ("Crosswind Alley-Oop"):
 * Kick a Beach Ball into a SinkPad-powered Updraft so a High-Altitude Headwind bends it backward like a boomerang
 * into the elevated West Hoop! At 4–7p, Shot 1 (Updraft ONLY) sails over the 5.2t Barrier Wall into East Hoop, and
 * Shot 2 (Updraft + High Headwind SinkPad) curves backward into West Hoop!
 */
export const boomerang = (): Room => ({
  lay(b, r) {
    const two = b.n >= 4;
    const n0 = two ? Math.floor((b.n - 1) / 2) : b.n - 1;
    const n1 = two ? Math.ceil((b.n - 1) / 2) : 0;
    const won = two ? `${r('in1')} & ${r('in2')}` : r('won');
    const pad0W = Math.max(56, n0 * 32 + 12);
    const pad1W = Math.max(56, n1 * 32 + 12);

    b.flatPx(Math.max(48, crowd(n0, 0.4)));
    b.sign(two ? '2 hoops, 1 breeze!' : 'Curve it back!', -0.4, 5.2);
    b.mark(r('s0'), pad0W / 2);
    placeSinkPad(b, pad0W, r('s0'), { need: n0, depth: 80, linger: 0.75, sinkSpeed: 28, perRider: 7, riseSpeed: 140, until: won });
    if (two) {
      b.flat(0.6);
      b.mark(r('s1'), pad1W / 2);
      placeSinkPad(b, pad1W, r('s1'), { need: n1, depth: 80, linger: 0.75, sinkSpeed: 28, perRider: 7, riseSpeed: 140, until: won });
      b.flat(Math.max(2.2, n1 * 0.95 + 1.9));
    } else {
      b.flat(1.8);
    }

    const ballX = b.x, floor = b.y;
    b.mark(r('ball')).add(Ball, { x: ballX, y: floor });

    // West Hoop (scored via boomerang wind curve!)
    const westHoopCx = ballX - 3.0 * TILE;
    b.add(Hoop, { x: westHoopCx - RING / 2, y: floor - 5.8 * TILE, w: RING, board: 0, emits: two ? r('in2') : r('won'), floor });
    b.sign('Boomerang!', -4.2, 8.2);

    // Updraft bends kicked ball up into the High-Altitude Headwind (or over Barrier Wall into East Hoop!)
    b.add(Updraft, { x: ballX + 2.6 * TILE, y: floor, w: 2.4 * TILE, h: 8.4 * TILE, when: r('s0') });

    // High-Altitude Headwind Gale bends airborne ball backward into West Hoop
    b.add(Gale, {
      x: ballX - 5.5 * TILE, y: floor - 9.5 * TILE, w: 18.0 * TILE, h: 5.5 * TILE,
      dir: -1, need: Infinity, ballPush: 760, tint: '#7fd8ff',
      when: two ? r('s1') : undefined, off: won,
    });
    // Celebratory golden tailwind sweeps the team through the opened barrier once the shot(s) sink!
    b.add(Gale, {
      x: ballX - 1.5 * TILE, y: floor - 3.8 * TILE, w: (two ? 14.5 : 9.5) * TILE, h: 4.0 * TILE,
      dir: 1, need: Infinity, push: 180, tint: '#ffd43b', when: won,
    });

    // 5.2t Barrier Wall: bottom 3.0t is a stay:true pass-through gate, top 2.2t is solid wall
    b.block(5.4, 5.2, 0.8, 2.2);
    b.add(Mover, { x: ballX + 5.4 * TILE, y: floor - 120, w: 32, h: 120, dy: -114, when: won, stay: true, look: 'gate', speed: 380 });
    b.mark(r('barrier'), 5.8 * TILE);

    if (two) {
      // East Hoop (4–7p Shot 1: Updraft ON, High Headwind OFF!)
      const eastHoopCx = ballX + 10.6 * TILE;
      b.add(Hoop, { x: eastHoopCx - RING / 2, y: floor - 5.8 * TILE, w: RING, board: 36, emits: r('in1'), floor });
      b.sign('Wind OFF first!', 8.6, 8.2);
      b.flat(13.2);
    } else {
      b.flat(8.2);
    }
    gate(b, won, r('gate'), { stay: true }).flat(2.4);
  },
  *solve(bot, r) {
    const two = bot.n >= 4;
    const n0 = two ? Math.floor((bot.n - 1) / 2) : bot.n - 1;
    const n1 = two ? Math.ceil((bot.n - 1) / 2) : 0;
    const ballX = bot.at(r('ball')), gateX = bot.at(r('gate')), floor = bot.floorAt(r('ball'));
    const ball = bot.w.entities.find((e): e is Ball => e instanceof Ball && Math.abs(e.props.x - ballX) < 2)!;
    const s0 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('s0'))!;
    const s1 = two ? bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('s1'))! : null;
    const in1 = () => bot.on(r('in1'));
    const won = () => (two ? bot.on(`${r('in1')} & ${r('in2')}`) : bot.on(r('won')));
    const kickX = ballX - R - PLAYER.w / 2 - 6;
    const kicker = who(bot, 0);
    const kickerReady = () => kicker.grounded && Math.abs(kicker.body.cx - kickX) < 10 && Math.abs(kicker.body.vx) < 10 && ball.resting;

    yield* bot.lineUp(s0.props.x - 16);

    if (bot.role === 0) {
      yield* bot.go(kickX, { tol: 4, max: 4 });
      while (!won()) {
        if (Math.abs(bot.b.cx - kickX) > 6) yield* bot.go(kickX, { tol: 4, max: 2 });
        if (bot.p.facing < 0) { bot.right = true; yield; continue; }
        const ready = two
          ? (!in1() ? bot.on(r('s0')) && !bot.on(r('s1')) && s0.sunk < 0.45 : bot.on(`${r('s0')} & ${r('s1')}`) && s0.sunk < 0.45 && s1!.sunk < 0.45)
          : bot.on(r('s0')) && s0.sunk < 0.45;
        if (ball.resting && bot.p.grounded && Math.abs(bot.b.vx) < 6 && ready) {
          yield* bot.press();
          yield* bot.idle(1.8);
        }
        yield;
      }
      yield* bot.idle(0.35);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    if (two && bot.role <= n1) {
      // High Headwind crew (roles 1..n1): park safely RIGHT of s1 during Shot 1, then step onto s1 for Shot 2!
      const idx = bot.role - 1;
      const safeX = s1!.pad.right + 18 + (n1 - 1 - idx) * 28;
      const padSlot = s1!.props.x + 16 + (n1 === 1 ? (s1!.width - 32) / 2 : ((n1 - 1 - idx) / (n1 - 1)) * (s1!.width - 32));
      yield* bot.idle(idx * 0.1);
      yield* bot.go(safeX, { tol: 8, max: 4 });
      yield* bot.hold(safeX, () => in1() || won());
      let resting = false;
      while (!won()) {
        if ((!ball.flying && s1!.sunk > 0.46) || s1!.sunk > 0.78) resting = true;
        if (resting && s1!.sunk < 0.12) resting = false;
        const wantOn = !resting && (kickerReady() || ball.flying);
        const dest = wantOn ? padSlot : safeX;
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (!wantOn && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }
      yield* bot.idle(0.35 + idx * 0.08);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    // Updraft crew (roles 1+n1 .. n-1): wait safely LEFT of s0, then hold s0 for Shot 1 & Shot 2!
    const idx = bot.role - 1 - n1;
    const safeX = s0.props.x - 22 - idx * 28;
    const padSlot = s0.props.x + 16 + (n0 === 1 ? (s0.width - 32) / 2 : ((n0 - 1 - idx) / (n0 - 1)) * (s0.width - 32));
    const frontClear = () => Array.from({ length: 1 + n1 }, (_, i) => who(bot, i)).every((p) => p.body.x > s0.pad.right + 4);
    yield* bot.hold(safeX, () => frontClear() || won());
    let resting = false;
    while (!won()) {
      if ((!ball.flying && s0.sunk > 0.46) || s0.sunk > 0.78) resting = true;
      if (resting && s0.sunk < 0.12) resting = false;
      const wantOn = !resting && (kickerReady() || ball.flying);
      const dest = wantOn ? padSlot : safeX;
      const d = dest - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (!wantOn && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
      yield;
    }
    if (bot.b.bottom > floor + 2) yield* bot.hopTo(safeX);
    yield* bot.idle(0.35 + idx * 0.08);
    yield* bot.go(gateX + 56, { through: true });
  },
});

/**
 * Foxhole ("Duck & Cover"):
 * A gusting storm sweeps across two hydraulic SinkPad trenches. Standing on a SinkPad sinks your chest below
 * ground level so the trench wall shelters you from gusts — while opening the Blast Gates ahead! Leapfrog from
 * Foxhole A to Foxhole B during calm pauses, then sprint past Blast Gate 2 to hit the Storm-Breaker Latch.
 */
export const foxhole = (): Room => {
  const ON = 1.8, PAUSE = 2.8, DEPTH = 104;
  const teamAOf = (n: number) => Math.ceil(n / 2);
  return {
    lay(b, r) {
      const needA = teamAOf(b.n), needB = b.n - needA;
      const wA = Math.max(64, needA * 34 + 14);
      const wB = Math.max(64, needB * 34 + 14);

      b.flatPx(crowd(b.n, 0.5)).mark(r('start'));
      b.sign('Gusts incoming!\nDuck in the trenches!', -1.4, 5.2);
      const galeStart = b.x;
      b.flat(1.0).mark(r('f0'), wA / 2);
      placeSinkPad(b, wA, r('f0'), { need: needA, depth: DEPTH, sinkSpeed: 24, perRider: 3.5, riseSpeed: 170, linger: 0.24, until: r('open') });
      b.flat(2.4);
      gate(b, `${r('f0')} | ${r('f1')} | ${r('open')}`, r('g1'), { returnSpeed: 800 });
      b.sign('Hold onto your hats!', 0.4, 4.6);
      b.flat(2.2).mark(r('f1'), wB / 2);
      placeSinkPad(b, wB, r('f1'), { need: needB, depth: DEPTH, sinkSpeed: 24, perRider: 3.5, riseSpeed: 170, linger: 0.24, until: r('open') });
      b.flat(2.6);
      gate(b, `${r('f1')} | ${r('open')}`, r('g2'), { returnSpeed: 800 });
      b.flat(1.6);
      b.sign('Off switch!', -0.4, 4.2);
      button(b, r('open'), 1, { latch: true });
      const galeEnd = b.x + 1.2 * TILE;
      b.add(Gale, { x: galeStart, y: b.y - 260, w: galeEnd - galeStart, h: 270, need: Infinity, dir: -1, on: ON, pause: PAUSE, tint: '#7fd8ff', off: r('open') });
      // High-altitude squall layer yeets careless mid-gust jumpers backward, then flips to a celebratory mint breeze when latched!
      b.add(Gale, { x: galeStart, y: b.y - 380, w: galeEnd - galeStart, h: 120, need: Infinity, dir: -1, push: 360, on: ON, pause: PAUSE, tint: '#c8f4ff', off: r('open') });
      b.add(Gale, { x: galeStart, y: b.y - 240, w: galeEnd - galeStart, h: 250, need: Infinity, dir: 1, push: 175, tint: '#7be08a', when: r('open') });
      b.flat(2.6);
    },
    *solve(bot, r) {
      const needA = teamAOf(bot.n), needB = bot.n - needA;
      const startX = bot.at(r('start')), g1X = bot.at(r('g1')), openX = bot.at(r('open')), floor = bot.floorAt(r('start'));
      const foxA = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('f0'))!;
      const foxB = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('f1'))!;
      const gale = bot.w.entities.find((e): e is Gale => e instanceof Gale && e.props.off === r('open'))!;
      const open = () => bot.on(r('open'));
      const calm = () => gale.calmFor(bot.w);
      const slotOn = (pad: SinkPad, idx: number, count: number) =>
        pad.props.x + 18 + (count === 1 ? (pad.width - 36) / 2 : ((count - 1 - idx) / (count - 1)) * (pad.width - 36));
      const inTrench = (p: typeof bot.p, pad: SinkPad) => p.body.cx >= pad.props.x + 4 && p.body.cx <= pad.pad.right - 4;
      const teamB = Array.from({ length: needB }, (_, i) => who(bot, i));

      yield* bot.lineUp(startX - 18);

      if (bot.role < needB) {
        // Team B (front `needB` players): sprint right across Foxhole A on a fresh calm window (hopping over its lip!), and dive into Foxhole B!
        const bIdx = bot.role;
        const spotB = slotOn(foxB, bIdx, needB);
        yield* bot.until(() => calm() > PAUSE - 0.35 || open());
        while (!inTrench(bot.p, foxB) && !open()) {
          if (bot.b.cx < spotB) bot.right = true;
          if (bot.b.cx < foxA.pad.right + 12 && bot.b.bottom > floor + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
        // Hold Foxhole B: pop out during calm whenever sunk > 0.34 so every gust starts from a shallow trench!
        let popping = false;
        while (!open()) {
          const c = calm();
          const needDuck = c < 0.75;
          if (!needDuck && foxB.sunk > 0.34) popping = true;
          if (popping && (foxB.sunk < 0.08 || needDuck)) popping = false;
          if (popping) {
            if (bot.b.bottom > floor + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
            const d = (foxB.props.x - 24 - bIdx * 24) - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          } else {
            const d = spotB - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          }
          yield;
        }
        if (bot.b.bottom > floor + 2) yield* bot.hopTo(foxB.pad.right + 28);
        yield* bot.idle(0.15 + bIdx * 0.08);
        yield* bot.go(openX + 64, { through: true });
      } else {
        // Team A (rear `needA` players): step into Foxhole A on fresh calm window to open g1 for Team B, then sprint to `open` once Team B holds Foxhole B!
        const aIdx = bot.role - needB;
        const spotA = slotOn(foxA, aIdx, needA);
        const bSettled = () => teamB.every((p) => inTrench(p, foxB)) && bot.on(r('f1'));
        yield* bot.until(() => (calm() > PAUSE - 0.35 && teamB.every((p) => p.body.cx > foxA.props.x + 8)) || open());
        let popping = false;
        while (!bSettled() && !open()) {
          const c = calm();
          const needDuck = c < 0.75;
          if (!needDuck && foxA.sunk > 0.34 && teamB.every((p) => p.body.cx > g1X + 12 || p.body.cx < foxA.props.x)) popping = true;
          if (popping && (foxA.sunk < 0.08 || needDuck)) popping = false;
          if (popping) {
            if (bot.b.bottom > floor + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
            const d = (foxA.props.x - 24 - aIdx * 26) - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          } else {
            const d = spotA - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          }
          yield;
        }
        // Wait for a fresh calm window (staying shallow so we never hit spikes!) and sprint all the way to `open`!
        let sprintPop = false;
        while (!open()) {
          const c = calm();
          if (bot.b.cx < foxA.pad.right + 4) {
            if (c < 2.2) {
              const needDuck = c < 0.75;
              if (!needDuck && foxA.sunk > 0.34) sprintPop = true;
              if (sprintPop && (foxA.sunk < 0.08 || needDuck)) sprintPop = false;
              if (sprintPop) {
                if (bot.b.bottom > floor + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
                const d = (foxA.props.x - 24 - aIdx * 26) - bot.b.cx;
                if (Math.abs(d) > 6) bot.steer(Math.sign(d));
              } else {
                const d = spotA - bot.b.cx;
                if (Math.abs(d) > 5) bot.steer(Math.sign(d));
              }
              yield;
              continue;
            }
          }
          if (bot.b.bottom > floor + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
          if (bot.b.cx < openX + 4) bot.right = true;
          yield;
        }
        yield* bot.idle(0.15 + aIdx * 0.08);
        yield* bot.go(openX + 64, { through: true });
      }
    },
  };
};

/**
 * Wind Shift ("Flip the Sky"):
 * Pink Headwind blows left in the sky while a Pink FlipBlock Wall seals the chasm: ride the Updraft into the Pink
 * Headwind to land on the sheltered West Loft. Then everybody jumps to flip the sky to Teal! The Pink Wall vanishes
 * and a roaring Teal Tailwind slingshots the ground crew across the 5.2t Chasm to East Cliff while West Loft holds
 * East Gate open for the Master Latch.
 */
export const windShift = (): Room => {
  const westOf = (n: number) => Math.floor(n / 2);
  return {
    lay(b, r) {
      const westNeed = westOf(b.n);
      const westW = Math.max(56, westNeed * 34 + 12);

      b.flatPx(Math.max(48, crowd(b.n, 0.2)));
      b.sign('Jump together\nto flip the sky!', -0.4, 5.0);
      const x0 = b.x, floor = b.y;

      // Solid left parapet wall sheltering West Loft (-6.2t..-10.0t)
      b.block(0, 10.0, 0.5, 3.8);
      // Solid West Loft chunk (-6.2t..-2.6t) + low entry ceiling lip to 4.6t (-3.1t..-2.6t)
      b.block(0, 6.2, 4.2, 3.6, false);
      b.block(4.2, 3.1, 0.4, 0.5, false);
      b.sign('Safe up here!', 0.8, 8.6);
      b.sign('Teal = tailwind!', 8.5, 5.4);
      const westBtnX = x0 + Math.round(2.35 * TILE - westW / 2);
      b.add(Button, { x: westBtnX, y: floor - 6.2 * TILE, w: westW, emits: r('west'), need: westNeed, linger: 0.5, until: r('open') });
      b.mark(r('west'), westBtnX - x0 + westW / 2);
      b.mark(r('wait'), 2.2 * TILE);

      // Always-on Updraft (5.0t..7.4t, h = 9.2t)
      b.add(Updraft, { x: x0 + 5.0 * TILE, y: floor, w: 2.4 * TILE, h: 9.2 * TILE });
      b.mark(r('shaft'), 6.2 * TILE);

      // Solid 2.8t Cliff Parapet (7.4t..7.9t) + Pink FlipBlock Wall above it (-10.0t..-2.8t)
      b.block(7.4, 2.8, 0.5, 2.8);
      b.add(FlipBlock, { x: x0 + 7.4 * TILE, y: floor - 10.0 * TILE, w: 20, h: 7.2 * TILE, when: `!${r('flip')} & !${r('open')}`, tone: 0 });

      // Whole-room Flipper (need: n)
      b.add(Flipper, { x: x0, y: floor - 10.5 * TILE, w: 17.5 * TILE, h: 10.7 * TILE, need: b.n, emits: r('flip') });

      // Pink Headwind (4.2t..13.5t, y = -10.0t..-6.6t) — calm on West Loft!
      b.add(Gale, {
        x: x0 + 4.2 * TILE, y: floor - 10.0 * TILE, w: 9.3 * TILE, h: 3.4 * TILE,
        dir: -1, need: Infinity, push: 260, tint: '#ff6f91', off: `${r('flip')} | ${r('open')}`,
      });

      // Teal Tailwind jets (High jet 4.8t..17.0t above -7.2t so flyers climb high in Updraft first, + Chasm jet 7.4t..17.0t)
      b.add(Gale, {
        x: x0 + 4.8 * TILE, y: floor - 10.0 * TILE, w: 12.2 * TILE, h: 2.8 * TILE,
        dir: 1, need: Infinity, push: 270, tint: '#38c6c0', when: `${r('flip')} & !${r('open')}`,
      });
      b.add(Gale, {
        x: x0 + 7.4 * TILE, y: floor - 7.2 * TILE, w: 9.6 * TILE, h: 7.4 * TILE,
        dir: 1, need: Infinity, push: 270, tint: '#38c6c0', when: `${r('flip')} & !${r('open')}`,
      });
      // Wonder payoff: once the Master Latch closes the chasm, a golden high-sky tailwind express-launches West Loft straight to East Cliff!
      b.add(Gale, {
        x: x0 + 0.6 * TILE, y: floor - 10.0 * TILE, w: 14.5 * TILE, h: 4.5 * TILE,
        dir: 1, need: Infinity, push: 240, tint: '#ffd43b', when: r('open'),
      });

      // Ground to cliff parapet, then 5.2t Chasm (7.9t..13.1t) with permanent Bridge when open
      b.flat(7.9).mark(r('chasm'));
      b.add(Mover, { x: x0 + 13.1 * TILE, y: floor, w: 5.2 * TILE, h: 22, dx: -5.2 * TILE, when: r('open'), stay: true, look: 'platform', speed: 560 });
      b.gap(5.2).mark(r('cliff'));

      // East Cliff: 1.4t landing porch -> East Gate (west | open) -> Master Latch `open`
      b.flat(1.4);
      gate(b, `${r('west')} | ${r('open')}`, r('gate'), { returnSpeed: 600 });
      b.flat(0.6);
      button(b, r('open'), 1, { latch: true }).flat(2.4);
    },
    *solve(bot, r) {
      const westNeed = westOf(bot.n);
      const westX = bot.at(r('west')), shaftX = bot.at(r('shaft')), cliffX = bot.at(r('cliff'));
      const gateX = bot.at(r('gate')), openX = bot.at(r('open')), waitX = bot.at(r('wait'));
      const floor = bot.floorAt(r('shaft')), loftY = floor - 6.2 * TILE;
      const open = () => bot.on(r('open'));
      const flipped = () => bot.on(r('flip'));
      const onLoft = (p: typeof bot.p) => p.grounded && p.body.bottom <= loftY + 4 && p.body.cx < shaftX - 36;
      const westCrew = Array.from({ length: westNeed }, (_, i) => who(bot, i));

      yield* bot.lineUp(waitX + 60);

      if (bot.role < westNeed) {
        // West Loft crew: ride Updraft into Pink Headwind -> land on West Loft -> wait for flip -> hold `west` -> exit!
        const wIdx = bot.role;
        const spotW = westX + (wIdx - (westNeed - 1) / 2) * 30;
        yield* bot.idle(wIdx * 0.14);
        // Float up Updraft until carried left onto West Loft
        while (!onLoft(bot.p) && !open()) {
          if (bot.b.bottom > loftY - 8) {
            const d = shaftX - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          } else {
            const d = spotW - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
        // Stand at our slot on West Loft until all West crew are up
        while (!westCrew.every(onLoft) && !open()) {
          const d = spotW - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.sync();
        // Everyone hops once to flip the sky to Teal!
        if (!flipped() && !open()) {
          yield* bot.hop();
          yield* bot.until(() => flipped() || open());
        }
        // Hold `west` button cleanly until East crew hits `open`!
        while (!open()) {
          const d = spotW - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          yield;
        }
        // Master Latch is open! Sail right off West Loft across Updraft & extended Bridge to exit!
        yield* bot.idle(0.15 + wIdx * 0.1);
        while (bot.b.cx < openX + 64) {
          bot.right = true;
          yield;
        }
      } else {
        // East Flyers (ground crew): wait under low ceiling while West crew rides up, then hop to flip, then sail across chasm!
        const eIdx = bot.role - westNeed;
        const holdX = waitX + 64 - eIdx * 30;
        while (!westCrew.every(onLoft) && !open()) {
          const d = holdX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.sync();
        // Hop to vote on Flipper!
        if (!flipped() && !open()) {
          yield* bot.hop();
          yield* bot.until(() => flipped() || open());
        }
        // Stagger into Updraft and ride Teal Tailwind across the 5.2t Chasm onto East Cliff!
        yield* bot.idle(0.12 + eIdx * 0.16);
        while (!open()) {
          if (bot.b.cx < cliffX + 10) {
            if (bot.b.bottom > floor - 6.2 * TILE && bot.b.cx < shaftX + 1.2 * TILE) {
              const d = shaftX - bot.b.cx;
              if (Math.abs(d) > 10) bot.steer(Math.sign(d));
            } else {
              bot.right = true;
            }
          } else {
            // Safely on East Cliff: walk through open East Gate onto `open` latch!
            if (bot.b.cx < openX) bot.right = true;
          }
          yield;
        }
        yield* bot.idle(0.2 + eIdx * 0.08);
        yield* bot.go(gateX + 110, { through: true });
      }
    },
  };
};

/**
 * Jetstream ("Jetstream Express", Level 16 Finale):
 * Hold the hydraulic SinkPad under a 3.6t ceiling overhang to fire a High-Altitude Tailwind Jetstream across a 9.0t
 * chasm, then throw 1 flyer (2–3p) or 2 flyers (4–7p) straight into the jetstream so it rockets them onto East Storm
 * Cliff. Boop Evil Levi (RC-Car Evil Levi at 4–7p!) onto the Storm-Breaker Latch (need: 3 at 2–3p, need: 4 at 4–7p)
 * to extend the Storm Bridge permanently!
 */
export const jetstream = (): Room => {
  const flyersOf = (n: number) => (n >= 4 ? 2 : 1);
  const padNeedOf = (n: number) => (n >= 4 ? n - 2 : 1);
  return {
    lay(b, r) {
      const two = b.n >= 4;
      const padNeed = padNeedOf(b.n);
      const padW = Math.max(68, padNeed * 34 + 16);

      b.uses('throw');
      b.flatPx(Math.max(56, crowd(b.n, 0.3)));
      b.sign('All aboard the\nJetstream Express!', -1.2, 5.4);
      const padStart = b.x, floor = b.y;
      const edgeOffset = padW + Math.round(1.8 * TILE);

      // Solid 3.6t ceiling overhang stopping 0.6t before `edge`
      const overhangLen = (edgeOffset - Math.round(0.6 * TILE)) / TILE + 1.4;
      b.block(-1.4, 30, overhangLen, 30 - 3.6);

      b.mark(r('s0'), padW / 2);
      placeSinkPad(b, padW, r('s0'), { need: padNeed, depth: 100, sinkSpeed: 20, perRider: 3, riseSpeed: 160, linger: 2.0, until: r('open') });
      b.flat(1.8).mark(r('edge'));
      const edge = b.x;

      // High-Altitude Tailwind Jetstream (starts right at the cliff edge so carrying a teammate to the edge stays calm!)
      b.sign('THROW INTO\nTHE JETSTREAM!', 2.2, 7.2);
      b.add(Gale, {
        x: edge + 0.1 * TILE, y: floor - 6.5 * TILE, w: 9.2 * TILE, h: 5.1 * TILE,
        dir: 1, need: Infinity, push: 320, tint: '#7fd8ff', when: `${r('s0')} & !${r('open')}`,
      });
      // Golden Victory Bridge Tailwind blasts the Near Bank crew heroically across the extended Storm Bridge!
      b.add(Gale, {
        x: edge, y: floor - 3.6 * TILE, w: 8.4 * TILE, h: 3.8 * TILE,
        dir: 1, need: Infinity, push: 210, tint: '#ffd43b', when: r('open'),
      });

      // 8.6t Chasm with Storm Bridge tucked inside East Storm Cliff (extends permanently when open!)
      b.add(Mover, { x: edge + 8.6 * TILE, y: floor, w: 8.6 * TILE, h: 22, dx: -8.6 * TILE, when: r('open'), stay: true, look: 'platform', speed: 600 });
      b.gap(8.6).mark(r('cliff'));

      // East Storm Cliff: safe 1.2t landing lip, then Evil Levi (RC-Car at 4–7p) over Storm-Breaker Latch (need: 3 at 2–3p, need: 4 at 4–7p)
      const cliffX = b.x;
      b.sign(two ? 'Boop RC Levi\nonto the latch!' : 'Boop Levi\nonto the latch!', 1.2, 4.8);
      const patrolStart = 1.2 * TILE, patrolW = 4.4, latchW = 3.4 * TILE;
      const latchX = cliffX + Math.round(patrolStart + (patrolW * TILE - latchW) / 2);
      b.add(Button, { x: latchX, y: floor, w: latchW, emits: r('open'), need: two ? 4 : 3, latch: true, linger: 0.45 });
      b.mark(r('open'), latchX - cliffX + latchW / 2);
      b.add(EvilLevi, {
        x: cliffX + patrolStart, to: cliffX + patrolStart + patrolW * TILE, startX: cliffX + patrolStart + patrolW * TILE - 28, y: floor,
        speed: two ? 104 : 72, rc: two, lunge: false,
      });
      b.flat(patrolW + 2.9).mark(r('out'));
      void padStart;
    },
    *solve(bot, r) {
      const two = bot.n >= 4;
      const flyers = flyersOf(bot.n), padNeed = padNeedOf(bot.n);
      const edge = bot.at(r('edge')), cliffX = bot.at(r('cliff')), openX = bot.at(r('open')), outX = bot.at(r('out'));
      const floor = bot.floorAt(r('edge'));
      const s0 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('s0'))!;
      const bridge = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('open'))!.slab;
      const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.x >= cliffX && e.props.x < outX)!;
      const open = () => bot.on(r('open'));
      const onCliff = (p: typeof bot.p) => p.grounded && p.body.cx >= cliffX + 6;
      const allFlyersAcross = () => Array.from({ length: flyers }, (_, i) => who(bot, i)).every((p) => p.body.cx >= cliffX + 6);
      const padSlot = (idx: number) =>
        padNeed === 1 ? s0.pad.cx : s0.props.x + s0.width - 22 - (idx / (padNeed - 1)) * (s0.width - 44);

      // Helper: safely cross over `s0` with a short lip-hop (never super-leaping off `edge`!)
      const stepOverPad = function* (targetX: number): Script {
        for (let t = 0; t < 240 && (Math.abs(targetX - bot.b.cx) > 6 || !bot.p.grounded); t++) {
          const d = targetX - bot.b.cx;
          if (bot.b.cx > edge - 20) bot.steer(-1);
          else if (Math.abs(d) > 5 && !(Math.abs(d) < 18 && Math.abs(bot.b.vx) > 95)) bot.steer(Math.sign(d));
          if (bot.b.bottom > floor + 1 && Math.abs(d) > 10 && bot.p.grounded) bot.jump = true;
          yield;
        }
      };

      // Helper: throw `flyer` waiting at `edge - 24` into the Jetstream, then return to `returnX`!
      const doThrow = function* (flyer: typeof bot.p, returnX: number): Script {
        yield* stepOverPad(edge - 54);
        yield* bot.until(() => (flyer.grounded && Math.abs(flyer.body.cx - (edge - 24)) < 12 && Math.abs(flyer.body.vx) < 12) || onCliff(flyer) || open());
        if (onCliff(flyer) || open()) return;
        bot.right = true; yield; yield* bot.idle(0.06);
        while (!bot.p.holding && !onCliff(flyer) && !open()) yield* bot.press();
        while (bot.b.cx < edge - 14 && !open()) {
          bot.right = true;
          if (bot.b.bottom > floor + 1) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
        if (bot.p.holding) yield* bot.press();
        for (let t = 0; t < 5; t++) { bot.left = true; yield; }
        yield* stepOverPad(returnX);
      };

      // Helper: boop Evil Levi onto the Storm-Breaker Latch and hold until `open()`!
      const boopAndHold = function* (spotX: number, isBooper: boolean): Script {
        const margin = levi.props.rc ? 98 : 78;
        const speed = levi.props.speed ?? (levi.props.rc ? 104 : 72);
        const padHalf = 1.7 * TILE;
        const safeRight = levi.props.to + 36;
        while (!open()) {
          if (levi.awake) {
            if (!isBooper) {
              // Partner waits safely on the far right of East Cliff until Booper dazes Evil Levi!
              const dist = Math.abs(levi.x - bot.b.cx);
              if (bot.p.grounded && dist < margin) bot.jump = true;
              else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
              const d = safeRight - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
              yield;
              continue;
            }
            const dist = Math.abs(levi.x - bot.b.cx);
            if (bot.p.grounded) {
              if (dist < margin) {
                bot.jump = true;
              } else {
                const d = openX - bot.b.cx;
                if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              }
            } else {
              bot.jump = bot.b.vy < 0;
              const onPad = Math.abs(levi.x - openX) < padHalf - 24;
              const aim = onPad
                ? levi.x + levi.dir * speed * (bot.b.vy < 0 ? 0.22 : 0.06)
                : (dist < 64 ? bot.b.cx + Math.sign(bot.b.cx - levi.x || 1) * 60 : openX);
              const d = aim - bot.b.cx;
              if (Math.abs(d) > 5 && !(Math.abs(d) < 28 && Math.sign(bot.b.vx) === Math.sign(d) && Math.abs(bot.b.vx) > 110)) {
                bot.steer(Math.sign(d));
              }
            }
          } else {
            const d = spotX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
      };

      // Helper: stay on Near Bank inside PACK range without sinking s0 into spikes while flyers boop Evil Levi!
      const waitNearBank = function* (slotX: number): Script {
        while (!open()) {
          const d = slotX - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (s0.sunk > 0.3 && bot.p.grounded) bot.jump = true;
          else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
      };

      yield* bot.lineUp(s0.props.x - 18);

      if (!two) {
        // 2–3p: role 0 = Flyer, role 1 = Thrower (at 2p also SinkPad holder!), role 2 (3p) = SinkPad holder!
        const flyer = who(bot, 0);
        if (bot.role === 0) {
          yield* stepOverPad(edge - 24);
          yield* bot.until(() => bot.p.heldBy !== null || open());
          yield* bot.until(() => bot.p.heldBy === null || open());
          while (bot.b.cx < cliffX + 14 && !open()) { bot.right = true; yield; }
          yield* boopAndHold(openX, true);
        } else if (bot.role === 1) {
          if (bot.n === 2) {
            const mySpot = padSlot(0);
            yield* stepOverPad(mySpot);
            yield* bot.until(() => bot.on(r('s0')) && flyer.grounded && Math.abs(flyer.body.cx - (edge - 24)) < 12);
            yield* doThrow(flyer, mySpot);
            yield* waitNearBank(edge - 24);
          } else {
            // 3p: step past s0, throw Flyer once role 2 lights s0, then wait cleanly on the lip!
            yield* stepOverPad(edge - 54);
            yield* bot.until(() => bot.on(r('s0')) && flyer.grounded && Math.abs(flyer.body.cx - (edge - 24)) < 12);
            yield* doThrow(flyer, edge - 24);
            yield* waitNearBank(edge - 24);
          }
        } else {
          // 3p role 2: hold s0 until Flyer crosses, then wait near bank without sinking!
          const mySpot = padSlot(0);
          yield* stepOverPad(mySpot);
          while (!allFlyersAcross() && !open()) {
            const d = mySpot - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            if (s0.sunk > 0.65 && bot.p.grounded) bot.jump = true;
            yield;
          }
          yield* waitNearBank(mySpot);
        }
      } else {
        // 4–7p: role 0 = Flyer 1 (Booper), role 1 = Thrower 1 then Flyer 2, role 2 = Rightmost Pad Holder + Thrower 2, roles 3..n-1 = Pad Holders!
        const flyer1 = who(bot, 0), flyer2 = who(bot, 1);
        if (bot.role === 0) {
          yield* stepOverPad(edge - 24);
          yield* bot.until(() => bot.p.heldBy !== null || open());
          yield* bot.until(() => bot.p.heldBy === null || open());
          while (bot.b.cx < cliffX + 14 && !open()) { bot.right = true; yield; }
          yield* boopAndHold(openX - 18, true);
        } else if (bot.role === 1) {
          yield* stepOverPad(edge - 54);
          yield* bot.until(() => bot.on(r('s0')) && flyer1.grounded && Math.abs(flyer1.body.cx - (edge - 24)) < 12);
          yield* doThrow(flyer1, edge - 24);
          yield* bot.until(() => onCliff(flyer1) || open());
          yield* stepOverPad(edge - 24);
          yield* bot.until(() => bot.p.heldBy !== null || open());
          yield* bot.until(() => bot.p.heldBy === null || open());
          while (bot.b.cx < cliffX + 14 && !open()) { bot.right = true; yield; }
          yield* boopAndHold(openX + 24, false);
        } else if (bot.role === 2) {
          const mySpot = padSlot(0);
          yield* stepOverPad(mySpot);
          while (!open() && !(onCliff(flyer1) && flyer2.grounded && Math.abs(flyer2.body.cx - (edge - 24)) < 12 && s0.have >= padNeed && s0.sunk < 0.55)) {
            const d = mySpot - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            if (s0.sunk > 0.52 && bot.p.grounded) bot.jump = true;
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
            yield;
          }
          if (!open()) yield* doThrow(flyer2, mySpot);
          yield* waitNearBank(mySpot);
        } else {
          const mySpot = padSlot(bot.role - 2);
          yield* stepOverPad(mySpot);
          while (!allFlyersAcross() && !open()) {
            const d = mySpot - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            if (s0.sunk > 0.62 && bot.p.grounded) bot.jump = true;
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
            yield;
          }
          yield* waitNearBank(mySpot);
        }
      }

      // Storm Bridge is extending! Cross cleanly past Evil Levi (who is dazed or hopped over) to `out`!
      if (bot.b.cx < cliffX + 6) {
        yield* bot.until(() => bridge.x <= edge + 6);
        yield* bot.idle(bot.role * 0.12);
      }
      while (bot.b.cx < outX) {
        bot.steer(1);
        const d = levi.x - bot.b.cx;
        if (levi.awake && bot.p.grounded && Math.abs(bot.b.bottom - floor) < 4 && d > -12 && d < 78) bot.jump = true;
        if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        yield;
      }
      yield* bot.idle(0.2);
    },
  };
};
