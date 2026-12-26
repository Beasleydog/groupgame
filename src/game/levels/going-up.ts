import { checkpoint, defineLevel, drumLedge, exit, ferry, grumps, jellyLedge, lift, seesaw, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Three ways up, all of them needing everybody. */
export const goingUp = defineLevel({
  id: 'going-up', name: 'Going Up', hint: 'The lift waits for everyone. Please stop jumping in the lift.',
  theme: THEMES.sky, ability: 'shove',
  rooms: () => [
    start(),
    lift(),
    checkpoint(),
    seesaw(),
    checkpoint(),
    drumLedge({ up: 8 }),
    checkpoint(),
    jellyLedge({ up: 7 }),
    grumps(),
    ferry(),
    exit(),
  ],
});
