import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { Catapult } from '../entities/catapult.ts';
import { Cracked } from '../entities/cracked.ts';
import { DanceFloor } from '../entities/dance-floor.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Key } from '../entities/key.ts';
import { Laser } from '../entities/laser.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Spitter } from '../entities/spitter.ts';
import { Stomper } from '../entities/stomper.ts';
import { crowd, share } from '../level/scale.ts';
import { heave } from './crates.ts';
import { bridge, button, gate, trapdoor } from './parts.ts';
import type { Room } from './room.ts';

const DEPTH = 80;
const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/** Place one SinkPad mounted over a spike pit of width `wPx`. Advances `b.x` by `wPx`. */
function placeSinkPad(
  b: Parameters<Room['lay']>[0],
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
 * Bot helper: juggle 2 (at 2–3p) or 3 (at 4–7p) SinkPads to keep the laser/gate clear while `done()` is false.
 * At 4–7p (3 pads), H0 shuttles `0 <-> 1` and H1 shuttles `2 <-> 1` (adjacent hops only).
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

/** Predict whether an EvilLevi (with lunge: false) will overlap `[btnL, btnR]` within `horizon` seconds. */
function leviHitsButton(levi: EvilLevi, btnL: number, btnR: number, horizon: number): boolean {
  if (levi.state.gone || levi.daze > horizon) return false;
  const speed = levi.props.speed ?? (levi.props.rc ? 132 : 66);
  const lo = levi.props.x + levi.w / 2;
  const hi = levi.props.to - levi.w / 2;
  let x = levi.x, dir = levi.dir;
  const dt = 1 / 30;
  const start = levi.asleep ? 0.35 : 0;
  for (let t = start; t <= horizon; t += dt) {
    if (x >= btnL - 6 && x <= btnR + 6) return true;
    x += dir * speed * dt;
    if (x <= lo) { x = lo; dir = 1; }
    if (x >= hi) { x = hi; dir = -1; }
  }
  return false;
}

/**
 * Don't Wake the Dog: hold the left button (>50px clear of Sleeping Levi's wake zone) to lift the Exit Crusher Gate
 * while runners cross a 9.6t hallway of 3 trapdoors and 2 red-button islands underneath a sealed Glass Loft holding
 * Sleeping RC-Car Evil Levi (plus a 2nd Sleeping Levi at 4–7p) and a Loft Red Button. Jumping over the floor red
 * buttons wakes the dog(s) overhead — turning the hallway into a timed trapdoor gauntlet until the Safe Latch clicks!
 */
export const tiptoeTrap = (): Room => {
  const holders = (n: number) => share(n, 0.4);
  const LOFT_UP = 3.2; // 128px: wakes Sleeping Levi on tick 1 of any jump (|floor - 11 - (floor - 128)| = 117 < 120) while giving 82px headroom to clear 62px red buttons!
  return {
    lay(b, r) {
      b.uses('careful');
      const h = holders(b.n), runners = Math.max(1, b.n - h);
      const holdW = Math.max(52, h * 34 + 6);
      const safeW = Math.max(52, runners * 32 + 8);
      b.flatPx(crowd(b.n, 0)).flat(0.5);
      button(b, r('hold'), h, { w: holdW, until: r('safe') });
      // 1.5t (60px) buffer + 0.4t (16px) left glass wall = 76px (> 50px!) left of Sleeping Levi's `x`
      b.flat(1.5).mark(r('hall'));
      const hallX = b.x, floor = b.y;
      const trapWhen = `${r('oops')} & !${r('safe')}`;
      b.sign("Shhh... Levi's napping", 2.6, 5.1);
      b.sign('DO NOT JUMP', 6.8, 5.1);

      // 9.6t hallway: 3 trapdoors (2.1t each) interleaved with 2 solid 1.65t islands topped with 62px Red Buttons
      trapdoor(b, 2.1, trapWhen);
      b.mark(r('red0'), 2);
      b.add(Button, { x: b.x + 2, y: floor, w: 62, evil: true, emits: r('oops') }).flat(1.65);
      trapdoor(b, 2.1, trapWhen);
      b.mark(r('red1'), 2);
      b.add(Button, { x: b.x + 2, y: floor, w: 62, evil: true, emits: r('oops') }).flat(1.65);
      trapdoor(b, 2.1, trapWhen);
      b.mark(r('hallEnd'));

      // Sealed Glass Loft directly overhead [hallX .. hallX + 9.6t] at LOFT_UP
      const loftY = floor - LOFT_UP * TILE;
      const loftL = hallX + 0.4 * TILE, loftR = hallX + 9.2 * TILE;
      // Floor slab (thin solid glass h = 0.25t), sealed 0.4t side walls, and roof cap
      b.block(-9.6, LOFT_UP, 9.6, 0.25);
      b.block(-9.6, LOFT_UP + 2.8, 0.4, 2.8);
      b.block(-0.4, LOFT_UP + 2.8, 0.4, 2.8);
      b.block(-9.6, LOFT_UP + 3.05, 9.6, 0.25);
      // Loft Red Button (linger: 0) near right-of-center + Sleeping Evil Levi(s) parked on the left side
      const loftBtnX = Math.round(hallX + 6.4 * TILE);
      b.add(Button, { x: loftBtnX, y: loftY, w: 48, evil: true, emits: r('oops'), linger: 0 });
      b.mark(r('loftBtn'), loftBtnX - b.x + 24);
      b.add(EvilLevi, { x: loftL, to: loftR, y: loftY, startX: loftL + 38, rc: true, sleep: true, speed: 132, lunge: false });
      if (b.n >= 4) {
        b.add(EvilLevi, { x: loftL, to: loftR, y: loftY, startX: loftL + 66, sleep: true, speed: 84, lunge: false });
      }

      // Apron -> Exit Crusher Gate -> Safe Latch
      b.flat(0.6);
      gate(b, `${r('hold')} | ${r('safe')}`, r('gate'), { crush: true, returnSpeed: 900 });
      b.flat(0.6);
      button(b, r('safe'), runners, { latch: true, w: safeW });
      b.sign('Safe... probably', 0.2, 2.8);
      // Celebratory low-G victory hallway once Safe Latch locks the trapdoors shut!
      b.add(MoonZone, { x: hallX, y: floor - 3.0 * TILE, w: Math.round(10.6 * TILE), h: Math.round(3.0 * TILE), gravity: 0.48, when: r('safe') });
      b.flat(2.0);
    },
    *solve(bot, r) {
      const h = holders(bot.n), runners = Math.max(1, bot.n - h), { w } = bot;
      const hallX = bot.at(r('hall')), hallEnd = bot.at(r('hallEnd')), gateX = bot.at(r('gate'));
      const floor = bot.floorAt(r('hall')), loftY = floor - LOFT_UP * TILE;
      const holdBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('hold'))!;
      const safeBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('safe'))!;
      const loftBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('oops') && Math.abs(e.props.y - loftY) < 4)!;
      const redBtns = [bot.at(r('red0')), bot.at(r('red1'))];
      const trapdoors = w.entities.filter((e): e is Mover => e instanceof Mover && e.props.look === 'floor' && e.props.x >= hallX - 2 && e.props.x < hallEnd);
      const gateSlab = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 4)!.slab;
      const levis = w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - loftY) < 4 && e.props.x >= hallX && e.props.x < hallEnd);
      const safe = () => bot.on(r('safe'));

      const hallwayClear = () => {
        if (bot.on(r('oops'))) return false;
        if (trapdoors.some((t) => Math.abs(t.slab.x - t.props.x) > 2)) return false;
        const btnL = loftBtn.props.x, btnR = btnL + loftBtn.width;
        return levis.every((l) => !leviHitsButton(l, btnL, btnR, 1.8));
      };

      yield* bot.lineUp(hallX - 18);

      if (bot.role >= runners) {
        // Holders hold the left button (> 50px clear of Sleeping Levi) until Safe Latch clicks!
        const hIdx = bot.role - runners;
        const slot = h === 1
          ? holdBtn.props.x + holdBtn.width / 2
          : holdBtn.props.x + holdBtn.width - 18 - (hIdx / (h - 1)) * (holdBtn.width - 36);
        yield* bot.hold(slot, safe);
        yield* bot.idle(0.15 + hIdx * 0.12);
        // Once Safe Latch is clicked, trapdoors are locked shut and Crusher Gate is locked open!
        yield* bot.go(safeBtn.props.x + safeBtn.width + 40, { through: true });
        return;
      }

      // Runners cross one by one through the hallway when the Loft Levi(s) give a clean 1.8s window!
      const rIdx = bot.role;
      const safeSlot = runners === 1
        ? safeBtn.props.x + safeBtn.width / 2
        : safeBtn.props.x + safeBtn.width - 18 - (rIdx / (runners - 1)) * (safeBtn.width - 36);

      // Wait safely left of hallX (never stepping onto Trapdoor 1!) until previous runner cleared the hallway
      while (!safe()) {
        const prevDone = rIdx === 0 || who(bot, rIdx - 1).body.cx > hallEnd + 8;
        if (prevDone && bot.on(r('hold')) && gateSlab.bottom < floor - 64) break;
        const waitX = hallX - 18 - rIdx * 30;
        if (bot.b.cx > hallX - 18) bot.left = true;
        else if (Math.abs(waitX - bot.b.cx) > 10 && bot.b.cx < hallX - 22) bot.steer(Math.sign(waitX - bot.b.cx));
        yield;
      }
      while (!safe() && bot.b.cx < hallX - 24) { bot.right = true; yield; }
      while (!safe() && !(bot.on(r('hold')) && gateSlab.bottom < floor - 64 && hallwayClear())) {
        if (bot.b.cx > hallX - 16) bot.left = true;
        yield;
      }

      // Dash cleanly through the 9.6t hallway, jumping precisely at each 62px Red Button!
      while (bot.b.cx < hallEnd + 16) {
        bot.right = true;
        if (bot.p.grounded) {
          const nearRed = redBtns.some((rx) => rx - bot.b.right <= 8 && rx - bot.b.right > -4);
          if (nearRed) bot.jump = true;
        } else if (bot.b.vy < 0) {
          bot.jump = true;
        }
        yield;
      }
      yield* bot.hold(safeSlot, safe);
      yield* bot.idle(0.2 + rIdx * 0.08);
    },
  };
};

