import { breather, checkpoint, defineLevel, exit, heavyLift, hoist, run, scales, start, watched } from '../rooms/index.ts';
import { dogHoist, dogScales, exactFare, thinIce } from '../rooms/weight-rooms.ts';
import { THEMES } from './themes.ts';

/** Counting heads. Splitting up is the puzzle. */
export const deadWeight = defineLevel({
  id: 'dead-weight', name: 'Dead Weight', hint: 'Not enough is wrong. Too many is also wrong.',
  theme: THEMES.moss, ability: 'grab',
  rooms: () => [
    start(),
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
    exit(),
  ],
});
