import { airlift, checkpoint, defineLevel, exit, grumps, start, throwForKey, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Throwing people, for their own good. */
export const yeet = defineLevel({
  id: 'yeet', name: 'Yeet', hint: 'Action picks up a friend. Action again throws them.',
  theme: THEMES.candy, ability: 'grab',
  rooms: (n) => [
    start(),
    throwGap(),
    checkpoint(),
    airlift(),
    checkpoint(),
    grumps(),
    throwForKey(),
    exit({ locked: true }),
  ],
});
