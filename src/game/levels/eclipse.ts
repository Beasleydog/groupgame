import { Dark } from '../modifiers/dark.ts';
import { eclipseFinale, eclipsePhalanx, midnightKennels, starlightRicochet, umbraLeap } from '../rooms/eclipse-rooms.ts';
import { breather, checkpoint, defineLevel, exit, hatsOff, run, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Better Halves, in the dark. */
export const eclipse = defineLevel({
  id: 'eclipse', name: 'Eclipse', hint: 'Sun, moon, and no light at all.',
  theme: THEMES.night, ability: 'grab', teams: true, modifiers: () => [new Dark()],
  rooms: () => [
    start(),
    run('grump popper beamgap'),
    checkpoint(),
    umbraLeap(),
    checkpoint(),
    starlightRicochet(),
    hatsOff(),
    checkpoint(),
    breather(),
    run('stomper crumble spitgap'),
    checkpoint(),
    eclipsePhalanx(),
    checkpoint(),
    breather(),
    midnightKennels(),
    checkpoint(),
    run('beam spitter grump'),
    checkpoint(),
    eclipseFinale(),
    checkpoint(),
    exit(),
  ],
});
