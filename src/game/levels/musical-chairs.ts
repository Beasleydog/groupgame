import { Swap } from '../modifiers/swap.ts';
import { checkpoint, danceFloor, defineLevel, exit, hoist, scales, start, teamSteps, teamWalls, baitDoor, run, hangout, shelled } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Swapping bodies means swapping sides. */
export const musicalChairs = defineLevel({
  id: 'musical-chairs', name: 'Musical Chairs', hint: 'You will not be who you were.',
  theme: THEMES.bile, ability: 'shove', teams: true, modifiers: () => [new Swap(14)],
  rooms: () => [
    start({ room: 3 }),
    run('gap belt grump stomper'),
    checkpoint(),
    teamWalls(),
    checkpoint(),
    run('spitter beam wide'),
    checkpoint(),
    shelled([scales()]),
    checkpoint(),
    hangout('prank'),
    checkpoint(),
    baitDoor(),
    checkpoint(),
    teamSteps({ count: 2 }),
    checkpoint(),
    run('popper spitter ledge perch'),
    checkpoint(),
    hangout('disco'),
    checkpoint(),
    hoist(),
    checkpoint(),
    run('stomper crumble spikes'),
    checkpoint(),
    danceFloor({ secret: true }),
    exit(),
  ],
});
