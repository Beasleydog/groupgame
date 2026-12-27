import { blocked, checkpoint, defineLevel, exit, mirages, rift, start, run, twoLanes, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Two dimensions, two cameras. Each half holds the key to the other half. */
export const otherSide = defineLevel({
  id: 'other-side', name: 'The Other Side', hint: 'Half of you are about to leave.',
  theme: THEMES.dusk, ability: 'shove', otherSide: THEMES.rift,
  rooms: () => [
    start(),
    run('gap ledge spitter poppers'),
    checkpoint(),
    rift([blocked(0, 'gate'), blocked(1, 'gate')]),
    checkpoint(),
    run('popper beam ledge spitgap'),
    checkpoint(),
    hangout('ball'),
    checkpoint(),
    rift([blocked(1, 'bridge'), blocked(0, 'spikes'), blocked(1, 'wall')]),
    checkpoint(),
    twoLanes(),
    checkpoint(),
    rift([mirages(0), blocked(1, 'gate')]),
    exit(),
  ],
});