/**
 * Shield & Spring: push a Trampoline Crate (h: 76, bouncy: true) out from under a 2.6t low ceiling to shield the team
 * from a horizontal laser, wedging it against a 0.4t solid curb at the end of a 2.4t Red Strip (leaving a 24px
 * exposed strip behind it). Step off the Red Strip so the downward Crusher Gate on the 3.0t Laser Tower Balcony lifts,
 * jump cleanly over the 24px red strip onto the Trampoline Crate, and BOING over the laser & 3.4t Spike Pit onto the
 * Balcony to hit the `off` Latch!
 */
export const shieldSpring = (): Room => {
  const half = (n: number) => share(n, 0.5);
  return {
    lay(b, r) {
      b.uses('careful');
      const need = half(b.n);
      const latchW = Math.max(56, need * 34 + 10);
      b.flatPx(crowd(b.n, 0)).flat(1.0);
      const floor = b.y;

      // 5.0t low ceiling (2.6t = 104px high): players fit underneath (36px), but CANNOT climb atop the 76px Trampoline Crate!
      b.block(0, 30, 5.0, 30 - 2.6);
      b.sign('Push the shield!', 1.2, 2.0);
      const crateX = b.x + Math.round(1.6 * TILE);
      b.mark(r('crate'), crateX - b.x);
      b.add(Box, { x: crateX, y: floor, w: 72, h: 76, need, bouncy: true });
      // 1.0t open-sky takeoff apron between low ceiling and Red Strip so players can jump cleanly over the 24px red strip!
      b.flat(6.0);

      // 2.4t (96px) Red Strip ending at a 0.4t (16px) solid curb -> leaves exact 24px exposed red strip behind the 72px crate!
      b.mark(r('strip'));
      b.sign("Don't step here", 0.3, 3.0);
      b.add(Button, { x: b.x, y: floor, w: 2.4 * TILE, evil: true, emits: r('red'), linger: 0.45 });
      b.flat(2.4);
      b.mark(r('curb'));
      b.block(0, 0.4, 0.4, 0.4).flat(0.4);

      // 3.4t Spike Pit (off: off)
      b.spikes(3.4, r('off'));

      // 3.0t Laser Tower Balcony + horizontal Laser at y0 - 34 + downward Crusher Gate + `off` Latch
      const balcX = b.x;
      b.rise(3.0).mark(r('balc'));
      const balcY = b.y; // floor - 120
      const laserRange = balcX - (crateX - 240);
      b.add(Laser, { x: balcX - 6, y: floor - 34, aim: 'left', range: laserRange, off: r('off') });

      // 1.3t landing apron -> downward Crusher Gate (when: red & !off, crush: true) -> `off` Latch
      b.flat(1.3);
      const crushX = b.x;
      b.mark(r('crush'), 16);
      b.block(0, 30, 0.8, 30 - 3.0);
      b.add(Mover, {
        x: crushX, y: balcY - 240, w: 32, h: 120, dy: 120,
        when: `${r('red')} & !${r('off')}`, crush: true, speed: 1200, returnSpeed: 420, look: 'gate',
      });
      b.flat(0.8).flat(0.5);
      button(b, r('off'), need, { latch: true, w: latchW });
      b.sign('Low-G exit!', 0.4, 2.8);
      b.flat(1.0);

      // Gentle step-down: rise(-1.5) twice back to starting floor height, wrapped in a Victory MoonZone once Laser is off!
      const dropStart = b.x - Math.round(1.0 * TILE);
      b.rise(-1.5).flat(2.0).rise(-1.5).flat(2.5).mark(r('end'), -20);
      b.add(MoonZone, { x: dropStart, y: balcY - 2.6 * TILE, w: b.x - dropStart, h: Math.round(5.6 * TILE), gravity: 0.44, when: r('off') });
    },
    *solve(bot, r) {
      const need = half(bot.n), { w } = bot;
      const crateStart = bot.at(r('crate')), stripX = bot.at(r('strip')), curbX = bot.at(r('curb'));
      const balcX = bot.at(r('balc')), crushX = bot.at(r('crush')), endX = bot.at(r('end'));
      const floor = bot.floorAt(r('crate')), balcY = bot.floorAt(r('balc'));
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const crusher = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - crushX) < 4)!.slab;
      const offBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('off'))!;
      const off = () => bot.on(r('off'));
      const onBalc = (p: typeof bot.p) => p.grounded && p.body.bottom <= balcY + 4 && p.body.cx >= balcX + 4;

      /** Jump cleanly over the 24px exposed Red Strip onto the Trampoline Crate and BOING onto the 3.0t Balcony! */
      const springToBalcony = function* (): Script {
        while (!onBalc(bot.p)) {
          if (bot.b.bottom > floor + 4) {
            // Fell into deactivated spike pit: hop left back onto the crate!
            yield* bot.go(crate.right + 12, { max: 2 });
          }
          // Approach left of the Red Strip cleanly (under the 1.0t open-sky apron)
          if (bot.p.grounded && Math.abs(bot.b.bottom - floor) <= 2) {
            if (bot.b.cx > stripX - 24) {
              while (bot.b.cx > stripX - 40) { bot.left = true; yield; }
            }
            // Sprint right and jump right BEFORE touching the Red Strip onto the Trampoline Crate at full speed!
            while (bot.p.grounded && bot.b.right < stripX - 4) { bot.right = true; yield; }
            bot.right = true; bot.jump = true; yield;
            for (let t = 0; t < 45 && bot.b.vy > -750 && !onBalc(bot.p); t++) {
              bot.jump = bot.b.vy < 0;
              bot.right = bot.b.cx < crate.right - 8;
              yield;
            }
          }
          // Soaring from the Trampoline Crate (-940 launch!) right onto the 3.0t Balcony!
          while ((!bot.p.grounded || bot.b.vy < 0) && !onBalc(bot.p)) {
            bot.right = true;
            yield;
          }
          yield;
        }
      };

      yield* bot.lineUp(crateStart - 24);
      // Phase 1: Everyone pushes the Trampoline Crate against the 0.4t curb while shielded from the Laser!
      yield* heave(bot, crateStart, (c) => c.right >= curbX - 2 || off());
      // Step completely OFF the Red Strip so the Crusher Gate lifts (spacing >= 32px so 7p never jams!)
      const stageX = stripX - 24 - bot.role * 32;
      while ((bot.b.right > stripX - 4 || bot.b.cx > stageX + 8) && !off()) { bot.left = true; yield; }
      yield* bot.until(() => off() || (!bot.on(r('red')) && crusher.bottom <= balcY - 110));

      if (bot.role < need) {
        const bIdx = bot.role;
        const latchSlot = need === 1
          ? offBtn.props.x + offBtn.width / 2
          : offBtn.props.x + offBtn.width - 18 - (bIdx / (need - 1)) * (offBtn.width - 36);
        // Bounce up one by one so teammates never collide in mid-air over the 24px Red Strip!
        yield* bot.until(() => bIdx === 0 || onBalc(who(bot, bIdx - 1)) || off());
        yield* springToBalcony();
        yield* bot.hold(latchSlot, off);
        yield* bot.idle(0.15 + bIdx * 0.08);
        yield* bot.go(endX, { through: true });
      } else {
        // Remaining players wait safely left of the Red Strip until `off` latches, then bounce across!
        const wIdx = bot.role - need;
        yield* bot.hold(stripX - 30 - bot.role * 32, off);
        yield* bot.until(() => wIdx === 0 || who(bot, need + wIdx - 1).body.cx >= balcX + 8);
        yield* springToBalcony();
        yield* bot.go(endX, { through: true });
      }
    },
  };
};

