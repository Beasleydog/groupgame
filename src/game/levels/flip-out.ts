import { lerpN } from '../level/scale.ts';
import { doggyDrop, flipFlue, flipGauntlet, tiptoeToggle, trampolineFlip } from '../rooms/flip-rooms.ts';
import { breather, ceilingWalk, chase, checkpoint, defineLevel, exit, flipTower, run, start, swapped, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** One person hopping for fun drops everybody. Tiptoe, bounce, float, drop, and climb on the flip! */
export const flipOut = defineLevel({
  id: 'flip-out', name: 'Flip Out', hint: 'Jumps flip pink and teal. Tiptoe, throw, float, and hold the last vote!',
  theme: THEMES.lagoon, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'Jump = Pink / Teal!', room: 5 }),
    run('popper levi stomper'),
    checkpoint(),
    flipTower({ floors: 3 }),
    checkpoint(),
    tiptoeToggle(),
    checkpoint(),
    run(n >= 4 ? 'belt gap rclevi launcher' : 'belt gap rclevi'),
    checkpoint(),
    trampolineFlip(),
    checkpoint(),
    breather(),
    flipFlue(),
    checkpoint(),
    run(n >= 4 ? 'ice spitgap rclevi stomper' : 'ice spitgap stomper'),
    checkpoint(),
    doggyDrop(),
    checkpoint(),
    ceilingWalk(),
    checkpoint(),
    swapped([chase([terrain((b) => b.flat(5)), flipGauntlet()], { speed: (k) => lerpN(k, 44, 38) })]),
    checkpoint(),
    exit(),
  ],
});
