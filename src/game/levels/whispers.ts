import { chase, checkpoint, codeLock, danceFloor, defineLevel, exit, scales, start, terrain, towerWallRoom } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** The code is split between the phones, so the loudest person cannot solve it alone. */
export const whispers = defineLevel({
  id: 'whispers', name: 'Whispers', hint: 'Everybody knows one thing. Nobody knows everything.',
  theme: THEMES.lilac, ability: 'shove',
  rooms: (n) => [
    start({ sign: 'Look at your phone.\nThen start talking.' }),
    codeLock({ length: 4 }),
    checkpoint(),
    scales(),
    codeLock(),
    checkpoint(),
    danceFloor({ secret: true, sign: 'One of you knows the move.\nCopy that person.' }),
    checkpoint(),
    towerWallRoom({ max: 2 }),
    checkpoint(),
    chase([terrain((b) => b.sign('Talk faster.', 0, 5).flat(6)), codeLock({ length: Math.max(6, n + 1) })], { speed: () => 40 }),
    exit(),
  ],
});
