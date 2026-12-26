import { Dark } from '../modifiers/dark.ts';
import { checkpoint, codeLock, defineLevel, exit, flipBridge, gong, slalom, start, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Everyone carries a little light, and it adds up. */
export const lightsOut = defineLevel({
  id: 'lights-out', name: 'Lights Out', hint: 'You glow brighter together.',
  theme: THEMES.night, ability: 'shove', modifiers: () => [new Dark()],
  rooms: () => [
    start({ sign: 'Stay close. You can see\nfurther that way.' }),
    terrain((b) => b.gap(2.4).flat(4).spikes(2).flat(4).rise(1).flat(4).gap(2.6).flat(3)),
    checkpoint(),
    flipBridge(),
    checkpoint(),
    codeLock(),
    checkpoint(),
    slalom({ ledges: 2 }),
    gong(),
    exit(),
  ],
});
