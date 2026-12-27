import { PUZZLES, checkpoint, defineLevel, drumLedge, exit, flipTower, rungs, start, steamLift, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Act finale: every way of climbing so far, stacked into one tower. */
export const theClimb = defineLevel({
  id: 'the-climb', name: 'The Climb', hint: 'Up. All of you. No, further up.',
  theme: THEMES.sky, ability: 'shove', teams: true,
  rooms: () => [
    start(),
    run('ledge popper up beamgap'),
    checkpoint(),
    flipTower({ floors: 4 }),
    checkpoint(),
    run('poppers ledge spitgap'),
    checkpoint(),
    rungs(),
    checkpoint(),
    hangout('prank'),
    checkpoint(),
    run('crumble gap grump stomper'),
    checkpoint(),
    PUZZLES.pantry(),
    checkpoint(),
    run('spitgap belt wide'),
    checkpoint(),
    steamLift({ up: 9 }),
    checkpoint(),
    run('stompers beam perch'),
    checkpoint(),
    drumLedge({ up: 12 }),
    exit(),
  ],
});
