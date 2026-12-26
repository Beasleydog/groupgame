import { Dark } from '../modifiers/dark.ts';
import { PUZZLES, bodyguard, checkpoint, defineLevel, exit, piggyback, rungs, shyGhost, sieve, start, teamSteps, thicket, umbrella, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Better Halves, in the dark. */
export const eclipse = defineLevel({
  id: 'eclipse', name: 'Eclipse', hint: 'Sun, moon, and no light at all.',
  theme: THEMES.night, ability: 'shove', teams: true, modifiers: () => [new Dark()],
  rooms: () => [
    start(),
    teamSteps(),
    checkpoint(),
    PUZZLES.lamp(),
    thicket(),
    sieve(),
    checkpoint(),
    rungs(),
    checkpoint(),
    bodyguard(),
    umbrella({ count: 3 }),
    checkpoint(),
    shyGhost(),
    checkpoint(),
    watched([piggyback({ tiles: 9 })]),
    exit(),
  ],
});
