import { airlift, checkpoint, defineLevel, exit, grumps, start, throwForKey, throwGap, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Throwing people, for their own good. */
export const yeet = defineLevel({
  id: 'yeet', name: 'Yeet', hint: 'Action picks up a friend. Action again throws them.',
  theme: THEMES.candy, ability: 'grab',
  rooms: (n) => [
    start(),
    run('crumble wide stomper'),
    checkpoint(),
    throwGap(),
    checkpoint(),
    run('spitgap perch popper spitter'),
    checkpoint(),
    hangout('ball'),
    checkpoint(),
    airlift(),
    checkpoint(),
    run('grumps popper crumble wide'),
    checkpoint(),
    grumps(),
    throwForKey(),
    exit({ locked: true }),
  ],
});
