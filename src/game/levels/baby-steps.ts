import { airlock, breather, checkpoint, defineLevel, exit, lastPassenger, redCarpet, relay, run, start, terrain, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Nobody gets left behind: a friend is somebody to wait for, something to throw, and somebody you have to come back for. */
export const babySteps = defineLevel({
  id: 'baby-steps', name: 'Baby Steps', hint: 'Action picks up a friend. Action again throws them.',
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
    redCarpet(),
    checkpoint(),
    lastPassenger(),
    run('ledge spikes wide'),
    checkpoint(),
    airlock(),
    exit(),
  ],
});
