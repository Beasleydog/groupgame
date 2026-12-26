import { checkpoint, defineLevel, exit, gong, relay, start, throwForKey, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Throwing people, for their own good. */
export const yeet = defineLevel({
  id: 'yeet', name: 'Yeet', hint: 'Action picks up a friend. Action again throws them.',
  theme: THEMES.candy, ability: 'grab',
  rooms: () => [
    start({ sign: 'Too far to jump.\nNot too far to be thrown.' }),
    throwGap(),
    checkpoint(),
    throwGap({ landing: 1.5, sign: 'Mash jump to escape.' }),
    gong(),
    checkpoint(),
    relay({ crush: true }),
    throwForKey({ sign: 'Go get it, champ.' }),
    exit({ locked: true }),
  ],
});
