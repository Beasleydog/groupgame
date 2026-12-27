import { PUZZLES, ballShot, checkpoint, defineLevel, exit, flipBridge, flipDrop, flipTower, start, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** One person hopping for fun drops everybody. Up, across, down, then back across. */
export const flipOut = defineLevel({
  id: 'flip-out', name: 'Flip Out', hint: 'Towers flip on any jump. Bridges and drops take turns.',
  theme: THEMES.lagoon, ability: 'shove',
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
    hangout('disco'),
    checkpoint(),
    run('stompers gap gap'),
    checkpoint(),
    PUZZLES.upAndOver(),
    ballShot(),
    checkpoint(),
    run('poppers gap crumble stomper'),
    checkpoint(),
    hangout('ball'),
    checkpoint(),
    flipDrop({ floors: 3 }),
    checkpoint(),
    run('spitgap gap stomper'),
    checkpoint(),
    flipBridge({ count: 5 }),
    exit(),
  ],
});
