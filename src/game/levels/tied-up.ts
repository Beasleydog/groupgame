import { Tether } from '../modifiers/tether.ts';
import { bellWell, breather, ceilingWalk, checkpoint, dark, defineLevel, drumLedge, exit, flipDrop, hoop, ownShoulders, run, start, statues, terrain, underFire } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** As One, on a rope. */
export const tiedUp = defineLevel({
  id: 'tied-up', name: 'Tied Up', hint: 'The rope is back. So is everything else.',
  theme: THEMES.sand, ability: 'stone', modifiers: () => [new Tether()],
  rooms: () => [
    start({ room: 2 }),
    run('grump up'),
    checkpoint(),
    drumLedge({ up: 6 }),
    checkpoint(),
    hoop({ lid: 'echo' }),
    checkpoint(),
    run('ledge'),
    checkpoint(),
    breather(),
    bellWell({ roped: true }),
    checkpoint(),
    ceilingWalk({ roped: true }),
    checkpoint(),
    run('down grump'),
    checkpoint(),
    dark([underFire(), hoop({ lid: 'crate' })]),
    checkpoint(),
    statues({ with: 'wind', tiles: 20 }),
    checkpoint(),
    terrain((b) => b.gap(2.4).flat(9)),
    ownShoulders(),
    checkpoint(),
    flipDrop({ floors: 3 }),
    checkpoint(),
    exit(),
  ],
});
