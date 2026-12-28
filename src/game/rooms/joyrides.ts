import { TILE } from '../core/constants.ts';
import { Bumper } from '../entities/bumper.ts';
import { Conveyor } from '../entities/conveyor.ts';
import { Crumble } from '../entities/crumble.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Ice } from '../entities/ice.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Popper } from '../entities/popper.ts';
import { Spitter } from '../entities/spitter.ts';
import { Spring } from '../entities/spring.ts';
import { Stomper } from '../entities/stomper.ts';
import { Updraft } from '../entities/updraft.ts';
import type { LevelBuilder } from '../level/builder.ts';
import { crowd, lerpN } from '../level/scale.ts';
import type { Room } from './room.ts';

/**
 * Fast stretches between puzzles, after Martin's running levels: springs, belts, ice and a way over the top. Each belongs to
 * one level and has one idea of its own, so no two levels run the same. Nearly everything has a high road and a low road.
 */
const ride = (lay: (b: LevelBuilder) => unknown): Room => ({
  lay(b, r) { b.flat(1.5); lay(b); b.mark(r('end'), -40); },
  *solve(bot, r) { yield* bot.idle(bot.role * 0.14); yield* bot.go(bot.at(r('end')), { through: true }); },
});

/** Something thin to stand on that can be jumped up through. */
const cloud = (b: LevelBuilder, dx: number, up: number, w: number) => b.block(dx, up, w, 0.4, true);
/** Over a cloud, for whoever jumps up there. */
const star = (b: LevelBuilder, dx: number, up: number, color: string) => b.add(Bumper, { x: b.x + dx * TILE, y: b.y - up * TILE, r: 22, power: 660, color });
/** Ground that carries you on, faster than you run. */
const belt = (b: LevelBuilder, tiles: number) => b.add(Conveyor, { x: b.x, y: b.y, w: tiles * TILE, speed: 165 }).gap(tiles);
/** Falls away under a slow group, but only a slow one. */
const planks = (b: LevelBuilder) => b.gap(1.4).add(Crumble, { x: b.x, y: b.y, w: 120, delay: lerpN(b.n, 1.5, 5.4), back: 0.8 }).gap(3).gap(1.4);
/** Room for everybody to land. */
const landing = (b: LevelBuilder) => b.flat(lerpN(b.n, 3.2, 6));
const slide = (b: LevelBuilder, tiles: number) => b.add(Ice, { x: b.x, y: b.y, w: tiles * TILE }).flat(tiles);

/** A spring on top of a hill, clouds to land on, and Evil Levi in the valley for whoever misses them. */
export const springHills = () => ride((b) => {
  b.rise(1).flat(3).rise(1);
  b.add(Spring, { x: b.x + 1.2 * TILE, y: b.y, power: 860, push: 250 });
  cloud(b, 3.6, 3.6, 3.8); cloud(b, 9.6, 3.8, 3.8); star(b, 11.5, 6.8, '#ffd43b');
  b.flat(4.2).rise(-1).flat(2.4);
  b.add(EvilLevi, { x: b.x + 1.5 * TILE, to: b.x + 7 * TILE, y: b.y }).flat(10);
  b.gap(2.3).flat(3);
});

/** Planks that drop, with clouds climbing away over the island between them. */
export const skyline = () => ride((b) => {
  planks(b);
  cloud(b, 0.6, 2.2, 2.8); cloud(b, 4.4, 3.8, 3.4); cloud(b, 9, 4.4, 3.4); star(b, 6.1, 7.4, '#ff2ec4');
  landing(b); planks(b);
  b.flat(2.4).rise(1).flat(3);
});

/** Poppers to skip over on the beat, or clouds to stay off the ground for. */
export const jumpRope = () => ride((b) => {
  b.rise(1);
  b.add(Spring, { x: b.x + TILE, y: b.y, power: 880, push: 240 });
  // The second ends well over solid ground, so that stepping off is always all right.
  cloud(b, 3.2, 3.6, 3); cloud(b, 7.2, 3.8, 2.4);
  b.flat(4).rise(-1).flat(2.4);
  for (const phase of [0.3, 1.55]) { b.gap(1.25).add(Popper, { x: b.x, y: b.y, phase }).gap(1.25); landing(b); }
});

