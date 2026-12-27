import { PUZZLES, checkpoint, defineLevel, exit, headwind, liveWire, start, statues, steppingStones, stormCrate, run, hangout } from '../rooms/index.ts';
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
    hangout('jelly'),
    checkpoint(),
    run('stomper belt popper wide'),
    checkpoint(),
    headwind({ tiles: 12, spikes: true }),
    checkpoint(),
    run('belt beam gap grump'),
    checkpoint(),
    PUZZLES.storm(),
    liveWire({ spare: 'water' }),
    checkpoint(),
    stormCrate(),
    exit(),
  ],
});
