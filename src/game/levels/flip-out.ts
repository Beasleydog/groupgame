import { PUZZLES, ballShot, breather, ceilingWalk, chase, checkpoint, defineLevel, exit, flipBridge, flipDrop, flipTower, hoop, run, shelled, start, swapped, terrain, tied } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** One person hopping for fun drops everybody. Up, across, down, then back across. */
export const flipOut = defineLevel({
  id: 'flip-out', name: 'Flip Out', hint: 'Towers flip on any jump. Bridges and drops take turns.',
  theme: THEMES.lagoon, ability: 'grab',
  rooms: () => [
    start({ room: 6 }),
    run('popper ledge stomper'),
    checkpoint(),
    flipTower({ floors: 3 }),
    checkpoint(),
    run('belt gap grump stomper'),
    checkpoint(),
    flipBridge(),
    checkpoint(),
    shelled([flipBridge()]),
    checkpoint(),
    breather(),
    PUZZLES.upAndOver(),
    ballShot(),
    checkpoint(),
    tied([flipTower({ floors: 4 })]),
    checkpoint(),
    run('spitgap gap stomper'),
    checkpoint(),
    flipDrop({ floors: 3 }),
    checkpoint(),
    hoop({ lid: 'jump', sway: true }),
    checkpoint(),
    swapped([chase([terrain((b) => b.flat(6)), flipBridge()], { speed: () => 50 })]),
    checkpoint(),
    ceilingWalk(),
    checkpoint(),
    exit(),
  ],
});
