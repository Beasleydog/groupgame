import { bellWell, breather, chase, checkpoint, defineLevel, exit, hoop, rift, run, shared, splitCode, start, statues, steppingStones, swapped, terrain, tied, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** A new action button: be scenery for your friends. */
export const stoneCold = defineLevel({
  id: 'stone-cold', name: 'Stone Cold', hint: 'Hold the button to be a statue. Do not let go.',
  theme: THEMES.slate, ability: 'stone',
  rooms: (n) => [
    start(),
    run('spitter crumble gap beamgap'),
    checkpoint(),
    steppingStones({ stones: 1 }),
    checkpoint(),
    run('stomper popper ledge spitgap'),
    checkpoint(),
    statues(),
    checkpoint(),
    hoop({ lid: 'echo' }),
    checkpoint(),
    breather(),
    watched([steppingStones({ stones: n < 3 ? 1 : 2 })]),
    checkpoint(),
    swapped([rift([shared(bellWell())])]),
    checkpoint(),
    run('grumps gap popper stomper'),
    checkpoint(),
    tied([statues({ with: 'wind', tiles: 20 })]),
    checkpoint(),
    rift([splitCode()]),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), steppingStones({ stones: 1 })], { speed: () => 60 }),
    checkpoint(),
    exit(),
  ],
});
