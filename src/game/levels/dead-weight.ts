import { PUZZLES, baitDoor, breather, chase, checkpoint, defineLevel, exit, heavyLift, hoist, ration, run, scales, start, swapped, teamWalls, terrain, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Counting heads. Splitting up is the puzzle. */
export const deadWeight = defineLevel({
  id: 'dead-weight', name: 'Dead Weight', hint: 'Not enough is wrong. Too many is also wrong.',
  theme: THEMES.moss, ability: 'grab',
  rooms: () => [
    start(),
    run('stomper belt perch wide'),
    checkpoint(),
    scales(),
    checkpoint(),
    heavyLift(),
    checkpoint(),
    hoist(),
    checkpoint(),
    breather(),
    baitDoor(),
    checkpoint(),
    run('spitter beam crumble perch'),
    checkpoint(),
    PUZZLES.countOff(),
    checkpoint(),
    swapped([ration({ hurdles: ['gap', 'wall'] })]),
    checkpoint(),
    teamWalls({ count: 2 }),
    checkpoint(),
    run('beam spitter grumps spikes'),
    checkpoint(),
    watched([scales()]),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), hoist()], { speed: () => 48 }),
    checkpoint(),
    exit(),
  ],
});
