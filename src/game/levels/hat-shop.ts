import { PUZZLES, ballShot, blaze, checkpoint, defineLevel, exit, grumps, jellyShelf, liveWire, start, steamLift, terrain, thicket, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Four hats and seven uses for them. Water is wanted three times, so whoever has it stays popular. */
export const hatShop = defineLevel({
  id: 'hat-shop', name: 'Hat Shop', hint: 'Action puts a hat on. Then action uses it.',
  theme: THEMES.mint, ability: 'shove',
  rooms: () => [
    start(),
    run('grump gap popper stomper'),
    checkpoint(),
    PUZZLES.trade(),
    thicket(),
    grumps(),
    blaze(),
    checkpoint(),
    run('stomper gap gap spikes'),
    checkpoint(),
    hangout('jelly'),
    checkpoint(),
    steamLift(),
    terrain((b) => b.flat(1)),
    checkpoint(),
    run('spitter gap ledge stomper'),
    checkpoint(),
    // Small groups let go of the fire, which has done its job, and keep the water.
    jellyShelf('wind', (n) => (n > 2 ? 2 : 0)),
    grumps(),
    ballShot(),
    checkpoint(),
    hangout('disco'),
    checkpoint(),
    run('poppers gap beam stomper'),
    checkpoint(),
    PUZZLES.upstairs(),
    liveWire({ spare: 'water' }),
    exit(),
  ],
});
