import { checkpoint, defineLevel, exit, flipDrop, hat, magpie, sieve, slalom, start, thicket } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** A level that only goes down. */
export const longWayDown = defineLevel({
  id: 'long-way-down', name: 'Long Way Down', hint: 'The way on is down. All of you, please.',
  theme: THEMES.slate, ability: 'shove', teams: true,
  rooms: () => [
    start(),
    slalom({ ledges: 2 }),
    checkpoint(),
    flipDrop({ floors: 4 }),
    checkpoint(),
    hat('fire', 0),
    magpie(),
    thicket(),
    checkpoint(),
    sieve(),
    exit(),
  ],
});
