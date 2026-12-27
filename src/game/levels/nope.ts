import { Spring } from '../entities/spring.ts';
import { bellWell, breather, chase, checkpoint, crateStep, crumbles, defineLevel, drumLedge, everyone, exit, gong, hoop, hotPotato, run, start, terrain, throwGap, tied } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** The first chase is about running. The second is about waiting while being chased. */
export const nope = defineLevel({
  id: 'nope', name: 'Nope', hint: 'Run.',
  theme: THEMES.blood, ability: 'grab',
  rooms: () => [
    start({ room: 3 }),
    chase([
      terrain((b) => b.flat(4).gap(2).flat(4).rise(1).flat(3).rise(1).flat(3).gap(3).flat(3).spikes(2).flat(5).rise(-2).flat(4).gap(2.5).flat(3)),
    ]),
    checkpoint(),
    breather(),
    run('beam crumble popper spitter'),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), throwGap(), crateStep()], { speed: () => 62 }),
    checkpoint(),
    tied([drumLedge({ up: 6 })]),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(14).rise(1).flat(8).rise(-1).flat(9))]),
    checkpoint(),
    breather(),
    chase([terrain((b) => b.flat(6)), hoop({ lid: 'held' }), terrain((b) => b.flat(3)), gong()], { speed: () => 52 }),
    checkpoint(),
    run('poppers beam wide'),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), bellWell()], { speed: () => 45 }),
    checkpoint(),
    chase([
      terrain((b) => b.flat(3)),
      crumbles({ count: 3, rush: true }),
      terrain((b) => b.flat(2)),
      // Everybody has to be here before it opens. It is right behind you.
      everyone({ gate: { speed: 700 } }),
      terrain((b) => b.flat(2).add(Spring, { x: b.x, y: b.y, power: 1000 }).flat(2).rise(4).flat(3).rise(-3).flat(3).gap(3).flat(3)),
    ]),
    checkpoint(),
    exit(),
  ],
});
