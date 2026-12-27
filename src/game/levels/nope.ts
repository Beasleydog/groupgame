import { lerpN } from '../level/scale.ts';
import { breather, chase, checkpoint, defineLevel, exit, run, start, terrain } from '../rooms/index.ts';
import { courtClearance, quietPush, ringAndRun, sinkAndSpring, sitLeviSit } from '../rooms/nope-rooms.ts';
import { THEMES } from './themes.ts';

/** The first chase is about running. Every chase after it is about thinking while being chased. */
export const nope = defineLevel({
  id: 'nope', name: 'Nope', hint: 'Run.',
  theme: THEMES.blood, ability: 'grab',
  rooms: (n) => [
    start({ room: 2 }),
    chase([terrain((b) => b.flat(4).gap(2.4).flat(5).rise(1).flat(5).gap(2.4).flat(5).spikes(2).flat(5))], { speed: (k) => lerpN(k, 168, 138) }),
    checkpoint(),
    chase([terrain((b) => b.flat(4)), sinkAndSpring()], { speed: (k) => lerpN(k, 88, 66) }),
    checkpoint(),
    run(n >= 4 ? 'sleeplevi popper launcher wide' : 'sleeplevi popper wide'),
    checkpoint(),
    chase([terrain((b) => b.flat(4)), ringAndRun()], { speed: (k) => lerpN(k, 92, 66) }),
    checkpoint(),
    chase([terrain((b) => b.flat(4)), quietPush()], { speed: (k) => lerpN(k, 92, 68) }),
    checkpoint(),
    breather(),
    run(n >= 4 ? 'rclevi launcher crumble popper' : 'rclevi crumble wide'),
    checkpoint(),
    chase([terrain((b) => b.flat(4)), sitLeviSit()], { speed: (k) => lerpN(k, 76, 58) }),
    checkpoint(),
    chase([terrain((b) => b.flat(4)), courtClearance()], { speed: (k) => lerpN(k, 68, 52) }),
    checkpoint(),
    exit(),
  ],
});
