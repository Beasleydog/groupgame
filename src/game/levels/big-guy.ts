import { bigGuy, breather, chase, checkpoint, defineLevel, exit, flipBridge, hatMail, headwind, highHoop, run, start, swapped, terrain, tied } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Seven people driving one animal. Uses the jump from On Three. */
export const bigGuyLevel = defineLevel({
  id: 'big-guy', name: 'Big Guy', hint: 'Lean and he walks. Jump together and he jumps.',
  theme: THEMES.mint, ability: 'grab',
  rooms: () => [
    start({ room: 4 }),
    run('grumps popper wide beamgap'),
    checkpoint(),
    bigGuy({ tiles: 16, walls: [10] }),
    checkpoint(),
    breather(),
    run('stomper ledge spitter'),
    checkpoint(),
    highHoop(),
    checkpoint(),
    tied([headwind({ tiles: 10 })]),
    checkpoint(),
    swapped([bigGuy({ tiles: 15, walls: [8] })]),
    checkpoint(),
    run('poppers'),
    checkpoint(),
    flipBridge(),
    checkpoint(),
    hatMail(),
    checkpoint(),
    chase([terrain((b) => b.flat(4)), bigGuy({ tiles: 21, walls: [4, 17], beams: [10] })], { speed: () => 42 }),
    checkpoint(),
    exit(),
  ],
});
