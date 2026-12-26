import { checkpoint, defineLevel, exit, headwind, start, statues, steppingStones, stormCrate } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Stone against wind. */
export const weatherWarning = defineLevel({
  id: 'weather-warning', name: 'Weather Warning', hint: 'It comes in gusts. Statues do not blow away.',
  theme: THEMES.storm, ability: 'stone',
  rooms: () => [
    start({ sign: 'When it stops, run.\nWhen it starts, be a rock.' }),
    statues({ with: 'wind' }),
    checkpoint(),
    steppingStones(),
    checkpoint(),
    headwind({ tiles: 12, spikes: true }),
    checkpoint(),
    stormCrate({ sign: 'This gust never stops.\nBring your own shelter.' }),
    exit(),
  ],
});
