import { airlock, breather, checkpoint, defineLevel, exit, fakeExit, lastPassenger, redCarpet, relay, run, start, terrain, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Nobody gets left behind: a friend is somebody to wait for, something to throw, and somebody you have to come back for. */
export const babySteps = defineLevel({
  id: 'baby-steps', name: 'Baby Steps', hint: 'Action picks up a friend. Action again throws them.',
  theme: THEMES.mango, ability: 'grab',
  rooms: (n) => [
    start(),
    terrain((b) => b.rise(1).flat(3).rise(1).flat(3)),
    relay({ latch: true, away: 5, sign: 'Hold the door!' }),
    checkpoint(),
    terrain((b) => b.sign('Watch the doodle!', 0.4, 3.6).flat(0.5)),
    run(n >= 4 ? 'gap levi wide' : 'gap levi'),
    checkpoint(),
    throwGap({ soft: true, sign: 'Trust fall!' }),
    checkpoint(),
    breather(),
    redCarpet({ sign: 'Freshly vacuumed!' }),
    checkpoint(),
    terrain((b) => b.sign('Buddy system!', 0.4, 3.6).flat(0.5)),
    lastPassenger(),
    terrain((b) => b.sign("Shhh... Levi's napping", 0.4, 3.8).flat(0.5)),
    run(n >= 4 ? 'sleeplevi spikes wide' : 'sleeplevi wide'),
    checkpoint(),
    terrain((b) => b.sign('All aboard!', 0.4, 3.6).flat(0.5)),
    airlock(),
    fakeExit({ sign: 'Home free!' }),
    exit(),
  ],
});
