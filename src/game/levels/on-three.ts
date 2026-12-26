import { Coin } from '../entities/coin.ts';
import { checkpoint, defineLevel, drumLedge, exit, gong, jellyLedge, start, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Counting to three. Everything after this assumes you can. */
export const onThree = defineLevel({
  id: 'on-three', name: 'On Three', hint: 'One, two, three, jump. Or is it one, two, jump?',
  theme: THEMES.peach, ability: 'shove',
  rooms: () => [
    start(),
    gong(),
    checkpoint(),
    drumLedge({ up: 5 }),
    terrain((b) => b.add(Coin, { x: b.x + 48, y: b.y - 100 }).gap(2.5).flat(3)),
    checkpoint(),
    jellyLedge(),
    drumLedge({ up: 9 }),
    exit(),
  ],
});
