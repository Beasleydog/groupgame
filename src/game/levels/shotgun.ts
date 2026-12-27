import { bigGuy, bodyguard, breather, bully, cannonDoor, ceilingWalk, chase, checkpoint, dark, defineLevel, exit, highHoop, piggyback, run, start, swapped, terrain, umbrella } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Big Guy with a seating plan. */
export const shotgun = defineLevel({
  id: 'shotgun', name: 'Shotgun', hint: 'Sun rides up front. For everyone\'s sake.',
  theme: THEMES.peach, ability: 'grab', teams: true,
  rooms: () => [
    start(),
    run('popper spitter spikes perch'),
    checkpoint(),
    bodyguard({ tiles: 9 }),
    checkpoint(),
    bigGuy({ tiles: 16, escort: true }),
    checkpoint(),
    run('stomper crumble spikes'),
    checkpoint(),
    breather(),
    highHoop(),
    checkpoint(),
    swapped([umbrella({ count: 3 })]),
    checkpoint(),
    bully(),
    checkpoint(),
    run('spitgap popper beamgap'),
    checkpoint(),
    dark([ceilingWalk()]),
    checkpoint(),
    dark([piggyback({ tiles: 9 })]),
    checkpoint(),
    cannonDoor(),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), bigGuy({ tiles: 24, walls: [6, 16] })], { speed: (n) => Math.max(40, 90 - 7 * n) }),
    checkpoint(),
    exit(),
  ],
});
