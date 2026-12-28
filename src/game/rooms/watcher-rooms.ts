import { TICK, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Ice } from '../entities/ice.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { Watcher } from '../entities/watcher.ts';
import { crowd, share } from '../level/scale.ts';
import { arrival, button, gate } from './parts.ts';
import type { Room } from './room.ts';

const SINK_DEPTH = 80;
const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/** True once the Watcher has started ticking (any player has entered its zone). */
const eyeTicking = (eye: Watcher) => eye.active || eye.left < eye.props.shut - 0.05;

/** True when grounded players should freeze so they are completely motionless before red light. */
const redSoon = (eye: Watcher, safe: () => boolean, margin = 0.34) =>
  !safe() && eyeTicking(eye) && (eye.active || eye.left <= margin);

/** True when there is at least `need` seconds of green light left (or the Watcher is asleep/off). */
const greenEnough = (eye: Watcher, safe: () => boolean, need: number) =>
  safe() || !eyeTicking(eye) || (!eye.active && eye.left > need);

/** Walk horizontally along flat ground toward `targetX`, freezing completely before & during red light. */
function* watchedWalk(bot: Bot, eye: Watcher, targetX: number, safe: () => boolean, tol = 6): Script {
  while (Math.abs(bot.b.cx - targetX) > tol || !bot.p.grounded) {
    if (redSoon(eye, safe)) {
      yield;
      continue;
    }
    const d = targetX - bot.b.cx;
    if (Math.abs(d) > tol) bot.steer(Math.sign(d));
    yield;
  }
}

/** Place one SinkPad mounted over a spike pit of width `wPx`. Advances `b.x` by `wPx`. */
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

/** Short in-place hop (~0.35s airtime < 0.50s linger) to pop a SinkPad back up without dropping its signal. */
function* shortHop(bot: Bot, targetX: number): Script {
  bot.jump = true;
  for (let t = 0; t < 5; t++) {
    const d = targetX - bot.b.cx;
    if (Math.abs(d) > 6) bot.steer(Math.sign(d));
    yield;
  }
  bot.jump = false;
  while (!bot.p.grounded) {
    const d = targetX - bot.b.cx;
    if (Math.abs(d) > 6) bot.steer(Math.sign(d));
    yield;
  }
}

/**
 * Local adjacent-pad Watcher-aware SinkPad juggler.
 * - 2–3p (2 pads, 1 holder): shuttles `0 <-> 1` and swaps onto the fresher pad right before red light so the
 *   holder silently rides the pad downward during red light (`carriedY` keeps Watcher happy) without hitting spikes!
 * - 4–7p (3 pads, 2 holders): H0 owns `0 <-> 1` and H1 owns `2 <-> 1` (adjacent hops only!). Before red light,
 *   both holders ensure they are standing on freshly risen pads (`sunk < 0.36`) so both survive the 1.35s red light!
 */
function* jugglePads(
  bot: Bot,
  eye: Watcher,
  pads: SinkPad[],
  idx: number,
  done: () => boolean,
  safe: () => boolean,
): Script {
  const two = pads.length === 2;
  const home = two ? idx : idx === 0 ? 0 : 2;
  let cur = home;

  // Walk onto our home SinkPad (hopping over any >1px sunken lip & respecting red light!)
  const floor = pads[0].props.y;
  while (!done() && (Math.abs(bot.b.cx - pads[cur].pad.cx) > 10 || !bot.p.grounded)) {
    if (!bot.p.grounded) {
      bot.jump = bot.b.vy < 0;
      const d = pads[cur].pad.cx - bot.b.cx;
      if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      yield;
      continue;
    }
    if (redSoon(eye, safe) && bot.b.bottom <= floor + 1) { yield; continue; }
    if (bot.b.right < pads[0].props.x - 4 && !greenEnough(eye, safe, 1.25)) { yield; continue; }
    if (bot.b.bottom > floor + 1 && Math.abs(bot.b.cx - pads[cur].pad.cx) > 24) bot.jump = true;
    const d = pads[cur].pad.cx - bot.b.cx;
    if (Math.abs(d) > 6) bot.steer(Math.sign(d));
    yield;
  }

  while (!done()) {
    const p = pads[cur];
    // Freeze completely during & just before red light (silently sinking via carriedY!)
    if (redSoon(eye, safe, 0.34)) {
      yield;
      continue;
    }

    const canHop = bot.p.grounded && greenEnough(eye, safe, 0.72);
    if (two) {
      const other = 1 - cur;
      const preRedSwap = eyeTicking(eye) && !eye.active && eye.left <= 1.05 && eye.left > 0.72 && p.sunk > 0.28 && pads[other].sunk < p.sunk - 0.12;
      if (canHop && (p.sunk > 0.50 || preRedSwap)) {
        cur = other;
        yield* bot.hopTo(pads[cur].pad.cx);
        continue;
      }
    } else {
      // 3-pad waltz under Watcher: H0 shuttles 0 <-> 1, H1 shuttles 2 <-> 1 (disjoint claims on middle pad 1!).
      const preRed = eyeTicking(eye) && !eye.active && eye.left <= 1.15 && eye.left > 0.72;
      if (canHop) {
        if (cur === home) {
          const midAirborne = bot.w.players.some(
            (o) => o !== bot.p && o.present && !o.grounded && o.body.cx > pads[0].props.x + pads[0].width - 28 && o.body.cx < pads[2].props.x + 28,
          );
          const midFree = pads[1].have === 0 && !midAirborne && (pads[1].sunk < 0.30 || p.sunk > 0.68);
          const myPreRedMid = idx === 0 ? (preRed && eye.left > 0.94 && p.sunk > 0.24) : (preRed && eye.left <= 0.94 && p.sunk > 0.24);
          const wantSwap = (idx === 0 ? p.sunk > 0.36 : p.sunk > 0.48) || myPreRedMid;
          if (wantSwap && midFree) {
            cur = 1;
            yield* bot.hopTo(pads[cur].pad.cx);
            continue;
          }
          // Short in-place hop resets our own pad cleanly if getting deep or before red light while middle is claimed!
          if (p.sunk > 0.60 || (preRed && eye.left <= 0.96 && p.sunk > 0.28)) {
            yield* shortHop(bot, p.pad.cx);
            continue;
          }
        } else {
          // Currently on middle pad (1): hop back to home as soon as home is risen (or before red light if home is fresher)
          const homeFresh = pads[home].sunk < 0.10;
          const preRedHome = preRed && p.sunk > 0.26 && pads[home].sunk < p.sunk - 0.10;
          if (homeFresh || p.sunk > 0.50 || preRedHome) {
            cur = home;
            yield* bot.hopTo(pads[cur].pad.cx);
            continue;
          }
        }
      }
    }

    const d = pads[cur].pad.cx - bot.b.cx;
    if (Math.abs(d) > 6) bot.steer(Math.sign(d));
    yield;
  }
}

