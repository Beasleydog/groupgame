import { TILE } from '../core/constants.ts';
import { Bumper } from '../entities/bumper.ts';
import { Ice } from '../entities/ice.ts';
import { carryOn, chompPass, hotBounce, hotGrate } from '../rooms/hot-potato-rooms.ts';
import { bombMail, breather, checkpoint, defineLevel, exit, hotPotato, run, start, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Learn to pass, bounce, leapfrog crushers, and throw a live fuse across the finale. */
export const hotPotatoLevel = defineLevel({
  id: 'hot-potato', name: 'Hot Potato', hint: 'Do not be the one holding it.',
  theme: THEMES.ember, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'Pass it on!' }),
    run(n >= 4 ? 'beam levi popper' : 'beam popper'),
    checkpoint(),
    hotPotato([terrain((b) => {
      b.sign("Don't drop it!", 1.2, 3.8).flat(6).rise(1.5).flat(5).gap(2);
      b.sign('Slippery pass!', 1.0, 3.6).add(Ice, { x: b.x + 0.8 * TILE, y: b.y, w: 3.4 * TILE }).flat(5);
      b.rise(-1.5).sign('Hurry!!', 1.4, 3.6).flat(6);
    })], { fuse: 2.4 }),
    checkpoint(),
    bombMail(),
    checkpoint(),
    hotGrate(),
    checkpoint(),
    breather(),
    run(n >= 4 ? 'sleeplevi launcher popper' : 'sleeplevi launcher'),
    checkpoint(),
    chompPass(),
    checkpoint(),
    hotBounce(),
    checkpoint(),
    run(n >= 4 ? 'launcher rclevi stompers' : 'launcher rclevi stomper'),
    checkpoint(),
    carryOn(),
    checkpoint(),
    terrain((b) => {
      b.sign('All fingers intact?', 1.4, 4.2);
      b.add(Bumper, { x: b.x + 2.4 * TILE, y: b.y - 3.9 * TILE, r: 22, color: '#ff8a2e' });
      b.add(Bumper, { x: b.x + 4.8 * TILE, y: b.y - 4.4 * TILE, r: 22, color: '#ffc531' });
      b.flat(6.5);
    }),
    exit(),
  ],
});
