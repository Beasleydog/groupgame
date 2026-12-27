import { TILE } from '../core/constants.ts';
import { Ball } from '../entities/ball.ts';
import { Button } from '../entities/button.ts';
import { Coin } from '../entities/coin.ts';
import { Disco } from '../entities/disco.ts';
import { Jelly } from '../entities/jelly.ts';
import { Spring } from '../entities/spring.ts';
import type { LevelBuilder } from '../level/builder.ts';
import { crowd } from '../level/scale.ts';
import { trapdoor } from './parts.ts';
import type { Room } from './room.ts';

/** Things to mess about with. None of them can hurt anybody or hold anybody up. */
const TOYS = {
  /** Somewhere to pull faces. */
  disco: (b) => { const w = crowd(b.n, 2); b.flat(1).add(Disco, { x: b.x, y: b.y, w }).flatPx(w).flat(1); },
  /** A ball and a basket. */
  ball: (b) => {
    b.flat(1).block(0, 1, 0.5, 1).flat(4).add(Ball, { x: b.x, y: b.y }).flat(5);
    b.add(Ball, { x: b.x - 2 * TILE, y: b.y, size: 40, goal: { x: b.x + 10, y: b.y - 190, w: 74, h: 60 } }).flat(4).block(0, 1, 0.5, 1).flat(1.5);
  },
  /** Springs either side of a balcony, with something shiny over it. */
  bounce: (b) => {
    b.flat(2).add(Spring, { x: b.x, y: b.y, power: 900 }).flat(1.5).block(0, 3, 5, 0.4, true);
    for (let i = 0; i < 3; i++) b.add(Coin, { x: b.x + (1 + i * 1.5) * TILE, y: b.y - 5 * TILE });
    b.flat(8).add(Spring, { x: b.x, y: b.y, power: 900 }).flat(3);
  },
  /** A large pudding for the whole group. */
  jelly: (b) => { b.flat(1.5).add(Jelly, { x: b.x, y: b.y, w: 6 * TILE, pokes: 6, lift: 230 }).add(Coin, { x: b.x + 2 * TILE, y: b.y - 250 }).add(Coin, { x: b.x + 4 * TILE, y: b.y - 250 }).flat(7.5); },
  /** A red button that drops your friends down a very small hole, with a spring to get them out. */
  prank: (b, sig) => {
    b.flat(1).add(Button, { x: b.x, y: b.y, emits: sig, evil: true }).flat(2.5);
    const x = b.x; trapdoor(b, 5, sig);
    const end = b.x; b.x = x; b.rise(-2).flat(5).add(Spring, { x: x + 2 * TILE, y: b.y, power: 900 }).rise(2); b.x = end;
    b.flat(1.2).add(Button, { x: b.x, y: b.y, emits: sig, evil: true }).flat(2.5);
  },
} satisfies Record<string, (b: LevelBuilder, sig: string) => unknown>;
export type Toy = keyof typeof TOYS;

/**
 * A breather. Goes right after a checkpoint, when everybody has just got through something: nothing dangerous, floor
 * to bump into each other on, and a toy. Every level has at least one.
 */
export const hangout = (toy: Toy): Room => ({
  lay(b, r) { b.flat(1.5); TOYS[toy](b, r('oops')); b.mark(r('end'), -20); },
  *solve(bot, r) { yield* bot.idle(bot.role * 0.15); yield* bot.play(bot.at(r('end'))); yield* bot.go(bot.at(r('end')), { through: true }); },
});
