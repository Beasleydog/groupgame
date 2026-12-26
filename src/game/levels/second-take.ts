import { checkpoint, defineLevel, exit, overbooked, ownShoulders, shyGhost, standIn, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Working with recordings of yourselves. The film only helps if the whole group acted it out. */
export const secondTake = defineLevel({
  id: 'second-take', name: 'Second Take', hint: 'You are going to need more of you.',
  theme: THEMES.coral, ability: 'shove',
  rooms: () => [
    start(),
    standIn(),
    checkpoint(),
    ownShoulders(),
    checkpoint(),
    shyGhost(),
    checkpoint(),
    overbooked(),
    exit(),
  ],
});
