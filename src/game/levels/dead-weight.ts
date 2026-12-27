import { PUZZLES, checkpoint, defineLevel, exit, hoist, scales, start, watched, baitDoor, run, hangout, shelled } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Counting heads. Splitting up is the puzzle. */
export const deadWeight = defineLevel({
  id: 'dead-weight', name: 'Dead Weight', hint: 'Not enough is wrong. Too many is also wrong.',
  theme: THEMES.moss, ability: 'shove',
  rooms: () => [
    start(),
    run('stomper belt perch wide'),
    checkpoint(),
    shelled([scales()]),
    checkpoint(),
    baitDoor(),
    checkpoint(),
    hoist(),
    checkpoint(),
    hangout('jelly'),
    checkpoint(),
    run('spitter beam crumble perch'),
    checkpoint(),
    PUZZLES.countOff(),
    checkpoint(),
    run('beam spitter grumps spikes'),
    checkpoint(),
    watched([scales()]),
    exit(),
  ],
});
