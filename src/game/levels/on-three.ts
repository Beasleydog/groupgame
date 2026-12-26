import { Coin } from '../entities/coin.ts';
import { checkpoint, defineLevel, drumLedge, exit, gong, start, terrain, towerWallRoom } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Counting to three. Everything after this assumes you can. */
export const onThree = defineLevel({
  id: 'on-three', name: 'On Three', hint: 'One, two, three, jump. Or is it one, two, jump?',
  theme: THEMES.peach, ability: 'shove',
  rooms: () => [
    start({ sign: 'It only rings if you\nall jump at once.' }),
    gong(),
    checkpoint(),
    drumLedge({ up: 5, sign: 'Land on it together.' }),
    terrain((b) => b.add(Coin, { x: b.x + 48, y: b.y - 100 }).gap(2.5).flat(3)),
    gong(),
    checkpoint(),
    towerWallRoom({ max: 1 }),
    drumLedge({ up: 9 }),
    exit(),
  ],
});
