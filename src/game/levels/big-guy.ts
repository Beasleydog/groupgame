import { bigGuy, checkpoint, defineLevel, exit, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Seven people driving one animal. Uses the jump from On Three. */
export const bigGuyLevel = defineLevel({
  id: 'big-guy', name: 'Big Guy', hint: 'Lean and he walks. Jump together and he jumps.',
  theme: THEMES.mint, ability: 'shove',
  rooms: () => [
    start({ sign: 'He does not mind spikes.\nHe goes where you lean.', room: 4 }),
    bigGuy({ tiles: 16, walls: [10], sign: 'Jump together at the wall.' }),
    checkpoint(),
    bigGuy({ tiles: 21, walls: [4, 17], beams: [10], sign: 'Stand in the middle to stop.' }),
    exit(),
  ],
});
