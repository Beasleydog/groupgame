import { breather, checkpoint, dark, defineLevel, exit, run, shyGhost, start } from '../rooms/index.ts';
import { blackoutGale, dropAnchor, stormCellar, windVane } from '../rooms/weather-warning-rooms.ts';
import { THEMES } from './themes.ts';

/** Stone against wind. */
export const weatherWarning = defineLevel({
  id: 'weather-warning', name: 'Weather Warning', hint: 'Hold Action to anchor in the storm.',
  theme: THEMES.storm, ability: 'stone',
  rooms: (n) => [
    start(),
    run('ice grump spikes'),
    checkpoint(),
    dropAnchor(),
    checkpoint(),
    windVane(),
    checkpoint(),
    breather(),
    run('stomper spitter ice'),
    checkpoint(),
    stormCellar(),
    checkpoint(),
    run(n >= 4 ? 'stomper poppers ice' : 'stomper popper ice'),
    checkpoint(),
    dark([shyGhost()]),
    checkpoint(),
    dark([blackoutGale()]),
    checkpoint(),
    exit(),
  ],
});
