import type { Bot, Script } from '../bots/bot.ts';
import { PLAYER, TILE } from '../core/constants.ts';
import { Ball } from '../entities/ball.ts';
import { Button } from '../entities/button.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Hoist } from '../entities/hoist.ts';
import { Ice } from '../entities/ice.ts';
import { Laser } from '../entities/laser.ts';
import { Mover } from '../entities/mover.ts';
import { Ration } from '../entities/ration.ts';
import { crowd } from '../level/scale.ts';
import { arrival, button, gate } from './parts.ts';
import type { Room } from './room.ts';

const ICE_SPLIT: Record<number, number[]> = {
  1: [1], 2: [1, 1], 3: [1, 2], 4: [1, 2, 1], 5: [2, 1, 2], 6: [2, 2, 2], 7: [2, 3, 2],
};
const iceSplit = (n: number) => ICE_SPLIT[n] ?? [Math.floor(n / 3), n - 2 * Math.floor(n / 3), Math.floor(n / 3)];

const DOG_PLAYERS: Record<number, number[]> = {
  2: [0, 2], 3: [1, 2], 4: [1, 2, 1], 5: [1, 2, 2], 6: [2, 2, 2], 7: [2, 3, 2],
};
const dogPlayers = (n: number) => DOG_PLAYERS[n] ?? [Math.floor(n / 3), n - 2 * Math.floor(n / 3), Math.floor(n / 3)];

const ballNear = (bot: Bot, x: number) =>
  bot.w.entities.find((e): e is Ball => e instanceof Ball && Math.abs(e.props.x - x) < 4)!;

const gateOpened = (bot: Bot, gateX: number) =>
  !!bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 12)?.state.gone;

/** Brake and glide accurately onto `targetX` on slippery Ice without overshooting, ending with `dir = 0`. */
function* iceMoveTo(bot: Bot, targetX: number, tol = 10, maxTicks = 360): Script {
  for (let t = 0; t < maxTicks; t++) {
    const d = targetX - bot.b.cx, vx = bot.b.vx;
    if (bot.p.grounded && Math.abs(d) <= tol && Math.abs(vx) <= 22) return;
    if (!bot.p.grounded) {
      if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      yield; continue;
    }
    const s = Math.sign(d);
    // On slip=0.085, coast decel is ~255 px/s^2 and reverse braking is ~624 px/s^2.
    const stopDist = (vx * vx) / 500;
    const brakeDist = (vx * vx) / 1150;
    if (vx * s > 0) {
      if (brakeDist >= Math.abs(d) - 4) bot.steer(-s);
      else if (stopDist < Math.abs(d) + 2 && Math.abs(d) > tol) bot.steer(s);
    } else if (Math.abs(vx) > 20 || Math.abs(d) > tol) {
      bot.steer(s);
    }
    yield;
  }
}

/** Walk right to `targetX` while cleanly jumping over any resting beach balls (and waiting if Evil Levi is in the landing zone). */
function* goPastBalls(bot: Bot, targetX: number): Script {
  const balls = bot.w.entities.filter((e): e is Ball => e instanceof Ball && e.state.out);
  let blockedTicks = 0;
  while (bot.b.cx < targetX - 8) {
    const near = balls.find((b) => b.skin.cx > bot.b.cx && b.skin.cx - bot.b.right < 54 && Math.abs(b.skin.bottom - bot.b.bottom) < 20);
    if (near && bot.p.grounded) {
      // Wait behind the ball if an awake Evil Levi is patrolling right in our landing zone!
      const landingDog = bot.w.entities.find((e): e is EvilLevi =>
        e instanceof EvilLevi && e.awake && Math.abs(e.props.y - bot.b.bottom) < 6
        && e.x > near.skin.cx - 10 && e.x < near.skin.cx + 150,
      );
      if (landingDog) {
        if (near.skin.x - bot.b.right < 12) bot.left = true;
        yield; continue;
      }
      bot.jump = true; bot.right = true; yield;
      while (!bot.p.grounded || bot.b.vy < 0) { bot.jump = bot.b.vy < 0; bot.right = bot.b.cx < targetX; yield; }
      continue;
    }
    // Jump cleanly over any awake Evil Levi on the way.
    const dog = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.awake && Math.abs(e.props.y - bot.b.bottom) < 6 && e.area.x - bot.b.right > -12 && e.area.x - bot.b.right < (e.dir < 0 ? 84 : 44));
    if (dog && bot.p.grounded) {
      bot.jump = true; bot.right = true; yield;
      while (!bot.p.grounded || bot.b.vy < 0) { bot.jump = bot.b.vy < 0; bot.right = bot.b.cx < targetX; yield; }
      continue;
    }
    // Only hop over a stationary teammate if we have actually been stalled behind them (and no Evil Levi is right ahead!).
    const blocker = bot.w.players.find((p) => p !== bot.p && p.present && p.grounded && Math.abs(p.body.vx) < 20 && Math.abs(p.body.bottom - bot.b.bottom) < 6 && p.body.x - bot.b.right >= -4 && p.body.x - bot.b.right < 8);
    blockedTicks = blocker && Math.abs(bot.b.vx) < 40 ? blockedTicks + 1 : 0;
    const dogAhead = bot.w.entities.some((e) => e instanceof EvilLevi && e.awake && Math.abs(e.props.y - bot.b.bottom) < 6 && e.x > bot.b.cx && e.x < bot.b.cx + 150);
    if (blockedTicks > 12 && !dogAhead && bot.p.grounded) {
      blockedTicks = 0;
      bot.jump = true; bot.right = true; yield;
      while (!bot.p.grounded || bot.b.vy < 0) { bot.jump = bot.b.vy < 0; bot.right = bot.b.cx < targetX; yield; }
      continue;
    }
    bot.right = true;
    yield;
  }
}

