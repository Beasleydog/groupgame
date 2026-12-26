import { TILE } from '../core/constants.ts';
import { Laser } from '../entities/laser.ts';
import { lerpN } from '../level/scale.ts';
import { Swap } from '../modifiers/swap.ts';
import { checkpoint, defineLevel, exit, ferry, relay, start, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

export const identityCrisis = defineLevel({
  id: 'identity-crisis', name: 'Identity Crisis', hint: 'Every so often, you become somebody else.',
  theme: THEMES.dusk, ability: 'shove',
  modifiers: (n) => [new Swap(lerpN(n, 10, 13))],
  rooms: () => [
    start({ sign: 'Watch the timer.\nThen find yourself.', room: 3 }),
    terrain((b) => b.gap(2.5).flat(4).spikes(2).flat(4).rise(2).flat(4)),
    checkpoint(),
    relay(),
    terrain((b) => b.gap(3).flat(3)),
    checkpoint(),
    ferry(),
    terrain((b) => b.flat(1).add(Laser, { x: b.x + 40, y: b.y - 6 * TILE, aim: 'down', on: 1.2, pause: 2 }).flat(4).spikes(2.5)),
    exit(),
  ],
});
