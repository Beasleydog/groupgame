import { TILE } from '../core/constants.ts';
import { Ice } from '../entities/ice.ts';
import { breather, checkpoint, defineLevel, exit, heavyLift, hoist, run, scales, start, terrain, watched } from '../rooms/index.ts';
import { dogHoist, dogScales, exactFare, thinIce } from '../rooms/weight-rooms.ts';
import { THEMES } from './themes.ts';

/** Counting heads. Splitting up is the puzzle. */
export const deadWeight = defineLevel({
  id: 'dead-weight', name: 'Dead Weight', hint: 'Not enough is wrong. Too many is also wrong.',
  theme: THEMES.moss, ability: 'grab',
  rooms: () => [
    start({ sign: 'STRICT WEIGHT LIMITS\nExact counts only!' }),
    run('stomper ice perch wide'),
    checkpoint(),
    scales(),
    checkpoint(),
    thinIce(),
    checkpoint(),
    hoist(),
    checkpoint(),
    heavyLift(),
    checkpoint(),
    breather(),
    terrain((b) => b.sign('PRO TIP:\nBooped Levi = Weight 2!', -1.5, 3.8)),
    run('sleeplevi ice beam perch'),
    checkpoint(),
    exactFare(),
    checkpoint(),
    dogScales(),
    checkpoint(),
    run('launcher ice rclevi spikes'),
    checkpoint(),
    watched([scales()]),
    checkpoint(),
    dogHoist(),
    checkpoint(),
    terrain((b) => b.sign('WEIGHT CHECK PASSED!\nSlide to the exit!', 0.4, 3.8).add(Ice, { x: b.x, y: b.y, w: 6 * TILE, slip: 0.12 }).flat(6)),
    exit(),
  ],
});
