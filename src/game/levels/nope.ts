import { TILE } from '../core/constants.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { lerpN } from '../level/scale.ts';
import { breather, chase, checkpoint, defineLevel, exit, fakeExit, run, start, terrain, type Room } from '../rooms/index.ts';
import { courtClearance, quietPush, ringAndRun, sinkAndSpring, sitLeviSit } from '../rooms/nope-rooms.ts';
import { THEMES } from './themes.ts';

/** Final temptation prank right after the FakeExit: pushing the red button spawns celebratory pinball chaos! */
const dontPush = (): Room => ({
  lay(b, r) {
    b.sign("...nope! Don't push.", 0.4, 4.0).flat(2.2);
    b.add(Button, { x: b.x, y: b.y, w: 52, emits: r('troll'), evil: true, linger: 4.5 }).flatPx(52);
    const x0 = b.x;
    b.add(Bumper, { x: x0 + 1.8 * TILE, y: b.y - 1.5 * TILE, r: 22, when: r('troll'), color: '#ff2ec4' });
    b.add(Bumper, { x: x0 + 3.5 * TILE, y: b.y - 2.9 * TILE, r: 22, when: r('troll'), color: '#ff5252' });
    b.add(Bumper, { x: x0 + 5.1 * TILE, y: b.y - 1.5 * TILE, r: 22, when: r('troll'), color: '#ffc531' });
    b.flat(6.2).mark(r('end'), -20);
  },
  *solve(bot, r) {
    yield* bot.idle(bot.role * 0.14);
    yield* bot.go(bot.at(r('end')), { through: true });
  },
});

/** The first chase is about running. Every chase after it is about thinking while being chased. */
export const nope = defineLevel({
  id: 'nope', name: 'Nope', hint: 'Run.',
  theme: THEMES.blood, ability: 'grab',
  rooms: (n) => [
    start({ room: 2, sign: 'Nothing to see here.' }),
    chase([terrain((b) =>
      b.sign('NOPE!', 0.4, 3.8).flat(4).gap(2.4)
        .sign('Keep running!', 1.0, 3.6).flat(5).rise(1).flat(5).gap(2.4)
        .sign('Totally safe ->', 1.2, 3.6).flat(5).spikes(2).flat(5),
    )], { speed: (k) => lerpN(k, 168, 138) }),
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
    fakeExit({ sign: 'Finally! The exit!' }),
    dontPush(),
    exit(),
  ],
});
