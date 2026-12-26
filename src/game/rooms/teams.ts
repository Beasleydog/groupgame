import { TILE } from '../core/constants.ts';
import type { Bot } from '../bots/bot.ts';
import { Escort } from '../entities/escort.ts';
import { Laser } from '../entities/laser.ts';
import { TeamBlock } from '../entities/team-block.ts';
import type { Team } from '../core/player.ts';
import { crowd } from '../level/scale.ts';
import { button } from './parts.ts';
import type { Room } from './room.ts';

/** How many are in team t, out of n. Sun always has at least as many as moon. */
const size = (n: number, t: Team) => (t === 0 ? Math.ceil(n / 2) : Math.floor(n / 2));
const place = (bot: Bot) => Math.floor(bot.slot / 2);
/** The front-most sun. */
const leadSun = (n: number) => (n % 2 ? n - 1 : n - 2);

/** Sun and moon two by two, each moon just ahead of the sun that carries it. */
const pairUp = (n: number) => Array.from({ length: n }, (_, i) => i).reverse();

/** Room to climb onto a partner without bumping the pair behind. */
const PAIR = 52;

/** Two sets of stepping stones, one for each team. */
export const teamSteps = (o: { count?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    const count = o.count ?? 3;
    if (o.sign) b.sign(o.sign, 0, 5);
    b.flat(4).mark(r('edge'));
    for (let i = 0; i < count; i++) {
      b.add(TeamBlock, { x: b.x + (1.6 + 4 * i) * TILE, y: b.y, w: 2 * TILE, h: 26, team: 0 });
      b.add(TeamBlock, { x: b.x + (2 + 4 * i) * TILE, y: b.y - 56, w: 2 * TILE, h: 26, team: 1 });
    }
    b.gap(4 * count + 1.6).flat(2);
  },
  *solve(bot, r) {
    const count = o.count ?? 3, { team } = bot.p, x0 = bot.at(r('edge'));
    yield* bot.lineUp(x0 - 10);
    yield* bot.idle(bot.role * 0.55);
    yield* bot.go(x0 - 10);
    for (let i = 0; i < count; i++) {
      const x = x0 + ((team ? 2 : 1.6) + 4 * i + 1) * TILE;
      yield* bot.hopTo(x); yield* bot.walk(x + 34);
    }
    yield* bot.hopTo(x0 + (4 * count + 2.4) * TILE);
  },
});

/** Walls that stop one team. The other goes ahead to open them, and then they swap. */
export const teamWalls = (o: { count?: number; sign?: string } = {}): Room => {
  const count = o.count ?? 2, blocked = (i: number) => (i % 2) as Team;
  return {
    lay(b, r) {
      if (o.sign) b.sign(o.sign, 0, 5);
      b.flat(2).flatPx(crowd(b.n));
      for (let i = 0; i < count; i++) {
        const t = blocked(i), need = size(b.n, t ? 0 : 1);
        b.block(0, 30, 0.8, 27);
        b.add(TeamBlock, { x: b.x + 1, y: b.y - 3 * TILE, w: 30, h: 3 * TILE, team: t, off: r(`open${i}`) });
        b.mark(r(`wall${i}`), 16).flat(2);
        button(b, r(`open${i}`), need, { latch: true }).flat(1.5).flatPx(crowd(b.n, 0) * (i + 1 < count ? 0.7 : 0.2));
      }
    },
    *solve(bot, r) {
      for (let i = 0; i < count; i++) {
        const t = blocked(i), open = () => bot.on(r(`open${i}`));
        if (bot.p.team === t) { yield* bot.go(bot.at(r(`wall${i}`)) - 40 - place(bot) * 33); yield* bot.until(open); }
        else yield* bot.hold(bot.spread(r(`open${i}`), place(bot), size(bot.n, bot.p.team)), open);
        yield* bot.idle(0.2);
      }
    },
  };
};

