import { checkpoint, defineLevel, exit, lies, relay, start, trustBridge } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Buttons again, except now letting go hurts. */
export const holdTheDoor = defineLevel({
  id: 'hold-the-door', name: 'Hold The Door', hint: 'Your lives are in the hands of whoever is on the button.',
  theme: THEMES.lilac, ability: 'shove',
  rooms: () => [
    start({ sign: 'This door closes hard.', room: 1 }),
    relay({ crush: true }),
    checkpoint(),
    trustBridge(),
    checkpoint(),
    lies({ tiles: 3, sign: 'DO NOT PRESS' }),
    checkpoint(),
    trustBridge({ tiles: 13, fraction: 0.5, sign: 'Longer trust exercise.' }),
    relay({ crush: true, fraction: 0.34 }),
    exit(),
  ],
});