/**
 * 1. Shhh... Don't Move! (`tiptoeFreeze`)
 * 14.5t flat strip under Watcher (1.9s green / 1.4s red) with a Sleeping Evil Levi right in the middle!
 * Tiptoe cleanly on green, freeze dead on red — never jump, or Evil Levi wakes up furious right during red light.
 */
export const tiptoeFreeze = (): Room => ({
  lay(b, r) {
    const two = b.n >= 4;
    b.sign("Shhh... Don't Move!", 0, 5.2);
    b.flat(2.2).flatPx(crowd(b.n, 0));
    const x0 = b.x, floor = b.y;
    b.mark(r('start'));
    b.sign(two ? "Shhh... BOTH Levis are napping!\n(No jumping!)" : "Shhh... Levi's napping!\n(No jumping!)", 4.6, 4.4);
    b.flat(14.5);
    if (!two) {
      b.add(EvilLevi, {
        x: x0 + 3.0 * TILE,
        to: x0 + 11.5 * TILE,
        y: floor,
        startX: x0 + 7.25 * TILE,
        speed: 92,
        sleep: true,
        lunge: true,
      });
    } else {
      // 4–7p Wonder twist: a pair of napping Evil Levis (classic + RC-car!) ready to ambush careless jumpers!
      b.add(EvilLevi, {
        x: x0 + 2.5 * TILE,
        to: x0 + 9.0 * TILE,
        y: floor,
        startX: x0 + 5.0 * TILE,
        speed: 92,
        sleep: true,
        lunge: true,
      });
      b.add(EvilLevi, {
        x: x0 + 6.0 * TILE,
        to: x0 + 12.8 * TILE,
        y: floor,
        startX: x0 + 10.2 * TILE,
        speed: 112,
        rc: true,
        sleep: true,
        lunge: true,
      });
    }
    b.flat(1.0);
    arrival(b, r('safe'));
    const y = floor - 700;
    b.add(Watcher, { x: x0, y, w: b.x - x0, h: floor - y, shut: 1.9, open: 1.4, off: r('safe') });
    b.flat(2.0).mark(r('out'), -16);
  },
  *solve(bot, r) {
    const eye = bot.w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.off === r('safe'))!;
    const safe = () => bot.on(r('safe'));
    const goalX = bot.spread(r('safe'));
    const outX = bot.at(r('out'));

    // Line up cleanly outside the Watcher zone before anyone wakes the eye
    yield* bot.lineUp(eye.props.x - 18);

    // Pure tiptoe walk (NEVER jump!) — freeze simultaneously on red light
    while (!safe()) {
      if (redSoon(eye, safe, 0.34)) {
        yield;
        continue;
      }
      const d = goalX - bot.b.cx;
      if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      yield;
    }
    yield* bot.idle(TICK * 8);
    while (bot.b.cx < outX) { bot.right = true; yield; }
  },
});

/**
 * 2. Sit! Stay! (`sitStay`)
 * Red-light, green-light dog obedience under Watcher (2.8s green / 1.35s red)!
 * - 2–3p: 1 paddock with RC-Car Evil Levi + giant pad (need: n + 2, linger: 0.45, until: open).
 * - 4–7p: 2 paddocks (L = ceil(n/2) Normal Evil Levi + pad0 need L+2; R = n-L RC-Car Evil Levi + pad1 need R+2).
 * Boop Evil Levi(s) onto the pad(s) so they sit dizzy (weight 2) while everyone freezes on the pad(s) through red light!
 * The Slow Gate glides open right through red light -> zip under to hit `open` latch -> Arrival(safe).
 */
