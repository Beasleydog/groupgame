import { breather, cannon, checkpoint, defineLevel, exit, fakeExit, hat, hatsOff, magpie, run, start, steamLift, throwGap } from '../rooms/index.ts';
import { dogWash, fireBrigade, fullWardrobe, skyServe } from '../rooms/hat-shop-rooms.ts';
import { THEMES } from './themes.ts';

/** Four hats, and as many uses for them on each other as on anything else. */
export const hatShop = defineLevel({
  id: 'hat-shop', name: 'Hat Shop', hint: 'Action puts a hat on. Then action uses it.',
  theme: THEMES.mint, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'Free Try-Ons!' }),
    run(n >= 4 ? 'grump gap popper stomper' : 'grump gap popper'),
    checkpoint(),
    hat('fire', 0),
    throwGap({ far: 'bush' }),
    checkpoint(),
    fireBrigade(),
    checkpoint(),
    magpie(),
    checkpoint(),
    steamLift({ up: 8.5 }),
    checkpoint(),
    run(n >= 4 ? 'sleeplevi spitter gap stomper' : 'levi spitter gap'),
    checkpoint(),
    breather(),
    hat('wind', (n) => (n > 2 ? 2 : 1)),
    cannon(),
    checkpoint(),
    skyServe(),
    checkpoint(),
    run(n >= 4 ? 'spitter ice grump wide stomper' : 'spitter ice gap stomper'),
    checkpoint(),
    hatsOff(),
    dogWash(),
    checkpoint(),
    breather(),
    fullWardrobe(),
    checkpoint(),
    fakeExit({ sign: 'Sample Sale!' }),
    exit(),
  ],
});
