import { Dark } from '../modifiers/dark.ts';
import { bodyguard, checkpoint, defineLevel, exit, piggyback, rungs, sieve, start, teamSteps, umbrella, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Better Halves, in the dark. */
export const eclipse = defineLevel({
  id: 'eclipse', name: 'Eclipse', hint: 'Sun, moon, and no light at all.',
  theme: THEMES.night, ability: 'shove', teams: true, modifiers: () => [new Dark()],
  rooms: () => [
    start({ sign: 'Who is next to you?' }),
    teamSteps(),
    checkpoint(),
    sieve(),
    checkpoint(),
    rungs(),
    checkpoint(),
    bodyguard(),
    umbrella({ count: 3 }),
    checkpoint(),
    watched([piggyback({ tiles: 9 })], { sign: 'Carry moon.\nFreeze together.' }),
    exit(),
  ],
});