export const sitStay = (): Room => {
  const split = (n: number) => {
    const two = n >= 4;
    const L = two ? Math.ceil(n / 2) : n;
    const R = two ? n - L : 0;
    return { two, L, R };
  };
  return {
    lay(b, r) {
      b.uses('hold');
      const { two, L, R } = split(b.n);
      b.sign(two ? 'Sit! Stay!\nDouble Obedience Trial!' : 'Sit! Stay!\nBoop Levi onto the pad!', 0, 5.2);
      b.flat(2.2).flatPx(crowd(b.n, 0));
      const zoneX = b.x, floor = b.y;
      b.mark(r('zone'));

      // Left safe refuge before Paddock 0 (wide enough that waiting bots stay > 24px clear of dog0's dodge trigger!)
      b.flat(two ? 2.4 : 2.4);
      const pad0W = two ? Math.max(108, L * 32 + 24) : Math.max(116, b.n * 34 + 36);
      const pad0X = b.x, pad0Right = pad0X + pad0W;
      b.sign('Boop here!', (pad0W / 2) / TILE - 1.1, 4.2);
      button(b, r('p0'), L + 2, { w: pad0W, linger: 0.45, until: r('open') });
      b.add(EvilLevi, {
        x: pad0X - (two ? 24 : 28),
        to: pad0Right + (two ? 24 : 28),
        y: floor,
        startX: pad0X + pad0W * 0.62,
        rc: !two,
        speed: two ? 76 : 98,
        lunge: false,
      });

      if (two) {
        // Safe neutral refuge between Paddock 0 and Paddock 1 (dog0 right margin + wide safe zone + dog1 left margin)
        b.flat(4.6);
        const pad1W = Math.max(108, R * 32 + 24);
        const pad1X = b.x, pad1Right = pad1X + pad1W;
        b.sign('Boop RC Levi!', (pad1W / 2) / TILE - 1.4, 4.2);
        button(b, r('p1'), R + 2, { w: pad1W, linger: 0.45, until: r('open') });
        b.add(EvilLevi, {
          x: pad1X - 24,
          to: pad1Right + 24,
          y: floor,
          startX: pad1X + pad1W * 0.62,
          rc: true,
          speed: 98,
          lunge: false,
        });
      }

      // Safe refuge right of last paddock before Slow Gate
      b.flat(1.8);
      const expr = two ? `${r('p0')} & ${r('p1')} | ${r('open')}` : `${r('p0')} | ${r('open')}`;
      gate(b, expr, r('gate'), { speed: 55, returnSpeed: 22 });
      b.flat(1.0);
      b.sign('Good dog!', -0.4, 4.2);
      button(b, r('open'), 1, { latch: true, w: 56 });
      b.flat(0.8);
      arrival(b, r('safe'));
      const y = floor - 700;
      b.add(Watcher, { x: zoneX, y, w: b.x - zoneX, h: floor - y, shut: 2.8, open: 1.35, off: r('safe') });
      b.flat(2.0).mark(r('out'), -16);
    },
    *solve(bot, r) {
      const { two, L, R } = split(bot.n), { w } = bot;
      const eye = w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.off === r('safe'))!;
      const floor = bot.floorAt(r('zone'));
      const gateX = bot.at(r('gate')), openX = bot.at(r('open')), outX = bot.at(r('out'));
      const gateSlab = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 6)!.slab;
      const pad0 = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('p0'))!;
      const pad1 = two ? w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('p1'))! : null;
      const dog0 = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && e.props.x < pad0.props.x && e.props.to > pad0.props.x + pad0.width)!;
      const dog1 = pad1 ? w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && e.props.x < pad1.props.x && e.props.to > pad1.props.x + pad1.width)! : null;
      const allDogs = dog1 ? [dog0, dog1] : [dog0];

      const open = () => bot.on(r('open'));
      const safe = () => bot.on(r('safe'));
      const satOn = (d: EvilLevi, pad: Button) => d.daze > 0 && d.x > pad.props.x + 4 && d.x < pad.props.x + pad.width - 4;
      const gateHigh = () => gateSlab.bottom <= floor - 86;

      // Assign paddock roles: front R players -> Paddock 1 (if two), rear L players -> Paddock 0.
      // BOTH groups approach their paddock from the LEFT (Group R waits in the wide neutral refuge between pad0 & pad1):
      // booper (myLocalIdx 0) takes rightmost slot on their pad, non-boopers stand to their left.
      // Role 0 is always rightmost on the rightmost pad and sprints under Slow Gate to hit `open`!
      const inRight = two && bot.role < R;
      const myPad = inRight ? pad1! : pad0;
      const myDog = inRight ? dog1! : dog0;
      const myGroupSize = inRight ? R : L;
      const myLocalIdx = inRight ? bot.role : bot.role - R; // 0 = booper in this paddock
      const isBooper = myLocalIdx === 0;
      const isRunner = bot.role === 0;

      const padX = myPad.props.x, padRight = padX + myPad.width, padMid = padX + myPad.width / 2;
      const slotSpan = Math.max(0, myPad.width - 40);
      const frac = myGroupSize <= 1 ? 0.5 : myLocalIdx / (myGroupSize - 1);
      const mySlot = padRight - 20 - frac * slotSpan;
      // Safe waiting spots strictly LEFT of our dog's patrol with >= 28px edge clearance (so Bot.dodge never fires on red light!)
      const leftRefuge = myDog.props.x - 42;

      const edgeGap = (d: EvilLevi) => Math.abs(d.x - bot.b.cx) - (d.w / 2 + bot.b.w / 2);
      const inPatrol = (d: EvilLevi, x = bot.b.cx) => x > d.props.x - 38 && x < d.props.to + 38;

      // Line up cleanly outside the Watcher zone
      yield* bot.lineUp(eye.props.x - 18);

      // Phase 1 (4-7p only): Role 0 boops dog0 dizzy so ALL of Group R strolls safely across Paddock 0 into the neutral refuge!
      if (two) {
        const neutralRight = dog1!.props.x - 42;
        const neutralSpot = neutralRight - myLocalIdx * 28;
        const rCleared = () => Array.from({ length: R }, (_, i) => who(bot, i)).every((p) => p.body.cx > dog0.props.to + 38);
        if (inRight) {
          while (!open() && !rCleared()) {
            // Once safely past dog0, settle in our neutral refuge spot left of dog1
            if (bot.b.cx > dog0.props.to + 38) {
              if (redSoon(eye, safe, 0.34)) { yield; continue; }
              const d = neutralSpot - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
              yield;
              continue;
            }
            if (!bot.p.grounded) {
              bot.jump = bot.b.vy < 0;
              if (bot.role === 0 && dog0.awake) {
                if (bot.b.vy > 40 || bot.b.bottom <= floor - 44) {
                  const aimX = dog0.x + dog0.dir * 16;
                  const d = aimX - bot.b.cx;
                  if (Math.abs(d) > 4) bot.steer(Math.sign(d));
                } else if (edgeGap(dog0) < 42) {
                  bot.steer(bot.b.cx >= dog0.x ? 1 : -1);
                }
              } else {
                bot.right = true;
              }
              yield;
              continue;
            }
            if (redSoon(eye, safe, 0.34) && (!dog0.awake || !inPatrol(dog0))) {
              yield;
              continue;
            }
            if (!dog0.awake) {
              // dog0 is dizzy! Walk right through Paddock 0 into the neutral refuge!
              bot.right = true;
              yield;
              continue;
            }
            // dog0 is awake: role 0 boops dog0 while other Group R members wait cleanly left of dog0!
            if (bot.role === 0) {
              if (!greenEnough(eye, safe, 1.35)) {
                if (inPatrol(dog0)) {
                  // Retreat to whichever side of dog0 is away from dog0 (no jumping right before red light!)
                  const dir = bot.b.cx >= dog0.x ? 1 : -1;
                  bot.steer(dir);
                }
                yield;
                continue;
              }
              const predX = dog0.x + dog0.dir * 32;
              const dx = dog0.x - bot.b.cx;
              const closing = Math.sign(dx) === -dog0.dir || Math.sign(dx) === Math.sign(bot.b.vx);
              if (edgeGap(dog0) < (closing ? 76 : 42)) {
                bot.jump = true;
              } else if (Math.abs(predX - bot.b.cx) < 70) {
                bot.jump = true;
              } else {
                const d = (pad0.props.x + pad0.width / 2) - bot.b.cx;
                if (Math.abs(d) > 10) bot.steer(Math.sign(d));
              }
            } else {
              const waitX = dog0.props.x - 42 - (myLocalIdx - 1) * 28;
              const d = waitX - bot.b.cx;
              if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            }
            yield;
          }
        } else {
          // Group L waits cleanly left of dog0 until all of Group R has cleared Paddock 0!
          const waitX = dog0.props.x - 42 - (R - 1 + myLocalIdx) * 26;
          while (!open() && !rCleared()) {
            if (redSoon(eye, safe, 0.34)) { yield; continue; }
            const d = waitX - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            yield;
          }
        }
      }

      // Phase 2: Boop our paddock's Evil Levi onto our pad and hold until Slow Gate lifts high enough!
      while (!open()) {
        // Runner sprints under Slow Gate to hit `open` latch once Slow Gate is high and green light has enough time!
        if (isRunner && gateHigh() && greenEnough(eye, safe, 1.05)) {
          while (!open()) {
            if (redSoon(eye, safe, 0.34) && !allDogs.some((d) => d.awake && inPatrol(d))) {
              yield;
              continue;
            }
            if (!bot.p.grounded) { bot.jump = bot.b.vy < 0; }
            const d = openX - bot.b.cx;
            if (Math.abs(d) > 4) bot.steer(Math.sign(d));
            yield;
          }
          break;
        }

        // If airborne, finish landing safely (and lead our moving dog when descending onto its head!)
        if (!bot.p.grounded) {
          bot.jump = bot.b.vy < 0;
          if (isBooper && myDog.awake && (bot.b.vy > 40 || bot.b.bottom <= floor - 44)) {
            const aimX = myDog.x + myDog.dir * 16;
            if (aimX > padX + 10 && aimX < padRight - 10) {
              const d = aimX - bot.b.cx;
              if (Math.abs(d) > 4) bot.steer(Math.sign(d));
            }
          } else if (myDog.awake && edgeGap(myDog) < 42) {
            bot.steer(bot.b.cx >= myDog.x ? 1 : -1);
          } else if (satOn(myDog, myPad)) {
            const d = mySlot - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
          continue;
        }

        // Grounded: if red light is imminent and we are safe (dog sitting OR outside patrol), FREEZE!
        if (redSoon(eye, safe, 0.34)) {
          if (!myDog.awake || !inPatrol(myDog)) {
            yield;
            continue;
          }
        }

        // If our dog is sitting dizzy on the pad: stand cleanly at our ordered non-crossing slot on the pad!
        // With ordered slots spaced <= 36px across the pad, someone is always within 44px of the dizzy dog!
        if (satOn(myDog, myPad)) {
          const d = mySlot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
          continue;
        }

        // Our dog is AWAKE (or sat off-pad):
        // If red light is coming within 1.35s, retreat outside the patrol zone (always stepping away from the dog so we never jump before red light!)
        const retreatSpot = leftRefuge - myLocalIdx * 26;
        if (!greenEnough(eye, safe, 1.35)) {
          if (inPatrol(myDog)) {
            const dir = bot.b.cx >= myDog.x ? 1 : -1;
            bot.steer(dir);
          } else {
            const d = retreatSpot - bot.b.cx;
            if (Math.abs(d) > 8 && !redSoon(eye, safe, 0.34) && Math.abs(bot.b.cx - leftRefuge) < 120) bot.steer(Math.sign(d));
          }
          yield;
          continue;
        }

        if (isBooper) {
          if (myDog.daze > 0 && !satOn(myDog, myPad)) {
            // Dog sat off-pad; step back to refuge until it wakes up
            const d = retreatSpot - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          } else {
            // Intercept & boop our dog squarely over the pad!
            const lead = myDog.props.rc ? 46 : 32;
            const predX = myDog.x + myDog.dir * lead;
            const overPad = predX > padX + 16 && predX < padRight - 16;
            const dx = myDog.x - bot.b.cx;
            const closing = Math.sign(dx) === -myDog.dir || Math.sign(dx) === Math.sign(bot.b.vx);
            if (edgeGap(myDog) < (closing ? 78 : 42)) {
              bot.jump = true;
              if (!overPad) bot.steer(dx >= 0 ? -1 : 1);
            } else if (overPad && Math.abs(predX - bot.b.cx) < 72) {
              bot.jump = true;
            } else {
              const d = padMid - bot.b.cx;
              if (Math.abs(d) > 10) bot.steer(Math.sign(d));
            }
          }
        } else {
          // Non-boopers wait cleanly at their refuge outside the dog's patrol until the dog sits on the pad!
          const d = retreatSpot - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        }
        yield;
      }

      // Phase 3: `open` latch is ON! Everyone walks safely through the open Slow Gate to Arrival(safe), dodging any awake dog & obeying red light!
      const safeTarget = bot.at(r('safe')) + 90;
      while (!safe()) {
        if (!bot.p.grounded) {
          bot.jump = bot.b.vy < 0;
          bot.right = true;
          yield;
          continue;
        }
        const threat = allDogs.find((d) => d.awake && inPatrol(d));
        if (redSoon(eye, safe, 0.34) && !threat) {
          yield;
          continue;
        }
        // Wait for Slow Gate to rise enough to walk under
        if (bot.b.right > gateX - 48 && bot.b.cx < gateX && gateSlab.bottom > floor - 44) {
          yield;
          continue;
        }
        // Don't enter an awake dog's patrol just before red light (stay >= 42px left so Bot.dodge never triggers on red light!)
        const aheadDog = allDogs.find((d) => d.awake && bot.b.cx < d.props.x - 38 && d.props.x - bot.b.cx < 84);
        if (aheadDog && !greenEnough(eye, safe, 1.55)) {
          yield;
          continue;
        }
        // Hop over any awake dog directly in front of us
        for (const d of allDogs) {
          if (d.awake && d.x > bot.b.cx - 8 && edgeGap(d) < (d.dir < 0 ? 84 : 46)) {
            bot.jump = true;
          }
        }
        const d = safeTarget - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }

      yield* bot.idle(TICK * 8);
      while (bot.b.cx < outX) { bot.right = true; yield; }
    },
  };
};

