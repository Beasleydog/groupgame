/** Puzzles made of nothing but bodies: heads to stand on, people to throw, and holes to fall into. */
import { PLAYER, TILE } from '../core/constants.ts';
import { crowd } from '../level/scale.ts';
import { button, loft } from './parts.ts';
import { climb } from './stairs.ts';
import { softPit } from './throws.ts';
import type { Bot, Script } from '../bots/bot.ts';
import type { Player } from '../core/player.ts';
import type { Room } from './room.ts';

const HEAD = PLAYER.h, WIDE = PLAYER.w;

/** Bots: tiny steps, for standing on the last few pixels of something. */
function* creep(bot: Bot, x: number, tol = 1, max = 2.5): Script {
  bot.perched = true;
  for (let t = 0; t < max * 60; t++) {
    const d = x - bot.b.x, v = bot.b.vx;
    if (Math.abs(d) <= tol && Math.abs(v) < 1) return;
    // Where we would slide to if we let go now.
    const rest = d - (v * Math.abs(v)) / 6000;
    if (Math.abs(rest) > tol && Math.abs(v) < (Math.abs(d) > 24 ? 240 : 50)) bot.steer(Math.sign(rest));
    yield;
  }
}

// --- 1. overhang stairs ----------------------------------------------------------------------------------------------

/** How many people the stairs are made of. Everybody else has to get up them. */
const HANGERS: Record<number, number> = { 2: 1, 3: 2, 4: 3, 5: 4, 6: 4, 7: 5 };
/** How far each one hangs out over the one below. A single pixel of foot is enough, so there is a little to spare. */
const HANG = 22;
/** Head room under the first bit of roof: enough to hop on somebody's head, not enough to throw anybody. */
const LOW = 80;

function overhang(n: number, toss: boolean) {
  const k = HANGERS[Math.min(7, Math.max(2, n))];
  if (toss) return { k, up: k * HEAD + 62, gap: k * HANG + 180, clear: k * HANG - 33 };
  // One head is not much higher than a plain jump, so with two people the ledge is a little higher for its stairs.
  return { k, up: k * HEAD + (k > 1 ? 62 : 76), gap: k > 1 ? k * 20 + 142 : 140, clear: k * HANG - (k > 1 ? 11 : 14) };
}

/**
 * Overhang stairs. The way up is out over the pit: everybody hangs off the edge of the head below, each further out,
 * and whoever is left runs up them and leaps. The roof has the same steps upside down. A tower that goes straight up
 * runs into it, and so does anybody thrown from the edge.
 *
 * `toss`: too far to leap, so whoever hangs furthest out has to throw them.
 */
