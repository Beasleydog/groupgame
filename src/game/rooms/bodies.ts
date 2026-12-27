// What a snack does to one of you, put to use on the rest of you.
import { TILE } from '../core/constants.ts';
import { Bramble } from '../entities/bramble.ts';
import { Hat } from '../entities/hat.ts';
import { Hoist } from '../entities/hoist.ts';
import { Magpie } from '../entities/magpie.ts';
import { Plate } from '../entities/snack.ts';
import { Spikes } from '../entities/spikes.ts';
import { crowd } from '../level/scale.ts';
import { eatAt } from './carries.ts';
import { sail, stepOff } from './flights.ts';
import { loft } from './parts.ts';
import { tied } from './rules.ts';
import type { Room } from './room.ts';

/** How high a tunnel only a pea fits through is. */
const HOLE = 26;

/**
 * Spikes much too wide for anybody, under a ceiling, and cake for half of you. Whoever eats it walks across up there, and
 * the rest dangle from them. `roped`: people are tied together already.
 */
export const ceilingWalk = (o: { roped?: boolean } = {}): Room => {
  const PIT = 9, HIGH = 4.5, STEP = 37;
  const walk: Room = {
    lay(b, r) {
      b.uses('snack').uses('rope');
      const from = b.x, { n } = b;
      b.flat(2).flatPx(n * STEP).mark(r('edge'), -30);
      // One for every second person on the rope, and no seconds until the first has worn off.
      for (let s = 1; s < n; s += 2) b.add(Plate, { x: b.x - 30 - (n - 1 - s) * STEP + 17, y: b.y, kind: 'cake', every: 13 });
      b.add(Spikes, { x: b.x, y: b.y + 72, w: PIT * TILE }).block(0, -94 / TILE, PIT, 8).gap(PIT);
      b.rise(-0.5).flatPx(n * STEP).flat(3).mark(r('far'), -40).flat(1);
      const len = (b.x - from) / TILE;
      b.block(-len, HIGH + 2.5, len, 3).block(-len, HIGH - 0.3, 0.5, 1).block(-0.5, HIGH - 0.3, 0.5, 1).flat(2);
    },
    *solve(bot, r) {
      const seat = (bot.n - 1 - bot.slot) * STEP, x = bot.at(r('edge')) - seat, up = (s: number) => s % 2 === 1, { players } = bot.w;
      yield* bot.lineUp(bot.at(r('edge')), undefined, STEP);
      if (up(bot.slot)) { yield* eatAt(bot, x + 17); }
      yield* bot.until(() => players.every((p, s) => !up(s) || (p.upside && p.grounded))); yield* bot.idle(0.2);
      while (bot.b.cx < bot.at(r('far')) - seat * 0.9) { bot.right = true; yield; }
      yield* bot.until(() => players.every((p) => !p.snack && p.grounded && p.body.cx > bot.at(r('far')) - bot.n * STEP - 40));
      yield* bot.sync();
    },
  };
  return o.roped ? walk : tied([walk]);
};

/**
 * One floor up for everything standing on the plate, and the hole in the wall is two floors higher than there are of you.
 * So somebody gets heavier, and somebody else gets small enough for the hole.
 */
export const heavyLift = (): Room => {
  const FLOOR = 55, floorFor = (n: number) => n + 1;
  return {
    lay(b, r) {
      const { n } = b, at = floorFor(n), plateW = (n - 1) * 34 + 60, deckW = 64;
      b.flatPx(crowd(n)).mark(r('bun')).add(Plate, { x: b.x, y: b.y, kind: 'bun' }).flat(1.6);
      const plateX = b.x;
      b.mark(r('plate'), plateW / 2).flatPx(plateW).flat(1.6).mark(r('pea')).add(Plate, { x: b.x, y: b.y, kind: 'pea' }).flat(1.8);
      b.add(Hoist, { x: b.x, y: b.y + 1, w: deckW, step: FLOOR, plateX, plateW, plateY: b.y, floors: at + 2, floor: at }).mark(r('deck'), deckW / 2);
      b.block(0, -23 / TILE, deckW / TILE, 8).x += deckW;
      b.block(0, at * FLOOR / TILE + 30, 0.4, 30 - HOLE / TILE);
      loft(b, r, { gap: 0, up: at * FLOOR, wide: 4 }).flat(3);
    },
    *solve(bot, r) {
      const open = () => bot.on(r('open')), floor = bot.floorAt(r('plate')), top = floor - floorFor(bot.n) * FLOOR, deck = bot.at(r('deck')), rider = bot.w.players[bot.n - 1];
      const aboard = () => rider.grounded && Math.abs(rider.body.cx - deck) < 14, spot = bot.at(r('plate')) + (bot.role - 1 - (bot.n - 2) / 2) * -33;
      yield* bot.lineUp(bot.at(r('bun')) - 40);
      while (!open()) {
        if (bot.role === 0) {
          yield* eatAt(bot, bot.at(r('pea')));
          while (bot.p.snack && !aboard() && bot.b.cx < deck) { if (bot.b.cx < deck - 5) bot.right = true; yield; }
          yield* bot.until(() => bot.b.bottom <= top + 1 || !bot.p.snack);
          while (bot.p.snack && !open()) { bot.right = true; yield; }
          if (!open()) yield* bot.go(bot.at(r('pea')) - 60, { max: 4 });
        } else {
          yield* bot.until(() => aboard() || open());
          if (bot.role === 1) yield* eatAt(bot, bot.at(r('bun')));
          yield* bot.hold(spot, () => open() || (bot.role === 1 && !bot.p.snack));
        }
        yield;
      }
      yield* bot.until(() => bot.role === 0 || !bot.p.snack); yield* bot.idle(0.6 + bot.role * 0.1);
      if (bot.role === 0) yield* stepOff(bot, bot.at(r('loft')) + 4 * TILE + 20);
    },
  };
};

