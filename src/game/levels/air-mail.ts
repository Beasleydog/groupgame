import { airlift, ballShot, checkpoint, defineLevel, exit, guardedKey, hat, magpie, piggyback, start, teamWalls, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Yeet, for people who have met Sun and Moon. */
export const airMail = defineLevel({
  id: 'air-mail', name: 'Air Mail', hint: 'Some gaps are for sun, some for moon, some for throwing.',
  theme: THEMES.candy, ability: 'grab', teams: true,
  rooms: () => [
    start(),
    throwGap(),
    checkpoint(),
    teamWalls(),
    airlift(),
    checkpoint(),
    hat('wind', 0), magpie(), ballShot(),
    checkpoint(),
    piggyback({ tiles: 9 }),
    checkpoint(),
    guardedKey(),
    exit({ locked: true }),
  ],
});
