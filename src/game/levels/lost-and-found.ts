import { breather, checkpoint, defineLevel, exit, headers, rearView, run, standingRoom, start, topDog } from '../rooms/index.ts';
import { skipThePond } from '../rooms/yeet-rooms.ts';
import { THEMES } from './themes.ts';

/** Bodies and one odd thing each: a bouncy crate to throw friends at, a pad too small for you all, a lookout to carry, a ball that must not land, and dogs in the attic. */
export const lostAndFound = defineLevel({
  id: 'lost-and-found', name: 'Lost and Found', hint: 'If nobody claims it, throw it.',
  theme: THEMES.lagoon, ability: 'grab',
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'grump gap spitter stomper' : 'crumble grump wide stomper'),
    checkpoint(),
    skipThePond(),
    checkpoint(),
    run(n >= 4 ? 'spitgrump spikes grumps' : 'spitter perch grumps'),
    checkpoint(),
    standingRoom(),
    checkpoint(),
    breather(),
    rearView(),
    checkpoint(),
    run(n >= 4 ? 'grumps beam stomper popper' : 'popper beam stomper wide'),
    checkpoint(),
    headers({ goals: 2 }),
    checkpoint(),
    topDog(),
    checkpoint(),
    exit(),
  ],
});
