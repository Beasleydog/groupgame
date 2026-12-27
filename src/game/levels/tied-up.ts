import { Tether } from '../modifiers/tether.ts';
import { breather, checkpoint, defineLevel, exit, run, start } from '../rooms/index.ts';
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
    exit(),
  ],
});
