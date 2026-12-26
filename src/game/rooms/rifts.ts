import type { Bot, Script } from '../bots/bot.ts';
import type { Dim } from '../core/body.ts';
import { TILE } from '../core/constants.ts';
import { CodeLock, RUNE_W } from '../entities/code-lock.ts';
import { Mirage, Slab } from '../entities/mirage.ts';
import { Mover } from '../entities/mover.ts';
import { Rift } from '../entities/rift.ts';
import { LevelBuilder } from '../level/builder.ts';
import { crowd } from '../level/scale.ts';
import { button } from './parts.ts';
import type { Ref, Room } from './room.ts';

const away = (n: number) => Math.floor(n / 2), side = (n: number, d: Dim) => (d ? away(n) : n - away(n));
const pad = (n: number) => crowd(n - away(n), 1);

/** One stretch of a split level. Both dimensions are laid in the same space, so it has one width. */
export interface Stretch {
  /** How far it moves things along, and up. */
  width(n: number): number;
  rise?(n: number): number;
  lay?(b: LevelBuilder, d: Dim, r: Ref): void;
  /** For things that are in both dimensions at once. */
  both?(b: LevelBuilder, r: Ref): void;
  /** `place`: this bot's number on its own side. */
  solve(bot: Bot, d: Dim, place: number, r: Ref): Script;
}

const LONG = 9;
export type Obstacle = 'gate' | 'bridge' | 'spikes' | 'wall';

/** Something in dimension d's way that only a button in the other one can clear. */
export const blocked = (d: Dim, kind: Obstacle): Stretch => ({
  width: (n) => pad(n) + LONG * TILE,
  lay(b, here, r) {
    const when = r('clear');
    if (here !== d) { button(b, when, side(b.n, here), { latch: true, w: pad(b.n) }).flat(LONG); return; }
    b.flatPx(pad(b.n));
    if (kind === 'gate') {
      b.flat(3).block(0, 30, 0.8, 27).add(Mover, { x: b.x, y: b.y - 120, w: 32, h: 120, dy: -114, when, stay: true, look: 'gate', speed: 380 }).flat(LONG - 3);
    } else if (kind === 'bridge') {
      const w = 5.5 * TILE;
      b.flat(1).add(Mover, { x: b.x - w, y: b.y + 1, w, h: 22, dx: w, when, stay: true, slick: true, look: 'platform', speed: 420 }).gap(5.5).flat(LONG - 6.5);
    } else if (kind === 'spikes') b.flat(1).spikes(5, when).flat(LONG - 6);
    else b.flat(2.5).add(Mover, { x: b.x + 1, y: b.y - 200, w: 2 * TILE - 2, h: 240, dy: 201, when, stay: true, look: 'floor', speed: 260 }).flat(LONG - 2.5);
  },
  *solve(bot, d, place, r) {
    yield* bot.hold(bot.spread(r('clear'), place, bot.n), () => bot.on(r('clear')));
    yield* bot.idle(0.9);
  },
});

/**
 * Stepping stones, half of them fake. Dimension `d` cannot tell which; the other one can, and is
 * not in a position to point. `path`: u or d for each column, up or down.
 */
export const mirages = (d: Dim, path = 'duudu'): Stretch => {
  const W = 2, GAP = 1.2, UP = 1.7;
  const x = (i: number) => 1.2 + i * (W + GAP), wide = 1.2 + path.length * (W + GAP) + 2;
  return {
    width: (n) => (wide + 3) * TILE + pad(n),
    lay(b, here) {
      if (here === d) [...path].forEach((p, i) => b.add(Mirage, { x: b.x + (2 + x(i)) * TILE, y: b.y - (p === 'u' ? 0 : UP) * TILE, w: W * TILE, h: 24 }));
      b.flat(2).gap(wide - 2).flat(3).flatPx(pad(b.n));
    },
    both(b, r) {
      b.mark(r('start'));
      [...path].forEach((p, i) => b.add(Slab, { x: b.x + (2 + x(i)) * TILE, y: b.y - (p === 'u' ? UP : 0) * TILE, w: W * TILE, h: 24 }));
    },
    *solve(bot, here, place, r) {
      yield* bot.lineUp(bot.at(r('start')) + 40);
      yield* bot.idle((bot.n - 1 - place) * 1.4);
      for (let i = 0; i < path.length; i++) {
        yield* bot.walk(bot.at(r('start')) + (i ? 2 + x(i - 1) + W : 2) * TILE - 8);
        yield* bot.hopTo(bot.at(r('start')) + (2 + x(i) + W / 2) * TILE);
      }
      yield* bot.walk(bot.at(r('start')) + (wide - 2) * TILE - 8);
      yield* bot.hopTo(bot.at(r('start')) + (wide + 0.6) * TILE);
    },
  };
};

