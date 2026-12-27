import { Dark } from '../modifiers/dark.ts';
import { bellWell, breather, checkpoint, codeLock, crateWall, defineLevel, exit, flipBridge, hat, humanStairs, magpie, ownShoulders, redButtons, run, slalom, start, swapped, terrain, thicket, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Everyone carries a little light, and it adds up. */
export const lightsOut = defineLevel({
  id: 'lights-out', name: 'Lights Out', hint: 'You glow brighter together.',
  theme: THEMES.night, ability: 'grab', modifiers: () => [new Dark()],
  rooms: () => [
    start(),
    terrain((b) => b.gap(2.4).flat(4).spikes(2).flat(4).rise(1).flat(4).gap(2.6).flat(3)),
    checkpoint(),
    hat('fire', 0),
    humanStairs({ toss: true, bush: true }),
    checkpoint(),
    run('popper belt gap wide'),
    checkpoint(),
    flipBridge(),
    checkpoint(),
    run('grump beam crumble perch'),
    checkpoint(),
    breather(),
    swapped([watched([codeLock()])]),
    checkpoint(),
    crateWall(),
    checkpoint(),
    redButtons(),
    checkpoint(),
    ownShoulders(),
    checkpoint(),
    run('stomper spitter beam spikes'),
    checkpoint(),
    magpie(),
    thicket(),
    checkpoint(),
    bellWell(),
    checkpoint(),
    slalom({ ledges: 2 }),
    checkpoint(),
    exit(),
  ],
});