/**
 * 3. Sinking Feeling (`sinkingFeeling`)
 * Hydraulic SinkPads under Watcher (2.4s green / 1.35s red)!
 * - 2–3p: 2 SinkPads (`p0 | p1 | done`); 4–7p: 3 SinkPads (`p0 & p1 | p1 & p2 | p0 & p2 | done`, NO parentheses!).
 * - Holders swap onto fresh risen SinkPads right before red light so they silently sink during red light (`carriedY`!)
 *   without touching spikes, keeping the 6.2t flush rising bridge lifted under the 2.8t ceiling while pushers heave the
 *   crate across onto the `done` Crate Latch -> Arrival(safe).
 */
export const sinkingFeeling = (): Room => {
  const holdersOf = (n: number) => (n >= 4 ? 2 : 1);
  const padCount = (n: number) => (n >= 4 ? 3 : 2);
  return {
    lay(b, r) {
      b.sign('Sinking Feeling\n(Sinking != moving!)', 0, 5.2);
      const h = holdersOf(b.n), pads = padCount(b.n), pushers = b.n - h;
      const padW = pads === 3 ? 56 : 64;

      b.flat(2.2).flatPx(crowd(b.n, 0));
      const zoneX = b.x, floor = b.y;
      b.mark(r('zone')).flat(0.6);

      for (let i = 0; i < pads; i++) {
        b.mark(r('pad' + i), padW / 2);
        placeSinkPad(b, padW, r('p' + i), {
          sinkSpeed: 30,
          perRider: 18,
          riseSpeed: 135,
          linger: 0.50,
          until: r('done'),
        });
        if (i < pads - 1) b.flat(0.4);
      }

      // Compact staging bank so total span pad0 -> done latch stays well inside PACK (795px) even at 7p!
      const bankBefore = Math.max(2.6, pushers * 0.72 + 0.3);
      b.flat(bankBefore).mark(r('crate')).add(Box, { x: b.x, y: floor, w: 72, h: 60, need: pushers });
      b.flatPx(72).flat(0.6);

      // 6.2t flush rising bridge under 2.8t solid ceiling
      const bridgeW = 6.2;
      b.mark(r('bridge'));
      b.sign('Shove on green!\nFreeze on red!', 1.2, 5.2);
      b.block(-1.0, 26, bridgeW + 1.8, 26 - 2.8);
      const expr = pads === 2
        ? `${r('p0')} | ${r('p1')} | ${r('done')}`
        : `${r('p0')} & ${r('p1')} | ${r('p1')} & ${r('p2')} | ${r('p0')} & ${r('p2')} | ${r('done')}`;
      b.add(Mover, {
        x: b.x,
        y: floor + 140,
        w: bridgeW * TILE,
        h: 22,
        dy: -140,
        when: expr,
        speed: 650,
        returnSpeed: 900,
        slick: true,
        look: 'platform',
      });
      b.gap(bridgeW).flat(0.6);

      // Crate Latch (`boxes: true, need: n + 1, latch: true`)
      b.sign('Park crate here!', -0.2, 4.2);
      button(b, r('done'), b.n + 1, { boxes: true, latch: true, w: 96 });
      b.flat(0.8);
      arrival(b, r('safe'));
      // Zone bottom extends +48px below floor so riders sunk down on SinkPads stay inside Watcher's zone
      const y = floor - 700;
      b.add(Watcher, { x: zoneX, y, w: b.x - zoneX, h: (floor + 48) - y, shut: 2.4, open: 1.35, off: r('safe') });
      b.flat(2.0).mark(r('out'), -16);
    },
    *solve(bot, r) {
      const h = holdersOf(bot.n), count = padCount(bot.n), pushers = bot.n - h, { w } = bot;
      const eye = w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.off === r('safe'))!;
      const pads = Array.from({ length: count }, (_, i) => w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p' + i))!);
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === bot.at(r('crate')))!.crate;
      const bridgeX = bot.at(r('bridge')), floor = bot.floorAt(r('bridge')), outX = bot.at(r('out'));
      const bridge = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === bridgeX)!.slab;
      const done = () => bot.on(r('done'));
      const safe = () => bot.on(r('safe'));

      // Line up cleanly outside the Watcher zone
      yield* bot.lineUp(eye.props.x - 18);

      if (bot.role >= pushers) {
        // Holders: wait until all pushers have cleared the last SinkPad so nobody weighs pads down early!
        const hIdx = bot.role - pushers; // 0 = rightmost holder, h - 1 = leftmost holder
        const padIdx = h - 1 - hIdx; // 0 = leftmost pad (home 0), 1 = rightmost pad (home 2)
        const lastPadRight = pads[count - 1].pad.right;
        const waitX = pads[0].props.x - 20 - hIdx * 32;
        while (!done() && !Array.from({ length: pushers }, (_, i) => who(bot, i)).every((p) => p.body.x > lastPadRight + 4)) {
          if (redSoon(eye, safe, 0.34)) { yield; continue; }
          const d = waitX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        // Juggle SinkPads with red-light awareness until crate latches `done`!
        yield* jugglePads(bot, eye, pads, padIdx, done, safe);
        // Wait for our pad to rise flush after `done` locks it (zero movement during red light!)
        while (bot.b.bottom > floor + 2 && !safe()) {
          if (redSoon(eye, safe, 0.34)) { yield; continue; }
          yield;
        }
      } else {
        // Pushers: cross SinkPads cleanly (hopping over any >1px sunken lip!), never stepping onto pads[0] right before red light!
        const targetWait = crate.x - 20 - bot.role * 28;
        while (!done() && bot.b.cx < pads[count - 1].pad.right + 16) {
          if (!bot.p.grounded) {
            bot.jump = bot.b.vy < 0;
            bot.right = true;
            yield;
            continue;
          }
          if (redSoon(eye, safe, 0.34) && bot.b.bottom <= floor + 1) { yield; continue; }
          if (bot.b.right < pads[0].props.x - 4 && !greenEnough(eye, safe, 1.45)) {
            yield;
            continue;
          }
          // Hop cleanly out of any sunken SinkPad so we never snag on the lip!
          if (bot.b.bottom > floor + 1) bot.jump = true;
          bot.right = true;
          yield;
        }
        while (!done()) {
          if (redSoon(eye, safe, 0.34)) { yield; continue; }
          if (bot.b.bottom < floor - 4) {
            bot.steer(-1);
          } else if (bridge.y <= floor + 3) {
            bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
          } else {
            const d = targetWait - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          }
          yield;
        }
      }

      // Everyone walks cleanly across the locked flush bridge past Arrival(safe), freezing on red light!
      const safeTarget = bot.at(r('safe')) + 90;
      while (!safe()) {
        if (redSoon(eye, safe, 0.34)) { yield; continue; }
        // Hop cleanly over the parked crate on `done` latch during green light!
        if (bot.p.grounded && crate.x - bot.b.right < 22 && crate.right > bot.b.x && bot.b.cx < crate.cx) {
          if (greenEnough(eye, safe, 0.90)) {
            bot.jump = true;
            bot.right = true;
            yield;
            while (!bot.p.grounded) { bot.jump = bot.b.vy < 0; bot.right = true; yield; }
            continue;
          }
          yield;
          continue;
        }
        const d = safeTarget - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }

      yield* bot.idle(TICK * 8);
      while (bot.b.cx < outX) { bot.right = true; yield; }
    },
  };
};

