import { PUZZLES, checkpoint, defineLevel, exit, grumps, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Four things to eat, and what each of them does to you. */
export const snackTime = defineLevel({
  id: 'snack-time', name: 'Snack Time', hint: 'Action eats. It wears off when it wants to.',
  theme: THEMES.candy, ability: 'shove',
  rooms: () => [
    start(),
    PUZZLES.peaRun(),
    grumps(),
    checkpoint(),
    PUZZLES.overhead(),
    checkpoint(),
    grumps({ count: 2, tiles: 5 }),
    PUZZLES.banquet(),
    exit(),
  ],
});
