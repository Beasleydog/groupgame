import { Tether } from '../modifiers/tether.ts';
import { checkpoint, defineLevel, drumLedge, exit, flipDrop, flipTower, grumps, headwind, start, terrain, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** As One, on a rope. */
export const tiedUp = defineLevel({
  id: 'tied-up', name: 'Tied Up', hint: 'The rope is back. So is everything else.',
  theme: THEMES.sand, ability: 'shove', modifiers: () => [new Tether()],
  rooms: () => [
    start({ room: 2 }),
    run('grump up'),
    checkpoint(),
    drumLedge({ up: 6 }),
    checkpoint(),
    run('ledge'),
    checkpoint(),
    hangout('disco'),
    checkpoint(),
    flipTower({ floors: 4 }),
    checkpoint(),
    run('down grump'),
    checkpoint(),
    headwind({ tiles: 12, spikes: true }),
    checkpoint(),
    terrain((b) => b.gap(2.4).flat(9)),
    grumps(),
    flipDrop({ floors: 3 }),
    exit(),
  ],
});
