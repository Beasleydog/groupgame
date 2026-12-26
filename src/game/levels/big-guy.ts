import { bigGuy, checkpoint, defineLevel, exit, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Seven people driving one animal. Uses the jump from On Three. */
export const bigGuyLevel = defineLevel({
  id: 'big-guy', name: 'Big Guy', hint: 'Lean and he walks. Jump together and he jumps.',
  theme: THEMES.mint, ability: 'shove',
  rooms: () => [
    start({ sign: 'He does not mind spikes.\nHe goes where you lean.' }),
    bigGuy({ tiles: 11 }),
    checkpoint(),
    bigGuy({ tiles: 18, walls: [5, 12] }),
    checkpoint(),
    bigGuy({ tiles: 24, walls: [4, 18], beams: [11], sign: 'Lean back to stop.' }),
    exit(),
  ],
});
