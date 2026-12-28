import { lerpN } from '../level/scale.ts';
import { Swap } from '../modifiers/swap.ts';
import { breather, chase, checkpoint, defineLevel, exit, run, shyGhost, start, swapped } from '../rooms/index.ts';
import { hotSeats, lastCall, lunarLounge, musicalThinIce } from '../rooms/musical-chairs-rooms.ts';
import { THEMES } from './themes.ts';

/** Swapping bodies means swapping seats — and teams. */
export const musicalChairs = defineLevel({
  id: 'musical-chairs',
  name: 'Musical Chairs',
  hint: 'Grab a seat before the music stops — and before you become someone else!',
  theme: THEMES.bile,
  ability: 'grab',
  teams: true,
  modifiers: (n) => [new Swap(lerpN(n, 11, 13))],
  rooms: (n) => [
    start({ room: 3 }),
    run(n >= 4 ? 'ice grump popper spitter' : 'ice grump gap stomper'),
    checkpoint(),
    musicalThinIce(),
    checkpoint(),
    hotSeats(),
    checkpoint(),
    run(n >= 4 ? 'rclevi beamgap ice popper' : 'rclevi beam ice'),
    checkpoint(),
    breather(),
    swapped([shyGhost()]),
    checkpoint(),
    lunarLounge(),
    checkpoint(),
    run(n >= 4 ? 'ice ledge popper wide' : 'ice ledge gap'),
    checkpoint(),
    chase([lastCall()], { speed: (n) => lerpN(n, 44, 34) }),
    checkpoint(),
    exit(),
  ],
});
