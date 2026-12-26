import { checkpoint, defineLevel, exit, flipDrop, sieve, slalom, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** A level that only goes down. */
export const longWayDown = defineLevel({
  id: 'long-way-down', name: 'Long Way Down', hint: 'The way on is down. All of you, please.',
  theme: THEMES.slate, ability: 'shove', teams: true,
  rooms: () => [
    start({ sign: 'Steer.' }),
    slalom({ ledges: 2 }),
    checkpoint(),
    flipDrop({ floors: 4 }),
    checkpoint(),
    sieve({ sign: 'Some of you fall.\nSome of you wait.' }),
    checkpoint(),
    slalom(),
    sieve({ floors: 2 }),
    exit(),
  ],
});
