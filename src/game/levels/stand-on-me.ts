import { Spring } from '../entities/spring.ts';
import { checkpoint, curbService, defineLevel, exit, humanStairs, run, skylight, standingRoom, start, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Heads are floors: a chimney to climb, a narrow pad to pack onto, a doorstep to get scooped off, and human stairs to the top. */
export const standOnMe = defineLevel({
  id: 'stand-on-me', name: 'Stand On Me', hint: 'Heads are floors.',
  theme: THEMES.mint, ability: 'grab',
  rooms: (n) => [
    start(),
    terrain((b) => b.sign('Boing!', 0.8, 4.2).flat(1.5).add(Spring, { x: b.x, y: b.y, power: 820 }).flat(1.8).rise(2).flat(2.5).rise(-2).flat(1)),
    skylight({ sign: 'Boost up!' }),
    checkpoint(),
    run(n >= 4 ? 'gap levi perch wide' : 'gap levi perch'),
    checkpoint(),
    standingRoom({ sign: 'Standing room only!' }),
    checkpoint(),
    terrain((b) => b.sign('VIP Doorstep', 0.4, 3.8).flat(2)),
    curbService(),
    terrain((b) => b.sign('Watch your footing!', 0.4, 3.8).flat(0.5)),
    run(n >= 4 ? 'ice levi wide' : 'ice gap'),
    checkpoint(),
    terrain((b) => b.sign('Human staircase!', 0.4, 4.4).flat(0.5)),
    humanStairs(),
    checkpoint(),
    terrain((b) => b.sign('Beep beep!', 0.4, 3.8).flat(0.5)),
    run(n >= 4 ? 'rclevi perch' : 'rclevi wide'),
    checkpoint(),
    terrain((b) => b.sign('To the penthouse!', 0.4, 5.2).flat(0.5)),
    humanStairs({ toss: true, key: true }),
    exit({ locked: true }),
  ],
});
