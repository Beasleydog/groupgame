import { apiece, bigGuy, checkpoint, defineLevel, drumLedge, exit, flipBridge, flipDrop, flipTower, gong, rift, shared, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Rooms from As One, across two dimensions. You have to keep time with people you cannot touch. */
export const togetherApart = defineLevel({
  id: 'together-apart', name: 'Together Apart', hint: 'Different dimension. Same drum.',
  theme: THEMES.lagoon, ability: 'shove', otherSide: THEMES.rift,
  rooms: () => [
    start({ sign: 'It still wants all of you.' }),
    rift([shared(gong())]),
    checkpoint(),
    rift([shared(flipBridge()), shared(drumLedge({ up: 6 }))]),
    checkpoint(),
    rift([apiece(drumLedge({ up: 7.2 }), flipTower({ floors: 4 })), shared(flipDrop({ floors: 3 }))]),
    checkpoint(),
    rift([shared(bigGuy({ tiles: 15, walls: [8] }))], { sign: 'He exists in both.\nHe is very confused.' }),
    exit(),
  ],
});
