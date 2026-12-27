import { checkpoint, defineLevel, exit, overbooked, ownShoulders, shyGhost, standIn, start, cannonDoor, run, hangout, shelled } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Working with recordings of yourselves. The film only helps if the whole group acted it out. */
export const secondTake = defineLevel({
  id: 'second-take', name: 'Second Take', hint: 'You are going to need more of you.',
  theme: THEMES.coral, ability: 'shove',
  rooms: () => [
    start(),
    run('grump gap wide stomper'),
    checkpoint(),
    shelled([standIn()]),
    checkpoint(),
    run('stomper belt popper wide'),
    checkpoint(),
    hangout('disco'),
    checkpoint(),
    ownShoulders(),
    checkpoint(),
    run('spitgap beam belt perch'),
    checkpoint(),
    shyGhost(),
    checkpoint(),
    hangout('prank'),
    checkpoint(),
    cannonDoor(),
    checkpoint(),
    overbooked(),
    exit(),
  ],
});
