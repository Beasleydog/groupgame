import { bigGuy, checkpoint, defineLevel, exit, grumps, start, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Seven people driving one animal. Uses the jump from On Three. */
export const bigGuyLevel = defineLevel({
  id: 'big-guy', name: 'Big Guy', hint: 'Lean and he walks. Jump together and he jumps.',
  theme: THEMES.mint, ability: 'shove',
  rooms: () => [
    start({ room: 4 }),
    run('grumps popper wide beamgap'),
    checkpoint(),
    bigGuy({ tiles: 16, walls: [10] }),
    checkpoint(),
    hangout('jelly'),
    checkpoint(),
    run('stomper ledge spitter'),
    checkpoint(),
    run('poppers'),
    checkpoint(),
    grumps({ count: 2 }),
    bigGuy({ tiles: 21, walls: [4, 17], beams: [10] }),
    exit(),
  ],
});
