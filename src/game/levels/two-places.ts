import { blocked, checkpoint, defineLevel, exit, mirages, rift, shared, splitCode, standIn, start, baitDoor, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Act finale: secrets, echoes and dimensions together. */
export const twoPlaces = defineLevel({
  id: 'two-places', name: 'Two Places at Once', hint: 'Talk to the other half of the screen.',
  theme: THEMES.slate, ability: 'shove', otherSide: THEMES.rift,
  rooms: () => [
    start(),
    run('crumble belt grump wide'),
    checkpoint(),
    rift([splitCode()]),
    checkpoint(),
    run('spitter beam popper perch'),
    checkpoint(),
    hangout('bounce'),
    checkpoint(),
    rift([mirages(0, 'udu'), mirages(1, 'duu')]),
    checkpoint(),
    baitDoor(),
    checkpoint(),
    rift([shared(standIn())]),
    checkpoint(),
    run('belt spitter beam spikes'),
    checkpoint(),
    rift([blocked(0, 'spikes'), blocked(1, 'bridge'), splitCode()]),
    exit(),
  ],
});
