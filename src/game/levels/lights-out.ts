import { Dark } from '../modifiers/dark.ts';
import { checkpoint, codeLock, defineLevel, exit, flipBridge, grumps, hat, magpie, slalom, start, terrain, thicket } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Everyone carries a little light, and it adds up. */
export const lightsOut = defineLevel({
  id: 'lights-out', name: 'Lights Out', hint: 'You glow brighter together.',
  theme: THEMES.night, ability: 'shove', modifiers: () => [new Dark()],
  rooms: () => [
    start(),
    terrain((b) => b.gap(2.4).flat(4).spikes(2).flat(4).rise(1).flat(4).gap(2.6).flat(3)),
    hat('fire', 0),
    checkpoint(),
    grumps(),
    flipBridge(),
    checkpoint(),
    codeLock(),
    checkpoint(),
    magpie(),
    thicket(),
    slalom({ ledges: 2 }),
    exit(),
  ],
});
