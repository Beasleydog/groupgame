import { PUZZLES, checkpoint, defineLevel, exit, headwind, liveWire, start, statues, steppingStones, stormCrate } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Stone against wind. */
export const weatherWarning = defineLevel({
  id: 'weather-warning', name: 'Weather Warning', hint: 'It comes in gusts. Statues do not blow away.',
  theme: THEMES.storm, ability: 'stone',
  rooms: () => [
    start(),
    statues({ with: 'wind' }),
    checkpoint(),
    steppingStones(),
    checkpoint(),
    headwind({ tiles: 12, spikes: true }),
    checkpoint(),
    PUZZLES.storm(),
    liveWire(),
    checkpoint(),
    stormCrate(),
    exit(),
  ],
});
