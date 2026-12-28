import { TILE } from '../core/constants.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { checkpoint, defineLevel, exit, hoop, movingDay, run, scaffold, skyHook, start, stopgap, terrain, walkTheDog } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Crates, balls, and Evil Levis: push together, bounce together, walk the dog, and sky-hook it home. */
export const heaveHo = defineLevel({
  id: 'heave-ho', name: 'Heave Ho', hint: 'The number on the crate is how many of you it takes.',
  theme: THEMES.coral, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'Lift with your legs!' }),
    stopgap(),
    checkpoint(),
    run(n >= 4 ? 'stomper levi ice wide' : 'stomper ice wide'),
    checkpoint(),
    scaffold(),
    checkpoint(),
    movingDay(),
    checkpoint(),
    // Moving Co. Break Room: a cozy overhead bunk with a snoozing Evil Levi teeing up the tiptoe run!
    terrain((b) => {
      b.flat(1.2);
      b.block(0.4, 4.6, 3.6, 0.4, true);
      b.add(EvilLevi, { x: b.x + 0.8 * TILE, to: b.x + 3.6 * TILE, y: b.y - 4.6 * TILE, sleep: true, speed: 68 });
      b.sign("Shhh... the boss\nis napping.", 0.3, 3.6).flat(4.5);
    }),
    run(n >= 4 ? 'sleeplevi popper stompers' : 'sleeplevi stomper'),
    checkpoint(),
    hoop({ lid: 'jump' }),
    checkpoint(),
    walkTheDog(),
    checkpoint(),
    run(n >= 4 ? 'launcher rclevi ice stomper' : 'launcher rclevi ice'),
    checkpoint(),
    terrain((b) => b.sign('Final delivery!', 0.4, 3.8).flat(2)),
    skyHook(),
    checkpoint(),
    exit(),
  ],
});
