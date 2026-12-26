import { Coin } from '../entities/coin.ts';
import { checkpoint, defineLevel, exit, lies, relay, start, terrain, trustBridge } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

export const holdTheDoor = defineLevel({
  id: 'hold-the-door', name: 'Hold The Door', hint: 'Your lives are in the hands of whoever is on the button.',
  theme: THEMES.lilac, ability: 'shove',
  rooms: () => [
    start({ sign: 'This door closes hard.', room: 1 }),
    relay({ crush: true }),
    checkpoint(),
    trustBridge(),
    checkpoint(),
    lies({ tiles: 4, sign: 'DO NOT PRESS' }),
    terrain((b) => b.flat(1).rise(1).flat(3).add(Coin, { x: b.x + 80, y: b.y - 90 }).gap(4)),
    exit(),
  ],
});