export const overhangStairs = ({ toss = false }: { toss?: boolean } = {}): Room => ({
  lay(b, r) {
    b.uses('stack');
    if (toss) b.uses('throw');
    const { k, up, gap, clear } = overhang(b.n, toss), runway = crowd(b.n) + 190, need = b.n - k;
    b.flat(1).flatPx(runway);
    // Roof, from the back to the front, each bit one head higher and one hang further out.
    const from = (i: number) => (i ? HANG * i - 44 : -runway), to = (i: number) => (i < k - 1 ? from(i + 1) : clear);
    for (let i = 0; i < k; i++) { const h = 1100 - i * HEAD; b.block(from(i) / TILE, (LOW + i * HEAD + h) / TILE, (to(i) - from(i)) / TILE, h / TILE); }
    loft(b, r, { gap: gap / TILE, up, wide: 3 + need, need });
    b.flat(3);
  },
  *solve(bot, r) {
    const { k, gap, clear } = overhang(bot.n, toss), edge = bot.at(r('edge')), floor = bot.floorAt(r('edge')), open = () => bot.on(r('open'));
    const line = yield* bot.decide(() => bot.mates.map((p) => p.slot).reverse()), me = line.indexOf(bot.slot), who = (i: number) => bot.w.players[line[i]];
    const x = (i: number) => edge - WIDE + HANG * (i + 1), level = (p: Player) => Math.round((floor - p.body.bottom) / HEAD);
    const set = (i: number) => who(i).grounded && level(who(i)) === i && Math.abs(who(i).body.x - x(i)) < 4;
    const up = (i: number) => who(i).grounded && who(i).body.x > edge + gap - WIDE;
    const ready = () => line.every((_, i) => i >= me || (i < k ? set(i) : up(i)));
    const goal = Math.min(me, k), home = edge - 130 - me * 34;
    yield* bot.lineUp(edge - 90, line);
    while (!open()) {
      if (me < k && set(me)) {
        bot.perched = true;
        const flyer = toss && me === k - 1 ? line.findIndex((_, i) => i >= k && level(who(i)) === k && who(i).grounded && Math.abs(who(i).body.vx) < 5 && Math.abs(who(i).body.cx - bot.b.cx) < 14) : -1;
        if (flyer >= 0) {
          yield* bot.idle(0.4);
          // Turning round without taking a step.
          if (bot.p.facing > 0) { yield* bot.press(); yield* bot.idle(0.2); if (bot.p.holding) yield* bot.press(); }
          else { bot.right = true; yield; }
        }
        yield; continue;
      }
      if (me >= k && up(me)) { yield* bot.hold(bot.spread(r('open'), bot.n - 1 - me, bot.n - k), open); break; }
      if (level(bot.p) === 0 && !ready()) { yield* bot.go(home, { max: 3 }); yield* bot.until(() => ready() || open()); yield* bot.idle(0.3); continue; }
      // One head at a time: up close behind whoever stands on this one, and hop.
      const at = level(bot.p);
      if (at < goal) {
        const next = who(at)?.body;
        if (!next) { yield; continue; }
        yield* creep(bot, next.x - WIDE - 3);
        bot.jump = true; yield;
        while (!bot.p.grounded || bot.b.vy < 0) { bot.jump = bot.b.vy < 0; if (bot.b.bottom <= next.y && bot.b.x < next.x - 14) bot.right = true; yield; }
        continue;
      }
      if (me < k) { yield* creep(bot, x(me)); continue; }
      if (toss) {
        if (!who(k - 1)) { yield; continue; }
        yield* creep(bot, who(k - 1).body.x);
        yield* bot.until(() => bot.p.heldBy !== null || level(bot.p) !== k);
        yield* bot.until(() => bot.p.heldBy === null);
        while (!bot.p.grounded) { bot.right = true; yield; }
        continue;
      }
      yield* creep(bot, who(k - 1).body.x - 14); yield* bot.idle(0.25);
      while (bot.b.x < edge + clear + 3 && bot.p.grounded) { bot.right = true; yield; }
      yield* bot.leap(() => bot.p.grounded);
    }
    bot.perched = false;
    yield* bot.idle(0.9 + (me < k ? k - me : bot.n - me) * 0.1);
  },
});

// --- 2. leap and launch ----------------------------------------------------------------------------------------------

/** How many fly. With an odd number of people, the last to throw climbs out of the pit and does it again. */
const flights = (n: number) => Math.max(1, Math.ceil(n / 2));
/** In tiles. A throw from the edge falls into it, and so does one by somebody who only walks off. */
const LEAP_GAP = 7.9, LEAP_GAP_UP = 6.6;

/**
 * Leap and launch. Too wide for a throw from the ground: whoever throws has to jump off the edge with their friend
 * and let go in the air. They come down somewhere soft, with steps back. Half the group has to get over, so the next two go.
 * `up`: the far side is this many tiles higher.
 */