/**
 * 4. Air Traffic Freeze (`skyFreeze`)
 * Vertical sky crossing under Watcher (2.6s green / 1.35s red)!
 * - Left shore: `Button(fan, need: floor(n/2), until: done)` + Trampoline Crate (`w: 92, h: 60, need: share(n, 0.5),
 *   bouncy: true`) pushed right to a `0.4t` shore curb.
 * - Bounce off the Trampoline Crate onto `5.5t` one-way Freeze Island 1 (`3.4t` wide, under `7.8t` solid ceiling).
 * - Freeze on Freeze Island 1 during red light, then ride the `Updraft(w: 2.4t, h: 8.4t, when: 'fan | done')` across
 *   the `4.6t` spike gap to land on the `7.2t` Far Cliff before the next red light!
 * - At 2–3p: `done` latch sits on the `7.2t` Far Cliff.
 * - At 4–7p: stack `+3.0t` onto the `10.2t` one-way Crown Shelf (guarded by a `9.6t` left lip) to hit `done`!
 * - `Gate(done, stay: true)` -> `Arrival(safe)` -> step cleanly back down to baseline height.
 */
export const skyFreeze = (): Room => {
  const holdersOf = (n: number) => Math.floor(n / 2);
  const flyersOf = (n: number) => n - holdersOf(n);
  return {
    lay(b, r) {
      b.sign('Air Traffic Freeze!\nPush crate, bounce up!', 0, 5.2);
      b.uses('stack');
      const h = holdersOf(b.n), crateNeed = share(b.n, 0.5), high = b.n >= 4;
      const fanBtnW = Math.max(56, h * 34 + 10);

      b.flat(2.0).flatPx(crowd(b.n, 0));
      const zoneX = b.x, y0 = b.y;
      b.mark(r('zone'));

      // Crate runway + Trampoline Crate starts well left of shore curb (4.5t push required to reach Island 1!)
      const runway = Math.max(2.0, crateNeed * 0.7 + 0.4);
      b.flat(runway).mark(r('crate')).add(Box, { x: b.x, y: y0, w: 92, h: 60, need: crateNeed, bouncy: true });
      b.flatPx(92);

      // Place Button(fan) cleanly between crate start and parked crate spot (leaves 0.3t gap to parked crate)
      const fanW = fanBtnW / TILE;
      const preFan = Math.max(0.5, 4.5 - 2.3 - 0.3 - fanW);
      b.flat(preFan);
      button(b, r('fan'), h, { linger: 0.45, until: r('done'), w: fanBtnW });
      // Remaining shore to the 0.4t curb (parked crate [curbX - 92, curbX] sits cleanly right of Button(fan)!)
      const toCurb = 2.6;
      b.flat(toCurb).mark(r('curb'));
      const curbX = b.x;
      b.block(0, 0.4, 0.4, 0.4).flat(0.4);

      // Spike pit (8.2t total: 0.2t + 3.4t under Freeze Island 1 + 4.6t Updraft gap)
      const islandLeftDx = 0.2, islandW = 3.4, gapW = 4.6;
      const pitW = islandLeftDx + islandW + gapW;
      // 5.5t one-way Freeze Island 1 under 7.8t solid ceiling girder
      b.block(islandLeftDx, 5.5, islandW, 0.45, true);
      b.block(islandLeftDx - 0.1, 8.8, islandW + 0.1, 1.0);
      b.sign('HOLD POSITION!', islandLeftDx + 0.3, 7.2);
      b.mark(r('island'), Math.round((islandLeftDx + islandW / 2) * TILE));
      b.mark(r('islandL'), Math.round(islandLeftDx * TILE));
      b.mark(r('islandR'), Math.round((islandLeftDx + islandW) * TILE));

      // Updraft centered in the 4.6t spike gap (`w: 2.4t, h: 8.4t, when: 'fan | done'`)
      const upX = b.x + Math.round((islandLeftDx + islandW + (gapW - 2.4) / 2) * TILE);
      b.add(Updraft, { x: upX, y: y0 + 6, w: 2.4 * TILE, h: 8.4 * TILE, when: `${r('fan')} | ${r('done')}` });
      b.mark(r('updraft'), upX - b.x + Math.round(1.2 * TILE));

      // Spikes across the entire pit bottom
      b.spikes(pitW);

      // 7.2t Far Cliff
      b.mark(r('cliff')).rise(7.2);
      if (!high) {
        b.flat(1.2);
        button(b, r('done'), 1, { latch: true, w: 56 });
        b.flat(1.4);
      } else {
        // 9.6t solid left lip (+2.4t above Far Cliff) blocks floating directly onto Crown Shelf from Updraft
        b.block(0, 30, 0.5, 30 - 2.4);
        // 10.2t one-way Crown Shelf (+3.0t above Far Cliff) with `done` latch on top
        b.block(2.0, 3.0, 2.6, 0.45, true);
        b.sign('Stack on green!', 0.6, 4.6);
        const doneX = b.x + Math.round(3.3 * TILE) - 28;
        b.add(Button, { x: doneX, y: b.y - 3.0 * TILE, w: 56, need: 1, latch: true, emits: r('done') });
        b.mark(r('stack'), Math.round(1.45 * TILE));
        b.mark(r('crown'), Math.round(3.3 * TILE));
        b.mark(r('done'), Math.round(3.3 * TILE));
        b.flat(5.0);
      }

      gate(b, r('done'), r('gate'), { stay: true });
      b.flat(1.0);
      b.sign('Cleared for landing!', -0.4, 4.4);
      arrival(b, r('safe'));
      // Watcher zone spans from Left Shore through Arrival(safe) and covers all heights up to Crown Shelf
      const topY = y0 - 840;
      b.add(Watcher, { x: zoneX, y: topY, w: b.x - zoneX, h: y0 - topY, shut: 2.6, open: 1.35, off: r('safe') });
      b.flat(1.4);

      // Step cleanly back down 7.2t to baseline y0 outside the Watcher zone, finishing on a slick ice landing strip!
      b.rise(-2.4).flat(2.0).rise(-2.4).flat(2.0).rise(-2.4);
      b.add(Ice, { x: b.x, y: b.y, w: 2.0 * TILE }).flat(2.0).mark(r('out'), -16);
      void curbX;
    },
    *solve(bot, r) {
      const h = holdersOf(bot.n), flyers = flyersOf(bot.n), high = bot.n >= 4, { w } = bot;
      const eye = w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.off === r('safe'))!;
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === bot.at(r('crate')))!.crate;
      const curbX = bot.at(r('curb')), y0 = bot.floorAt(r('zone'));
      const islandL = bot.at(r('islandL')), islandR = bot.at(r('islandR'));
      const islandY = y0 - 5.5 * TILE, cliffX = bot.at(r('cliff')), cliffY = y0 - 7.2 * TILE;
      const crownY = y0 - 10.2 * TILE, upCx = bot.at(r('updraft'));
      const gateX = bot.at(r('gate')), outX = bot.at(r('out'));
      const done = () => bot.on(r('done'));
      const safe = () => bot.on(r('safe'));
      const crateParked = () => curbX - crate.right <= 3;

      const onIsland = (p: typeof bot.p) =>
        p.grounded && Math.abs(p.body.bottom - islandY) < 6 && p.body.cx >= islandL - 4 && p.body.cx <= islandR + 4;
      const onCliff = (p: typeof bot.p) => p.grounded && p.body.bottom <= cliffY + 6 && p.body.cx >= cliffX - 4;
      const onCrown = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - crownY) < 6 && p.body.cx >= cliffX + 1.8 * TILE;

      // Helper: bounce off the parked Trampoline Crate onto Freeze Island 1 at `landX`, respecting Watcher red light!
      const bounceToIsland = function* (landX: number): Script {
        while (!onIsland(bot.p) && !onCliff(bot.p) && !safe()) {
          // Wait for clear green window (>= 1.25s) before jumping onto Trampoline Crate!
          if (bot.p.grounded && bot.b.bottom >= y0 - 4) {
            if (!greenEnough(eye, safe, 1.25)) {
              // Stand still if red light is coming soon; otherwise position cleanly beside the crate
              if (!redSoon(eye, safe, 0.34)) {
                const prep = crate.x - 18;
                const d = prep - bot.b.cx;
                if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              }
              yield;
              continue;
            }
            const approach = crate.x - 16;
            if (Math.abs(bot.b.cx - approach) > 14) {
              const d = approach - bot.b.cx;
              bot.steer(Math.sign(d));
              yield;
              continue;
            }
            // Jump up onto the Trampoline Crate -> it launches us with vy = -940!
            bot.jump = true; yield;
            for (let t = 0; t < 34 && bot.b.vy > -750 && bot.b.bottom > islandY + 4; t++) {
              bot.jump = bot.b.vy < 0;
              bot.steer(Math.sign(crate.cx - bot.b.cx));
              yield;
            }
          }
          // Sail up and land cleanly at `landX` on Freeze Island 1
          while ((!bot.p.grounded || bot.b.vy < 0) && !safe()) {
            const d = landX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
          yield;
        }
      };

      // Helper: cross from Freeze Island 1 through the Updraft onto the 7.2t Far Cliff, respecting Watcher red light!
      const crossUpdraft = function* (cliffSpot: number): Script {
        while (!onCliff(bot.p) && !safe()) {
          if (onIsland(bot.p)) {
            // Wait until fan/done is ON AND we have >= 1.55s of green light to complete the Updraft transit!
            if (!bot.on(`${r('fan')} | ${r('done')}`) || !greenEnough(eye, safe, 1.55)) {
              yield;
              continue;
            }
            // Walk off the right edge of Freeze Island 1 into the Updraft column!
            while (bot.b.cx < upCx - 12 && !onCliff(bot.p) && !safe()) {
              bot.right = true;
              yield;
            }
          }
          // Float up inside the Updraft until feet clear the 7.2t Far Cliff (`cliffY - 6`), then glide onto `cliffSpot`!
          while (!onCliff(bot.p) && !safe()) {
            if (bot.b.bottom > cliffY - 6) {
              const d = upCx - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            } else {
              const d = cliffSpot - bot.b.cx;
              if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            }
            yield;
          }
        }
      };

      // Line up cleanly outside the Watcher zone
      yield* bot.lineUp(eye.props.x - 18);

      // Step 1: Everyone pushes the Trampoline Crate right until it seats flush against the 0.4t shore curb!
      while (!crateParked()) {
        if (redSoon(eye, safe, 0.34)) { yield; continue; }
        if (bot.b.bottom < y0 - 4) bot.steer(-1);
        else bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
        yield;
      }

      const needFlyers = high ? 2 : 1;
      const fanBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('fan'))!;

      if (bot.role < needFlyers) {
        // Active Flyers (front 1 at 2–3p, front 2 at 4–7p): bounce up to Freeze Island 1, ride Updraft to Far Cliff, latch `done`!
        const fIdx = bot.role; // 0 = frontmost flyer
        const islandSpot = islandL + 114 - fIdx * 34;
        const cliffSpot = high
          ? (fIdx === 0 ? bot.at(r('stack')) : cliffX + 34)
          : bot.at(r('done'));

        // Stagger takeoff so flyers don't collide at the Trampoline Crate
        while (!onIsland(bot.p) && !onCliff(bot.p) && !done()) {
          const prevClear = fIdx === 0 || who(bot, fIdx - 1).body.bottom <= islandY + 10;
          if (!prevClear) {
            if (!redSoon(eye, safe, 0.34)) {
              const waitX = crate.x - 24 - fIdx * 24;
              const d = waitX - bot.b.cx;
              if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            }
            yield;
            continue;
          }
          yield* bounceToIsland(islandSpot);
        }

        // Ride Updraft across the 4.6t spike gap onto the 7.2t Far Cliff!
        yield* crossUpdraft(cliffSpot);

        if (!high) {
          // 2–3p: step onto `done` latch on the 7.2t Far Cliff
          yield* watchedWalk(bot, eye, bot.at(r('done')), safe);
        } else {
          // 4–7p: Flyer 0 stands at `stack` as step; Flyer 1 mounts Flyer 0 and hops onto `10.2t` Crown Shelf to hit `done`!
          const stackX = bot.at(r('stack'));
          const stepPlayer = who(bot, 0);
          if (fIdx === 0) {
            // Stand firmly at `stackX` until `done()` triggers!
            while (!done()) {
              if (redSoon(eye, safe, 0.34)) { yield; continue; }
              const d = stackX - bot.b.cx;
              if (Math.abs(d) > 4) bot.steer(Math.sign(d));
              yield;
            }
          } else {
            // Wait for Flyer 0 to be grounded at `stackX`, then mount & hop onto Crown Shelf during green light!
            while (!done()) {
              if (onCrown(bot.p)) {
                if (!redSoon(eye, safe, 0.34)) {
                  const d = bot.at(r('done')) - bot.b.cx;
                  if (Math.abs(d) > 4) bot.steer(Math.sign(d));
                }
                yield;
                continue;
              }
              const perchedOnStep = bot.p.grounded && Math.abs(bot.b.bottom - stepPlayer.body.y) < 3 && Math.abs(bot.b.cx - stepPlayer.body.cx) < 16;
              if (perchedOnStep) {
                bot.perched = true;
                if (redSoon(eye, safe, 0.34) || !greenEnough(eye, safe, 0.85)) {
                  yield;
                  continue;
                }
                yield* bot.hopTo(bot.at(r('crown')));
                bot.perched = false;
                continue;
              }
              if (redSoon(eye, safe, 0.34)) { yield; continue; }
              const stepReady = stepPlayer.grounded && Math.abs(stepPlayer.body.cx - stackX) < 10 && Math.abs(stepPlayer.body.bottom - cliffY) < 4;
              if (!stepReady || !greenEnough(eye, safe, 1.05)) {
                const prepX = stackX - 42;
                const d = prepX - bot.b.cx;
                if (Math.abs(d) > 6) bot.steer(Math.sign(d));
                yield;
                continue;
              }
              yield* bot.mount(stepPlayer.slot, -1);
              bot.perched = true;
            }
            // Drop back down off the LEFT edge of Crown Shelf onto Far Cliff cleanly during green light!
            while (bot.b.bottom < cliffY - 6 && !safe()) {
              if (redSoon(eye, safe, 0.34) && bot.p.grounded) { yield; continue; }
              if (bot.p.grounded && !greenEnough(eye, safe, 0.85)) { yield; continue; }
              bot.left = true;
              yield;
            }
          }
        }
      } else {
        // Remaining players: front `h` hold `Button(fan)` cleanly in left-to-right order, spares wait left of `fanBtn`,
        // then once `done` latches everyone follows across the sky one-by-one front-to-back!
        const remIdx = bot.role - needFlyers; // 0 = rightmost remaining player
        const isHolder = remIdx < h;
        const holdSpot = isHolder
          ? bot.spread(r('fan'), h - 1 - remIdx, h)
          : fanBtn.props.x - 24 - (remIdx - h) * 32;
        while (!done()) {
          if (redSoon(eye, safe, 0.34)) { yield; continue; }
          const d = holdSpot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        // Stagger remaining players front-to-back onto Trampoline Crate -> Freeze Island 1 -> Updraft -> Far Cliff!
        const islandSpot = islandL + 114 - (remIdx % 3) * 34;
        while (!onIsland(bot.p) && !onCliff(bot.p) && !safe()) {
          const prevClear = remIdx === 0 || who(bot, needFlyers + remIdx - 1).body.bottom <= islandY + 10;
          if (!prevClear) {
            if (!redSoon(eye, safe, 0.34)) {
              const d = holdSpot - bot.b.cx;
              if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            }
            yield;
            continue;
          }
          yield* bounceToIsland(islandSpot);
        }
        yield* crossUpdraft(gateX - 36);
      }

      // Everyone walks past Arrival(safe) regardless of arrival order, obeying red light!
      const safeTarget = bot.at(r('safe')) + 90;
      while (!safe()) {
        if (redSoon(eye, safe, 0.34)) { yield; continue; }
        const d = safeTarget - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }

      // Watcher is permanently OFF: walk cleanly down the 3 exit steps to baseline y0!
      yield* bot.idle(TICK * 8);
      yield* bot.go(outX - bot.role * 8, { through: true });
      void flyers;
    },
  };
};
