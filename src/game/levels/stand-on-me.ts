import { Coin } from '../entities/coin.ts';
import { Spring } from '../entities/spring.ts';
import { checkpoint, defineLevel, exit, keyShelf, relay, start, terrain, towerWallRoom, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Towers of people. The last one is as tall as the group can build. */
export const standOnMe = defineLevel({
  id: 'stand-on-me', name: 'Stand On Me', hint: 'Heads are floors.',
  theme: THEMES.mint, ability: 'shove',
  rooms: (n) => [
    start(),
    run('gap grump spikes perch'),
    checkpoint(),
    towerWallRoom({ max: 1 }),
    checkpoint(),
    run('spikes gap ledge wide'),
    checkpoint(),
    hangout('bounce'),
    checkpoint(),
    relay({ sign: n > 3 ? 'Trade places.\nThen build a taller tower.' : 'Trade places.\nThen reach the key.' }),
    checkpoint(),
    run('perch ledge grumps spikes'),
    checkpoint(),
    keyShelf({ sign: n > 2 ? 'Hold the pad under the tower.' : 'Somebody has to be at the bottom.' }),
    terrain((b) => b.add(Coin, { x: b.x + 24, y: b.y - 240 }).add(Spring, { x: b.x, y: b.y, power: 1020 }).flat(2)),
    exit({ locked: true }),
  ],
});