export const leapLaunch = ({ up = 0 }: { up?: number } = {}): Room => ({
  lay(b, r) {
    b.uses('throw');
    const need = flights(b.n);
    b.flatPx(crowd(b.n)).flat(3.4).mark(r('edge'));
    softPit(b, r('over'), up ? LEAP_GAP_UP : LEAP_GAP);
    if (up) b.rise(up);
    b.mark(r('far')).flat(1.6);
    button(b, r('over'), need, { latch: true });
    b.flat(1.6);
  },
  *solve(bot, r) {
    const edge = bot.at(r('edge')), floor = bot.floorAt(r('edge')), far = bot.at(r('far')), over = () => bot.on(r('over')), need = flights(bot.n);
    const line = yield* bot.decide(() => bot.mates.map((p) => p.slot).reverse()), me = line.indexOf(bot.slot), who = (i: number) => bot.w.players[line[i]];
    const pair = me >> 1, flies = me % 2 === 0;
    const across = (i: number) => who(i).grounded && who(i).body.right > far;
    const back = (i: number) => who(i).grounded && who(i).body.bottom === floor && who(i).body.right <= edge + 20;
    const turn = () => Array.from({ length: pair }, (_, i) => i).every((i) => across(i * 2) && who(i * 2 + 1).grounded);
    const home = edge - 180 - me * 34, last = edge - 250;
    yield* bot.lineUp(edge - 180, line);
    while (!over()) {
      if (flies) {
        if (across(me)) { yield* bot.hold(bot.spread(r('over'), need - 1 - pair, need), over); break; }
        yield* bot.go(home);
        // Left over: come forward once the others are gone, or the screen would not reach from here to the far side.
        if (me && me === bot.n - 1) { yield* bot.until(() => across(me - 2) && who(me - 1).grounded); yield* bot.go(last, { tol: 4 }); }
        yield* bot.until(() => bot.p.heldBy !== null || over());
        yield* bot.until(() => bot.p.heldBy === null);
        while (!bot.p.grounded) { bot.right = bot.b.right < far + 50; yield; }
      } else {
        yield* bot.go(home);
        const friend = who(me - 1);
        yield* bot.until(() => over() || (turn() && back(me - 1) && Math.abs(friend.body.vx) < 5 && Math.abs(friend.body.cx - (home + 34)) < 12));
        yield* carryOff(bot, edge, 9);
        yield* bot.until(() => bot.p.grounded && friend.grounded);
        if (!across(me - 1)) continue;
        // Somebody is left over, behind us: go back for them. Otherwise stay down here, away from the steps; the floor will come up.
        if (me !== bot.n - 2) yield* bot.go(edge + 3.4 * TILE + pair * 34, { max: 3 });
        while (me === bot.n - 2 && !over() && !across(me + 1)) {
          // Up to them in two goes, or we would hop over their head.
          yield* bot.go(last + 74, { tol: 5, max: 5 }); yield* bot.go(last + 33, { tol: 4, max: 1 });
          if (!back(me + 1) || Math.abs(who(me + 1).body.cx - last) > 12) { yield* bot.idle(0.2); continue; }
          yield* carryOff(bot, edge, 9, -1);
          yield* bot.until(() => bot.p.grounded && who(me + 1).grounded);
        }
        yield* bot.until(over); break;
      }
    }
    // The floor comes up with whoever is on it.
    yield* bot.idle(2.4 + me * 0.1);
  },
});

/** Bots: pick up whoever is next to us on side `s`, run, jump off at `edge` and throw `wait` ticks later. */
function* carryOff(bot: Bot, edge: number, wait: number, s = 1): Script {
  for (let t = 0; t < 6 || bot.p.facing !== s; t++) { if (t < 2 || bot.p.facing !== s) bot.steer(s); yield; }
  for (let k = 0; k < 20 && !bot.p.holding; k++) { yield* bot.press(); yield* bot.idle(0.1); }
  if (!bot.p.holding) return;
  while (bot.b.x < edge - 14) { bot.right = true; yield; }
  bot.jump = bot.right = true; yield;
  for (let t = 0; t < wait; t++) { bot.jump = bot.right = true; yield; }
  bot.right = true; bot.action = true; yield; yield;
}

// --- 3. rocket stages ------------------------------------------------------------------------------------------------

/** People in the rocket, and how high the ledge is. Above what a tower of everybody with a throw or a jump on top gets to. */
const ROCKET: Record<number, [stages: number, up: number]> = { 2: [2, 140], 3: [3, 232], 4: [3, 240], 5: [4, 325], 6: [4, 330], 7: [4, 346] };
const TALL: Record<number, [stages: number, up: number]> = { ...ROCKET, 4: [4, 330] };

/**
 * Rocket stages. Pick up somebody who is holding somebody. Jump and throw them, and they throw theirs at the top of that,
 * and so on, up to a ledge that no tower gets near. From six people up, two have to get there.
 * `tall`: four people make one rocket of four. `pit`: the ledge is across a soft pit as well, so they fly out over nothing.
 */
