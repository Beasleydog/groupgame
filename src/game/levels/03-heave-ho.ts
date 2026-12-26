import { checkpoint, crateButton, crateShield, crateStep, defineLevel, exit, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

export const heaveHo = defineLevel({
  id: 'heave-ho', name: 'Heave Ho', hint: 'The number on the crate is how many of you it takes.',
  theme: THEMES.coral, ability: 'shove',
  rooms: () => [
    start(),
    crateStep(),
    checkpoint(),
    crateButton({ sign: 'A crate counts as everybody.' }),
    checkpoint(),
    crateShield({ sign: 'Stay behind it.\nNo, further behind it.' }),
    exit(),
  ],
});
