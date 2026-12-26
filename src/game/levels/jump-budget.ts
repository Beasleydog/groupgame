import { checkpoint, defineLevel, exit, oneEach, ration, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** First somebody does the jumping, then everybody must, then nobody may slip. */
export const jumpBudget = defineLevel({
  id: 'jump-budget', name: 'Jump Budget', hint: 'There are not enough jumps for everybody.',
  theme: THEMES.bile, ability: 'shove',
  rooms: () => [
    start({ sign: 'You share these.\nHands off the button.' }),
    ration(),
    checkpoint(),
    oneEach({ sign: 'Now you get your own.\nDo not lose it.' }),
    checkpoint(),
    ration({ hurdles: ['wall', 'gap', 'wall', 'gap'], spare: 0, sign: 'Exactly enough.' }),
    exit(),
  ],
});
