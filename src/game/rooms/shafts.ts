import { TILE } from '../core/constants.ts';
import type { LevelBuilder } from '../level/builder.ts';
import { Button } from '../entities/button.ts';
import { FlipBlock, Flipper } from '../entities/flip.ts';
import { Spikes } from '../entities/spikes.ts';
import { TeamBlock } from '../entities/team-block.ts';
import type { Team } from '../core/player.ts';
import { crowd } from '../level/scale.ts';
import type { Room } from './room.ts';

/** How far down one shaft can go: the cliff on the left is only so deep. */
const DEEPEST = 20;

/**
 * Turns the way ahead downwards. `inside` fills the shaft: it gets the cursor at the top left and
 * must not move it. Leaves the cursor on the floor at the bottom, with a way out to the right.
 */
function sink(b: LevelBuilder, w: number, depth: number, inside: () => void) {
  if (depth > DEEPEST) throw new Error('a shaft can only be ' + DEEPEST + ' tiles deep');
  inside();
  // The right-hand wall stops 3 tiles above the bottom.
  b.block(w / TILE, 9, 1, 9 + depth - 3);
  b.rise(-depth).flatPx(w).flat(3);
}

/** Down through floors that swap once everyone has jumped. Everybody drops together, or lands on each other. */
export const flipDrop = (o: { floors?: number; sign?: string } = {}): Room => {
  const floors = o.floors ?? 4, GAP = 4;
  return {
    lay(b, r) {
      const w = crowd(b.n, 4), on = r('flip');
      if (o.sign) b.sign(o.sign, 0, 5);
      b.flat(4).mark(r('shaft'), w / 2);
      sink(b, w, floors * GAP, () => {
        b.add(Flipper, { x: b.x, y: b.y - 170, w, h: floors * GAP * TILE + 180, need: b.n, emits: on });
        for (let i = 0; i < floors; i++) b.add(FlipBlock, { x: b.x + 1, y: b.y + i * GAP * TILE, w: w - 2, h: 22, when: i % 2 ? on : `!${on}`, tone: i % 2 ? 1 : 0 });
      });
      b.mark(r('out'));
    },
    *solve(bot, r) {
      const bottom = bot.floorAt(r('shaft')) + floors * GAP * TILE;
      yield* bot.go(bot.spread(r('shaft')));
      while (!(yield* bot.agree(() => bot.mates.every((p) => p.body.bottom >= bottom - 2)))) {
        yield* bot.walk(bot.spread(r('shaft')));
        yield* bot.settle(); yield* bot.sync();
        yield* bot.hop(); // Even early arrivals can vote from the bottom.
        yield* bot.idle(0.5); yield* bot.settle();
      }
    },
  };
};

/**
 * Floors that hold one team and let the other fall through. Whoever fell opens the floor for the
 * ones above, who fall past them to do the same.
 */
