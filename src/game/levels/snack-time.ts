import { breather, ceilingWalk, checkpoint, defineLevel, exit, hatMail, hatsOff, run, start } from '../rooms/index.ts';
import { chiliCannon, floorCrack, grandBuffet, heavyBalance, roofRunners } from '../rooms/snack-rooms.ts';
import { THEMES } from './themes.ts';

/** Four things to eat, what each of them does to you, and what that is good for to everybody else. */
export const snackTime = defineLevel({
  id: 'snack-time', name: 'Snack Time', hint: 'Action eats. It wears off when it wants to.',
  theme: THEMES.candy, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'Order Up!' }),
    run(n >= 4 ? 'gap grump stomper' : 'gap grump stomper'),
    checkpoint(),
    heavyBalance(),
    checkpoint(),
    floorCrack(),
    checkpoint(),
    run(n >= 4 ? 'spitter spitgrump gap stomper' : 'spitter gap stomper'),
    checkpoint(),
    roofRunners(),
    checkpoint(),
    breather(),
    ceilingWalk(),
    checkpoint(),
    run(n >= 4 ? 'ice grumps popper spikes wide' : 'ice grumps popper wide'),
    checkpoint(),
    chiliCannon(),
    checkpoint(),
    hatsOff(),
    hatMail(),
    hatsOff(),
    checkpoint(),
    grandBuffet(),
    checkpoint(),
    exit(),
  ],
});
