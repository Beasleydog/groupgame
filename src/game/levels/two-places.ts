import { baitDoor, blocked, breather, checkpoint, defineLevel, exit, flipBridge, headers, mirages, rift, run, shared, splitCode, standIn, start, swapped, tied, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Act finale: secrets, echoes and dimensions together. */
export const twoPlaces = defineLevel({
  id: 'two-places', name: 'Two Places at Once', hint: 'Talk to the other half of the screen.',
  theme: THEMES.slate, ability: 'grab', otherSide: THEMES.rift,
  rooms: () => [
    start(),
    run('crumble belt grump wide'),
    checkpoint(),
    rift([splitCode()]),
    checkpoint(),
    run('spitter beam popper perch'),
    checkpoint(),
    rift([mirages(0, 'udu'), mirages(1, 'duu')]),
    checkpoint(),
    breather(),
    watched([rift([shared(flipBridge())])]),
    checkpoint(),
    rift([shared(standIn())]),
    checkpoint(),
    baitDoor(),
    checkpoint(),
    rift([shared(headers())]),
    checkpoint(),
    run('belt spitter beam spikes'),
    checkpoint(),
    swapped([tied([standIn()])]),
    checkpoint(),
    rift([blocked(0, 'spikes'), blocked(1, 'bridge'), splitCode()]),
    checkpoint(),
    exit(),
  ],
});
