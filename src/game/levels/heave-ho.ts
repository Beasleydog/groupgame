import { PUZZLES, bully, checkpoint, crateButton, crateShield, crateStep, defineLevel, exit, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Crates: a step, a weight, a shield. */
export const heaveHo = defineLevel({
  id: 'heave-ho', name: 'Heave Ho', hint: 'The number on the crate is how many of you it takes.',
  theme: THEMES.coral, ability: 'shove',
  rooms: () => [
    start(),
    crateStep(),
    checkpoint(),
    crateButton(),
    checkpoint(),
    crateShield(),
    checkpoint(),
    bully(),
    checkpoint(),
    PUZZLES.goBack(),
    exit(),
  ],
});
