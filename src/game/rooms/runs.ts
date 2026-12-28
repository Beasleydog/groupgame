import { TILE } from '../core/constants.ts';
import { Conveyor } from '../entities/conveyor.ts';
import { Crumble } from '../entities/crumble.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Grump } from '../entities/grump.ts';
import { Ice } from '../entities/ice.ts';
import { Laser } from '../entities/laser.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { Popper } from '../entities/popper.ts';
import { Spitter } from '../entities/spitter.ts';
import { Stomper } from '../entities/stomper.ts';
import type { LevelBuilder } from '../level/builder.ts';
import { crowd, lerpN } from '../level/scale.ts';
import type { Room } from './room.ts';

/** Everybody has to fit in on the far side, or the last one is left standing under it. */
const under = (b: LevelBuilder) => b.flat(lerpN(b.n, 1.5, 6)).add(Stomper, { x: b.x, y: b.y }).flat(3).flatPx(crowd(b.n));

/**
 * Things in the way, each a few tiles long and good next to any other. Every one starts and ends on solid ground.
 * A new hazard gets a line here, and then every level can have it.
 */
export const PARTS = {
  /** A hole. */
  gap: (b) => b.gap(2.5).flat(3),
  wide: (b) => b.gap(3.3).flat(3),
  spikes: (b) => b.spikes(2).flat(3),
  /** Two holes with a thin bit in between. */
  perch: (b) => b.gap(2.3).flat(lerpN(b.n, 1.6, 3.4)).gap(2.3).flat(3),
  up: (b) => b.rise(1.6).flat(3),
  down: (b) => b.rise(-1.6).flat(3),
  /** Up, and then something waiting at the top. */
  ledge: (b) => b.rise(1.8).flat(2.4).add(Grump, { x: b.x, to: b.x + 4.5 * TILE, y: b.y }).flat(4.5).flat(0.8).rise(-1.8).flat(lerpN(b.n, 2.5, 4)),
  grump: (b) => b.flat(1).add(Grump, { x: b.x, to: b.x + 5 * TILE, y: b.y }).flat(5).flat(1.5),
  /** Two on the same beat, at different speeds. */
  grumps: (b) => b.flat(1).add(Grump, { x: b.x, to: b.x + 5 * TILE, y: b.y }).flat(5.5).add(Grump, { x: b.x, to: b.x + 5 * TILE, y: b.y, speed: 78 }).flat(5).flat(1.5),
  /** Evil Levi: curly black doodle that lunges when you enter his turf; boop his head to make him sit. */
  levi: (b) => b.flat(1).add(EvilLevi, { x: b.x, to: b.x + 6 * TILE, y: b.y }).flat(6).flat(1.5),
  /** Two Evil Levis patrolling back-to-back. */
  levis: (b) => b.flat(1).add(EvilLevi, { x: b.x, to: b.x + 5.5 * TILE, y: b.y }).flat(6).add(EvilLevi, { x: b.x, to: b.x + 5.5 * TILE, y: b.y, speed: 84 }).flat(5.5).flat(1.5),
  /** Evil Levi tearing around in his red remote-control car. */
  rclevi: (b) => b.flat(1.5).add(EvilLevi, { x: b.x, to: b.x + 7.5 * TILE, y: b.y, rc: true }).flat(7.5).flat(1.5),
  /** Sleeping Evil Levi: sneak past on tiptoe, because jumping wakes him furious. */
  sleeplevi: (b) => b.flat(1.5).add(EvilLevi, { x: b.x, to: b.x + 6 * TILE, y: b.y, sleep: true }).flat(6).flat(1.5),
  popper: (b) => b.gap(1.25).add(Popper, { x: b.x, y: b.y, phase: b.x / 400 }).gap(1.25).flat(3),
  /** Two in a row, half a beat apart. */
  poppers: (b) => b.gap(1.25).add(Popper, { x: b.x, y: b.y }).gap(1.25).flat(3.5).gap(1.25).add(Popper, { x: b.x, y: b.y, phase: 1.4 }).gap(1.25).flat(3),
  stomper: (b) => under(b),
  /** The way out from under the first is in under the second. */
  stompers: (b) => under(under(b)),
  crumble: (b) => b.gap(1.5).add(Crumble, { x: b.x, y: b.y, w: 110, delay: lerpN(b.n, 0.9, 3), back: 1.4 }).gap(2.75).gap(1.5).flat(3),
  beam: (b) => b.flat(1).add(Laser, { x: b.x + 40, y: b.y - 6 * TILE, aim: 'down', on: 1.1, pause: lerpN(b.n, 1.6, 2.2), phase: b.x / 700 }).flat(4),
  /** A beam on the far side of a hole. */
  beamgap: (b) => b.gap(2.4).flat(lerpN(b.n, 2, 4)).add(Laser, { x: b.x + 20, y: b.y - 6 * TILE, aim: 'down', on: 1, pause: lerpN(b.n, 1.8, 2.4), phase: b.x / 700 }).flat(4),
  /** Coming at you along the floor. */
  spitter: (b) => b.flat(9).add(Spitter, { x: b.x, y: b.y, dir: -1, range: 9.5 * TILE }).flat(lerpN(b.n, 3.5, 5)),
  /** The same, with a Grump on the way. What the cannon spits bowls him over, if you let it get that far. */
  spitgrump: (b) => b.flat(2).add(Grump, { x: b.x, to: b.x + 4.5 * TILE, y: b.y }).flat(8.5).add(Spitter, { x: b.x, y: b.y, dir: -1, range: 11 * TILE }).flat(lerpN(b.n, 3.5, 5)),
  /** Coming at you while there are holes to think about. */
  spitgap: (b) => b.flat(lerpN(b.n, 3, 4)).gap(2).flat(6).add(Spitter, { x: b.x, y: b.y, dir: -1, range: 5.6 * TILE }).flat(lerpN(b.n, 3.5, 5)),
  /** Levi's tennis ball launcher firing bouncy neon-green tennis balls along the floor. */
  launcher: (b) => b.flat(9.5).add(LeviLauncher, { x: b.x, y: b.y, dir: -1, range: 10 * TILE }).flat(lerpN(b.n, 3.5, 5)),
  /** Ground that would rather you went back. */
  belt: (b) => { b.add(Conveyor, { x: b.x, y: b.y, w: 5 * TILE, speed: -95 }).gap(5).flat(2.5); },
  /** Slippery frozen ground that carries your momentum. */
  ice: (b) => { b.add(Ice, { x: b.x, y: b.y, w: 6 * TILE }).flat(6).flat(1.5); },
} satisfies Record<string, (b: LevelBuilder) => unknown>;
export type Part = keyof typeof PARTS;

/**
 * A stretch to run and jump through: run('gap grump popper'). Each level has its own mix, made of what people have met
 * before and one thing they have not. Give a thing room the first time, then put it next to something else.
 */
export const run = (parts: string, o: { room?: number } = {}): Room => {
  const list = parts.split(' ') as Part[];
  for (const p of list) if (!(p in PARTS)) throw new Error(`no such part "${p}"`);
  return {
    lay(b, r) { b.flat(o.room ?? 1.5); for (const p of list) PARTS[p](b); b.mark(r('end'), -40); },
    *solve(bot, r) { yield* bot.idle(bot.role * 0.12); yield* bot.go(bot.at(r('end')), { through: true }); },
  };
};