/** Pick a standing spot on a pad near `dog` that is clear of `ball` (>= 32px for size:28 ball) yet close enough to keep `dog` dizzy. */
function clearStandX(padX: number, padHalf: number, dogX: number, ballX: number, seat = 0): number {
  const minX = padX - padHalf + 18, maxX = padX + padHalf - 18;
  const off = 32 + seat * 30;
  const left = dogX - off, right = dogX + off;
  const ok = (x: number) => x >= minX && x <= maxX && Math.abs(x - ballX) >= 31;
  if (ok(left)) return left;
  if (ok(right)) return right;
  // Fallback: stay inside the pad on whichever side is farther from the ball.
  return Math.abs(minX - ballX) >= Math.abs(maxX - ballX) ? Math.min(maxX, minX + seat * 30) : Math.max(minX, maxX - seat * 30);
}

/** Dribble a ball gently onto `targetX` using short taps without overshooting, dodging any awake Evil Levi. */
function* dribbleBallTo(bot: Bot, ball: Ball, targetX: number, done: () => boolean): Script {
  while (!done()) {
    // If an awake Evil Levi is getting close, step/jump cleanly away (only boop if he is stationary on the ball!).
    const threat = bot.w.entities.find((e): e is EvilLevi =>
      e instanceof EvilLevi && e.awake && Math.abs(e.props.y - bot.b.bottom) < 8 && Math.abs(e.x - bot.b.cx) < (e.props.rc ? 96 : 76),
    );
    if (threat) {
      if (bot.p.grounded) {
        const parkedOnBall = Math.abs(threat.x - ball.skin.cx) <= 12;
        if (parkedOnBall && Math.abs(threat.x - bot.b.cx) > 44 && Math.abs(threat.x - bot.b.cx) < 76) {
          yield* boopDog(bot, threat, -1);
          continue;
        }
        const away = Math.sign(bot.b.cx - threat.x) || -1;
        if (Math.abs(threat.x - bot.b.cx) < (threat.props.rc ? 72 : 54)) {
          bot.jump = true; bot.steer(away); yield;
          while (!bot.p.grounded || bot.b.vy < 0) { bot.jump = bot.b.vy < 0; bot.steer(away); yield; }
        } else {
          bot.steer(away); yield;
        }
      } else yield;
      continue;
    }
    if (ball.flying || (Math.abs(ball.skin.vx) > 14 && (Math.abs(ball.skin.movedX) > 0 || Math.abs(ball.skin.vx) > 40))) {
      yield; continue;
    }
    // Never stay perched on top of the ball!
    if (bot.p.grounded && bot.b.bottom <= ball.skin.y + 2 && Math.abs(bot.b.cx - ball.skin.cx) < ball.size) {
      bot.left = true; yield; continue;
    }
    // If ball rolled far left of home (e.g. near PACK leash), stand cleanly left of home (jumping over home if right of it!) so it auto-respawns!
    if (ball.skin.cx < ball.props.x - 40 && targetX > ball.props.x) {
      const waitHome = ball.props.x - 42;
      if (bot.b.cx > ball.props.x - 28 && bot.p.grounded) {
        bot.jump = true; bot.left = true; yield;
        while (!bot.p.grounded || bot.b.vy < 0) { bot.jump = bot.b.vy < 0; bot.left = bot.b.cx > waitHome; yield; }
      } else if (Math.abs(bot.b.cx - waitHome) > 12) {
        bot.steer(Math.sign(waitHome - bot.b.cx));
        yield;
      } else {
        yield;
      }
      continue;
    }
    const d = targetX - ball.skin.cx;
    if (Math.abs(d) <= 24) return;
    const s = Math.sign(d);
    const behind = ball.skin.cx - s * (ball.size / 2 + PLAYER.w / 2 + 8);
    if ((ball.skin.cx - bot.b.cx) * s < -4) {
      const land = ball.skin.cx - s * (ball.size / 2 + PLAYER.w / 2 + 24);
      bot.jump = true; yield;
      while (!bot.p.grounded || bot.b.vy < 0) { bot.jump = bot.b.vy < 0; bot.steer(Math.sign(land - bot.b.cx)); yield; }
      yield* bot.idle(0.15);
      continue;
    }
    // Step tick-by-tick toward `behind` so the Evil Levi threat check above runs at 60 Hz!
    if (Math.abs(behind - bot.b.cx) > 8 || Math.abs(bot.b.vx) > 20) {
      if (Math.abs(behind - bot.b.cx) > 8) bot.steer(Math.sign(behind - bot.b.cx));
      yield;
      continue;
    }
    const ticks = Math.abs(d) > 105 ? 4 : Math.abs(d) > 55 ? 2 : 1;
    for (let k = 0; k < ticks && !done(); k++) { bot.steer(s); yield; }
    yield* bot.idle(0.45);
  }
}

/** High-arc stomp onto a stationary `dog`, rising clear above his head (`-42px`) before steering over him. */
function* boopDog(bot: Bot, dog: EvilLevi, bounceDir: -1 | 1): Script {
  bot.jump = true;
  for (let k = 0; k < 4; k++) { bot.jump = true; yield; }
  while (!bot.p.grounded || bot.b.vy < 0) {
    bot.jump = bot.b.vy < 0;
    if (dog.daze > 0) {
      bot.steer(bounceDir);
    } else {
      const d = dog.x - bot.b.cx;
      if (Math.abs(d) > 4 && !(Math.abs(d) < 36 && Math.abs(bot.b.vx) > 140 && Math.sign(bot.b.vx) === Math.sign(d))) bot.steer(Math.sign(d));
    }
    yield;
  }
}