/**
 * Thorns up on a ledge, behind a hole only a pea fits through, and that needs a lift from somebody. The fire is down here.
 * There is somebody who takes hats up there all day long, for nothing.
 */
export const hatMail = (): Room => {
  const UP = 136;
  return {
    lay(b, r) {
      b.uses('stack');
      b.flat(2).mark(r('hat')).add(Hat, { x: b.x, y: b.y, kind: 'fire' }).flat(2.5).flatPx(crowd(b.n));
      const reach = b.x; b.mark(r('pea')).add(Plate, { x: b.x, y: b.y, kind: 'pea' }).flat(4.5);
      const x = b.x, y = b.y - UP, nest = x + 3 * TILE, bush = x + 4.6 * TILE;
      b.block(1, UP / TILE + 3, 0.4, 3 - HOLE / TILE).block(4.6, UP / TILE + 30, 1.6, 27);
      b.add(Hat, { x: nest, y, kind: 'fire', bare: true }).add(Magpie, { x: nest, y, reach: nest - reach + 30 }).add(Bramble, { x: bush + 2, y, w: 60, h: 120 });
      b.mark(r('nest'), nest - x).mark(r('bush'), bush - x);
      loft(b, r, { gap: 0, up: UP, wide: 8.4 }).flat(3);
    },
    *solve(bot, r) {
      const open = () => bot.on(r('open')), loftX = bot.at(r('loft')), top = bot.floorAt(r('loft')) - UP, { players } = bot.w, step = players[bot.n - 2], nestX = bot.at(r('nest'));
      const bird = bot.w.entities.find((e): e is Magpie => e instanceof Magpie && e.props.x === nestX)!, nest = bot.w.entities.find((e): e is Hat => e instanceof Hat && e.props.x === nestX)!;
      const thorns = bot.w.entities.find((e): e is Bramble => e instanceof Bramble && e.props.x === bot.at(r('bush')) + 2)!, face = function* () { while (bot.p.facing < 0) { bot.right = true; yield; } };
      if (bot.slot === 0) {
        const x = bot.at(r('hat')), stand = bot.w.entities.find((e): e is Hat => e instanceof Hat && e.props.x === x)!;
        while (stand.state.has) { yield* bot.go(x - 16, { max: 5 }); yield* face(); yield* bot.press(); yield* bot.idle(0.2); }
        // Post it.
        while (bot.p.power) { bot.right = bot.b.cx < bot.at(r('pea')) + 20; yield; }
      }
      // Everybody comes along, or the edge of the screen holds the postman back.
      else yield* bot.go(bot.at(r('hat')) - 50 - bot.role * 32, { max: 8 });
      yield* bot.until(() => bird.state.full);
      if (bot.role === 1) yield* bot.hold(loftX - 18, open);
      else if (bot.role) yield* bot.hold(bot.at(r('pea')) - 20 - bot.role * 32, open);
      else while (!open()) {
        if (bot.b.bottom > top) {
          yield* eatAt(bot, bot.at(r('pea')));
          yield* bot.until(() => step.grounded && Math.abs(step.body.cx - loftX + 18) < 9);
          yield* bot.mount(step.slot); bot.jump = true; yield; while (bot.b.vy < 0) { bot.jump = bot.right = true; yield; } yield* sail(bot);
          yield; continue;
        }
        while (bot.b.cx < nestX - 14 && bot.b.bottom <= top) { bot.right = true; yield; }
        while (!bot.p.power && nest.state.has) { yield* face(); yield* bot.press(); yield* bot.idle(0.2); }
        while (bot.b.right < bot.at(r('bush')) - 6) { bot.right = true; yield; }
        while (!thorns.state.lit) { yield* face(); yield* bot.press(); yield* bot.idle(0.5); }
        yield* bot.until(() => thorns.state.gone);
        yield* bot.go(bot.at(r('open')), { max: 5 });
        yield;
      }
      yield* bot.until(() => !bot.p.snack); yield* bot.idle(0.4 + bot.role * 0.12);
      if (!bot.role) yield* bot.go(loftX + 10.4 * TILE, { max: 5 });
    },
  };
};
