import { TILE } from '../core/constants.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { checkpoint, cloudNine, defineLevel, exit, run, seesaw, skyAlleyOop, skyLeapfrog, start, stompLaunch, terrain, topDog } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Every way up there is, all of them needing everybody. */
export const goingUp = defineLevel({
  id: 'going-up', name: 'Going Up', hint: 'Every way up is somebody else.',
  theme: THEMES.sky, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'Look up!' }),
    run(n >= 4 ? 'up popper levi up perch' : 'up popper up perch'),
    checkpoint(),
    stompLaunch(),
    checkpoint(),
    seesaw({ crate2p: true }),
    checkpoint(),
    skyLeapfrog(),
    checkpoint(),
    // Scenic mid-level cloud overlook landmark!
    terrain((b) => {
      b.block(0.8, 3.8, 3.4, 0.4, true);
      b.sign('Halfway to\nthe clouds!', 0.6, 5.8).flat(4.5);
    }),
    run(n >= 4 ? 'ledge rclevi crumble stomper' : 'ledge crumble stomper'),
    checkpoint(),
    skyAlleyOop(),
    checkpoint(),
    topDog(),
    checkpoint(),
    run(n >= 4 ? 'launcher sleeplevi poppers up' : 'launcher sleeplevi popper up'),
    checkpoint(),
    terrain((b) => b.sign('Final ascent:\nCLOUD NINE!', 0.4, 4.0).flat(2)),
    cloudNine(),
    checkpoint(),
    // Act 1 Summit Celebration: a dreamy low-gravity Cloud Nine canopy carrying everyone into the exit!
    terrain((b) => {
      b.add(MoonZone, { x: b.x - 1.2 * TILE, y: b.y - 6.2 * TILE, w: 9.8 * TILE, h: 6.2 * TILE, gravity: 0.36 });
      b.sign('ACT 1 SUMMIT!\nFloat on home!', 0.4, 4.4).flat(2.4);
    }),
    exit(),
  ],
});
