import { Swap } from '../modifiers/swap.ts';
import { lerpN } from '../level/scale.ts';
import { checkpoint, danceFloor, defineLevel, exit, ferry, gong, grumps, relay, start, terrain, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Old tricks, wrong body. */
export const identityCrisis = defineLevel({
  id: 'identity-crisis', name: 'Identity Crisis', hint: 'Every so often, you become somebody else.',
  theme: THEMES.dusk, ability: 'shove', modifiers: (n) => [new Swap(lerpN(n, 10, 13))],
  rooms: () => [
    start({ room: 3 }),
    terrain((b) => b.gap(2.5).flat(4).spikes(2).flat(4)),
    gong(),
    checkpoint(),
    run('grump gap popper stomper'),
    checkpoint(),
    relay(),
    checkpoint(),
    hangout('prank'),
    checkpoint(),
    run('stomper gap stomper stomper'),
    checkpoint(),
    grumps(),
    ferry(),
    terrain((b) => b.flat(4).spikes(2).flat(2)),
    danceFloor({ rounds: 2 }),
    exit(),
  ],
});
