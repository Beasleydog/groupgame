import { Swap } from '../modifiers/swap.ts';
import { lerpN } from '../level/scale.ts';
import { breather, chase, checkpoint, defineLevel, exit, humanStairs, run, start, terrain, tied } from '../rooms/index.ts';
import { bodyShop, crashTheParty, ejectorSeat, glassHouse, hotAirmail, panicButtons } from '../rooms/swap-rooms.ts';
import { THEMES } from './themes.ts';

/** Old tricks, wrong body. */
export const identityCrisis = defineLevel({
  id: 'identity-crisis', name: 'Identity Crisis', hint: 'Every so often, you become somebody else.',
  theme: THEMES.dusk, ability: 'grab', modifiers: (n) => [new Swap(lerpN(n, 10, 13))],
  rooms: (n) => [
    start({ room: 3 }),
    terrain((b) => b.gap(2.5).flat(4).spikes(2).flat(4)),
    checkpoint(),
    glassHouse(),
    checkpoint(),
    humanStairs({ toss: true }),
    checkpoint(),
    run(n >= 4 ? 'levi gap popper launcher' : 'levi gap popper stomper'),
    checkpoint(),
    bodyShop(),
    checkpoint(),
    breather(),
    hotAirmail(),
    checkpoint(),
    run(n >= 4 ? 'sleeplevi poppers rclevi stomper' : 'sleeplevi gap rclevi stomper'),
    checkpoint(),
    ejectorSeat(),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), tied([panicButtons()])], { speed: (k) => lerpN(k, 64, 52) }),
    checkpoint(),
    run(n >= 4 ? 'launcher stomper rclevi' : 'launcher gap stomper'),
    checkpoint(),
    crashTheParty(),
    checkpoint(),
    exit(),
  ],
});
