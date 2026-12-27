import { breather, chase, checkpoint, defineLevel, exit, express, piggyback, run, shelled, start, teamSteps, teamWalls, terrain, tied, twoLanes, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Two sets of ground in one place. Piggyback is the twist: heads are floors for everybody. */
export const sunAndMoon = defineLevel({
  id: 'sun-and-moon', name: 'Sun and Moon', hint: 'Half of you are sun. Half are moon. Check your badge.',
  theme: THEMES.noon, ability: 'grab', teams: true,
  rooms: () => [
    start(),
    run('grump gap ledge spitgap'),
    checkpoint(),
    teamSteps(),
    checkpoint(),
    twoLanes({ beams: true }),
    checkpoint(),
    shelled([teamWalls({ count: 2 })]),
    checkpoint(),
    breather(),
    watched([teamWalls({ count: 2 })]),
    checkpoint(),
    piggyback(),
    checkpoint(),
    run('poppers gap grump stomper'),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), teamSteps()], { speed: () => 62 }),
    checkpoint(),
    express(),
    checkpoint(),
    tied([piggyback({ tiles: 9 })]),
    checkpoint(),
    exit(),
  ],
});