/** A code lock with two of its blocks in each dimension. */
export const splitCode = (): Stretch => {
  const at = (n: number, i: number) => pad(n) + (0.5 + i * 2.6) * TILE;
  const width = (n: number) => pad(n) + 14 * TILE;
  return {
    width,
    lay(b, _d, r) {
      b.flatPx(pad(b.n) + 11.5 * TILE).block(0, 30, 0.8, 27);
      b.add(Mover, { x: b.x, y: b.y - 120, w: 32, h: 120, dy: -114, when: r('code'), stay: true, look: 'gate', speed: 380 }).flat(2.5);
    },
    both(b, r) {
      b.add(CodeLock, { xs: [0, 1, 2, 3].map((i) => b.x + at(b.n, i)), y: b.y - 86, zone: { x: b.x, w: width(b.n) - 2.5 * TILE }, length: Math.max(4, b.n), emits: r('code'), dims: [0, 1, 0, 1] });
      for (let i = 0; i < 4; i++) b.mark(r(`rune${i}`), at(b.n, i) + RUNE_W / 2);
    },
    *solve(bot, d, place, r) {
      const lock = bot.w.entities.find((e): e is CodeLock => e instanceof CodeLock && e.props.emits === r('code'))!;
      if (place > 0) yield* bot.go(bot.at(r('rune0')) - 60 - place * 33);
      else while (!lock.state.done) {
        const next = lock.code[lock.at];
        if (next % 2 === d) { yield* bot.go(bot.at(r(`rune${next}`)), { tol: 9 }); yield* bot.until(() => lock.armed); yield* bot.hop(); yield* bot.idle(0.15); } else yield;
      }
      yield* bot.until(() => bot.on(r('code')));
      yield* bot.idle(0.5);
    },
  };
};

/** How much ground a room covers for n people, found by laying it somewhere it will not be seen. */
function measure(room: Room, n: number) {
  const b = new LevelBuilder(n);
  room.lay(b, (s) => s);
  return { x: b.x, up: -b.y };
}

/**
 * Any room at all, in both dimensions at once. The halves cannot touch, but they share the floor,
 * the drum, the bomb, the big guy: whatever the room is about, they still have to do it together.
 */
export const shared = (room: Room): Stretch => ({
  width: (n) => measure(room, n).x,
  rise: (n) => measure(room, n).up,
  both: (b, r) => room.lay(b, r),
  *solve(bot, _d, _place, r) {
    const { squad } = bot;
    bot.squad = null;
    yield* room.solve?.(bot, r) ?? [];
    bot.squad = squad;
  },
});

/**
 * A different room for each side, in the same place at the same time. Both must climb the same
 * distance. For rooms where people are interchangeable: they are told only about their own side.
 */
export const apiece = (here: Room, there: Room): Stretch => {
  const rooms = [here, there];
  const sizes = (n: number) => rooms.map((room, d) => measure(room, side(n, d as Dim)));
  return {
    width: (n) => Math.max(...sizes(n).map((s) => s.x)),
    rise(n) {
      const [a, c] = sizes(n);
      if (a.up !== c.up) throw new Error('both sides of a rift have to end at the same height');
      return a.up;
    },
    lay(b, d, r) {
      const all = this.width(b.n), x = b.x, n = side(b.n, d);
      b.n = n;
      rooms[d].lay(b, (s) => r(`${d}/${s}`));
      if (b.x < x + all) b.flatPx(x + all - b.x);
    },
    *solve(bot, d, _place, r) { yield* rooms[d].solve?.(bot, (s) => r(`${d}/${s}`)) ?? []; },
  };
};

/**
 * Half the group steps through a rift into another dimension, and the screen splits in two. They
 * share the place but not the ground, and each side needs the other. One rift at the end joins
 * them up again.
 */
export const rift = (stretches: Stretch[], o: { sign?: string } = {}): Room => {
  const name = (r: Ref, i: number): Ref => (s) => r(`${i}/${s}`);
  return {
    lay(b, r) {
      const n = b.n;
      if (o.sign) b.sign(o.sign, 0, 6.4);
      b.flat(6).flatPx(crowd(n, 1)).block(0, 2, 4, 0.45, true);
      b.mark(r('rift'), 2 * TILE).add(Rift, { x: b.x + 2 * TILE, y: b.y - 2 * TILE, to: 1, room: away(n) }).flat(6).flatPx(side(n, 0) * 33).mark(r('split'));
      stretches.forEach((s, i) => {
        const { x, y } = b;
        s.both?.(b, name(r, i));
        b.x = x; b.y = y;
        for (const d of [0, 1] as Dim[]) b.inDim(d, () => s.lay?.(b, d, name(r, i)));
        b.x += Math.round(s.width(n)); b.y -= Math.round(s.rise?.(n) ?? 0);
        b.mark(r(`after${i}`));
      });
      b.flat(1).add(Rift, { x: b.x, y: b.y, to: 0, h: 150 }).mark(r('home')).flat(2.5);
    },
    *solve(bot, r) {
      const { n, slot } = bot, d = (slot % 2) as Dim, place = Math.floor(slot / 2);
      if (d) {
        // The others go past underneath first, so none of them hops in by accident.
        yield* bot.go(bot.at(r('rift')) - 260 - (away(n) - 1 - place) * 33);
        yield* bot.until(() => bot.w.players.every((p) => p.slot % 2 || p.body.cx > bot.at(r('rift')) + 60));
        yield* bot.go(bot.at(r('rift')) - 50 + place * 4);
        while (bot.b.dim === 0) yield* bot.hopTo(bot.at(r('rift')));
        yield* bot.go(bot.at(r('split')) - 30, { through: true });
      } else {
        yield* bot.go(bot.at(r('split')) - 40 - (side(n, 0) - 1 - place) * 33);
        yield* bot.until(() => bot.w.players.filter((p) => p.body.dim === 1).length === away(n));
      }
      bot.squad = bot.w.players.map((p) => p.slot).filter((k) => k % 2 === d);
      for (let i = 0; i < stretches.length; i++) {
        yield* bot.sync(true);
        yield* stretches[i].solve(bot, d, place, name(r, i));
        yield* bot.go(bot.at(r(`after${i}`)) + 20 - (bot.n - 1 - place) * 33);
        yield* bot.lineUp(bot.at(r(`after${i}`)) + 20);
      }
      bot.squad = null;
      yield* bot.go(bot.at(r('home')) + 50 + slot * 6, { through: true });
    },
  };
};
