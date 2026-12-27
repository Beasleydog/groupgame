import { breather, chase, checkpoint, defineLevel, exit, hoop, overbooked, ownShoulders, ration, rift, run, shared, shelled, shyGhost, standIn, start, swapped, terrain, tied, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Working with recordings of yourselves. The film only helps if the whole group acted it out. */
export const secondTake = defineLevel({
  id: 'second-take', name: 'Second Take', hint: 'You are going to need more of you.',
  theme: THEMES.coral, ability: 'grab',
  rooms: () => [
    start(),
    run('grump gap wide stomper'),
    checkpoint(),
    standIn(),
    checkpoint(),
    shelled([standIn()]),
    checkpoint(),
    run('stomper belt popper wide'),
    checkpoint(),
    ownShoulders(),
    checkpoint(),
    breather(),
    hoop({ lid: 'echo' }),
    checkpoint(),
    run('spitgap beam belt perch'),
    checkpoint(),
    shyGhost(),
    checkpoint(),
    overbooked(),
    checkpoint(),
    rift([shared(standIn())]),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), ration({ hurdles: ['wall', 'gap'] })], { speed: () => 50 }),
    checkpoint(),
    swapped([watched([tied([standIn()])])]),
    checkpoint(),
    exit(),
  ],
});
