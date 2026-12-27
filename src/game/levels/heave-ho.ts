import { breather, checkpoint, crateWall, defineLevel, exit, highHoop, hoop, run, scaffold, start, stopgap, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Crates: something to stand on, to ride on, to fill a hole with. */
export const heaveHo = defineLevel({
  id: 'heave-ho', name: 'Heave Ho', hint: 'The number on the crate is how many of you it takes.',
  theme: THEMES.coral, ability: 'grab',
  rooms: () => [
    start(),
    run('stomper gap gap'),
    checkpoint(),
    stopgap(),
    checkpoint(),
    crateWall(),
    checkpoint(),
    run('grump gap gap stompers'),
    checkpoint(),
    hoop(),
    checkpoint(),
    breather(),
    scaffold(),
    checkpoint(),
    hoop({ lid: 'jump' }),
    checkpoint(),
    run('popper stomper gap gap'),
    checkpoint(),
    throwGap({ far: 'gong' }),
    checkpoint(),
    highHoop(),
    checkpoint(),
    exit(),
  ],
});