export const sieve = (o: { floors?: number; sign?: string } = {}): Room => {
  const floors = o.floors ?? 3, GAP = 5, held = (i: number) => (i % 2) as Team;
  return {
    lay(b, r) {
      const seats = Math.ceil(b.n / 2) * 40 + 40, w = seats * 2 + 90;
      if (o.sign) b.sign(o.sign, 0, 5);
      b.flat(4).mark(r('shaft'), w / 2).mark(r('left'), seats / 2).mark(r('right'), w - seats / 2);
      sink(b, w, floors * GAP, () => {
        for (let i = 0; i < floors; i++) {
          const y = b.y + i * GAP * TILE;
          b.add(TeamBlock, { x: b.x + 1, y, w: w - 2, h: 28, team: held(i), off: r(`open${i}`) });
          // Its plate is one floor down, on the side of whoever fell through.
          const moon = held(i) === 0, side = moon ? 20 : w - seats;
          b.add(Button, { x: b.x + side, y: y + GAP * TILE, w: seats - 20, emits: r(`open${i}`), need: moon ? Math.floor(b.n / 2) : Math.ceil(b.n / 2), latch: true });
        }
      });
    },
    *solve(bot, r) {
      const { team } = bot.p, seat = Math.floor(bot.slot / 2) - (Math.ceil(bot.n / 2) - 1) / 2;
      const x = () => bot.at(team === 1 ? r('left') : r('right')) + seat * 40;
      const last = bot.floorAt(r('shaft')) + floors * GAP * TILE;
      // Fall when you can, then stand on your own side until everybody is down.
      while (bot.w.players.some((p) => p.present && p.body.bottom < last - 2)) {
        const d = x() - bot.b.cx;
        if (Math.abs(d) > 4 && !(Math.abs(d) < 24 && Math.abs(bot.b.vx) > 90)) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.sync();
    },
  };
};
/**
 * Zigzag down a shaft. Every ledge is safe near its lip and spiked by the wall, so run off one too
 * fast and you overshoot the next.
 */
export const slalom = (o: { ledges?: number; sign?: string } = {}): Room => {
  const ledges = o.ledges ?? 3, GAP = 5, WIDE = 11, REACH = 6, SAFE = 3.1;
  return {
    lay(b, r) {
      if (o.sign) b.sign(o.sign, 0, 5);
      b.flat(4).mark(r('lip'));
      sink(b, WIDE * TILE, (ledges + 1) * GAP - 1, () => {
        for (let i = 0; i < ledges; i++) {
          const right = i % 2 === 0, x = right ? WIDE - REACH : 0, down = (i + 1) * GAP - 1, spiky = REACH - SAFE;
          b.block(x, -down, REACH, 0.7);
          b.add(Spikes, { x: b.x + (right ? WIDE - spiky : 0) * TILE, y: b.y + down * TILE - 22, w: spiky * TILE });
        }
        // The first step off is onto a small shelf, so nobody has to run and jump into the dark.
        b.block(0, 0, REACH - 1.6, 0.6);
      });
    },
    *solve(bot, r) {
      const y0 = bot.floorAt(r('lip')), x0 = bot.at(r('lip')), y = (i: number) => y0 + ((i + 1) * GAP - 1) * TILE;
      yield* bot.lineUp(x0 - 40);
      // Or if somebody has already pushed us off.
      yield* bot.until(() => bot.b.bottom > y0 + 40 || bot.w.players.every((p, i) => i <= bot.slot || p.body.bottom > y(0) - 2));
      for (let i = 0; i <= ledges; i++) {
        const right = i % 2 === 0, s = right ? 1 : -1;
        while (bot.p.grounded) { bot.steer(s); yield; }
        const x = x0 + (right ? WIDE - REACH + 1.4 : REACH - 1.4) * TILE;
        while (!bot.p.grounded) {
          const d = x - bot.b.cx - bot.b.vx * 0.12;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        // On somebody's head is not on the ledge.
        if (bot.b.bottom < y(i) - 4) i--;
      }
      yield* bot.go(x0 + (WIDE + 1) * TILE - bot.role * 20, { through: true });
      // Running on would drag the screen away from whoever is still zigzagging.
      yield* bot.sync();
    },
  };
};

/**
 * A ladder where every rung is for one team. Sun and moon climb side by side, then meet on one ledge.
 */
export const rungs = (o: { count?: number; sign?: string } = {}): Room => {
  const count = o.count ?? 5, UP = 1.95, RUNG = 2.6;
  return {
    lay(b, r) {
      if (o.sign) b.sign(o.sign, 0, 4.4).flat(4);
      b.flat(2).mark(r('foot'));
      const w = 4 * RUNG;
      for (let i = 0; i < count; i++) for (const team of [0, 1] as Team[]) {
        const x = team * 2 * RUNG + ((i + team) % 2) * RUNG;
        b.add(TeamBlock, { x: b.x + x * TILE + 4, y: b.y - (i + 1) * UP * TILE, w: RUNG * TILE - 8, h: 24, team });
      }
      // Both ladders end under one shared floor.
      b.block(0, (count + 1) * UP, w, 0.45, true);
      b.flat(w).rise((count + 1) * UP);
      b.mark(r('top')).flat(2);
    },
    *solve(bot, r) {
      const { team } = bot.p, place = Math.floor(bot.role / 2), y0 = bot.floorAt(r('foot'));
      const x = (i: number) => bot.at(r('foot')) + (team * 2 + ((i + team) % 2) + 0.5) * RUNG * TILE;
      yield* bot.go(bot.at(r('foot')) - 20 - bot.role * 33);
      const mates = bot.w.players.filter((p) => p.team === team && p.slot > bot.slot);
      yield* bot.until(() => mates.every((p) => p.body.cx > bot.at(r('top')) - 6 || p.body.bottom < y0 - 2.5 * UP * TILE));
      yield* bot.idle(0.1 + place * 0.1);
      yield* bot.go(x(1), { tol: 10 });
      // Always from where we really are: a neighbour's elbow can cost a rung.
      for (;;) {
        const i = Math.round((y0 - bot.b.bottom) / (UP * TILE));
        if (i >= count) break;
        if (i === 0) yield* bot.walk(x(1));
        yield* bot.hopTo(x(i)); yield;
      }
      yield* bot.hopTo(bot.b.cx);
      yield* bot.go(bot.at(r('top')) + 60 + bot.slot * 20, { through: true });
      yield* bot.sync();
    },
  };
};
