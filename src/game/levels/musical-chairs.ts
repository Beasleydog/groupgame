import { Swap } from '../modifiers/swap.ts';
import { checkpoint, danceFloor, defineLevel, exit, gong, hoist, scales, start, teamSteps, teamWalls } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Swapping bodies means swapping sides. */
export const musicalChairs = defineLevel({
  id: 'musical-chairs', name: 'Musical Chairs', hint: 'You will not be who you were.',
  theme: THEMES.bile, ability: 'shove', teams: true, modifiers: () => [new Swap(14)],
  rooms: () => [
    start({ sign: 'Your badge moves when you do.', room: 3 }),
    teamWalls(),
    checkpoint(),
    scales(),
    checkpoint(),
    gong(),
    teamSteps({ count: 2 }),
    checkpoint(),
    hoist(),
    checkpoint(),
    danceFloor({ secret: true, sign: 'You knew the move\na second ago.' }),
    exit(),
  ],
});