/** Position cleanly left of a stationary `dog` (braking cleanly even on Ice, without dodge hijacking takeoff) and stomp `dog`. */
function* approachAndBoop(bot: Bot, dog: EvilLevi, bounceDir: -1 | 1): Script {
  const standOff = dog.props.rc ? 64 : 58;
  const waitX = dog.x - standOff;
  bot.perched = true;
  for (let t = 0; t < 120 && dog.awake; t++) {
    const d = waitX - bot.b.cx, vx = bot.b.vx;
    if (bot.p.grounded && Math.abs(d) <= 12 && Math.abs(vx) <= 24) break;
    // Never slide close to awake Evil Levi's fangs (especially on Ice!).
    if (dog.x - bot.b.cx < standOff - 8 || (vx > 20 && dog.x - (bot.b.cx + (vx * vx) / 1100) < standOff - 10)) {
      bot.left = true; yield; continue;
    }
    if (bot.p.grounded) {
      const stopDist = bot.p.slip < 0.5 ? (vx * vx) / 500 : (vx * vx) / 4000;
      const brakeDist = bot.p.slip < 0.5 ? (vx * vx) / 1150 : (vx * vx) / 4500;
      const s = Math.sign(d);
      if (vx * s > 0) {
        if (brakeDist >= Math.abs(d) - 4) bot.steer(-s);
        else if (stopDist < Math.abs(d) + 2 && Math.abs(d) > 8) bot.steer(s);
      } else if (Math.abs(vx) > 20 || Math.abs(d) > 8) {
        bot.steer(s);
      }
    }
    yield;
  }
  if (dog.awake && Math.abs(dog.x - bot.b.cx) < standOff + 24 && Math.abs(dog.x - bot.b.cx) > standOff - 18) {
    yield* boopDog(bot, dog, bounceDir);
  }
  bot.perched = false;
}

/**
 * Thin Ice: a 2.3-tile running-start jump onto a continuous slippery ice rink lined with exact stop-to-count scales.
 * Overshoot onto an occupied pad and the toothed Overweight Slammer above it drops straight down.
 */
export const thinIce = (): Room => ({
  lay(b, r) {
    const pads = iceSplit(b.n), names = pads.map((_, i) => r(`scale${i}`));
    b.flatPx(crowd(b.n, 0.5)).flat(2.4).mark(r('entry')).sign('THIN ICE!\nSlide & STOP on your scale', -2.6, 4.4).gap(2.3);
    const rinkX = b.x;
    b.mark(r('rink')).sign('Too heavy = SQUISH!', 1.2, 4.8).gap(1.5);
    pads.forEach((need, i) => {
      const w = (need + 1) * 38 + 8;
      const padX = b.x;
      b.add(Button, { x: padX, y: b.y, w, emits: names[i], need, exact: true, stop: true, linger: 0.35, overload: r(`over${i}`) });
      b.mark(names[i], w / 2).gap(w / TILE);
      b.add(Mover, {
        x: padX + 4, y: b.y - 144, w: w - 8, h: 36, dy: 108,
        crush: true, speed: 240, returnSpeed: 340, when: r(`over${i}`), look: 'gate',
      });
      b.gap(i < pads.length - 1 ? 1.8 : 1.4);
    });
    b.add(Ice, { x: rinkX, y: b.y, w: b.x - rinkX, slip: 0.085 });
    gate(b, names.join(' & '), r('gate'), { stay: true }).flat(2);
  },
  *solve(bot, r) {
    const pads = iceSplit(bot.n), entryX = bot.at(r('entry')), rinkX = bot.at(r('rink')), gateX = bot.at(r('gate'));
    let pad = 0, seat = bot.slot;
    while (seat >= pads[pad]) seat -= pads[pad++];
    const targetX = bot.spread(r(`scale${pad}`), seat, pads[pad]);
    const opened = () => gateOpened(bot, gateX);

    yield* bot.lineUp(entryX - 28);
    // Go front-to-back, spaced out so nobody crowds an earlier pad while crossing to theirs.
    if (bot.role > 0) {
      const ahead = bot.w.players[bot.slot + 1];
      yield* bot.until(() => ahead.body.cx > rinkX + 60);
      yield* bot.idle(0.2);
    }
    // Cross the 2.3t entry gap onto the ice rink, then switch to calibrated ice braking.
    yield* bot.go(rinkX + 26, { tol: 16, through: true, max: 4 });
    yield* iceMoveTo(bot, targetX, 8);
    while (!opened()) {
      if (Math.abs(bot.b.cx - targetX) > 10 || Math.abs(bot.b.vx) > 22) yield* iceMoveTo(bot, targetX, 8, 90);
      else yield;
    }
    yield* bot.idle(0.35);
  },
});

/**
 * Exact Fare: a 1-jump Ration spanning two 2.1-tile one-way exact balconies around a 3.6-tile center throw floor.
 * Throw friends up for 0 jumps — left against the backstop wall, right against the gate — and save the 1 jump for the last thrower.
 */
