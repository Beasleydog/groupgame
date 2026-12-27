import { chase, checkpoint, codeLock, danceFloor, defineLevel, exit, scales, start, terrain, patrolled, run, hangout, shelled } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** The code is split between the phones, so the loudest person cannot solve it alone. */
export const whispers = defineLevel({
  id: 'whispers', name: 'Whispers', hint: 'Everybody knows one thing. Nobody knows everything.',
  theme: THEMES.lilac, ability: 'shove',
  rooms: (n) => [
    start(),
    run('grump spitter spikes popper'),
    checkpoint(),
    shelled([codeLock()]),
    checkpoint(),
    run('spitter crumble spikes'),
    checkpoint(),
    scales(),
    checkpoint(),
    hangout('disco'),
    checkpoint(),
    patrolled(),
    checkpoint(),
    danceFloor({ secret: true }),
    checkpoint(),
    run('stomper popper crumble beamgap'),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), codeLock({ length: Math.max(6, n + 1) })], { speed: () => 48 }),
    exit(),
  ],
});