/** Belts that hurry you along: over a hole, onto ice, and past a remote-controlled Levi. */
export const expressBelts = () => ride((b) => {
  belt(b, 4.2); b.flat(1.8);
  cloud(b, 1.4, 3, 4); cloud(b, 7, 3.4, 3.4);
  b.add(EvilLevi, { x: b.x + 1.6 * TILE, to: b.x + 7.6 * TILE, y: b.y, rc: true });
  slide(b, 4.2); b.flat(6);
  b.gap(2).flat(2.4);
  belt(b, 3.6); landing(b);
});

/** A mountain railway: planks, then downhill on ice, and a Stomper at the station. */
export const downhill = () => ride((b) => {
  b.rise(2).flat(2.6); planks(b); b.flat(2.4);
  b.rise(-1); slide(b, 4.5); b.rise(-1); slide(b, 4.5); b.flat(3.4);
  b.gap(2.3).flat(lerpN(b.n, 4.6, 6)).add(Stomper, { x: b.x, y: b.y }).flat(3).flatPx(crowd(b.n));
});

/** Shots along the floor. The clouds look safer, and mostly are. */
export const shootingRange = () => ride((b) => {
  cloud(b, 1.4, 2.4, 3.2); cloud(b, 5.8, 3.4, 3.4); star(b, 7.5, 6.8, '#39ff14');
  b.flat(8.4).add(Spitter, { x: b.x, y: b.y, dir: -1, range: 7.6 * TILE, every: 2.6 }).flat(lerpN(b.n, 3.5, 5));
  planks(b); landing(b);
});

/** Hardly any gravity, wind to go up on, and clouds as high as you dare. `kite` is the lower one, for people on a rope. */
export const thinAir = (o: { sign: string; kite?: boolean }) => ride((b) => {
  const from = b.x, floor = b.y, k = o.kite ? 0.85 : 1;
  b.sign(o.sign, 0.2, 4.6).flat(3);
  b.add(Updraft, { x: b.x, y: floor, w: 2.2 * TILE, h: 6.4 * TILE * k, speed: 325 }).flat(2.8);
  cloud(b, 0.8, 3.2, 4.2); cloud(b, 6.8, 4.2 * k, 4.4); cloud(b, 13, 4.8 * k, 4.4); cloud(b, 19.2, 3.6, 4.4);
  b.flat(2.6).gap(2.3).flat(3.6);
  // Tied together is trouble enough.
  if (!o.kite) b.add(EvilLevi, { x: b.x + TILE, to: b.x + 7.5 * TILE, y: floor, rc: true });
  b.flat(8.6).gap(2.3);
  if (o.kite) b.rise(-1.6);
  b.flat(6);
  b.add(MoonZone, { x: from, y: floor - 12 * TILE, w: b.x - from - 1.5 * TILE, h: 12.3 * TILE, gravity: 0.4 });
});

/** Somebody is asleep, and somebody else is playing tennis. */
export const tennisAlley = () => ride((b) => {
  cloud(b, 1, 3, 5.4);
  b.add(EvilLevi, { x: b.x + 1.4 * TILE, to: b.x + 6.6 * TILE, y: b.y, sleep: true }).flat(8);
  b.rise(1).flat(2.6);
  cloud(b, 1.4, 3.2, 5.2);
  b.flat(7).add(LeviLauncher, { x: b.x, y: b.y, dir: -1, range: 7.6 * TILE, every: 3.1 }).flat(lerpN(b.n, 3.5, 5));
  b.rise(-1); landing(b);
});

/** Ice on the roof, and a Levi who has found his car keys. A spring over the last bit for the brave. */
export const rooftops = () => ride((b) => {
  b.rise(1).flat(2);
  cloud(b, 1.4, 3, 3.8); cloud(b, 6.8, 3.4, 3.8); star(b, 8.7, 6.6, '#ff8a2e');
  b.add(EvilLevi, { x: b.x + 1.6 * TILE, to: b.x + 8 * TILE, y: b.y, rc: true });
  slide(b, 6); b.flat(4.4);
  b.gap(2.2).flat(2.4).rise(1);
  b.add(Spring, { x: b.x + 1.2 * TILE, y: b.y, power: 820, push: 240 });
  cloud(b, 3.4, 3.2, 4);
  b.flat(3.4).rise(-2); landing(b);
});
