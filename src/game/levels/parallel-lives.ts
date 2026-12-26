import { apiece, checkpoint, danceFloor, defineLevel, exit, flipBridge, headwind, hotPotato, oneEach, overbooked, rift, shared, start, terrain, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** The hardest rooms, across two dimensions. */
export const parallelLives = defineLevel({
  id: 'parallel-lives', name: 'Parallel Lives', hint: 'Two worlds, one bomb.',
  theme: THEMES.lagoon, ability: 'shove', otherSide: THEMES.rift,
  rooms: () => [
    start({ sign: 'Whatever you have, they have.\nIncluding the bomb.' }),
    rift([shared(hotPotato([terrain((b) => b.flat(7))]))]),
    checkpoint(),
    rift([shared(danceFloor({ secret: true }))], { sign: 'The one who knows\nmight be over there.' }),
    checkpoint(),
    rift([shared(watched([terrain((b) => b.flat(9).gap(2.4).flat(4))]))], { sign: 'It has an eye in each.' }),
    checkpoint(),
    rift([apiece(flipBridge(), headwind({ tiles: 9 })), shared(overbooked())], { sign: 'Same time, different problem.' }),
    checkpoint(),
    rift([shared(oneEach())]),
    exit(),
  ],
});
