import { breather, checkpoint, dark, defineLevel, exit, run, start } from '../rooms/index.ts';
import { blackoutGale, dropAnchor, eyeOfTheStorm, stormCellar, windVane } from '../rooms/weather-warning-rooms.ts';
import { THEMES } from './themes.ts';

/** Stone against wind. */
export const weatherWarning = defineLevel({
  id: 'weather-warning', name: 'Weather Warning', hint: 'Hold Action to anchor in the storm.',
  theme: THEMES.storm, ability: 'stone',
  rooms: (n) => [
    start(),
    run('ice levi spikes'),
    checkpoint(),
    dropAnchor(),
    checkpoint(),
    windVane(),
    checkpoint(),
    breather(),
    run('stomper launcher ice'),
    checkpoint(),
    stormCellar(),
    checkpoint(),
    run(n >= 4 ? 'rclevi poppers ice' : 'rclevi popper ice'),
    checkpoint(),
    eyeOfTheStorm(),
    checkpoint(),
    dark([blackoutGale()]),
    checkpoint(),
    exit(),
  ],
});
