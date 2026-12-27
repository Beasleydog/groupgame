import { apiece, bigGuy, breather, checkpoint, codeLock, defineLevel, drumLedge, exit, flipBridge, flipDrop, flipTower, gong, hoop, jellyLedge, rift, run, shared, start, swapped } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Rooms from As One, across two dimensions. You have to keep time with people you cannot touch. */
export const togetherApart = defineLevel({
  id: 'together-apart', name: 'Together Apart', hint: 'Different dimension. Same rhythm.',
  theme: THEMES.lagoon, ability: 'grab', otherSide: THEMES.rift,
  rooms: () => [
    start(),
    run('spikes crumble spitter ledge'),
    checkpoint(),
    rift([shared(gong()), shared(hoop({ lid: 'jump' }))]),
    checkpoint(),
    run('poppers ledge beamgap'),
    checkpoint(),
    rift([shared(flipBridge()), shared(jellyLedge())]),
    checkpoint(),
    breather(),
    hoop({ lid: 'echo', sway: true }),
    checkpoint(),
    run('stomper grump spitter spitgap'),
    checkpoint(),
    rift([apiece(drumLedge({ up: 7.2 }), flipTower({ floors: 4 })), shared(flipDrop({ floors: 3 }))]),
    checkpoint(),
    swapped([rift([shared(codeLock())])]),
    checkpoint(),
    run('beamgap gap grumps stomper'),
    checkpoint(),
    rift([shared(bigGuy({ tiles: 15, walls: [8] }))]),
    checkpoint(),
    exit(),
  ],
});