/**
 * Panic at the Disco: a heavy crate sits on a `stay: true` trapdoor over a 2.4t x 60px floor recess, clamped between
 * `[y - 60, y - 44]` side bumpers so it shields the DanceFloor from a left Spitter! Dance together to open the
 * BlastGate, then send a DJ onto the 2.0t overhead DJ Booth to hit the Red Button ("Drop the Bass!"): the crate drops
 * flush into the floor recess so Spitter shots pass underneath the bumpers and smash the far Cracked Wall — while the
 * Red Button simultaneously opens a 2.2t Doorway Trapdoor if anyone rushed ahead!
 */
export const dropTheBass = (): Room => ({
  lay(b, r) {
    b.uses('careful');
    const floor = b.y;
    const danceW = crowd(b.n, 2);
    const rounds = b.n >= 4 ? 3 : 2;

    b.flat(1.6).mark(r('gun'));
    const gunX = b.x;
    b.flat(2.4);

    // 2.4t (96px) x 60px floor recess with stay:true trapdoor holding Box(76 x 60) clamped by [y-60, y-44] bumpers
    const recX = b.x;
    b.mark(r('recess'));
    b.block(0, -1.5, 2.4, 20);
    b.add(Mover, {
      x: recX, y: floor, w: 2.4 * TILE, h: 18, dx: -2.4 * TILE,
      when: r('drop'), stay: true, speed: 1400, slick: true, look: 'floor',
    });
    // Left & right side bumpers at [y - 60, y - 44]: clamp the 76px crate, while players (36px) & shots (33px) pass under!
    b.block(0.1, 1.5, 0.15, 0.4);
    b.block(2.15, 1.5, 0.15, 0.4);
    b.add(Box, { x: recX + 10, y: floor, w: 76, h: 60, need: share(b.n, 0.8) });
    b.gap(2.4);

    // DanceFloor + 2.0t one-way DJ Booth overhead with Red Button (evil: true, emits: drop)
    b.sign('Hide behind\nthe crate!', -2.8, 3.8);
    b.flat(1.2);
    const danceX = b.x;
    b.add(DanceFloor, { x: danceX, y: floor, w: danceW, rounds, emits: r('dance') });
    b.mark(r('floor'), danceW / 2);
    const boothW = 3.2;
    const boothX = danceX + Math.round(danceW - boothW * TILE);
    b.block((boothX - b.x) / TILE, 2.0, boothW, 0.35, true);
    const djBtnX = boothX + Math.round(boothW * TILE - 54);
    b.add(Button, { x: djBtnX, y: floor - 2.0 * TILE, w: 48, evil: true, emits: r('drop') });
    b.sign('DROP THE BASS', (djBtnX - b.x + 24) / TILE, 4.1);
    // Neon disco-ball Bumper high overhead (bonkable from DJ Booth!) once dance finishes!
    b.add(Bumper, { x: danceX + Math.round(danceW * 0.42), y: floor - Math.round(4.9 * TILE), r: 22, power: 680, color: '#ff2ec4', when: r('dance') });
    b.mark(r('dj'), djBtnX - b.x + 24);
    b.mark(r('djSafe'), boothX + 20 - b.x);
    b.flatPx(danceW).flat(1.0);

    // BlastGate (when: dance, stay: true) -> 2.2t Doorway Trapdoor (when: drop) -> Cracked Wall (48 x 120)
    gate(b, r('dance'), r('gate'), { stay: true });
    b.mark(r('doorTrap'));
    b.sign('No cutting!', 1.1, 3.0);
    trapdoor(b, 2.2, r('drop'));
    b.mark(r('wall'));
    const wallX = b.x;
    b.block(0, 30, 1.2, 30 - 3.0);
    b.add(Cracked, { x: wallX, y: floor, w: 48, h: 120 });
    // VIP After-Party low-G lounge right past the Cracked Wall once the dance unlocks the club!
    b.add(MoonZone, { x: wallX + 48, y: floor - Math.round(3.6 * TILE), w: Math.round(3.6 * TILE), h: Math.round(3.6 * TILE), gravity: 0.46, when: r('dance') });
    b.flat(3.6).mark(r('end'), -20);

    // Spitter on the left shooting all the way to the Cracked Wall
    b.add(Spitter, { x: gunX, y: floor, dir: 1, every: 2.4, range: wallX - gunX + 80 });
  },
  *solve(bot, r) {
    const { w } = bot;
    const gunX = bot.at(r('gun')), recX = bot.at(r('recess')), djX = bot.at(r('dj')), djSafe = bot.at(r('djSafe')), wallX = bot.at(r('wall')), endX = bot.at(r('end'));
    const floor = bot.floorAt(r('floor'));
    const spitter = w.entities.find((e): e is Spitter => e instanceof Spitter && Math.abs(e.props.x - gunX) < 4)!;
    const club = w.entities.find((e): e is DanceFloor => e instanceof DanceFloor && e.props.emits === r('dance'))!;
    const trap = w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('drop') && !!e.props.stay)!;
    const doorTrap = w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('drop') && !e.props.stay)!;
    const cracked = w.entities.find((e): e is Cracked => e instanceof Cracked && e.props.x === wallX)!;

    // Phase 0: Hop cleanly over the Spitter and the 60px crate (jumping BEFORE the left bumper so nobody bonks!)
    while (bot.b.cx < recX + 104) {
      bot.right = true;
      if (bot.p.grounded) {
        const nearSpit = spitter.props.x - bot.b.right < 18 && spitter.props.x - bot.b.right > -42;
        const nearCrate = recX - bot.b.right < 24 && recX - bot.b.right > -12;
        if (nearSpit || nearCrate) bot.jump = true;
      } else if (bot.b.vy < 0) {
        bot.jump = true;
      }
      yield;
    }

    // Phase 1: Dance together on the DanceFloor until BlastGate opens (crate shields everyone!)
    while (!bot.on(r('dance'))) {
      const spot = bot.spread(r('floor'));
      while (!bot.p.grounded || Math.abs(spot - bot.b.cx) > 54) {
        yield* bot.go(spot, { max: 1.4 });
        yield;
      }
      for (let t = 0; t < 10 + bot.seat * 5; t++) yield;
      if (club.state.done) { yield; continue; }
      if (bot.p.emote?.id !== club.wants) bot.p.react(w, club.wants);
      yield;
    }

    // Phase 2: Wait until everyone is safely on the DanceFloor (away from Doorway Trapdoor), then Role 0 taps DJ Red Button!
    const gateX = bot.at(r('gate'));
    if (bot.role === 0) {
      yield* bot.until(() => bot.mates.every((p) => p.body.cx < gateX - 24) || trap.state.gone);
      while (!trap.state.gone) {
        if (Math.abs(bot.b.cx - djX) > 20) yield* bot.go(djX - 18, { tol: 10, max: 2 });
        yield* bot.hopTo(djX);
        yield;
      }
      // Step left onto the safe left half of the DJ Booth (off Red Button, 80px above Spitter shots!) until Cracked Wall smashes!
      while (!(cracked.state.gone && Math.abs(doorTrap.slab.x - doorTrap.props.x) < 2 && !bot.on(r('drop')))) {
        const d = djSafe - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      // Drop cleanly off the DJ Booth and walk out!
      yield* bot.go(endX, { through: true });
      return;
    }

    // Other roles stand calmly where they danced (zero crowding/walking into shots!); if a dodge lands on DJ Red Button, step left to djSafe!
    while (!(cracked.state.gone && Math.abs(doorTrap.slab.x - doorTrap.props.x) < 2 && !bot.on(r('drop')))) {
      if (bot.b.bottom < floor - 4 && bot.b.cx > djSafe + 10) {
        bot.left = true;
      }
      yield;
    }
    yield* bot.idle(0.12 + bot.role * 0.08);
    yield* bot.go(endX, { through: true });
  },
});

