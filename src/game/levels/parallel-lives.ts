import { apiece, breather, checkpoint, crateButton, danceFloor, defineLevel, exit, flipBridge, headwind, hoop, hotPotato, overbooked, rift, run, shared, start, steppingStones, swapped, terrain, tied, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** The hardest rooms, across two dimensions. */
export const parallelLives = defineLevel({
  id: 'parallel-lives', name: 'Parallel Lives', hint: 'Two worlds, one bomb.',
  theme: THEMES.lagoon, ability: 'stone', otherSide: THEMES.rift,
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
    breather(),
    steppingStones(),
    checkpoint(),
    rift([shared(watched([terrain((b) => b.flat(9).gap(2.4).flat(4))]))]),
    checkpoint(),
    run('poppers gap'),
    checkpoint(),
    rift([shared(hoop({ lid: 'echo' }))]),
    checkpoint(),
    swapped([tied([crateButton()])]),
    checkpoint(),
    rift([apiece(flipBridge(), headwind({ tiles: 9 })), shared(overbooked())]),
    checkpoint(),
    exit(),
  ],
});
