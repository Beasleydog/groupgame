import { TILE } from '../core/constants.ts';
import { FakeExit } from '../entities/fake-exit.ts';
import { Tether } from '../modifiers/tether.ts';
import { breather, checkpoint, defineLevel, exit, run, start, terrain } from '../rooms/index.ts';
import { echoJetstream, flipTrapeze, galeDog, ghostWinch, plumbBob, silentFan } from '../rooms/tied-rooms.ts';
import { THEMES } from './themes.ts';

/** As One, on a rope. */
export const tiedUp = defineLevel({
  id: 'tied-up', name: 'Tied Up', hint: 'The rope is back. Hold Action to turn to stone.',
  theme: THEMES.sand, otherSide: THEMES.rift, ability: 'stone', modifiers: () => [new Tether()],
  rooms: (n) => [
    start({ room: 2 }),
    run(n >= 4 ? 'gap sleeplevi up' : 'gap sleeplevi'),
    checkpoint(),
    plumbBob(),
    checkpoint(),
    run(n >= 4 ? 'launcher down rclevi' : 'launcher down levi'),
    checkpoint(),
    galeDog(),
    checkpoint(),
    breather(),
    silentFan(),
    checkpoint(),
    run(n >= 4 ? 'launcher beam rclevi' : 'launcher beam'),
    checkpoint(),
    ghostWinch(),
    checkpoint(),
    echoJetstream(),
    checkpoint(),
    flipTrapeze(),
    checkpoint(),
    terrain((b) => b.flat(6.0).sign('ENCORE!', -0.4, 3.0).add(FakeExit, { x: b.x + 1.0 * TILE, y: b.y }).flat(3.2).sign('OK NOW EXIT', -1.2, 2.5)),
    exit(),
  ],
});
