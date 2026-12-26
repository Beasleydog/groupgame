import { checkpoint, defineLevel, exit, piggyback, start, teamSteps, teamWalls } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Two sets of ground in one place. Piggyback is the twist: heads are floors for everybody. */
export const sunAndMoon = defineLevel({
  id: 'sun-and-moon', name: 'Sun and Moon', hint: 'Half of you are sun. Half are moon. Check your badge.',
  theme: THEMES.noon, ability: 'shove', teams: true,
  rooms: () => [
    start(),
    teamSteps(),
    checkpoint(),
    teamWalls(),
    checkpoint(),
    piggyback(),
    exit(),
  ],
});
