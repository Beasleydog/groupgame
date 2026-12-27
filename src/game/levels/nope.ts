import { Spring } from '../entities/spring.ts';
import { chase, checkpoint, crumbles, defineLevel, everyone, exit, hat, start, terrain, thicket, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** The first chase is about running. The second is about waiting while being chased. */
export const nope = defineLevel({
  id: 'nope', name: 'Nope', hint: 'Run.',
  theme: THEMES.blood, ability: 'shove',
  rooms: () => [
    start({ room: 3 }),
    chase([
      terrain((b) => b.flat(4).gap(2).flat(4).rise(1).flat(3).rise(1).flat(3).gap(3).flat(3).spikes(2).flat(5).rise(-2).flat(4).gap(2.5).flat(3)),
    ]),
    checkpoint(),
    hangout('disco'),
    checkpoint(),
    run('beam crumble popper spitter'),
    checkpoint(),
    hat('fire', 0),
    terrain((b) => b.flat(4)),
    chase([
      terrain((b) => b.flat(3)),
      crumbles({ count: 3, rush: true }),
      terrain((b) => b.flat(2)),
      // Everybody has to be here before it opens. It is right behind you.
      everyone({ gate: { speed: 700 } }),
      thicket(),
      terrain((b) => b.flat(2).add(Spring, { x: b.x, y: b.y, power: 1000 }).flat(2).rise(4).flat(3).rise(-3).flat(3).gap(3).flat(3)),
    ]),
    exit(),
  ],
});
