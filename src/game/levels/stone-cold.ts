import { TILE } from '../core/constants.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { crowd, lerpN } from '../level/scale.ts';
import { chase, checkpoint, defineLevel, exit, run, start, steppingStones, terrain } from '../rooms/index.ts';
import { divingBell, goingUnder, lastStand, totemKennel, turretCart } from '../rooms/stone-cold-rooms.ts';
import { THEMES } from './themes.ts';

/** A new action button: be scenery for your friends. */
export const stoneCold = defineLevel({
  id: 'stone-cold', name: 'Stone Cold', hint: 'Hold the button to be a statue. Do not let go.',
  theme: THEMES.slate, ability: 'stone',
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'launcher beam levi spikes' : 'beam spitter levi spikes'),
    checkpoint(),
    steppingStones({ stones: 1 }),
    checkpoint(),
    divingBell(),
    checkpoint(),
    run(n >= 4 ? 'launcher rclevi beamgap popper' : 'levi beamgap popper spitter'),
    checkpoint(),
    turretCart(),
    checkpoint(),
    terrain((b) => {
      const w = Math.round(2.5 * TILE + crowd(b.n, 0) / 2);
      b.sign('SCULPTURE GARDEN\nJump + Stone = Anvil!', 0.4, 4.6);
      b.add(MoonZone, { x: b.x + 8, y: b.y - 5.2 * TILE, w: Math.max(120, w - 16), h: 4.8 * TILE, gravity: 0.4 });
      b.flat(2.5).flatPx(crowd(b.n, 0) / 2);
    }),
    totemKennel(),
    checkpoint(),
    goingUnder(),
    checkpoint(),
    run(n >= 4 ? 'launcher sleeplevi beamgap rclevi' : 'sleeplevi spitter beamgap levi'),
    checkpoint(),
    chase([terrain((b) => { b.sign('RUN! STATUES FIRST!', 0.6, 3.4); b.flat(6); }), lastStand()], { speed: (n) => lerpN(n, 52, 46) }),
    checkpoint(),
    exit(),
  ],
});
