import { DRAFTS, LEVELS } from '../levels/index.ts';
import { solverFor } from '../rooms/room.ts';
import type { Solver } from './bot.ts';

/** How to beat each level, by id. Comes from the rooms; there is nothing to write here. */
export const SOLVERS: Record<string, (n: number) => Solver> =
  Object.fromEntries([...LEVELS, ...DRAFTS].map((l) => [l.id, (n: number) => solverFor(l, n)]));
