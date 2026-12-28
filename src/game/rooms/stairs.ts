import { PLAYER, TILE } from '../core/constants.ts';
import type { Body } from '../core/body.ts';
import { Bramble } from '../entities/bramble.ts';
import { Key } from '../entities/key.ts';
import { crowd } from '../level/scale.ts';
import { loft } from './parts.ts';
import type { Bot, Script } from '../bots/bot.ts';
import type { Room } from './room.ts';

/** How tall each step is, from the edge of the pit back. With one person to run up them, that is everybody. */
const STEPS: Record<number, number[]> = { 2: [1], 3: [2], 4: [2, 1], 5: [3, 1], 6: [3, 2], 7: [3, 2, 1] };
const PITCH = PLAYER.w + 3;
/** In tiles, how wide the thing that hangs behind the stairs is. */
const PILLAR = 1.2;

/** Bots: jump from step to step until we stand on `top`, starting again from the floor whenever somebody lets us fall. */
export function* climb(bot: Bot, columns: () => Body[], floor: number, give: () => boolean): Script {
  const { p } = bot, on = (o: Body) => p.grounded && bot.b.bottom === o.y && Math.abs(bot.b.cx - o.cx) < 15;
  bot.perched = true;
  for (let tries = 0; tries < 12 && !give(); tries++) {
    const all = columns(), top = all[all.length - 1];
    if (on(top)) return;
    if (p.grounded && bot.b.bottom === floor) yield* bot.walk(all[0].cx - PLAYER.w - 14);
    // Where we came down may already be higher than the next step.
    const next = all.find((o) => o.y < bot.b.bottom - 4) ?? top;
    bot.jump = true; yield;
    for (let t = 0; t < 90 && (!p.grounded || bot.b.vy < 0 || t < 2); t++) {
      const d = next.cx - bot.b.cx;
      bot.jump = bot.b.vy < 0;
      if ((bot.b.bottom <= next.y + 2 || Math.abs(d) > PLAYER.w + 6) && Math.abs(d) > 3) bot.steer(Math.sign(d - bot.b.vx * 0.05));
      yield;
    }
    for (let k = 0; k < 14 && p.grounded && bot.b.bottom === next.y; k++) { const d = next.cx - bot.b.cx; if (Math.abs(d) > 3 && Math.abs(bot.b.vx) < 60) bot.steer(Math.sign(d)); yield; }
  }
}

/**
 * Stairs made of people. Stand on each other's heads at the edge of a pit, and somebody runs up everybody and leaps for
 * a ledge that no shorter stack can reach. The button up there sends a bridge back for the stairs.
 *
 * `toss`: the ledge is too far to jump to, so whoever is on top of the stairs throws the one who ran up them.
 * `bush`: there are thorns in front of the button, so it matters who runs.
 * `key`: puts the exit key up on the loft beside the button.
 */
