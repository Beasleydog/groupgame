import { Coin } from '../entities/coin.ts';
import { checkpoint, defineLevel, exit, start, terrain, throwForKey, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

export const yeet = defineLevel({
  id: 'yeet', name: 'Yeet', hint: 'Action picks up a friend. Action again throws them.',
  theme: THEMES.candy, ability: 'grab',
  rooms: () => [
    start({ sign: 'Too far to jump.\nNot too far to be thrown.' }),
    throwGap(),
    checkpoint(),
    throwGap({ landing: 1.5, sign: 'Mash jump to escape.' }),
    terrain((b) => b.add(Coin, { x: b.x + 60, y: b.y - 100 }).gap(3).flat(2)),
    checkpoint(),
    throwForKey({ sign: 'Go get it, champ.' }),
    exit({ locked: true }),
  ],
});
