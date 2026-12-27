import { airlift, ballShot, checkpoint, defineLevel, exit, guardedKey, hat, magpie, piggyback, start, teamWalls, throwGap, run, twoLanes, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Yeet, for people who have met Sun and Moon. */
export const airMail = defineLevel({
  id: 'air-mail', name: 'Air Mail', hint: 'Some gaps are for sun, some for moon, some for throwing.',
  theme: THEMES.candy, ability: 'grab', teams: true,
  rooms: () => [
    start(),
    run('popper spitter wide spikes'),
    checkpoint(),
    throwGap(),
    checkpoint(),
    run('spitter popper crumble beamgap'),
    checkpoint(),
    teamWalls(),
    airlift(),
    checkpoint(),
    hangout('ball'),
    checkpoint(),
    twoLanes(),
    checkpoint(),
    hat('wind', 0), magpie(), ballShot(),
    checkpoint(),
    run('stompers ledge poppers'),
    checkpoint(),
    piggyback({ tiles: 9 }),
    checkpoint(),
    guardedKey(),
    exit({ locked: true }),
  ],
});
