import { PUZZLES, ballShot, checkpoint, defineLevel, exit, flipBridge, flipDrop, flipTower, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** One person hopping for fun drops everybody. Up, across, down, then back across. */
export const flipOut = defineLevel({
  id: 'flip-out', name: 'Flip Out', hint: 'Towers flip on any jump. Bridges and drops take turns.',
  theme: THEMES.lagoon, ability: 'shove',
  rooms: () => [
    start({ room: 6 }),
    flipTower({ floors: 3 }),
    checkpoint(),
    flipBridge(),
    checkpoint(),
    PUZZLES.upAndOver(),
    ballShot(),
    checkpoint(),
    flipDrop({ floors: 3 }),
    checkpoint(),
    flipBridge({ count: 5 }),
    exit(),
  ],
});
