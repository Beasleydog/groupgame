import { Coin } from '../entities/coin.ts';
import { Spring } from '../entities/spring.ts';
import { checkpoint, defineLevel, exit, keyShelf, start, terrain, towerWallRoom } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

export const standOnMe = defineLevel({
  id: 'stand-on-me', name: 'Stand On Me', hint: 'Heads are floors.',
  theme: THEMES.mint, ability: 'shove',
  rooms: () => [
    start({ sign: 'Too high to jump.\nYou are all very tall together.' }),
    towerWallRoom({ max: 1 }),
    checkpoint(),
    towerWallRoom(),
    checkpoint(),
    keyShelf({ sign: 'Somebody has to be at the bottom.' }),
    terrain((b) => b.add(Coin, { x: b.x + 24, y: b.y - 240 }).add(Spring, { x: b.x, y: b.y, power: 1020 }).flat(2)),
    exit({ locked: true }),
  ],
});