export const exactFare = (): Room => ({
  lay(b, r) {
    b.uses('throw');
    const n0 = Math.floor(b.n / 2), n1 = Math.ceil(b.n / 2);
    const w0 = Math.max(88, n0 * 38 + 24), w1 = Math.max(88, n1 * 38 + 24);
    const up = 2.1, upPx = Math.round(up * TILE), doorH = 148;

    // Approach & line-up area outside the Ration zone, followed by a 4.5t flat entry buffer inside Ration so nobody can jump in from outside.
    b.flatPx(crowd(b.n, 0.5)).flat(1.5).mark(r('ration'));
    const rationX = b.x;
    b.sign(`EXACT FARE: ${n0} left • ${n1} right\n1 jump total!`, -0.2, 5.2);
    b.flat(4.5);

    // Left backstop wall above 2.1t (open doorway underneath so everybody walks straight in for 0 jumps).
    b.block(-0.8, 30, 0.8, 30 - up);
    const s0X = b.x;
    b.block(0, up, w0 / TILE, 0.4, true);
    b.add(Button, { x: s0X, y: b.y - upPx, w: w0, emits: r('s0'), need: n0, exact: true, until: r('done') });
    b.mark(r('s0'), w0 / 2).flatPx(w0);

    // 3.6t Center Throw Floor.
    b.mark(r('centerLeft')).mark(r('center'), 1.8 * TILE).sign('Throw friends up!\n(0 jumps)', 0.2, 4.8).flat(3.6).mark(r('centerRight'));

    // Right exact balcony S1 backed directly by the closed gate wall.
    const s1X = b.x;
    b.block(0, up, w1 / TILE, 0.4, true);
    b.add(Button, { x: s1X, y: b.y - upPx, w: w1, emits: r('s1'), need: n1, exact: true, until: r('done') });
    b.mark(r('s1'), w1 / 2).flatPx(w1);

    // Tall doorway (148px) so players on S1 (84px + 36px = 120px) walk straight right through when open.
    b.sign('All aboard!', -1.4, 4.6);
    b.block(0, 30, 0.8, 30 - doorH / TILE);
    b.add(Mover, { x: b.x, y: b.y - doorH, w: 32, h: doorH, dy: -doorH + 6, when: `${r('s0')} & ${r('s1')}`, stay: true, look: 'gate', speed: 380, returnSpeed: 260 });
    b.mark(r('gate'), 16).flat(0.8).flat(1.2);

    b.add(Ration, { x: rationX, y: b.y - 420, w: b.x - rationX, h: 420, jumps: 1, off: r('done') });
    arrival(b, r('done')).flat(1.5);
  },
  *solve(bot, r) {
    const n0 = Math.floor(bot.n / 2), n1 = Math.ceil(bot.n / 2);
    const rationX = bot.at(r('ration')), centerLeft = bot.at(r('centerLeft')), centerRight = bot.at(r('centerRight'));
    const centerMid = bot.at(r('center')), gateX = bot.at(r('gate'));
    const balconyY = bot.floorAt(r('center')) - Math.round(2.1 * TILE);
    const opened = () => gateOpened(bot, gateX);
    const onBalcony = (p: typeof bot.p) => p.grounded && p.body.bottom <= balconyY + 2;

    // Line up cleanly outside the Ration zone so any shuffles never spend the 1 rationed jump.
    yield* bot.lineUp(rationX - 30);

    // Walk inside the room with 0 jumps (never bot.go inside Ration!).
    const pickX = centerMid + 14;
    if (bot.role === 0) {
      yield* bot.walk(pickX);
    } else {
      yield* bot.idle(bot.role * 0.08);
      yield* bot.walk(centerLeft - 14 - (bot.role - 1) * 32);
    }
    yield* bot.sync();

    if (bot.role === 0) {
      // Thrower: grab and toss each teammate k = 1..n-1 onto S0 (left) or S1 (right) for 0 jumps!
      for (let k = 1; k < bot.n; k++) {
        const flyer = bot.w.players[bot.n - 1 - k], toLeft = k <= n0;
        while (!onBalcony(flyer)) {
          yield* bot.walk(pickX);
          yield* bot.until(() => flyer.grounded && Math.abs(flyer.body.cx - (pickX - 28)) < 10 && Math.abs(flyer.body.vx) < 15);
          bot.left = true; yield; bot.left = false;
          yield* bot.until(() => Math.abs(bot.b.vx) < 15);
          while (!bot.p.holding) {
            if (bot.p.facing > 0) { bot.left = true; yield; bot.left = false; }
            yield* bot.press();
            yield* bot.idle(0.15);
          }
          const launchX = toLeft ? centerLeft + 28 : centerRight - 28;
          yield* bot.walk(launchX);
          if (toLeft && bot.p.facing > 0) { bot.left = true; yield; bot.left = false; }
          if (!toLeft && bot.p.facing < 0) { bot.right = true; yield; bot.right = false; }
          yield* bot.until(() => Math.abs(bot.b.vx) < 18);
          yield* bot.press();
          yield* bot.idle(0.15);
          yield* bot.until(() => flyer.grounded && flyer.thrown <= 0);
          yield* bot.idle(0.15);
        }
      }
      // Spend the 1 shared jump to hop onto the left seat of S1!
      yield* bot.walk(centerRight - 16);
      yield* bot.until(() => Math.abs(bot.b.vx) < 15);
      yield* bot.hopTo(centerRight + 24);
      yield* bot.walk(bot.spread(r('s1'), 0, n1));
      yield* bot.until(opened);
    } else {
      const k = bot.role, toLeft = k <= n0;
      const seat = toLeft ? k - 1 : k - n0; // on S1, leave seat 0 (leftmost) open for the thrower's final jump
      const landX = toLeft ? bot.spread(r('s0'), seat, n0) : bot.spread(r('s1'), seat, n1);
      // Wait for earlier flyers to reach their balconies.
      yield* bot.until(() => {
        for (let j = 1; j < k; j++) if (!onBalcony(bot.w.players[bot.n - 1 - j])) return false;
        return true;
      });
      while (!onBalcony(bot.p)) {
        if (bot.p.heldBy) { yield; continue; }
        if (!bot.p.grounded) { bot.steer(toLeft ? -1 : 1); yield; continue; }
        yield* bot.walk(pickX - 28);
        yield* bot.until(() => bot.p.heldBy !== null || onBalcony(bot.p));
      }
      yield* bot.walk(landX);
      yield* bot.until(opened);
    }
    yield* bot.idle(0.45);
    // Walk straight right through the tall open gate to Arrival with 0 jumps!
    while (!bot.on(r('done'))) { bot.right = true; yield; }
    yield* bot.idle(0.2);
  },
});

