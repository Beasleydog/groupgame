import { MAX_DESIGN_PLAYERS, PLAYER } from '../core/constants.ts';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));

/** People needed for something: a share of the group, never more than the group. */
export const share = (n: number, fraction: number, min = 1, max = n) =>
  clamp(Math.ceil(n * fraction - 1e-9), Math.min(min, n), Math.min(max, n));

/** Everyone except k people, but at least one. */
export const allBut = (n: number, k: number) => Math.max(1, n - k);

/** A number that grows with the group: `at2` for two players, `at7` for seven. */
export const lerpN = (n: number, at2: number, at7: number) =>
  at2 + ((at7 - at2) * (clamp(n, 1, MAX_DESIGN_PLAYERS) - 2)) / (MAX_DESIGN_PLAYERS - 2);

/** How tall a tower to ask of n people. Building a tower needs spare people to use as steps. */
export const towerFor = (n: number) => (n <= 1 ? 0 : n <= 3 ? 1 : n <= 5 ? 2 : 3);

/** Height of a wall that needs a tower of exactly k people to get over. */
export const towerWall = (k: number) => k * PLAYER.h + 76;

/** Width that lets n people stand side by side with a little air. */
export const crowd = (n: number, spare = 1) => (n + spare) * (PLAYER.w + 6);