/** A long bridge only sun can walk on. Moon gets a lift. */
export const piggyback = (o: { tiles?: number; sign?: string } = {}): Room => {
  const front = (n: number, sun: number) => (leadSun(n) - sun) / 2;
  return {
    lay(b, r) {
      const tiles = o.tiles ?? 11;
      if (o.sign) b.sign(o.sign, 0, 5);
      b.flat(2).flatPx(size(b.n, 0) * 104 + 60).mark(r('edge'));
      b.add(Escort, { x: b.x + tiles * TILE / 2, y: b.y, mode: 'ride' });
      b.add(TeamBlock, { x: b.x, y: b.y, w: tiles * TILE, h: 28, team: 0 }).gap(tiles);
      b.mark(r('far')).flat(2).flatPx(size(b.n, 0) * 70);
    },
    *solve(bot, r) {
      const { n, slot } = bot, edge = bot.at(r('edge')), far = bot.at(r('far')), sun = bot.p.team === 0;
      const ride = sun ? slot : slot - 1;
      const carried = sun && slot + 1 < n;
      // Far enough apart that nobody lands on the wrong pair.
      yield* bot.lineUp(edge - 40, pairUp(n), PAIR);
      yield* bot.settle(); yield* bot.sync();
      if (!sun) yield* bot.mount(ride, 1); else yield* bot.idle(0.1);
      yield* bot.sync();
      if (sun) {
        yield* bot.idle(front(n, slot) * 0.2);
        const end = far + 40 + (size(n, 0) - 1 - front(n, slot)) * 62;
        yield* bot.go(end);
        if (carried) yield* bot.until(() => bot.w.physics.ridersOf(bot.b).length === 0);
      } else {
        yield* bot.until(() => bot.b.cx > far + 20 && Math.abs(bot.w.players[ride].body.vx) < 5);
      }
      yield* bot.idle(0.3 + (sun ? 0.5 : 0));
    },
  };
};

/** A long beam that sun can stand in and moon cannot. Moon walks in sun's shadow. */
export const bodyguard = (o: { tiles?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    const tiles = o.tiles ?? 13;
    if (o.sign) b.sign(o.sign, 0, 5.4);
    b.flat(2).flatPx(crowd(b.n, 3)).mark(r('edge'));
    b.add(Escort, { x: b.x + tiles * TILE / 2, y: b.y, mode: 'lead' }).flat(tiles);
    button(b, r('off'), b.n, { latch: true }).flat(1.2);
    b.block(0, 1.7, 1, 1.7).add(Laser, { x: b.x - 6, y: b.y - 20, aim: 'left', team: 0, range: b.x - 6 - (b.x - 1.2 * TILE - tiles * TILE - b.n * 36 - 8), off: r('off') }).flat(2);
  },
  *solve(bot, r) {
    const { n, slot } = bot, edge = bot.at(r('edge')), lead = leadSun(n);
    const order = pairUp(n).sort((a, b) => Math.floor(b / 2) - Math.floor(a / 2) || a - b), place = order.indexOf(slot);
    yield* bot.lineUp(edge - 60, order);
    if (slot === lead) yield* bot.go(edge - 30);
    yield* bot.settle(); yield* bot.sync();
    yield* bot.idle(place * 0.12);
    yield* bot.hold(bot.spread(r('off'), n - 1 - place), () => bot.on(r('off')));
    yield* bot.idle(0.2 + place * 0.1);
  },
});

/** Sun beams pouring from the ceiling. Moon needs an umbrella, and suns make good umbrellas. */
export const umbrella = (o: { count?: number; sign?: string } = {}): Room => {
  const count = o.count ?? 3;
  return {
    lay(b, r) {
      if (o.sign) b.sign(o.sign, 0, 5.4);
      b.flat(2).flatPx(size(b.n, 0) * 104 + 60).mark(r('edge'));
      b.add(Escort, { x: b.x + (1 + (count - 1) * 1.7) * TILE, y: b.y, mode: 'cover' });
      for (let i = 0; i < count; i++) b.flat(i ? 3.4 : 1).add(Laser, { x: b.x, y: b.y - 6 * TILE, aim: 'down', team: 0 });
      b.flat(1).mark(r('far')).flat(2).flatPx(size(b.n, 0) * 70);
    },
    *solve(bot, r) {
      const { n, slot } = bot, edge = bot.at(r('edge')), far = bot.at(r('far')), sun = bot.p.team === 0;
      const moon = sun ? slot + 1 : slot, spare = moon >= n;
      const pairs = size(n, 1), from = spare ? 0 : pairs - 1 - (moon - 1) / 2 + (n % 2);
      const end = far + 40 + (size(n, 0) - 1 - from) * 62;
      yield* bot.lineUp(edge - 60, pairUp(n), PAIR);
      yield* bot.settle(); yield* bot.sync();
      if (sun && !spare) yield* bot.mount(moon, -1); else yield* bot.idle(0.1);
      yield* bot.sync();
      if (sun && !spare) yield* bot.until(() => bot.b.cx > far + 20 && Math.abs(bot.w.players[moon].body.vx) < 5);
      else {
        yield* bot.idle(from * 0.25);
        yield* bot.go(end);
        if (!spare) yield* bot.until(() => bot.w.physics.ridersOf(bot.b).length === 0);
      }
      yield* bot.idle(0.3 + (sun ? 0 : 0.5));
    },
  };
};
