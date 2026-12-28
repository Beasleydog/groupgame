import { TILE } from '../core/constants.ts';
import { FakeExit } from '../entities/fake-exit.ts';
import { lerpN } from '../level/scale.ts';
import { breather, chase, checkpoint, defineLevel, exit, run, start, terrain } from '../rooms/index.ts';
import { carpoolLane, crossingGuard, expressLane, gridlockEscape, mergeAhead } from '../rooms/rush-hour-rooms.ts';
import { THEMES } from './themes.ts';

/** Green light means go. Red light means crunch. */
export const rushHour = defineLevel({
  id: 'rush-hour',
  name: 'Rush Hour',
  hint: 'Green light means go. Red light means crunch.',
  theme: THEMES.blood,
  ability: 'grab',
  rooms: (n) => [
    start({ room: 2 }),
    chase([terrain((b) => b.flat(4)), expressLane()], { speed: (m) => lerpN(m, 98, 76) }),
    checkpoint(),
    run(n >= 4 ? 'belt spitgrump spitter wide' : 'belt spitgrump wide'),
    checkpoint(),
    carpoolLane(),
    checkpoint(),
    breather(),
    crossingGuard(),
    checkpoint(),
    run(n >= 4 ? 'stompers belt rclevi poppers' : 'stomper belt rclevi popper'),
    checkpoint(),
    mergeAhead(),
    checkpoint(),
    chase([terrain((b) => b.flat(4)), gridlockEscape()], { speed: (m) => lerpN(m, 90, 70) }),
    checkpoint(),
    terrain((b) => b.flat(5.5).sign('EXACT CHANGE ONLY', -0.6, 3.0).add(FakeExit, { x: b.x + 1.0 * TILE, y: b.y }).flat(3.2)),
    exit(),
  ],
});
