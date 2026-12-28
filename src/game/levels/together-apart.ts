import { Bumper } from '../entities/bumper.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { TILE } from '../core/constants.ts';
import { crowd } from '../level/scale.ts';
import { checkpoint, defineLevel, exit, rift, run, start, terrain } from '../rooms/index.ts';
import { ghostBounce, ghostRelay, heistConvoy, silentDraft, vaultCode } from '../rooms/together-apart-rooms.ts';
import { THEMES } from './themes.ts';

/** Two parallel dimensions running one coordinated heist — neither side can cross alone. */
export const togetherApart = defineLevel({
  id: 'together-apart', name: 'Together Apart', hint: 'Two worlds. One heist. Sync up.',
  theme: THEMES.lagoon, ability: 'grab', otherSide: THEMES.rift,
  rooms: () => [
    start(),
    run('sleeplevi crumble beamgap'),
    checkpoint(),
    rift([silentDraft()]),
    checkpoint(),
    run('launcher rclevi poppers'),
    checkpoint(),
    rift([ghostBounce()]),
    checkpoint(),
    rift([vaultCode()]),
    checkpoint(),
    terrain((b) => {
      const w = Math.round(2.5 * TILE + crowd(b.n, 0) / 2);
      b.sign('HALF-TIME: Zero-G Safe House!', 0.4, 4.4);
      b.add(MoonZone, { x: b.x + 8, y: b.y - 5.2 * TILE, w: Math.max(120, w - 16), h: 5.0 * TILE, gravity: 0.42 });
      b.add(Bumper, { x: b.x + w / 2, y: b.y - 3.6 * TILE, r: 22, power: 680, color: '#00f5d4' });
      b.flat(2.5).flatPx(crowd(b.n, 0) / 2);
    }),
    rift([ghostRelay()]),
    checkpoint(),
    run('launcher beamgap levis'),
    checkpoint(),
    rift([heistConvoy()]),
    checkpoint(),
    exit(),
  ],
});
