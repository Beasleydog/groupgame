import { carryOn, chompPass, hotBounce, hotGrate } from '../rooms/hot-potato-rooms.ts';
import { bombMail, breather, checkpoint, defineLevel, exit, hotPotato, run, start, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Learn to pass, bounce, leapfrog crushers, and throw a live fuse across the finale. */
export const hotPotatoLevel = defineLevel({
  id: 'hot-potato', name: 'Hot Potato', hint: 'Do not be the one holding it.',
  theme: THEMES.ember, ability: 'grab',
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'beam levi popper' : 'beam popper'),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(6).rise(1.5).flat(5).gap(2).flat(5).rise(-1.5).flat(6))], { fuse: 2.4 }),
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
    exit(),
  ],
});
