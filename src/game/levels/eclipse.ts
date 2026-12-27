import { Dark } from '../modifiers/dark.ts';
import { PUZZLES, bodyguard, breather, checkpoint, crateWall, defineLevel, exit, hoop, patrolled, piggyback, rearView, run, sieve, start, swapped, teamSteps, thicket, tied, umbrella, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Better Halves, in the dark. */
export const eclipse = defineLevel({
  id: 'eclipse', name: 'Eclipse', hint: 'Sun, moon, and no light at all.',
  theme: THEMES.night, ability: 'grab', teams: true, modifiers: () => [new Dark()],
  rooms: () => [
    start(),
    run('grump ledge popper beamgap'),
    checkpoint(),
    teamSteps(),
    checkpoint(),
    PUZZLES.lamp(),
    thicket(),
    sieve(),
    checkpoint(),
    breather(),
    run('stomper grump crumble spitgap'),
    checkpoint(),
    rearView(),
    checkpoint(),
    crateWall(),
    checkpoint(),
    run('beam gap spitter grumps'),
    checkpoint(),
    bodyguard(),
    checkpoint(),
    umbrella({ count: 3 }),
    checkpoint(),
    breather(),
    run('ledge belt perch stomper'),
    checkpoint(),
    swapped([tied([hoop({ lid: 'held' })])]),
    checkpoint(),
    patrolled(),
    checkpoint(),
    watched([piggyback({ tiles: 9 })]),
    checkpoint(),
    exit(),
  ],
});
