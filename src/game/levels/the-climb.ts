import { PUZZLES, checkpoint, defineLevel, drumLedge, exit, flipTower, rungs, start, steamLift } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Act finale: every way of climbing so far, stacked into one tower. */
export const theClimb = defineLevel({
  id: 'the-climb', name: 'The Climb', hint: 'Up. All of you. No, further up.',
  theme: THEMES.sky, ability: 'shove', teams: true,
  rooms: () => [
    start(),
    flipTower({ floors: 4 }),
    checkpoint(),
    rungs(),
    checkpoint(),
    PUZZLES.pantry(),
    checkpoint(),
    steamLift({ up: 9 }),
    checkpoint(),
    drumLedge({ up: 12 }),
    exit(),
  ],
});
