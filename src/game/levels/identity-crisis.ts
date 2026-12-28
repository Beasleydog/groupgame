import { TILE } from '../core/constants.ts';
import { Bumper } from '../entities/bumper.ts';
import { MoonZone } from '../entities/moon-zone.ts';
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
    start({ room: 3, sign: 'Wait... who am I?' }),
    terrain((b) => b.sign('Check your shoes!', 0.4, 3.6).gap(2.5).sign('Wrong body?', 0.8, 3.6).flat(4).spikes(2).flat(4)),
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
    terrain((b) => {
      b.sign('Act 2 Finale!', 1.2, 4.8);
      b.add(MoonZone, { x: b.x + 0.6 * TILE, y: b.y - 6.4 * TILE, w: 6.4 * TILE, h: 6.4 * TILE, gravity: 0.42 });
      b.add(Bumper, { x: b.x + 2.4 * TILE, y: b.y - 4.4 * TILE, r: 22, color: '#ff2ec4' });
      b.add(Bumper, { x: b.x + 5.2 * TILE, y: b.y - 4.4 * TILE, r: 22, color: '#7be0ff' });
      b.flat(7.6);
    }),
    exit(),
  ],
});
