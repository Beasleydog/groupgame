import { Tether } from '../modifiers/tether.ts';
import { bungeeBounce, hookLineLevi, pitShot, winchVault, wreckingBall } from '../rooms/chain-rooms.ts';
import { bellWell, breather, checkpoint, defineLevel, exit, run, start, thinAir } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** With a rope, plain gaps stop being a solo job. */
export const chainGang = defineLevel({
  id: 'chain-gang', name: 'Chain Gang', hint: 'You are tied together. Hang on a rope, press jump to climb.',
  theme: THEMES.sand, ability: 'grab', modifiers: () => [new Tether()],
  rooms: (n) => [
    start({ room: 2 }),
    run(n >= 4 ? 'gap up gap sleeplevi' : 'gap up sleeplevi'),
    checkpoint(),
    bellWell({ roped: true }),
    checkpoint(),
    bungeeBounce(),
    checkpoint(),
    wreckingBall(),
    checkpoint(),
    breather(),
    thinAir({ kite: true, sign: 'Lovely day for a kite' }),
    checkpoint(),
    hookLineLevi(),
    checkpoint(),
    pitShot(),
    checkpoint(),
    run(n >= 4 ? 'grump popper beam' : 'popper beam'),
    checkpoint(),
    winchVault(),
    checkpoint(),
    exit(),
  ],
});
