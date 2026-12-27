import { PUZZLES, ballShot, blaze, breather, cannon, checkpoint, defineLevel, exit, grumps, hat, jellyShelf, liveWire, run, start, thicket, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Four hats, and as many uses for them on each other as on anything else. */
export const hatShop = defineLevel({
  id: 'hat-shop', name: 'Hat Shop', hint: 'Action puts a hat on. Then action uses it.',
  theme: THEMES.mint, ability: 'grab',
  rooms: (n) => [
    start(),
    run('grump gap popper stomper'),
    checkpoint(),
    hat('fire', 0),
    throwGap({ far: 'bush' }),
    checkpoint(),
    PUZZLES.trade(),
    thicket(),
    blaze(),
    checkpoint(),
    run('stomper gap gap spikes'),
    checkpoint(),
    // Small groups let go of the fire, which has done its job, and keep the water.
    jellyShelf('wind', (n) => (n > 2 ? 2 : 0)),
    cannon(),
    checkpoint(),
    breather(),
    run('spitter gap ledge stomper'),
    checkpoint(),
    grumps(),
    ballShot(),
    checkpoint(),
    breather(),
    PUZZLES.upstairs(),
    liveWire({ spare: 'water' }),
    checkpoint(),
    exit(),
  ],
});
