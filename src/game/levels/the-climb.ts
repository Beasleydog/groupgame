import { checkpoint, defineLevel, drumLedge, exit, flipTower, hoist, rungs, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Act finale: every way of climbing so far, stacked into one tower. */
export const theClimb = defineLevel({
  id: 'the-climb', name: 'The Climb', hint: 'Up. All of you. No, further up.',
  theme: THEMES.sky, ability: 'shove', teams: true,
  rooms: () => [
    start({ sign: 'Everything here goes up.' }),
    drumLedge({ up: 7 }),
    flipTower({ floors: 4 }),
    checkpoint(),
    rungs({ sign: 'Two ladders.\nWhich one is yours?' }),
    checkpoint(),
    hoist(),
    checkpoint(),
    rungs({ count: 7 }),
    flipTower({ floors: 5 }),
    checkpoint(),
    drumLedge({ up: 12 }),
    exit(),
  ],
});