/**
 * Dog Scales: exact weight scales asking for MORE weight than the players alone have, guarded by Toothed Overweight Slammers.
 * Lure Evil Levi onto his scale with a beach ball and boop him dizzy (weight 2!) while teammates balance the remaining scales.
 * 2-3p: 2 scales (Normal Evil Levi on S0 + S1, total n+2). 4-7p: 3 scales (Normal Levi on S0, players on S1, RC-Car Levi on S2, total n+4).
 */
export const dogScales = (): Room => ({
  lay(b, r) {
    const two = b.n < 4, players = dogPlayers(b.n);
    const needs = two ? [b.n, 2] : [players[0] + 2, players[1], players[2] + 2];
    const addSlammer = (x: number, w: number, over: string) =>
      b.add(Mover, { x: x + 4, y: b.y - 168, w: w - 8, h: 36, dy: 132, crush: true, speed: 240, returnSpeed: 340, when: over, look: 'gate' });

    b.flatPx(crowd(b.n, 0.5)).flat(1.4);
    b.sign('FETCH & BOOP!\nDizzy Levi = Weight 2!', -1.0, 4.8);
    b.mark(r('ball0')).add(Ball, { x: b.x, y: b.y, size: 28 }).flat(1.2);

    // S0 with Normal Evil Levi.
    const t0Start = b.x;
    const w0 = Math.max(100, players[0] * 36 + 56);
    b.flat(0.75);
    const s0X = b.x;
    b.sign('Good boy sits heavy', -0.4, 5.2);
    button(b, r('s0'), needs[0], { exact: true, linger: 0.45, overload: r('over0'), w: w0 });
    addSlammer(s0X, w0, r('over0'));
    b.flat(0.75);
    b.add(EvilLevi, { x: t0Start, to: b.x, y: b.y, lunge: false, speed: 70 });

    // S1 (player-only scale).
    b.flat(0.6);
    const w1 = (players[1] + 1) * 34 + 6;
    const s1X = b.x;
    button(b, r('s1'), needs[1], { exact: true, linger: 0.45, overload: r('over1'), w: w1 });
    addSlammer(s1X, w1, r('over1'));

    if (!two) {
      // Ball 1 + S2 with RC-Car Evil Levi (1.5t after S1 keeps S2 squad clear of S1 while staying well inside PACK!).
      b.flat(1.5).sign('TURBO DOG!\nBoop the RC car!', -0.4, 5.2).mark(r('ball1')).add(Ball, { x: b.x, y: b.y, size: 28 }).flat(0.75);
      const t2Start = b.x;
      const w2 = Math.max(104, players[2] * 36 + 60);
      b.flat(0.75);
      const s2X = b.x;
      button(b, r('s2'), needs[2], { exact: true, linger: 0.45, overload: r('over2'), w: w2 });
      addSlammer(s2X, w2, r('over2'));
      b.flat(0.75);
      b.add(EvilLevi, { x: t2Start, to: b.x, y: b.y, rc: true, lunge: false, speed: 105 });
    }

    b.flat(1.5);
    const expr = two ? `${r('s0')} & ${r('s1')}` : `${r('s0')} & ${r('s1')} & ${r('s2')}`;
    gate(b, expr, r('gate'), { stay: true }).flat(2);
  },
  *solve(bot, r) {
    const two = bot.n < 4, counts = dogPlayers(bot.n);
    const ball0X = bot.at(r('ball0')), s0X = bot.at(r('s0')), s1X = bot.at(r('s1')), gateX = bot.at(r('gate'));
    const w0Half = Math.max(100, counts[0] * 36 + 56) / 2;
    const w2Half = two ? 0 : Math.max(104, counts[2] * 36 + 60) / 2;
    const ball0 = ballNear(bot, ball0X);
    const dog0 = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && !e.props.rc && Math.abs((e.props.x + e.props.to) / 2 - s0X) < 16)!;
    const opened = () => gateOpened(bot, gateX);
    const dogParkedOn = (dog: EvilLevi, padX: number, padHalf: number) => dog.daze > 0 && Math.abs(dog.x - padX) < padHalf - 4;

    /** Lure `dog` onto `padX` using `ball` and boop him dizzy right on the pad, steering `bounceDir` off the boop. */
    function* lureAndBoop(ball: Ball, dog: EvilLevi, padX: number, padHalf: number, bounceDir: -1 | 1 = -1): Script {
      while (!opened() && !dogParkedOn(dog, padX, padHalf)) {
        if (dog.daze > 0) {
          const away = ball.props.x - 42;
          if (Math.abs(bot.b.cx - away) > 14 && bot.p.grounded) yield* bot.go(away, { tol: 10, max: 1.5 });
          yield; continue;
        }
        if (Math.abs(ball.skin.cx - padX) > 24) {
          yield* dribbleBallTo(bot, ball, padX, () => opened() || dogParkedOn(dog, padX, padHalf) || Math.abs(ball.skin.cx - padX) <= 20);
          continue;
        }
        // Wait for Evil Levi to finish fetching and STOP right under the ball before stomping him!
        if (dog.awake && Math.abs(dog.x - padX) < padHalf - 8 && Math.abs(dog.x - ball.skin.cx) <= 12) {
          yield* approachAndBoop(bot, dog, bounceDir);
          yield* bot.idle(0.1);
        }
        yield;
      }
    }

    yield* bot.lineUp(ball0X - 48);

    if (two) {
      // 2p: [0, 2] -> role 0 holds S1; role 1 lures & boops Levi on S0 and bounces right onto S1!
      // 3p: [1, 2] -> roles 0, 1 hold S1; role 2 lures & boops Levi on S0 then stays beside him on S0!
      const isS1 = bot.role < counts[1];
      if (isS1) {
        if (bot.n === 2 && bot.role === 1) {
          yield* bot.until(() => bot.w.players[1].body.cx > s0X + w0Half + 16);
          while (!opened()) {
            if (!dogParkedOn(dog0, s0X, w0Half)) {
              yield* lureAndBoop(ball0, dog0, s0X, w0Half, 1);
            } else {
              yield* bot.go(bot.spread(r('s1'), 0, 2), { tol: 8, max: 2 });
              yield* bot.until(() => opened() || !dogParkedOn(dog0, s0X, w0Half));
            }
          }
        } else {
          yield* bot.idle(bot.role * 0.35);
          yield* goPastBalls(bot, s1X - 24);
          const seat = bot.n === 2 ? 1 : bot.role;
          yield* bot.hold(bot.spread(r('s1'), seat, 2), opened);
        }
      } else {
        yield* bot.until(() => bot.w.players.every((p, i) => i === bot.slot || p.body.cx > s0X + w0Half + 16));
        while (!opened()) {
          if (!dogParkedOn(dog0, s0X, w0Half)) yield* lureAndBoop(ball0, dog0, s0X, w0Half, -1);
          else {
            const standX = clearStandX(s0X, w0Half, dog0.x, ball0.skin.cx, 0);
            if (Math.abs(bot.b.cx - standX) > 10) yield* bot.walk(standX);
            yield;
          }
        }
      }
      yield* bot.idle(0.35);
      return;
    }

    // 4-7p: 3 scales [p0, p1, p2] assigned back-to-front so frontmost go to S2, middle to S1, back to S0!
    const ball1X = bot.at(r('ball1')), s2X = bot.at(r('s2'));
    const ball1 = ballNear(bot, ball1X);
    const dog2 = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && !!e.props.rc && Math.abs((e.props.x + e.props.to) / 2 - s2X) < 16)!;
    let pad = 0, seat = bot.slot;
    while (seat >= counts[pad]) seat -= counts[pad++];

    if (pad === 2) {
      // S2 squad: when 2 players, frontmost (seat=1) runs past S2 to wait by the gate (zero Ball 1 blocking!);
      // back player (seat=0) dribbles Ball 1 onto S2 and boops RC-Car Levi!
      const isBooper = seat === 0;
      yield* bot.idle(bot.role * 0.3);
      if (!isBooper) {
        const waitX = gateX - 30;
        yield* goPastBalls(bot, ball1X + 42);
        yield* bot.go(waitX, { tol: 8, max: 5 });
        while (!opened()) {
          if (dogParkedOn(dog2, s2X, w2Half)) {
            const standX = Math.min(s2X + w2Half - 18, Math.max(s2X + 12, dog2.x + 34));
            if (Math.abs(bot.b.cx - standX) > 10) yield* bot.walk(standX);
          } else if (Math.abs(bot.b.cx - waitX) > 12) {
            yield* bot.go(waitX, { tol: 8, max: 2 });
          }
          yield;
        }
      } else {
        // Wait for front S2 partner (if any) to clear Ball 1 before approaching Ball 1!
        if (counts[2] > 1) yield* bot.until(() => bot.w.players[bot.slot + 1].body.cx > s2X + w2Half + 6);
        yield* goPastBalls(bot, ball1X - 36);
        while (!opened()) {
          if (!dogParkedOn(dog2, s2X, w2Half)) yield* lureAndBoop(ball1, dog2, s2X, w2Half, -1);
          else {
            const standX = counts[2] > 1
              ? Math.max(s2X - w2Half + 18, Math.min(s2X - 10, dog2.x - 34))
              : clearStandX(s2X, w2Half, dog2.x, ball1.skin.cx, 0);
            if (Math.abs(bot.b.cx - standX) > 10) yield* bot.walk(standX);
            yield;
          }
        }
      }
    } else if (pad === 1) {
      // S1 middle players: wait until ALL S2 players have cleared S1 before stepping onto S1!
      const w1Half = ((counts[1] + 1) * 34 + 6) / 2;
      yield* bot.until(() => bot.w.players.every((p, i) => i < counts[0] + counts[1] || p.body.cx > s1X + w1Half + 12));
      yield* bot.idle(seat * 0.35);
      yield* goPastBalls(bot, s1X - 24);
      yield* bot.hold(bot.spread(r('s1'), seat, counts[1]), opened);
    } else {
      // Step forward behind Ball 0 immediately so the hindmost player never pins the S2 squad at the PACK camera leash!
      const rearWait = ball0X - 46 - (counts[0] - 1 - seat) * 30;
      yield* bot.go(rearWait, { tol: 10, max: 3 });
      yield* bot.until(() => bot.w.players.every((p, i) => i < counts[0] || p.body.cx > s0X + w0Half + 16));
      const isBooper = seat === counts[0] - 1;
      if (isBooper) {
        while (!opened()) {
          if (!dogParkedOn(dog0, s0X, w0Half)) yield* lureAndBoop(ball0, dog0, s0X, w0Half, -1);
          else {
            const standX = clearStandX(s0X, w0Half, dog0.x, ball0.skin.cx, 0);
            if (Math.abs(bot.b.cx - standX) > 10) yield* bot.walk(standX);
            yield;
          }
        }
      } else {
        // Extra S0 partner: wait cleanly behind Ball 0's dribble runway (never blocking booper or kicking Ball 0 left!).
        const waitX = ball0X - 88;
        while (!opened()) {
          if (dogParkedOn(dog0, s0X, w0Half)) {
            const standX = clearStandX(s0X, w0Half, dog0.x, ball0.skin.cx, counts[0] - 1 - seat);
            if (Math.abs(bot.b.cx - standX) > 10) yield* bot.walk(standX);
          } else if (Math.abs(bot.b.cx - waitX) > 12) {
            yield* bot.go(waitX, { tol: 8, max: 2 });
          }
          yield;
        }
      }
    }
    yield* bot.idle(0.35);
  },
});

