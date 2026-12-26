import { chase, checkpoint, codeLock, danceFloor, defineLevel, exit, scales, start, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** The code is split between the phones, so the loudest person cannot solve it alone. */
export const whispers = defineLevel({
  id: 'whispers', name: 'Whispers', hint: 'Everybody knows one thing. Nobody knows everything.',
  theme: THEMES.lilac, ability: 'shove',
  rooms: (n) => [
    start({ sign: 'Read your clue aloud.\nTap Action on your turn.\nThen hit the symbol.' }),
    codeLock(),
    checkpoint(),
    scales(),
    checkpoint(),
    danceFloor({ secret: true, sign: 'One of you knows\nthe move. Copy them.' }),
    checkpoint(),
    chase([terrain((b) => b.sign('Talk faster.', 0, 5).flat(6)), codeLock({ length: Math.max(6, n + 1) })], { speed: () => 48 }),
    exit(),
  ],
});
