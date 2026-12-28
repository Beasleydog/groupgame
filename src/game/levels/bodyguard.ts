import { armoredConvoy, changingOfTheGuard, crossfire, rearguardDetail } from '../rooms/bodyguard-rooms.ts';
import { bodyguard, breather, checkpoint, defineLevel, exit, ration, run, start, umbrella, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Sun shields moon, moon shields sun, sun carries moon, moon carries sun. */
export const bodyguardLevel = defineLevel({
  id: 'bodyguard', name: 'Bodyguard', hint: 'Secret Service rules: Orange spares Sun. Blue spares Moon. Protect the VIP!',
  theme: THEMES.noon, ability: 'grab', teams: true,
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'launcher rclevi stomper' : 'launcher levi stomper'),
    checkpoint(),
    bodyguard(),
    checkpoint(),
    umbrella(),
    checkpoint(),
    crossfire(),
    checkpoint(),
    watched([ration({ hurdles: ['gap', 'wall'], spare: 1 })]),
    checkpoint(),
    breather(),
    run(n >= 4 ? 'sleeplevi launcher beamgap' : 'sleeplevi beamgap wide'),
    checkpoint(),
    armoredConvoy(),
    checkpoint(),
    rearguardDetail(),
    checkpoint(),
    run(n >= 4 ? 'launcher poppers rclevi' : 'launcher poppers levi'),
    checkpoint(),
    changingOfTheGuard(),
    checkpoint(),
    exit(),
  ],
});
