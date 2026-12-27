import { PUZZLES, breather, checkpoint, dark, defineLevel, exit, hatsOff, headwind, liveWire, run, start, statues, steppingStones, stormCrate, swapped, tied } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Stone against wind. */
export const weatherWarning = defineLevel({
  id: 'weather-warning', name: 'Weather Warning', hint: 'It comes in gusts. Statues do not blow away.',
  theme: THEMES.storm, ability: 'stone',
  rooms: () => [
    start(),
    run('spitter grump ledge spitgap'),
    checkpoint(),
    statues({ with: 'wind' }),
    checkpoint(),
    run('beamgap gap grumps'),
    checkpoint(),
    steppingStones(),
    checkpoint(),
    breather(),
    stormCrate(),
    checkpoint(),
    tied([headwind({ tiles: 12, spikes: true })]),
    checkpoint(),
    run('stomper belt popper wide'),
    checkpoint(),
    PUZZLES.storm(),
    liveWire({ spare: 'water' }),
    hatsOff(),
    checkpoint(),
    dark([statues()]),
    checkpoint(),
    swapped([steppingStones({ stones: 2 })]),
    checkpoint(),
    exit(),
  ],
});
