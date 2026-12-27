import { breather, checkpoint, defineLevel, exit, hoop, movingDay, run, scaffold, skyHook, start, stopgap, walkTheDog } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Crates, balls, and Evil Levis: push together, bounce together, walk the dog, and sky-hook it home. */
export const heaveHo = defineLevel({
  id: 'heave-ho', name: 'Heave Ho', hint: 'The number on the crate is how many of you it takes.',
  theme: THEMES.coral, ability: 'grab',
  rooms: (n) => [
    start(),
    stopgap(),
    checkpoint(),
    run(n >= 4 ? 'stomper levi wide' : 'stomper wide'),
    checkpoint(),
    scaffold(),
    checkpoint(),
    movingDay(),
    checkpoint(),
    breather(),
    run(n >= 4 ? 'sleeplevi popper stompers' : 'sleeplevi stomper'),
    checkpoint(),
    hoop({ lid: 'jump' }),
    checkpoint(),
    walkTheDog(),
    checkpoint(),
    run(n >= 4 ? 'launcher rclevi stomper' : 'launcher rclevi'),
    checkpoint(),
    skyHook(),
    checkpoint(),
    exit(),
  ],
});
