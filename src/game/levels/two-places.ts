import { blocked, checkpoint, defineLevel, exit, mirages, rift, shared, splitCode, standIn, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Act finale: secrets, echoes and dimensions together. */
export const twoPlaces = defineLevel({
  id: 'two-places', name: 'Two Places at Once', hint: 'Talk to the other half of the screen.',
  theme: THEMES.slate, ability: 'shove', otherSide: THEMES.rift,
  rooms: () => [
    start({ sign: 'You are going to have to\ntell them.' }),
    rift([splitCode()]),
    checkpoint(),
    rift([mirages(0, 'uddud'), mirages(1, 'duduu')]),
    checkpoint(),
    rift([shared(standIn())], { sign: 'Echoes cross over.' }),
    checkpoint(),
    rift([blocked(0, 'spikes'), mirages(1), blocked(1, 'bridge'), splitCode()]),
    exit(),
  ],
});
