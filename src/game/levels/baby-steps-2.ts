import { breather, checkpoint, defineLevel, exit, lastPassenger, relay, run, start, terrain, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Nobody gets left behind: a friend is somebody to wait for, then something to throw, then somebody to go back for. */
export const babySteps2 = defineLevel({
  id: 'baby-steps-v2', name: 'Baby Steps v2', hint: 'Action picks up a friend. Action again throws them.',
  theme: THEMES.mango, ability: 'grab',
  rooms: () => [
    start(),
    terrain((b) => b.rise(1).flat(3).rise(1).flat(3)),
    relay({ latch: true, away: 5 }),
    checkpoint(),
    run('gap grump'),
    checkpoint(),
    throwGap({ soft: true }),
    checkpoint(),
    breather(),
    run('ledge spikes wide'),
    checkpoint(),
    throwGap(),
    checkpoint(),
    lastPassenger(),
    exit(),
  ],
});
