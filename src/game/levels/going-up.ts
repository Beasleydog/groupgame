import { checkpoint, defineLevel, drumLedge, exit, ferry, grumps, jellyLedge, lift, seesaw, start, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Three ways up, all of them needing everybody. */
export const goingUp = defineLevel({
  id: 'going-up', name: 'Going Up', hint: 'The lift waits for everyone. Please stop jumping in the lift.',
  theme: THEMES.sky, ability: 'shove',
  rooms: () => [
    start(),
    run('up popper up perch'),
    checkpoint(),
    lift(),
    checkpoint(),
    run('ledge grump crumble spikes'),
    checkpoint(),
    seesaw(),
    checkpoint(),
    hangout('bounce'),
    checkpoint(),
    run('crumble gap poppers stomper'),
    checkpoint(),
    drumLedge({ up: 8 }),
    checkpoint(),
    run('down popper grump perch'),
    checkpoint(),
    jellyLedge({ up: 7 }),
    grumps(),
    ferry(),
    exit(),
  ],
});