/**
 * Dog Hoist: an Icy Counterweight Plate + Evil Levi + Beach Ball feeding a precision Hoist.
 * The crew alone are 2 floors short of the Upper Ledge; lure and boop Evil Levi dizzy (weight 2!) on the slippery plate
 * to hit the exact floor and open the doorway without lifting the riders into the Overload Ceiling Laser!
 */
export const dogHoist = (): Room => {
  const STEP = 56;
  const split = (n: number) => {
    const riders = Math.max(1, Math.floor(n / 2)), crew = n - riders, target = crew + 2;
    return { riders, crew, target };
  };
  return {
    lay(b, r) {
      const { riders, crew, target } = split(b.n);
      const plateW = Math.max(112, crew * 36 + 64);
      const deckW = crowd(crew, 1.4);

      b.flatPx(crowd(b.n, 0.5)).flat(1.5);
      b.sign('DOG ELEVATOR\nBoop Levi onto the ice!', -1.0, 4.8);
      b.mark(r('ball')).add(Ball, { x: b.x, y: b.y, size: 28 }).flat(1.2);

      // Evil Levi patrol turf around the Icy Counterweight Plate.
      const turfStart = b.x;
      b.flat(1.0);
      const plateX = b.x;
      b.add(Ice, { x: plateX, y: b.y, w: plateW, slip: 0.09 });
      b.add(Button, { x: plateX, y: b.y, w: plateW, emits: r('exact'), need: target, exact: true, linger: 0.7, until: r('up') });
      b.mark(r('plate'), plateW / 2).gap(plateW / TILE);
      b.flat(1.0);
      b.add(EvilLevi, { x: turfStart, to: b.x, y: b.y, startX: turfStart + 22, lunge: false, speed: 70 });
      b.flat(1.5);

      // Hoist shaft & deck (shallow 24px recessed pocket under deck so nobody falls to their death when Levi lifts it!).
      b.sign(`FLOOR ${target} ONLY\nDon't hit the laser!`, -0.6, 4.4);
      b.block(0, -24 / TILE, (deckW + 4) / TILE, 22);
      b.add(Hoist, { x: b.x, y: b.y + 1, w: deckW, step: STEP, plateX, plateW, plateY: b.y, floors: target + 2, floor: target, auto: r('up'), need: crew });
      b.mark(r('deck'), deckW / 2).x += Math.round(deckW) + 4;

      // Upper Ledge at target * STEP with exact-gated Doorway, Overload Ceiling Laser, and latched `up` button.
      b.risePx(target * STEP);
      const doorH = 56;
      b.block(0, 31.4, 0.8, 30);
      b.add(Mover, { x: b.x, y: b.y - doorH, w: 32, h: doorH, dy: -doorH + 4, when: `${r('exact')} | ${r('up')}`, look: 'gate', speed: 380, returnSpeed: 260 });
      b.add(Laser, { x: b.x - 8, y: b.y - 62, aim: 'left', range: deckW + 8, off: r('up') });
      b.mark(r('ledge')).sign('WATCH YOUR HEAD!', -1.2, 3.2).flat(1.5);
      button(b, r('up'), riders, { latch: true }).sign('VIP Pent-hound!', -0.2, 3.4).flat(2);
    },
    *solve(bot, r) {
      const { riders, crew, target } = split(bot.n);
      const ballX = bot.at(r('ball')), plateX = bot.at(r('plate')), deckX = bot.at(r('deck')), upX = bot.at(r('up'));
      const low = bot.floorAt(r('plate')), ledgeY = low - target * STEP;
      const plateW = Math.max(112, crew * 36 + 64), deckW = crowd(crew, 1.4);
      const ball = ballNear(bot, ballX);
      const dog = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs((e.props.x + e.props.to) / 2 - plateX) < 16)!;
      const lift = bot.w.entities.find((e): e is Hoist => e instanceof Hoist && e.props.auto === r('up'))!;
      const dogOnPlate = () => dog.daze > 0 && Math.abs(dog.x - plateX) < plateW / 2 - 4;

      yield* bot.lineUp(ballX - 48);

      if (bot.role < riders) {
        // Riders: hop past Ball, walk cleanly to the shaft lip (`deckEdge - 28`), then step/hop ON TOP of the Hoist deck!
        const seat = riders - 1 - bot.role;
        yield* bot.idle(bot.role * 0.12);
        yield* goPastBalls(bot, ballX + 42);
        const rideSpot = bot.spread(r('deck'), seat, riders);
        const deckEdge = deckX - deckW / 2;
        yield* bot.go(deckEdge - 28, { tol: 10, max: 5 });
        while (!(bot.b.bottom <= ledgeY + 6 && bot.on(r('exact')))) {
          const onDeck = bot.b.cx > deckEdge + 6 && bot.b.cx < deckX + deckW / 2 - 6 && bot.b.bottom <= lift.deck.y + 4;
          if (onDeck) {
            // Already on the Hoist deck: ONLY walk (never jump into the Overload Ceiling Laser!), and step off heads!
            if (Math.abs(bot.b.cx - rideSpot) > 12) bot.steer(Math.sign(rideSpot - bot.b.cx));
            else if (bot.b.bottom < lift.deck.y - 6) bot.steer(bot.b.cx <= deckX ? 1 : -1);
            yield;
          } else if (bot.b.bottom > low + 2) {
            // Emergency pocket recovery if ever pushed under a raised deck.
            if (bot.b.cx > deckEdge + 18) { bot.left = true; yield; }
            else if (bot.p.grounded) {
              bot.jump = true; bot.left = true; yield;
              for (let k = 0; k < 28 && !(bot.p.grounded && bot.b.cx < deckEdge - 14); k++) {
                bot.jump = bot.b.vy < 0 && bot.b.bottom > low - 14;
                bot.left = true;
                yield;
              }
            } else { bot.left = true; yield; }
          } else if (lift.deck.y >= low - 4) {
            // Deck is flush with ground: walk straight onto our seat!
            bot.right = true; yield;
          } else if (lift.deck.y >= low - 75 && bot.p.grounded && bot.b.cx >= deckEdge - 48) {
            // Deck is 1 floor up (within easy jump reach): hop right onto the top of the deck!
            yield* bot.hopTo(rideSpot);
          } else if (Math.abs(bot.b.cx - (deckEdge - 24)) > 10) {
            yield* bot.go(deckEdge - 24, { tol: 8, max: 1.5 });
          } else {
            yield;
          }
        }
        yield* bot.idle(0.15);
        yield* bot.walk(bot.spread(r('up'), seat, riders));
        yield* bot.until(() => bot.on(r('up')));
        // Stay on the upper ledge until Crew have boarded the Hoist so we never leash them at PACK!
        yield* bot.until(() => bot.w.players.every((p) => p.body.cx > deckEdge - 16));
        yield* bot.idle(0.2);
        return;
      }

      // Crew: wait briefly for Riders in front to move past the ball, then hold left of the ball until ALL Riders are on the deck!
      const crewIdx = bot.role - riders; // 0 = frontmost crew member (booper)
      const crewWait = crewIdx === 0 ? ballX - 42 : ballX - 86 - (crewIdx - 1) * 32;
      const ridersReady = () => bot.w.players.every((p, i) => i < crew || (Math.abs(p.body.cx - deckX) < deckW / 2 - 12 && p.body.bottom <= lift.deck.y + 4));
      yield* bot.idle(0.5);
      while (!ridersReady()) {
        if (Math.abs(bot.b.cx - crewWait) > 16) yield* bot.go(crewWait, { tol: 10, max: 2 });
        else yield* bot.idle(0.05);
      }

      if (crewIdx === 0) {
        // Booper: dribble Ball onto plate, boop Evil Levi dizzy on the plate, then hold right beside him!
        while (!bot.on(r('up'))) {
          if (dog.daze > 0 && !dogOnPlate()) {
            const away = ballX - 42;
            if (Math.abs(bot.b.cx - away) > 14 && bot.p.grounded) yield* bot.go(away, { tol: 10, max: 1.5 });
            yield; continue;
          }
          if (!dogOnPlate()) {
            if (Math.abs(ball.skin.cx - plateX) > 28) {
              yield* dribbleBallTo(bot, ball, plateX, () => bot.on(r('up')) || dogOnPlate() || Math.abs(ball.skin.cx - plateX) <= 24);
              continue;
            }
            if (dog.awake && Math.abs(dog.x - plateX) < plateW / 2 - 8 && Math.abs(dog.x - ball.skin.cx) <= 12) {
              yield* approachAndBoop(bot, dog, -1);
              yield* bot.idle(0.1);
            }
            yield; continue;
          }
          // Keep standing clear of the ball (>= 38px) yet close to dazed Evil Levi so he stays dizzy until `up` latches!
          const standX = clearStandX(plateX, plateW / 2, dog.x, ball.skin.cx, 0);
          if (Math.abs(bot.b.cx - standX) > 10 || Math.abs(bot.b.vx) > 22) yield* iceMoveTo(bot, standX, 8, 90);
          else yield;
        }
      } else {
        // Rest of the crew: wait cleanly behind the booper's dribble runway until Evil Levi is booped!
        const waitX = ballX - 54 - crewIdx * 32;
        while (!bot.on(r('up'))) {
          if (dogOnPlate()) {
            const holdSpot = clearStandX(plateX, plateW / 2, dog.x, ball.skin.cx, crewIdx);
            if (Math.abs(bot.b.cx - holdSpot) > 10 || Math.abs(bot.b.vx) > 22) yield* iceMoveTo(bot, holdSpot, 8, 90);
            else yield;
          } else {
            if (Math.abs(bot.b.cx - waitX) > 14) yield* bot.go(waitX, { tol: 10, max: 2 });
            yield;
          }
        }
      }

      // `up` is latched! Wait for Hoist to descend to ground, then board and ride up!
      yield* bot.until(() => Math.abs(lift.deck.y - low) < 4);
      yield* bot.idle(crewIdx * 0.25);
      const deckSpot = bot.spread(r('deck'), crew - 1 - crewIdx, crew);
      while (bot.b.bottom > ledgeY + 6) {
        if (Math.abs(bot.b.cx - deckSpot) > 12) yield* bot.go(deckSpot, { tol: 8, max: 2 });
        else yield;
      }
      yield* bot.walk(upX + 20 - crewIdx * 8);
    },
  };
};
