import { breather, checkpoint, crateShield, crateWall, defineLevel, exit, hoop, humanStairs, relay, run, start, throwGap, twoLanes } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Buttons again, except now letting go hurts. */
export const holdTheDoor = defineLevel({
  id: 'hold-the-door', name: 'Hold The Door', hint: 'Your lives are in the hands of whoever is on the button.',
  theme: THEMES.lilac, ability: 'grab',
  rooms: () => [
    start({ room: 1 }),
    run('grump popper spikes stomper'),
    checkpoint(),
    relay({ crush: true }),
    checkpoint(),
    hoop({ lid: 'crate' }),
    checkpoint(),
    hoop({ lid: 'held' }),
    checkpoint(),
    breather(),
    throwGap({ far: 'gong' }),
    checkpoint(),
    twoLanes(),
    checkpoint(),
    run('stomper poppers ledge wide'),
    checkpoint(),
    crateShield(),
    checkpoint(),
    crateWall(),
    checkpoint(),
    humanStairs(),
    checkpoint(),
    hoop({ lid: 'jump', sway: true }),
    checkpoint(),
    relay({ crush: true, fraction: 0.34 }),
    checkpoint(),
    exit(),
  ],
});
