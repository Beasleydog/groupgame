import { PUZZLES, checkpoint, defineLevel, exit, lies, relay, start, trustBridge, patrolled, run, twoLanes, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Buttons again, except now letting go hurts. */
export const holdTheDoor = defineLevel({
  id: 'hold-the-door', name: 'Hold The Door', hint: 'Your lives are in the hands of whoever is on the button.',
  theme: THEMES.lilac, ability: 'shove',
  rooms: () => [
    start({ room: 1 }),
    run('grump popper spikes stomper'),
    checkpoint(),
    relay({ crush: true }),
    checkpoint(),
    patrolled(),
    checkpoint(),
    trustBridge(),
    checkpoint(),
    hangout('prank'),
    checkpoint(),
    twoLanes(),
    checkpoint(),
    PUZZLES.innerDoor(),
    checkpoint(),
    lies({ tiles: 3 }),
    checkpoint(),
    run('poppers ledge stomper wide'),
    checkpoint(),
    trustBridge({ tiles: 13, fraction: 0.5 }),
    relay({ crush: true, fraction: 0.34 }),
    exit(),
  ],
});
