import { apiece, checkpoint, danceFloor, defineLevel, exit, flipBridge, headwind, hotPotato, overbooked, rift, shared, start, terrain, watched, run, twoLanes, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** The hardest rooms, across two dimensions. */
export const parallelLives = defineLevel({
  id: 'parallel-lives', name: 'Parallel Lives', hint: 'Two worlds, one bomb.',
  theme: THEMES.lagoon, ability: 'shove', otherSide: THEMES.rift,
  rooms: () => [
    start(),
    run('spitgap beam wide'),
    checkpoint(),
    rift([shared(hotPotato([terrain((b) => b.flat(14).rise(1).flat(12).gap(2).flat(12).rise(-1).flat(20))]))]),
    checkpoint(),
    run('stomper ledge'),
    checkpoint(),
    rift([shared(danceFloor({ secret: true }))]),
    checkpoint(),
    hangout('bounce'),
    checkpoint(),
    run('poppers gap'),
    checkpoint(),
    rift([shared(watched([terrain((b) => b.flat(9).gap(2.4).flat(4))]))]),
    checkpoint(),
    twoLanes(),
    checkpoint(),
    rift([apiece(flipBridge(), headwind({ tiles: 9 })), shared(overbooked())]),
    exit(),
  ],
});
