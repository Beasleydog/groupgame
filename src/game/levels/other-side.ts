import { bellWell, blocked, breather, checkpoint, codeLock, crateButton, defineLevel, exit, gong, highHoop, hoop, mirages, rift, run, shared, shelled, start, swapped } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Two dimensions, two cameras. Each half holds the key to the other half. */
export const otherSide = defineLevel({
  id: 'other-side', name: 'The Other Side', hint: 'Half of you are about to leave.',
  theme: THEMES.dusk, ability: 'grab', otherSide: THEMES.rift,
  rooms: () => [
    start(),
    run('gap ledge spitter poppers'),
    checkpoint(),
    rift([blocked(0, 'gate'), blocked(1, 'gate')]),
    checkpoint(),
    run('popper beam ledge spitgap'),
    checkpoint(),
    rift([shared(gong()), shared(crateButton())]),
    checkpoint(),
    breather(),
    rift([blocked(1, 'bridge'), blocked(0, 'spikes'), blocked(1, 'wall')]),
    checkpoint(),
    rift([shared(highHoop())]),
    checkpoint(),
    shelled([codeLock()]),
    checkpoint(),
    rift([shared(hoop({ lid: 'held' }))]),
    checkpoint(),
    swapped([rift([shared(bellWell())])]),
    checkpoint(),
    rift([mirages(0), blocked(1, 'gate')]),
    checkpoint(),
    exit(),
  ],
});
