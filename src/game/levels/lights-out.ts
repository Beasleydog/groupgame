import { TILE } from '../core/constants.ts';
import { FakeExit } from '../entities/fake-exit.ts';
import { Dark } from '../modifiers/dark.ts';
import { breather, checkpoint, defineLevel, exit, hat, hatsOff, rift, run, start, terrain } from '../rooms/index.ts';
import { dontWakeTheDog, magpieBlackout, phantomLanterns, redEyeGallery, spotlightPatrol, stormLantern } from '../rooms/lights-out-rooms.ts';
import { THEMES } from './themes.ts';

/** Everyone carries a little light, and it adds up. */
export const lightsOut = defineLevel({
  id: 'lights-out', name: 'Lights Out', hint: 'You glow brighter together.',
  theme: THEMES.night, otherSide: THEMES.rift, ability: 'grab', modifiers: () => [new Dark()],
  rooms: (n) => [
    start(),
    terrain((b) => b.sign('HUDDLE UP!', 0.2, 2.6).gap(2.4).flat(4).sign('WATCH YOUR STEP', -2.6, 2.4).spikes(2).flat(4.5)),
    dontWakeTheDog(),
    checkpoint(),
    run(n >= 4 ? 'sleeplevi gap beamgap rclevi' : 'sleeplevi gap beamgap'),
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
    run(n >= 4 ? 'rclevi popper launcher ice' : 'rclevi popper launcher'),
    checkpoint(),
    stormLantern(),
    checkpoint(),
    redEyeGallery(),
    checkpoint(),
    terrain((b) => b.flat(5.5).sign('DEFINITELY THE EXIT', -0.4, 3.0).add(FakeExit, { x: b.x + 1.0 * TILE, y: b.y }).flat(3.2).sign('GOTCHA!', -1.4, 2.5)),
    exit(),
  ],
});
