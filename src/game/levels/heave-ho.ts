import { PUZZLES, bully, checkpoint, crateButton, crateShield, crateStep, defineLevel, exit, start, baitDoor, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Crates: a step, a weight, a shield. */
export const heaveHo = defineLevel({
  id: 'heave-ho', name: 'Heave Ho', hint: 'The number on the crate is how many of you it takes.',
  theme: THEMES.coral, ability: 'shove',
  rooms: () => [
    start(),
    run('stomper gap gap'),
    checkpoint(),
    crateStep(),
    checkpoint(),
    run('grump gap gap stompers'),
    checkpoint(),
    crateButton(),
    checkpoint(),
    hangout('ball'),
    checkpoint(),
    baitDoor(),
    checkpoint(),
    crateShield(),
    checkpoint(),
    run('popper stomper gap gap'),
    checkpoint(),
    bully(),
    checkpoint(),
    run('ledge gap gap spikes'),
    checkpoint(),
    PUZZLES.goBack(),
    exit(),
  ],
});
