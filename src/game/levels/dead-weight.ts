import { PUZZLES, checkpoint, defineLevel, exit, hoist, scales, start, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Counting heads. Splitting up is the puzzle. */
export const deadWeight = defineLevel({
  id: 'dead-weight', name: 'Dead Weight', hint: 'Not enough is wrong. Too many is also wrong.',
  theme: THEMES.moss, ability: 'shove',
  rooms: () => [
    start(),
    scales(),
    checkpoint(),
    hoist(),
    checkpoint(),
    PUZZLES.countOff(),
    checkpoint(),
    watched([scales()]),
    exit(),
  ],
});
