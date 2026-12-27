import { Dark } from '../modifiers/dark.ts';
import { PUZZLES, bodyguard, checkpoint, defineLevel, exit, piggyback, rungs, shyGhost, sieve, start, teamSteps, thicket, umbrella, watched, patrolled, run, underFire, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Better Halves, in the dark. */
export const eclipse = defineLevel({
  id: 'eclipse', name: 'Eclipse', hint: 'Sun, moon, and no light at all.',
  theme: THEMES.night, ability: 'shove', teams: true, modifiers: () => [new Dark()],
  rooms: () => [
    start(),
    run('grump ledge popper beamgap'),
    checkpoint(),
    teamSteps(),
    checkpoint(),
    underFire(),
    checkpoint(),
    PUZZLES.lamp(),
    thicket(),
    sieve(),
    checkpoint(),
    hangout('disco'),
    checkpoint(),
    run('stomper grump crumble spitgap'),
    checkpoint(),
    rungs(),
    checkpoint(),
    run('beam gap spitter grumps'),
    checkpoint(),
    bodyguard(),
    umbrella({ count: 3 }),
    checkpoint(),
    hangout('jelly'),
    checkpoint(),
    run('ledge belt perch stomper'),
    checkpoint(),
    shyGhost(),
    checkpoint(),
    patrolled(),
    checkpoint(),
    watched([piggyback({ tiles: 9 })]),
    exit(),
  ],
});
