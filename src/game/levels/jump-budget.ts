import { breather, chase, checkpoint, defineLevel, exit, gong, oneEach, ration, run, shyGhost, start, terrain, tied, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** First share a shrinking budget, then give everyone their own turn. */
export const jumpBudget = defineLevel({
  id: 'jump-budget', name: 'Jump Budget', hint: 'There are not enough jumps for everybody.',
  theme: THEMES.bile, ability: 'grab',
  rooms: () => [
    start(),
    run('belt crumble gap spikes'),
    checkpoint(),
    ration({ hurdles: ['gap', 'wall'] }),
    checkpoint(),
    run('stomper popper beam beamgap'),
    checkpoint(),
    watched([ration({ hurdles: ['wall', 'gap'], spare: 1 })]),
    checkpoint(),
    breather(),
    watched([tied([gong()])]),
    checkpoint(),
    shyGhost(),
    checkpoint(),
    ration({ hurdles: ['wall', 'gap', 'wall'], spare: 0 }),
    checkpoint(),
    run('grumps ledge spitgap poppers'),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), oneEach()], { speed: () => 50 }),
    checkpoint(),
    exit(),
  ],
});
