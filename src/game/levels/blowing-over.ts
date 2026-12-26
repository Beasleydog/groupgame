import { chase, checkpoint, defineLevel, drumLedge, exit, headwind, start, stormCrate, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Wind that only a huddle can beat, and then one it cannot. */
export const blowingOver = defineLevel({
  id: 'blowing-over', name: 'Blowing Over', hint: 'Nobody can walk into this alone.',
  theme: THEMES.storm, ability: 'shove',
  rooms: () => [
    start({ sign: 'Get close.\nCloser than that.' }),
    headwind({ tiles: 9 }),
    checkpoint(),
    headwind({ tiles: 13, spikes: true }),
    checkpoint(),
    stormCrate({ sign: 'Too strong even for all of you.\nNot for that.' }),
    checkpoint(),
    drumLedge({ up: 6 }),
    checkpoint(),
    chase([terrain((b) => b.sign('Keep huddling.\nDo not look back.', 0, 5).flat(7)), headwind({ tiles: 14 })], { speed: () => 75 }),
    exit(),
  ],
});
