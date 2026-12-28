import { lerpN } from '../level/scale.ts';
import { breather, checkpoint, codeLock, defineLevel, exit, fakeExit, run, start, swapped } from '../rooms/index.ts';
import { dontOpenThat, emergencyBroadcast, flipCode, silentDisco, whisperBridge } from '../rooms/whispers-rooms.ts';
import { THEMES } from './themes.ts';

/** The code is split between the phones, so the loudest person cannot solve it alone. */
export const whispers = defineLevel({
  id: 'whispers', name: 'Whispers', hint: 'Everybody knows one thing. Nobody knows everything.',
  theme: THEMES.lilac, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'TOP SECRET:\nCHECK YOUR PHONE' }),
    run('levi launcher spikes popper'),
    checkpoint(),
    codeLock(),
    checkpoint(),
    flipCode(),
    checkpoint(),
    run('sleeplevi crumble beamgap'),
    checkpoint(),
    breather(),
    whisperBridge(),
    checkpoint(),
    swapped([silentDisco()], { every: lerpN(n, 8, 10) }),
    checkpoint(),
    run('launcher rclevi crumble stomper'),
    checkpoint(),
    dontOpenThat(),
    checkpoint(),
    fakeExit({ sign: 'DEFINITELY\nTHE EXIT' }),
    emergencyBroadcast(),
    checkpoint(),
    exit(),
  ],
});