/**
 * Pull the Lever!: launch Flyers with a Stomper + Catapult up onto a 6.8t High Loft whose landing pad is a 3.0t
 * trapdoor rigged to a tempting Red Button directly underneath. Ground Crew jumps over the Red Button to juggle
 * hydraulic SinkPads (2 pads at 2–3p, 3 pads requiring any 2 at 4–7p) to shut off the Loft's vertical Laser so Flyers
 * can hit the `open` Latch!
 */
export const wrongLever = (): Room => {
  const groundCount = (n: number) => (n >= 4 ? 2 : 1);
  const LOFT_UP = 6.8;
  return {
    lay(b, r) {
      b.uses('careful');
      const ground = groundCount(b.n), flyers = b.n - ground;
      const pads = ground === 2 ? 3 : 2;
      const padW = pads === 3 ? 56 : 64;
      const catPad = Math.max(68, flyers * 30 + 14);
      const catW = 4.0 * TILE + catPad;
      const floor = b.y, loftY = floor - LOFT_UP * TILE;

      // Staging + Stomper + Catapult
      b.flatPx(crowd(b.n, 0)).flat(1.5).mark(r('trap'));
      b.add(Stomper, { x: b.x, y: floor, emits: r('hit'), rest: 0.8 });
      b.add(Catapult, { x: b.x, y: floor, w: catW, pad: catPad, lift: LOFT_UP * TILE + 60, when: r('hit') });
      b.mark(r('catPad'), catW - catPad / 2);
      b.flatPx(catW);

      const loftX = b.x;
      b.mark(r('loft'));

      // Ground floor directly under High Loft: Red Button (oops) -> SinkPads -> Exit Gate
      b.flat(0.6).mark(r('red'));
      b.sign('Wrong lever!', 0.65, 2.6);
      b.add(Button, { x: b.x, y: floor, w: 54, evil: true, emits: r('oops') }).flatPx(54).flat(0.8);
      for (let i = 0; i < pads; i++) {
        b.mark(r('sp' + i), padW / 2);
        placeSinkPad(b, padW, r('p' + i), { linger: 0.85, sinkSpeed: 30, riseSpeed: 120, until: r('open') });
        if (i < pads - 1) b.flat(0.45);
      }

      const laserOff = pads === 2
        ? `${r('p0')} | ${r('p1')} | ${r('open')}`
        : `${r('p0')} & ${r('p1')} | ${r('p1')} & ${r('p2')} | ${r('p0')} & ${r('p2')} | ${r('open')}`;

      const latchW = Math.max(52, flyers * 32 + 8);
      const minLoftW = (3.0 + 0.4 + 0.8 + 0.5) * TILE + latchW;
      const extraGround = Math.max(0.9 * TILE, minLoftW - (b.x - loftX));
      b.flatPx(extraGround);
      const deckRight = b.x;

      // 6.8t High Loft: 3.0t Loft Trapdoor (when: 'oops & !open') + solid Latch Deck with vertical Laser + `open` Latch
      b.add(Mover, {
        x: loftX, y: loftY, w: 3.0 * TILE, h: 20, dx: 3.0 * TILE,
        when: `${r('oops')} & !${r('open')}`, speed: 1400, returnSpeed: 300, slick: true, look: 'floor',
      });
      const solidDeckW = (deckRight - (loftX + 3.0 * TILE)) / TILE;
      b.block(-(deckRight - (loftX + 3.0 * TILE)) / TILE, LOFT_UP, solidDeckW, 0.5);
      const laserX = loftX + Math.round(3.45 * TILE);
      b.mark(r('laser'), laserX - deckRight);
      b.add(Laser, { x: laserX, y: loftY - 5.2 * TILE, aim: 'down', off: laserOff });
      const latchX = deckRight - latchW - Math.round(0.4 * TILE);
      b.add(Button, { x: latchX, y: loftY, w: latchW, emits: r('open'), need: flyers, latch: true });
      b.mark(r('open'), latchX - deckRight + latchW / 2);
      b.sign("Don't look down", (loftX + 1.5 * TILE - deckRight) / TILE, LOFT_UP + 2.4);
      // Skydive Cushion: once Flyers latch `open`, low-G stardust lights up the 6.8t drop back to the Catapult pad!
      b.add(MoonZone, { x: loftX - Math.round(2.6 * TILE), y: loftY - Math.round(1.6 * TILE), w: Math.round(3.6 * TILE), h: Math.round((LOFT_UP + 1.6) * TILE), gravity: 0.4, when: r('open') });

      // Exit Gate (when: open, stay: true)
      gate(b, r('open'), r('gate'), { stay: true }).flat(2.4);
    },
    *solve(bot, r) {
      const ground = groundCount(bot.n), flyers = bot.n - ground, { w } = bot;
      const trapX = bot.at(r('trap')), catPadX = bot.at(r('catPad')), loftX = bot.at(r('loft'));
      const redX = bot.at(r('red')), laserX = bot.at(r('laser')), gateX = bot.at(r('gate'));
      const floor = bot.floorAt(r('trap')), loftY = floor - LOFT_UP * TILE;
      const stomper = w.entities.find((e): e is Stomper => e instanceof Stomper && e.props.x === trapX)!;
      const openBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('open'))!;
      const padCount = ground === 2 ? 3 : 2;
      const pads = Array.from({ length: padCount }, (_, i) => w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p' + i))!);
      const open = () => bot.on(r('open'));
      const onLoft = (p: typeof bot.p) => p.grounded && p.body.bottom <= loftY + 4 && p.body.cx >= loftX + 6;
      const flyerList = Array.from({ length: flyers }, (_, i) => who(bot, i));
      const allFlyersUp = () => flyerList.every(onLoft);

      // Line up safely left of Stomper's 46px trigger zone so nobody triggers it during lineUp!
      yield* bot.lineUp(trapX - 64);

      if (bot.role < flyers) {
        // Flyers stand on the Catapult pad, ride the launch cleanly onto the 6.8t High Loft, then hit `open` when Laser turns off!
        const fIdx = bot.role;
        const padSlot = catPadX + ((flyers - 1) / 2 - fIdx) * 28;
        const waitX = Math.max(loftX + 20, laserX - 42 - fIdx * 24);
        const latchSlot = flyers === 1
          ? openBtn.props.x + openBtn.width / 2
          : openBtn.props.x + openBtn.width - 18 - (fIdx / (flyers - 1)) * (openBtn.width - 36);

        // Cross past the Stomper one by one onto the Catapult pad so nobody triggers it onto a teammate behind them!
        yield* bot.hold(trapX - 66 - fIdx * 28, () => fIdx === 0 || who(bot, fIdx - 1).body.cx > trapX + 2.6 * TILE || open());
        while (!open()) {
          if (bot.b.bottom <= loftY + 4 && bot.b.cx >= loftX + 4) {
            if (bot.on(r('open')) || bot.on(padCount === 2 ? `${r('p0')} | ${r('p1')}` : `${r('p0')} & ${r('p1')} | ${r('p1')} & ${r('p2')} | ${r('p0')} & ${r('p2')}`)) {
              const d = latchSlot - bot.b.cx;
              if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            } else {
              const d = waitX - bot.b.cx;
              if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            }
          } else if (!bot.p.grounded && bot.b.vy < -500) {
            // Launched by Catapult! Rise cleanly left of loftX until above loftY, then steer onto the Loft!
            while (!bot.p.grounded && !open()) {
              if (bot.b.bottom > loftY - 4) {
                const d = (loftX - 18) - bot.b.cx;
                if (Math.abs(d) > 6) bot.steer(Math.sign(d));
              } else {
                bot.right = true;
              }
              yield;
            }
          } else {
            if (Math.abs(bot.b.cx - padSlot) > 8) yield* bot.go(padSlot, { tol: 6, max: 3 });
          }
          yield;
        }
        // Step just off the left edge of the High Loft (landing safely on the Catapult pad, well right of Stomper!)
        while (bot.b.bottom < floor - 4) {
          if (bot.b.cx > loftX - 24) bot.left = true;
          else if (bot.b.cx < loftX - 48) bot.right = true;
          yield;
        }
        yield* bot.idle(0.12 + fIdx * 0.08);
        yield* bot.go(gateX + 64, { through: true });
        return;
      }

      // Ground Crew: wait until ALL Flyers clear the Stomper, then front ground player (gIdx = 0) baits Stomper!
      const gIdx = bot.role - flyers;
      const isBait = gIdx === 0;
      if (isBait) {
        yield* bot.until(() => flyerList.every((p) => p.grounded && p.body.cx > trapX + 3.8 * TILE) || allFlyersUp() || open());
        yield* bot.go(trapX - 66, { tol: 8, max: 3 });
        while (!allFlyersUp() && !open()) {
          if (bot.b.x > trapX - 20) { yield* bot.go(trapX - 66, { max: 2 }); yield; continue; }
          if (stomper.mode === 'up') { if (bot.b.right < trapX - 24) bot.right = true; }
          else if (bot.b.right > trapX - 42) bot.left = true;
          yield;
        }
      } else {
        yield* bot.hold(trapX - 110 - (gIdx - 1) * 32, () => allFlyersUp() || open());
      }

      // Cross past Stomper and leap cleanly over the Red Button onto the SinkPads!
      if (ground === 2 && gIdx === 1) yield* bot.idle(0.45);
      yield* bot.go(redX - 24, { tol: 6, max: 4 });
      while (bot.b.cx < redX + 64 && !open()) {
        bot.right = true;
        if (bot.p.grounded && redX - bot.b.right <= 8 && redX - bot.b.right > -6) bot.jump = true;
        else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        yield;
      }

      // Front ground player (gIdx = 0) takes rightmost home pad (idx = 1 -> pad 2 at 4-7p) so they never cross!
      const jIdx = ground === 2 ? 1 - gIdx : 0;
      yield* jugglePads(bot, pads, jIdx, open);
      // Hop off SinkPad cleanly and walk through the Exit Gate!
      while (bot.b.bottom > floor + 2) { bot.right = true; bot.jump = bot.p.grounded || bot.b.vy < 0; yield; }
      yield* bot.idle(0.15 + gIdx * 0.1);
      yield* bot.go(gateX + 64, { through: true });
    },
  };
};