export const rocketStages = ({ tall = false, pit = false }: { tall?: boolean; pit?: boolean } = {}): Room => {
  const wide = (n: number) => (n < 3 ? 3.2 : 4.4);
  const plan = (n: number) => (tall ? TALL : ROCKET)[Math.min(7, Math.max(2, n))], crew = (n: number) => (n > 5 ? 2 : 1);
  return {
    lay(b, r) {
      b.uses('throw').uses('stack');
      const [, up] = plan(b.n), need = crew(b.n);
      b.flatPx(crowd(b.n)).flat(7);
      loft(b, r, { gap: 0, up, wide: 4 + need, need, pit: pit ? () => softPit(b, r('open'), wide(b.n)) : undefined });
      b.flat(3);
    },
    *solve(bot, r) {
      const [stages, up] = plan(bot.n), need = crew(bot.n), wall = bot.at(r('loft')), floor = bot.floorAt(r('edge')), open = () => bot.on(r('open'));
      const line = yield* bot.decide(() => bot.mates.map((p) => p.slot).reverse()), me = line.indexOf(bot.slot), who = (i: number) => bot.w.players[line[i]];
      const landed = (i: number) => who(i).grounded && who(i).body.bottom <= floor - up && who(i).body.right > wall;
      // Far enough back for the last of them to come down on the ledge instead of under it.
      const pad = wall - (stages === 2 ? 150 : stages === 3 ? 270 : 330), home = pad + 34 - me * 34;
      for (let go = 0; go < need && !open(); go++) {
        // Whoever goes up is in front; the ones who already went are not there to help.
        const rocket = Array.from({ length: stages }, (_, i) => go + i), place = rocket.indexOf(me);
        if (me < go) { yield* bot.hold(bot.spread(r('open'), need - 1 - me, need), open); break; }
        while (!landed(go) && !open()) {
          if (place < 0) { yield* bot.go(home - 60, { max: 4 }); yield* bot.until(() => landed(go) || open()); break; }
          const still = () => rocket.every((i) => who(i).grounded && Math.abs(who(i).body.vx) < 5 && who(i).body.bottom === floor && !who(i).heldBy);
          const spot = (i: number) => pad + 34 * (stages - 1 - rocket.indexOf(i));
          const begun = () => landed(go) || bot.p.heldBy !== null || (place > 0 && !!who(rocket[place - 1]).holding);
          // Out of order, in a heap or a step too far: keep shuffling until everybody is where they start from.
          while (!begun() && !(still() && rocket.every((i) => Math.abs(who(i).body.cx - spot(i)) < 7))) { yield* bot.go(spot(me), { tol: 3, max: 1.5 }); yield* bot.idle(0.1); }
          if (landed(go)) break;
          if (place > 0) {
            const friend = who(rocket[place - 1]);
            yield* bot.until(() => landed(go) || place === 1 || !!friend.holding); yield* bot.idle(0.2);
            for (let t = 0; t < 4 || bot.p.facing < 0; t++) { bot.right = bot.p.facing < 0 || t < 1; yield; }
            for (let k = 0; k < 12 && !bot.p.holding; k++) { yield* bot.press(); yield* bot.idle(0.1); }
          }
          if (place === stages - 1) {
            yield* bot.idle(0.3);
            bot.jump = true; yield;
            for (let t = 0; t < 7; t++) { bot.jump = true; yield; }
            yield* bot.press();
          } else {
            yield* bot.until(() => bot.p.heldBy !== null);
            yield* bot.until(() => bot.p.heldBy === null);
            if (place > 0) { yield* bot.until(() => bot.b.vy > -60 || bot.p.grounded); if (bot.p.holding) yield* bot.press(); }
            else while (!bot.p.grounded) { bot.right = true; yield; }
          }
          yield* bot.until(() => bot.p.grounded);
          yield* bot.until(() => rocket.every((i) => who(i).grounded));
          yield* bot.idle(0.2);
        }
        if (me === go) { yield* bot.hold(bot.spread(r('open'), need - 1 - me, need), open); break; }
      }
      yield* bot.until(open);
      // The floor comes up with whoever fell in.
      if (pit && me >= need) yield* bot.idle(2.4);
      // Too far down for `go`, which does not know that nobody gets hurt falling.
      while (bot.b.bottom < floor) { bot.right = true; yield; }
      yield* bot.idle(0.5 + me * 0.1);
    },
  };
};

// --- 4. stairs into a leap -------------------------------------------------------------------------------------------

/** Columns of people from the edge back. Two are left: one who is thrown and one who throws. */
const RUNG: Record<number, number[]> = { 2: [], 3: [1], 4: [1, 1], 5: [2, 1], 6: [2, 1, 1], 7: [3, 2] };
const PITCH = WIDE + 3, STAIR_GAP = 4.6;

/**
 * Stairs into a leap. Two people go up the human stairs. At the top one picks up the other, jumps off, and throws them
 * from up there: only that is high enough and far enough. Everybody who misses comes down somewhere soft.
 */
