import { airlift, checkpoint, defineLevel, exit, start, throwForKey, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Throwing people, for their own good. */
export const yeet = defineLevel({
  id: 'yeet', name: 'Yeet', hint: 'Action picks up a friend. Action again throws them.',
  theme: THEMES.candy, ability: 'grab',
  rooms: (n) => [
    start({ sign: n === 2 ? 'Throw one across.\nLand on the far pad.' : 'Throw one across.\nThrower, come back\nto help hold the pad.' }),
    throwGap(),
    checkpoint(),
    airlift({ sign: 'The far pad wants half of you.\nMash jump to escape.' }),
    checkpoint(),
    throwForKey({ sign: 'Go get it, champ.' }),
    exit({ locked: true }),
  ],
});
