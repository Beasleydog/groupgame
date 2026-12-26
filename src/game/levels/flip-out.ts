import { checkpoint, defineLevel, exit, flipBridge, flipDrop, flipTower, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** One person hopping for fun drops everybody. Up, across, down, and then more of each. */
export const flipOut = defineLevel({
  id: 'flip-out', name: 'Flip Out', hint: 'Every jump swaps the floor. Anybody\'s jump.',
  theme: THEMES.lagoon, ability: 'shove',
  rooms: () => [
    start({ sign: 'Pink goes, teal comes.\nEvery time ANYBODY jumps.', room: 6 }),
    flipTower({ floors: 3 }),
    checkpoint(),
    flipBridge({ sign: 'Stand where the next floor\nwill be. Then jump.' }),
    checkpoint(),
    flipDrop({ floors: 3 }),
    checkpoint(),
    flipBridge({ count: 5 }),
    checkpoint(),
    flipTower({ floors: 5 }),
    exit(),
  ],
});
