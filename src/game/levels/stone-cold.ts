import { checkpoint, defineLevel, exit, grumps, start, statues, steppingStones, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** A new action button: be scenery for your friends. */
export const stoneCold = defineLevel({
  id: 'stone-cold', name: 'Stone Cold', hint: 'Hold the button to be a statue. Do not let go.',
  theme: THEMES.slate, ability: 'stone',
  rooms: (n) => [
    start(),
    steppingStones({ stones: 1 }),
    checkpoint(),
    grumps({ count: 2 }),
    statues(),
    checkpoint(),
    watched([steppingStones({ stones: n < 3 ? 1 : 2 })]),
    exit(),
  ],
});