/**
 * Double Cross (Locked-Key Finale): throw `runners` across a 5.8t pit onto a Far Bank whose Landing Trapdoor is wired
 * to the Left Bank's Red Button! Runners hop up onto the 2.0t Safe Perch to open Steel Gate B (`ready`), then Holders
 * press the Red Button (`fire`) to lift the Blast Shield in front of Levi's Tennis Ball Launcher — launching bouncy
 * tennis balls straight across the pit and through Steel Gate B to yeet the Vault's Evil Levi(s) and smash the Cracked
 * Wall! Release `fire`, dash through Steel Gate B (held by Perch linger), grab the Key, and hit the Vault Latch!
 */
export const doubleCross = (): Room => {
  const runnerCount = (n: number) => Math.min(3, Math.floor(n / 2));
  const holderCount = (n: number) => (n >= 6 ? 3 : n >= 4 ? 2 : 1);
  return {
    lay(b, r) {
      b.uses('throw').uses('careful');
      const runners = runnerCount(b.n), holders = holderCount(b.n);
      const redW = Math.max(48, holders * 34 + 8);
      const perchW = Math.max(2.1, runners * 0.78 + 0.25);
      const latchW = Math.max(52, runners * 30 + 8);
      const floor = b.y;

      // Left Bank: Staging -> Red Button (`fire`) -> LeviLauncher -> Blast Shield -> 2.2t throw runway
      b.flatPx(crowd(b.n, 0)).flat(0.4);
      const redX = b.x;
      b.sign('Fire when perched!', 0.6, 3.0);
      b.add(Button, { x: redX, y: floor, w: redW, need: holders, evil: true, emits: r('fire'), linger: 0.2 });
      b.mark(r('red'), redW / 2).flatPx(redW).flat(0.35);

      const launchX = b.x;
      b.mark(r('launcher'));
      b.add(LeviLauncher, { x: launchX, y: floor, dir: 1, lob: 200, speed: 260, every: 2.0, range: 19.5 * TILE });
      // Blast Shield right in front of launcher barrel: blocks balls while `fire` is OFF; lifts when `fire` is ON!
      const shieldX = launchX + 54;
      b.add(Mover, { x: shieldX, y: floor - 72, w: 22, h: 72, dy: -72, when: r('fire'), speed: 600, returnSpeed: 800, look: 'gate' });
      b.flatPx(76).flat(2.2).mark(r('edge'));

      // 5.8t pit with permanent bridge on `open`
      bridge(b, 5.8, r('open'), { stay: true });
      const farX = b.x;
      b.mark(r('far'));

      // Far Bank: Landing Trapdoor (`fire & !open`) + 2.0t one-way Safe Perch overhead (`ready`, linger: 2.4)
      const landW = 2.1;
      b.sign('Trust fall!', 1.0, 1.3);
      b.add(Mover, {
        x: farX, y: floor, w: landW * TILE, h: 24, dx: landW * TILE,
        when: `${r('fire')} & !${r('open')}`, speed: 1400, returnSpeed: 300, slick: true, look: 'floor',
      });
      b.gap(landW).flat(0.25);
      // One-way Safe Perch (2.0t = 80px high, above tennis ball max bounce 58px!)
      const perchStart = farX + Math.round(0.05 * TILE);
      b.block((perchStart - b.x) / TILE, 2.0, perchW, 0.35, true);
      const pBtnW = Math.round(perchW * TILE - 8);
      b.add(Button, { x: perchStart + 4, y: floor - 2.0 * TILE, w: pBtnW, need: runners, emits: r('ready'), linger: 2.4, until: r('open') });
      b.sign('VIP Perch', (perchStart + 4 + pBtnW / 2 - b.x) / TILE, 4.3);
      b.mark(r('perch'), perchStart + 4 + pBtnW / 2 - b.x);

      // Steel Gate B (`ready | open`): retracts flush to floor - 124 so Runners walk cleanly off the 2.0t Safe Perch!
      b.block(0, 30, 0.8, 30 - 124 / TILE);
      b.add(Mover, { x: b.x, y: floor - 124, w: 32, h: 124, dy: -124, when: `${r('ready')} | ${r('open')}`, look: 'gate', speed: 440, returnSpeed: 280 });
      b.mark(r('gateB'), 16).flat(0.8);

      // 4.0t Vault Courtyard with Evil Levi(s)
      const vaultX = b.x;
      b.mark(r('vault'));
      b.sign('Tennis time!', 2.0, 3.2);
      if (b.n >= 4) {
        b.add(EvilLevi, { x: vaultX + 6, to: vaultX + 4.0 * TILE - 6, y: floor, startX: vaultX + 1.3 * TILE, speed: 78, lunge: false });
        b.add(EvilLevi, { x: vaultX + 6, to: vaultX + 4.0 * TILE - 6, y: floor, startX: vaultX + 2.9 * TILE, speed: 112, rc: true, lunge: false });
      } else {
        b.add(EvilLevi, { x: vaultX + 6, to: vaultX + 4.0 * TILE - 6, y: floor, startX: vaultX + 2.2 * TILE, speed: 112, rc: true, lunge: false });
      }
      b.flat(4.0);

      // Cracked Wall (48 x 120, solid wall above)
      const wallX = b.x;
      b.mark(r('wall'));
      b.block(0, 30, 1.2, 30 - 3.0);
      b.add(Cracked, { x: wallX, y: floor, w: 48, h: 120 });
      b.flat(1.2).flat(0.25);

      // Key + Vault Latch (`need: runners, latch: true, emits: open`)
      const latchX = b.x;
      b.add(Key, { x: latchX + latchW / 2, y: floor - 44 });
      button(b, r('open'), runners, { latch: true, w: latchW });
      // Victory Low-G Bridge: once the Vault Latch clicks, float triumphantly across the 5.8t bridge!
      b.add(MoonZone, { x: farX - Math.round(5.8 * TILE), y: floor - Math.round(3.6 * TILE), w: Math.round(13.2 * TILE), h: Math.round(3.6 * TILE), gravity: 0.44, when: r('open') });
      b.flat(1.5);
    },
    *solve(bot, r) {
      const runners = runnerCount(bot.n), holders = holderCount(bot.n), { w } = bot;
      const edge = bot.at(r('edge')), farX = bot.at(r('far')), gateBX = bot.at(r('gateB'));
      const wallX = bot.at(r('wall')), launchX = bot.at(r('launcher')), floor = bot.floorAt(r('edge'));
      const perchY = floor - 2.0 * TILE;
      const redBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('fire'))!;
      const perchBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('ready'))!;
      const openBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('open'))!;
      const launcher = w.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher && e.props.x === launchX)!;
      const cracked = w.entities.find((e): e is Cracked => e instanceof Cracked && e.props.x === wallX)!;
      const levis = w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi && e.props.x > gateBX && e.props.x < wallX);
      const pitBridge = w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('open') && e.props.look === 'platform')!.slab;

      const open = () => bot.on(r('open'));
      const onPerch = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - perchY) <= 4 && p.body.cx >= farX;
      // Role 0 = Thrower (front of queue, zero crossing!), Roles 1..runners = Runners, Roles runners+1..n-1 = Holders!
      const thrower = who(bot, 0);
      const runnerList = Array.from({ length: runners }, (_, i) => who(bot, i + 1));
      const allRunnersPerched = () => runnerList.every(onPerch) && bot.on(r('ready'));
      const vaultClear = () => cracked.state.gone && levis.every((e) => e.state.gone);

      /** Hop right over the Launcher + closed Blast Shield onto the 2.2t throw runway without overshooting `edge`! */
      const hopToRunway = function* (destX: number): Script {
        while (bot.b.cx < launchX + 76 || !bot.p.grounded) {
          if (bot.b.cx < launchX + 76) {
            bot.right = true;
            if (bot.p.grounded && launchX - bot.b.right < 24) bot.jump = true;
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          } else {
            // Already cleared Blast Shield: brake / steer cleanly toward destX so nobody sails into the 5.8t pit!
            const d = destX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
        yield* bot.walk(destX);
      };

      /** Hop left back over the Blast Shield + Launcher to the Red Button. */
      const hopBackLeft = function* (destX: number): Script {
        while (bot.b.cx > launchX - 6 || !bot.p.grounded) {
          if (bot.b.cx > launchX - 6) {
            bot.left = true;
            if (bot.p.grounded && bot.b.x - (launchX + 76) < 24 && bot.b.cx > launchX) bot.jump = true;
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          } else {
            const d = destX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
        yield* bot.go(destX, { tol: 6, max: 3 });
      };

      // Line up safely left of the Red Button so nobody triggers `fire` prematurely!
      yield* bot.lineUp(redBtn.props.x - 18);

      if (bot.role === 0) {
        // Thrower (front of queue!): hop onto runway first, throw Runners 1..runners across, then hop back to Red Button!
        yield* hopToRunway(edge - 60);
        for (let k = 0; k < runners; k++) {
          const flyer = who(bot, k + 1);
          while (!onPerch(flyer)) {
            if (Math.abs(bot.b.cx - (edge - 60)) > 6) yield* bot.walk(edge - 60);
            yield* bot.until(() => onPerch(flyer) || (flyer.grounded && Math.abs(flyer.body.cx - (edge - 24)) < 12 && Math.abs(flyer.body.vx) < 12));
            if (onPerch(flyer)) break;
            bot.right = true; yield; yield* bot.idle(0.08);
            while (!bot.p.holding && !onPerch(flyer)) yield* bot.press();
            while (bot.b.cx < edge - 4 && !onPerch(flyer)) { bot.right = true; yield; }
            if (bot.p.holding) yield* bot.press();
            yield* bot.until(() => flyer.grounded && flyer.body.cx > farX);
          }
        }
        // All Runners are perched! Hop back left onto the rightmost slot of Red Button to fire tennis balls!
        const redSlot = holders === 1
          ? redBtn.props.x + redBtn.width / 2
          : redBtn.props.x + redBtn.width - 18;
        yield* hopBackLeft(redSlot);
        yield* bot.until(() => allRunnersPerched() || vaultClear() || open());
        yield* bot.hold(redSlot, () => vaultClear() || open());
        // Vault is cleared! Step RIGHT off Red Button (between Red Button and Launcher — zero collision with left Holders!) until Blast Shield drops!
        yield* bot.go(launchX - 10, { tol: 6, max: 2 });
        yield* bot.until(() => !bot.on(r('fire')) || open());
        yield* bot.idle(0.15);
        yield* hopToRunway(edge - 18);
        yield* bot.until(() => open() && pitBridge.x >= edge - 6);
        yield* bot.idle(0.2);
        yield* bot.go(openBtn.props.x + 20, { through: true });
        return;
      }

      if (bot.role <= runners) {
        // Runner rIdx (roles 1..runners): hop onto runway one by one in clean order, get thrown -> Safe Perch!
        const rIdx = bot.role - 1;
        const perchSlot = runners === 1
          ? perchBtn.props.x + perchBtn.width / 2
          : perchBtn.props.x + perchBtn.width - 16 - (rIdx / (runners - 1)) * (perchBtn.width - 32);
        const latchSlot = runners === 1
          ? openBtn.props.x + openBtn.width / 2
          : openBtn.props.x + openBtn.width - 16 - (rIdx / (runners - 1)) * (openBtn.width - 32);

        yield* bot.hold(redBtn.props.x - 20 - rIdx * 32, () => {
          const prevOk = rIdx === 0 || onPerch(who(bot, rIdx));
          const throwerReady = thrower.grounded && Math.abs(thrower.body.cx - (edge - 60)) < 18;
          return prevOk && throwerReady;
        });
        yield* hopToRunway(edge - 24);
        yield* bot.until(() => bot.p.heldBy !== null || bot.b.cx > farX);
        yield* bot.until(() => bot.p.heldBy === null || bot.b.cx > farX);
        while (!bot.p.grounded && bot.b.cx < farX + 36) { bot.right = true; yield; }
        // Hop immediately up onto the 2.0t Safe Perch!
        while (!onPerch(bot.p)) {
          if (Math.abs(bot.b.cx - perchSlot) > 18) yield* bot.walk(perchSlot);
          yield* bot.hopTo(perchSlot);
        }
        // Hold Safe Perch (`ready`) until Holders blast Evil Levi(s) & Cracked Wall AND stop firing!
        while (!(vaultClear() && !bot.on(r('fire')) && launcher.balls.length === 0) && !open()) {
          const d = perchSlot - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          yield;
        }
        // Drop off the right side of the Safe Perch through open Steel Gate B (held by 2.4s linger!), grab Key & latch `open`!
        while (bot.b.bottom < floor - 4 || bot.b.cx < gateBX + 24) {
          bot.right = true;
          yield;
        }
        yield* bot.hold(latchSlot, open);
        yield* bot.idle(0.15 + rIdx * 0.08);
        return;
      }

      // Remaining Left Bank Holders (roles `runners + 1 .. n - 1`)
      const hIdx = bot.role - runners; // 1..holders-1 (or extra spare at odd n)
      const waitLeft = redBtn.props.x - 24 - (bot.role - 1) * 32;
      yield* bot.hold(waitLeft, () => allRunnersPerched() || vaultClear() || open());
      if (hIdx < holders && !vaultClear() && !open()) {
        const redSlot = redBtn.props.x + redBtn.width - 18 - (hIdx / (holders - 1)) * (redBtn.width - 36);
        yield* bot.hold(redSlot, () => vaultClear() || open());
      } else {
        yield* bot.hold(waitLeft, () => vaultClear() || open());
      }
      // Step LEFT off Red Button until Blast Shield drops, then advance cleanly onto the runway (never parking back on Red Button!)
      yield* bot.go(waitLeft, { tol: 10, max: 2 });
      yield* bot.until(() => !bot.on(r('fire')) || open());
      if (hIdx <= 2) {
        const prev = hIdx === 1 ? thrower : who(bot, runners + hIdx - 1);
        yield* bot.until(() => prev.body.cx > launchX + 78 || open());
        yield* hopToRunway(edge - 18 - hIdx * 30);
      } else {
        // 4th Left Bank player (7p only: 1 < holders = 3, so fire stays OFF!) moves just left of Launcher to stay inside PACK!
        yield* bot.until(() => who(bot, runners + 2).body.cx > launchX + 78 || open());
        yield* bot.go(launchX - 18, { tol: 6, max: 3 });
      }
      yield* bot.until(() => open() && pitBridge.x >= edge - 6);
      yield* bot.idle(0.2 + hIdx * 0.12);
      yield* bot.go(openBtn.props.x + 20, { through: true });
    },
  };
};
