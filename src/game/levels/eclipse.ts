import { Dark } from '../modifiers/dark.ts';
import { eclipseFinale, eclipsePhalanx, midnightKennels, starlightRicochet, umbraLeap } from '../rooms/eclipse-rooms.ts';
import { breather, checkpoint, defineLevel, exit, hatsOff, run, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Better Halves, in the dark. */
export const eclipse = defineLevel({
  id: 'eclipse', name: 'Eclipse', hint: 'Sun, moon, and pitch dark — huddle close to see, split up to shine.',
  theme: THEMES.night, ability: 'grab', teams: true, modifiers: () => [new Dark()],
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'ice sleeplevi beamgap' : 'sleeplevi beamgap'),
    checkpoint(),
    umbraLeap(),
    checkpoint(),
    starlightRicochet(),
    hatsOff(),
    checkpoint(),
    breather(),
    run(n >= 4 ? 'launcher ice crumble' : 'launcher crumble'),
    checkpoint(),
    eclipsePhalanx(),
    checkpoint(),
    breather(),
    midnightKennels(),
    checkpoint(),
    run(n >= 4 ? 'rclevi ice beam' : 'beam rclevi'),
    checkpoint(),
    eclipseFinale(),
    checkpoint(),
    exit(),
  ],
});
