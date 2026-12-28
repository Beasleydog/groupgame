import { Spring } from '../entities/spring.ts';
import { checkpoint, curbService, defineLevel, exit, humanStairs, run, skylight, standingRoom, start, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Heads are floors: a chimney to climb, a narrow pad to pack onto, a doorstep to get scooped off, and human stairs to the top. */
export const standOnMe = defineLevel({
  id: 'stand-on-me', name: 'Stand On Me', hint: 'Heads are floors.',
  theme: THEMES.mint, ability: 'grab',
  rooms: (n) => [
    start(),
    terrain((b) => b.flat(1.5).add(Spring, { x: b.x, y: b.y, power: 820 }).flat(1.8).rise(2).flat(2.5).rise(-2).flat(1)),
    skylight(),
    checkpoint(),
    run(n >= 4 ? 'gap levi perch wide' : 'gap levi perch'),
    checkpoint(),
    standingRoom({ sign: 'Standing room only!' }),
    checkpoint(),
    terrain((b) => b.flat(2)),
    curbService(),
    terrain((b) => b.flat(0.5)),
    run(n >= 4 ? 'ice grump wide' : 'ice gap'),
    checkpoint(),
    terrain((b) => b.flat(0.5)),
    humanStairs(),
    checkpoint(),
    terrain((b) => b.flat(0.5)),
    run(n >= 4 ? 'stomper perch' : 'stomper wide'),
    checkpoint(),
    terrain((b) => b.flat(0.5)),
    humanStairs({ toss: true, key: true }),
    exit({ locked: true }),
  ],
});
