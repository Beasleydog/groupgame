import { apiece, bigGuy, checkpoint, defineLevel, drumLedge, exit, flipBridge, flipDrop, flipTower, gong, jellyLedge, rift, shared, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Rooms from As One, across two dimensions. You have to keep time with people you cannot touch. */
export const togetherApart = defineLevel({
  id: 'together-apart', name: 'Together Apart', hint: 'Different dimension. Same rhythm.',
  theme: THEMES.lagoon, ability: 'shove', otherSide: THEMES.rift,
  rooms: () => [
    start(),
    rift([shared(gong())]),
    checkpoint(),
    rift([shared(flipBridge()), shared(jellyLedge())]),
    checkpoint(),
    rift([apiece(drumLedge({ up: 7.2 }), flipTower({ floors: 4 })), shared(flipDrop({ floors: 3 }))]),
    checkpoint(),
    rift([shared(bigGuy({ tiles: 15, walls: [8] }))]),
    exit(),
  ],
});
