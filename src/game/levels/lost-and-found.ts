import { breather, checkpoint, defineLevel, exit, rearView, run, standingRoom, start, topDog } from '../rooms/index.ts';
import { skipThePond } from '../rooms/yeet-rooms.ts';
import { THEMES } from './themes.ts';

/** Bodies and one odd thing each: a bouncy crate to throw friends at, a pad too small for you all, a lookout to carry, and dogs in the attic. */
export const lostAndFound = defineLevel({
  id: 'lost-and-found', name: 'Lost and Found', hint: 'If nobody claims it, throw it.',
  theme: THEMES.lagoon, ability: 'grab',
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'crumble grumps wide' : 'crumble grump wide'),
    checkpoint(),
    skipThePond(),
    checkpoint(),
    run(n >= 4 ? 'spitgrump perch' : 'spitter perch'),
    checkpoint(),
    standingRoom(),
    checkpoint(),
    breather(),
    rearView(),
    checkpoint(),
    run(n >= 4 ? 'poppers beam stomper' : 'popper beam stomper'),
    checkpoint(),
    topDog(),
    checkpoint(),
    exit(),
  ],
});
