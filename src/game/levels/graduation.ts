import { PUZZLES, bigGuy, blaze, blocked, bully, checkpoint, defineLevel, drumLedge, exit, fakeExit, flipTower, piggyback, rift, sieve, splitCode, standIn, start, steamLift, thicket } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** One last lie before the graduation photo and launch. */
export const graduation = defineLevel({
  id: 'graduation', name: 'Graduation', hint: 'One last ride. Leave nobody behind.',
  theme: THEMES.mango, ability: 'stone', teams: true, otherSide: THEMES.rift,
  rooms: () => [
    start(),
    piggyback({ tiles: 9 }),
    checkpoint(),
    flipTower({ floors: 4 }),
    checkpoint(),
    rift([blocked(0, 'bridge'), blocked(1, 'gate'), splitCode()]),
    checkpoint(),
    sieve({ floors: 2 }),
    checkpoint(),
    PUZZLES.trade(),
    thicket(),
    bully(),
    blaze(),
    checkpoint(),
    steamLift(),
    checkpoint(),
    fakeExit({ sign: 'Congratulations, graduates!' }),
    standIn(),
    checkpoint(),
    bigGuy({ tiles: 16, walls: [8] }),
    checkpoint(),
    drumLedge({ up: 14 }),
    exit(),
  ],
});
