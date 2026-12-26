import { checkpoint, defineLevel, exit, start, statues, steppingStones, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** A new action button: be scenery for your friends. */
export const stoneCold = defineLevel({
  id: 'stone-cold', name: 'Stone Cold', hint: 'Hold the button to be a statue. Do not let go.',
  theme: THEMES.slate, ability: 'stone',
  rooms: (n) => [
    start({ sign: 'Statues do not mind spikes.\nOr being walked on.' }),
    steppingStones({ stones: 1 }),
    checkpoint(),
    statues({ sign: 'Hide behind a statue.\nAll turn to stone on the pad.' }),
    checkpoint(),
    watched([steppingStones({ stones: n < 3 ? 1 : 2 })], { sign: 'Freeze when it looks.\nStones, keep holding!' }),
    exit(),
  ],
});