export const humanStairs = ({ toss = false, bush = false, key = false }: { toss?: boolean; bush?: boolean; key?: boolean } = {}): Room => ({
  lay(b, r) {
    b.uses('stack');
    const steps = STEPS[Math.min(7, Math.max(2, b.n))], twoStepToss = toss && steps[0] === 2;
    const gap = toss ? (twoStepToss ? 4.7 : 4.4) : 2.2;
    const up = steps[0] * PLAYER.h + (toss ? (twoStepToss ? 62 : 50) : 66), wide = bush ? 6.2 : key ? 4.2 : 3;
    if (toss) b.uses('throw');
    b.flatPx(crowd(b.n) + 120 + steps.length * PITCH + PILLAR * TILE);
    // Behind the stairs hangs something too low to walk under with somebody who holds somebody. In front of it there is only
    // room for the stairs: a throw on top of a throw from there leaves the one in the middle over the pit.
    b.block(-(steps.length * PITCH + 60) / TILE - PILLAR, 30, PILLAR, 30 - 104 / TILE);
    loft(b, r, { gap, up, wide });
    if (key) b.add(Key, { x: b.x - wide * TILE + 56, y: b.y - up - 30 });
    if (bush) { b.block(2 - wide, up / TILE + 30, 1.6, 27); const x = b.x - (wide - 2) * TILE; b.mark(r('bush'), x - b.x).add(Bramble, { x: x + 2, y: b.y - up, w: 60, h: 120 }); }
    b.flat(3);
  },
  *solve(bot, r) {
    const steps = STEPS[bot.n], twoStepToss = toss && steps[0] === 2;
    const gap = toss ? (twoStepToss ? 4.7 : 4.4) : 2.2;
    const edge = bot.at(r('edge')), open = () => bot.on(r('open'));
    // Who goes where, in the order they climb: two of the tall one, the lower steps, then whoever needs those to get up.
    const spots = steps.flatMap((h, c) => Array.from({ length: h }, (_, k) => ({ c, k }))).sort((a, z) => +(a.k > 1) - +(z.k > 1));
    const x = (c: number) => edge - 16 - c * PITCH, line = yield* bot.decide(() => {
      // The runner goes last: whoever has the fire, if that is what it takes.
      const all = bot.mates.map((p) => p.slot).reverse(), hot = bush ? all.find((s) => bot.w.players[s].power === 'fire') : undefined;
      return hot === undefined ? all : [...all.filter((s) => s !== hot), hot];
    }), who = (i: number) => bot.w.players[line[i]];
    const floor = bot.floorAt(r('edge')), me = line.indexOf(bot.slot), back = edge - 90 - steps.length * PITCH - PILLAR * TILE;
    const set = (i: number) => { const b = who(i).body, s = spots[i]; return who(i).grounded && Math.abs(b.cx - x(s.c)) < 16 && b.bottom === floor - s.k * PLAYER.h; };
    const ready = () => spots.every((_, i) => i >= me || set(i));
    const top = (c: number, below = 9) => who(spots.reduce((best, s, i) => s.c === c && s.k < below && (best < 0 || s.k > spots[best].k) ? i : best, -1)).body;
    const runner = who(bot.n - 1), thrower = steps[0] - 1 ? spots.findIndex((s) => s.c === 0 && s.k === steps[0] - 1) : 0;
    yield* bot.lineUp(back, line);
    while (!open()) {
      if (me < spots.length && set(me)) {
        if (toss && me === thrower && runner.grounded && runner.body.bottom === bot.b.y && Math.abs(runner.body.cx - bot.b.cx) < 10 && Math.abs(runner.body.vx) < 5) {
          yield* bot.idle(0.4);
          if (bot.p.facing < 0) { bot.right = true; yield; continue; }
          yield* bot.press(); yield* bot.idle(0.15);
          if (bot.p.holding) yield* bot.press();
        }
        yield; continue;
      }
      yield* bot.go(back - Math.max(0, me - 1) * 34);
      yield* bot.until(() => ready() || open()); yield* bot.idle(0.25);
      if (open()) break;
      const spot = spots[me];
      if (spot && spot.k === 0) {
        yield* bot.go(x(spot.c), { tol: 3, max: 2.5 });
        // Somebody never got out of the way. Over them, then.
        if (Math.abs(bot.b.cx - x(spot.c)) > 6) yield* bot.hopTo(x(spot.c));
        continue;
      }
      const via = !spot || spot.k > 1 ? steps.map((_, c) => c).filter((c) => c > 0).reverse() : [];
      const columns = () => [...via.map((c) => top(c)), top(spot?.c ?? 0, spot?.k)];
      yield* climb(bot, columns, floor, open);
      if (spot || !(bot.p.grounded && bot.b.bottom === columns().at(-1)!.y)) continue;
      if (toss) {
        yield* bot.until(() => bot.p.heldBy !== null || bot.b.bottom === floor);
        yield* bot.until(() => bot.p.heldBy === null);
        while (!bot.p.grounded) { bot.right = true; yield; }
        if (bot.b.cx < edge + gap * TILE - 20) continue;
      } else { yield* bot.walk(top(0).cx + 8); yield* bot.leap(() => bot.b.cx > edge + gap * TILE + 10); }
      if (bush) {
        const at = bot.at(r('bush')), thorns = bot.w.entities.find((e): e is Bramble => e instanceof Bramble && Math.abs(e.props.x - at) < 4)!;
        yield* bot.walk(at - 30);
        while (!thorns.state.lit) { bot.right = true; yield; bot.right = false; yield* bot.press(); yield* bot.idle(0.5); }
        yield* bot.until(() => thorns.state.gone);
      }
      yield* bot.go(bot.at(r('open')));
    }
    yield* bot.idle(0.6 + me * 0.12);
    if (key && !bot.hasKey()) yield* bot.until(() => bot.doorOpen());
  },
});
