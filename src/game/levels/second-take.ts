import { checkpoint, defineLevel, exit, overbooked, ownShoulders, standIn, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Working with recordings of yourselves. The film only helps if the whole group acted it out. */
export const secondTake = defineLevel({
  id: 'second-take', name: 'Second Take', hint: 'You are going to need more of you.',
  theme: THEMES.coral, ability: 'shove',
  rooms: () => [
    start({ sign: 'Smile.\nYou are being filmed.' }),
    standIn({ sign: 'That gate wants everybody.\nSo who walks through it?' }),
    checkpoint(),
    ownShoulders({ sign: 'Too high, even from a friend.\nWho else could you stand on?' }),
    checkpoint(),
    standIn({ tiles: 8 }),
    checkpoint(),
    overbooked({ sign: 'Count the number. Count yourselves.\nCount again.' }),
    ownShoulders(),
    exit(),
  ],
});
