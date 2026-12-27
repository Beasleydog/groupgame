import { breather, chase, checkpoint, codeLock, danceFloor, defineLevel, exit, hatMail, patrolled, run, rungs, scales, shelled, start, swapped, terrain, tied, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** The code is split between the phones, so the loudest person cannot solve it alone. */
export const whispers = defineLevel({
  id: 'whispers', name: 'Whispers', hint: 'Everybody knows one thing. Nobody knows everything.',
  theme: THEMES.lilac, ability: 'grab',
  rooms: (n) => [
    start(),
    run('grump spitter spikes popper'),
    checkpoint(),
    codeLock(),
    checkpoint(),
    shelled([codeLock()]),
    checkpoint(),
    scales(),
    checkpoint(),
    breather(),
    danceFloor({ secret: true }),
    checkpoint(),
    patrolled(),
    checkpoint(),
    run('spitter crumble spikes'),
    checkpoint(),
    watched([codeLock()]),
    checkpoint(),
    hatMail(),
    checkpoint(),
    swapped([tied([danceFloor({ secret: true })])]),
    checkpoint(),
    run('stomper popper crumble beamgap'),
    checkpoint(),
    rungs(),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), codeLock({ length: Math.max(6, n + 1) })], { speed: () => 48 }),
    checkpoint(),
    exit(),
  ],
});
