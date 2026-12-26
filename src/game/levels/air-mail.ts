import { checkpoint, defineLevel, drumLedge, exit, piggyback, start, teamWalls, throwForKey, throwGap } from '../rooms/index.ts';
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
    throwGap({ landing: 1.5 }),
    checkpoint(),
    drumLedge({ up: 7 }),
    piggyback({ tiles: 9 }),
    checkpoint(),
    throwForKey(),
    exit({ locked: true }),
  ],
});
