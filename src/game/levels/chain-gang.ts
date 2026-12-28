import { Tether } from '../modifiers/tether.ts';
import { bungeeBounce, hookLineLevi, pitShot, winchVault, wreckingBall } from '../rooms/chain-rooms.ts';
import { bellWell, breather, checkpoint, defineLevel, exit, run, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** With a rope, plain gaps stop being a solo job. */
export const chainGang = defineLevel({
  id: 'chain-gang', name: 'Chain Gang', hint: 'You are tied together. Hang on a rope, press jump to climb.',
  theme: THEMES.sand, ability: 'grab', modifiers: () => [new Tether()],
  rooms: (n) => [
    start({ room: 2, sign: 'Tied together.\nJump to climb!' }),
    run(n >= 4 ? 'gap up gap sleeplevi' : 'gap up sleeplevi'),
    checkpoint(),
    bellWell({ roped: true }),
    checkpoint(),
    bungeeBounce(),
    checkpoint(),
    wreckingBall(),
    checkpoint(),
    breather(),
    run(n >= 4 ? 'down gap rclevi' : 'down gap levi'),
    checkpoint(),
    hookLineLevi(),
    checkpoint(),
    pitShot(),
    checkpoint(),
    run(n >= 4 ? 'launcher popper rclevi' : 'launcher popper'),
    checkpoint(),
    winchVault(),
    checkpoint(),
    exit(),
  ],
});
