import { checkpoint, defineLevel, exit, oneEach, ration, start, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** First share a shrinking budget, then give everyone their own turn. */
export const jumpBudget = defineLevel({
  id: 'jump-budget', name: 'Jump Budget', hint: 'There are not enough jumps for everybody.',
  theme: THEMES.bile, ability: 'shove',
  rooms: () => [
    start(),
    run('belt crumble gap spikes'),
    checkpoint(),
    ration({ hurdles: ['gap', 'wall'] }),
    checkpoint(),
    run('stomper popper beam beamgap'),
    checkpoint(),
    ration({ hurdles: ['wall', 'gap', 'wall'], spare: 0 }),
    checkpoint(),
    hangout('bounce'),
    checkpoint(),
    run('grumps ledge spitgap poppers'),
    checkpoint(),
    oneEach(),
    exit(),
  ],
});