export const stairLeap = (): Room => ({
  lay(b, r) {
    b.uses('stack').uses('throw');
    const up = (RUNG[Math.min(7, Math.max(2, b.n))][0] ?? 0) * HEAD + 132;
    b.flatPx(crowd(b.n)).flat(3.6);
    loft(b, r, { gap: STAIR_GAP, up, wide: 3.4, pit: () => softPit(b, r('open'), STAIR_GAP) });
    b.flat(3);
  },
  *solve(bot, r) {
    const steps = RUNG[bot.n], high = steps[0] ?? 0, edge = bot.at(r('edge')), floor = bot.floorAt(r('edge')), open = () => bot.on(r('open'));
    const line = yield* bot.decide(() => bot.mates.map((p) => p.slot).reverse()), me = line.indexOf(bot.slot), who = (i: number) => bot.w.players[line[i]];
    const spots = steps.flatMap((h, c) => Array.from({ length: h }, (_, k) => ({ c, k }))).sort((a, z) => +(a.k > 1) - +(z.k > 1));
    const cx = (c: number) => edge - 15 - c * PITCH, set = (i: number) => who(i).grounded && Math.abs(who(i).body.cx - cx(spots[i].c)) < 16 && who(i).body.bottom === floor - spots[i].k * HEAD;
    const thrower = bot.n - 2, flyer = bot.n - 1, all = () => spots.every((_, i) => set(i));
    const top = (c: number, below = 9) => who(spots.reduce((best, s, i) => s.c === c && s.k < below && (best < 0 || s.k > spots[best].k) ? i : best, -1)).body;
    const onTop = (p: Player, h: number) => p.grounded && p.body.bottom === floor - h * HEAD && p.body.right > edge - 34;
    const back = edge - 60 - steps.length * PITCH, home = back - Math.max(0, me - 1) * 34;
    yield* bot.lineUp(edge - 60, line);
    while (!open()) {
      if (me < spots.length && set(me)) { bot.perched = true; yield; continue; }
      if (me === flyer && bot.p.grounded && bot.b.right > edge + STAIR_GAP * TILE) { yield* bot.go(bot.at(r('open'))); continue; }
      yield* bot.go(home, { max: 5 });
      const ready = () => (me < spots.length ? spots.every((_, i) => i >= me || set(i)) : all() && (me === thrower || onTop(who(thrower), high)));
      yield* bot.until(() => ready() || open()); yield* bot.idle(0.25);
      if (open()) break;
      const spot = spots[me];
      if (spot && spot.k === 0) { yield* bot.go(cx(spot.c), { tol: 3, max: 2.5 }); if (Math.abs(bot.b.cx - cx(spot.c)) > 6) yield* bot.hopTo(cx(spot.c)); continue; }
      const via = !spot || spot.k > 1 ? steps.map((_, c) => c).filter((c) => c > 0).reverse() : [], first = high ? () => top(spot?.c ?? 0, spot?.k) : () => who(thrower).body;
      const columns = () => [...via.map((c) => top(c)), ...(me === flyer && high ? [who(thrower).body] : [first()])];
      if (me === thrower && !high) yield* bot.go(edge - 40, { tol: 3 });
      else yield* climb(bot, columns, floor, open);
      if (me === thrower && onTop(bot.p, high)) {
        bot.perched = true;
        yield* bot.until(() => open() || !onTop(bot.p, high) || (onTop(who(flyer), high + 1) && Math.abs(who(flyer).body.vx) < 5));
        if (!onTop(who(flyer), high + 1)) continue;
        yield* bot.idle(0.35);
        while (bot.p.facing < 0) { bot.right = true; yield; }
        yield* bot.press(); yield* bot.idle(0.2);
        if (!bot.p.holding) continue;
        yield* creep(bot, edge - 38);
        for (let t = 0; t < 40 && bot.p.grounded && bot.b.x < edge - (high ? 6 : 14); t++) { bot.right = true; yield; }
        for (let t = 0; t < 9; t++) { bot.jump = bot.right = true; yield; }
        bot.right = true; bot.action = true; yield; yield;
        yield* bot.until(() => bot.p.grounded);
        yield* bot.until(() => open() || who(flyer).grounded);
      } else if (me === flyer && onTop(bot.p, high + 1)) {
        bot.perched = true;
        yield* bot.until(() => bot.p.heldBy !== null || !onTop(bot.p, high + 1));
        yield* bot.until(() => bot.p.heldBy === null);
        while (!bot.p.grounded) { bot.right = true; yield; }
      }
    }
    bot.perched = false;
    yield* bot.idle(2.4 + me * 0.12);
  },
});
