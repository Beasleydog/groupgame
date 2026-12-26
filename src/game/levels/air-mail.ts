import { airlift, checkpoint, defineLevel, exit, guardedKey, piggyback, start, teamWalls, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Yeet, for people who have met Sun and Moon. */
export const airMail = defineLevel({
  id: 'air-mail', name: 'Air Mail', hint: 'Some gaps are for sun, some for moon, some for throwing.',
  theme: THEMES.candy, ability: 'grab', teams: true,
  rooms: () => [
    start({ sign: 'You can throw people again.\nSorry.' }),
    throwGap(),
    checkpoint(),
    teamWalls(),
    airlift(),
    checkpoint(),
    piggyback({ tiles: 9 }),
    checkpoint(),
    guardedKey({ sign: 'Hold the pad until\nthe key is safe.' }),
    exit({ locked: true }),
  ],
});
