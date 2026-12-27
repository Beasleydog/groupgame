import { Dark } from '../modifiers/dark.ts';
import { breather, checkpoint, defineLevel, exit, hat, hatsOff, rift, run, start, terrain } from '../rooms/index.ts';
import { dontWakeTheDog, magpieBlackout, phantomLanterns, redEyeGallery, spotlightPatrol, stormLantern } from '../rooms/lights-out-rooms.ts';
import { THEMES } from './themes.ts';

/** Everyone carries a little light, and it adds up. */
export const lightsOut = defineLevel({
  id: 'lights-out', name: 'Lights Out', hint: 'You glow brighter together.',
  theme: THEMES.night, otherSide: THEMES.rift, ability: 'grab', modifiers: () => [new Dark()],
  rooms: () => [
    start(),
    terrain((b) => b.gap(2.4).flat(4).spikes(2).flat(4.5)),
    dontWakeTheDog(),
    checkpoint(),
    run('sleeplevi gap beamgap'),
    checkpoint(),
    hat('fire', 0),
    spotlightPatrol(),
    checkpoint(),
    magpieBlackout(),
    checkpoint(),
    hatsOff(),
    breather(),
    rift([phantomLanterns()]),
    checkpoint(),
    run('rclevi popper launcher'),
    checkpoint(),
    stormLantern(),
    checkpoint(),
    redEyeGallery(),
    checkpoint(),
    exit(),
  ],
});
