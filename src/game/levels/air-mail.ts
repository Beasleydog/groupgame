import { airSort, expressPost, ghostMail, returnToSender, safetyNet } from '../rooms/air-mail-rooms.ts';
import { breather, checkpoint, dark, defineLevel, exit, hatsOff, run, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Yeet, for people who have met Sun and Moon. */
export const airMail = defineLevel({
  id: 'air-mail', name: 'Air Mail', hint: 'Some gaps are for sun, some for moon, some for throwing.',
  theme: THEMES.candy, ability: 'grab', teams: true,
  rooms: (n) => [
    start(),
    run('popper spitter wide'),
    checkpoint(),
    ghostMail(),
    checkpoint(),
    airSort(),
    hatsOff(),
    checkpoint(),
    breather(),
    run('sleeplevi crumble beamgap'),
    checkpoint(),
    returnToSender(),
    checkpoint(),
    dark([safetyNet()]),
    checkpoint(),
    run(n >= 4 ? 'spitgrump spitter poppers' : 'spitgrump spitter popper'),
    checkpoint(),
    expressPost(),
    exit(),
  ],
});
