import { bigGuy, bodyguard, bully, chase, checkpoint, defineLevel, exit, start, terrain, umbrella, cannonDoor, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Big Guy with a seating plan. */
export const shotgun = defineLevel({
  id: 'shotgun', name: 'Shotgun', hint: 'Sun rides up front. For everyone\'s sake.',
  theme: THEMES.peach, ability: 'shove', teams: true,
  rooms: () => [
    start(),
    run('popper spitter spikes perch'),
    checkpoint(),
    bodyguard({ tiles: 9 }),
    checkpoint(),
    run('stomper crumble spikes'),
    checkpoint(),
    bigGuy({ tiles: 16, escort: true }),
    checkpoint(),
    hangout('prank'),
    checkpoint(),
    run('spitgap popper beamgap'),
    checkpoint(),
    umbrella({ count: 3 }),
    bully(),
    checkpoint(),
    cannonDoor(),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), bigGuy({ tiles: 24, walls: [6, 16] })], { speed: (n) => Math.max(50, 99 - 7 * n) }),
    exit(),
  ],
});
