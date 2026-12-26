import { bigGuy, blocked, checkpoint, defineLevel, drumLedge, exit, fakeExit, flipTower, gong, hotPotato, piggyback, rift, sieve, splitCode, standIn, start, statues, steppingStones, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** One room from every act, and one last lie. */
export const graduation = defineLevel({
  id: 'graduation', name: 'Graduation', hint: 'Everything. All of it. Together.',
  theme: THEMES.mango, ability: 'stone', teams: true, otherSide: THEMES.rift,
  rooms: () => [
    start({ sign: 'You know all of this.' }),
    gong(),
    piggyback({ tiles: 9 }),
    checkpoint(),
    statues({ tiles: 14 }),
    flipTower({ floors: 4 }),
    checkpoint(),
    rift([blocked(0, 'bridge'), blocked(1, 'gate'), splitCode()]),
    checkpoint(),
    sieve({ floors: 2 }),
    steppingStones(),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(3).rise(2).flat(6).gap(2.2).flat(6))]),
    checkpoint(),
    fakeExit({ sign: 'Congratulations, graduates!' }),
    standIn(),
    checkpoint(),
    bigGuy({ tiles: 22, walls: [6, 15], beams: [11] }),
    checkpoint(),
    drumLedge({ up: 14 }),
    exit(),
  ],
});
