import { PUZZLES, ballShot, chase, checkpoint, defineLevel, exit, headwind, start, stormCrate, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Wind that only a huddle can beat, and then one it cannot. */
export const blowingOver = defineLevel({
  id: 'blowing-over', name: 'Blowing Over', hint: 'Nobody can walk into this alone.',
  theme: THEMES.storm, ability: 'shove',
  rooms: () => [
    start(),
    headwind({ tiles: 9 }),
    checkpoint(),
    headwind({ tiles: 13, spikes: true }),
    checkpoint(),
    PUZZLES.draught(),
    ballShot(),
    checkpoint(),
    stormCrate(),
    checkpoint(),
    chase([terrain((b) => b.flat(7)), headwind({ tiles: 14 })], { speed: () => 92 }),
    exit(),
  ],
});
