import { Swap } from '../modifiers/swap.ts';
import { lerpN } from '../level/scale.ts';
import { breather, chase, checkpoint, crateWall, danceFloor, defineLevel, exit, gong, hoop, hotPotato, humanStairs, redButtons, run, seesaw, start, terrain, throwGap, trustBridge } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Old tricks, wrong body. */
export const identityCrisis = defineLevel({
  id: 'identity-crisis', name: 'Identity Crisis', hint: 'Every so often, you become somebody else.',
  theme: THEMES.dusk, ability: 'grab', modifiers: (n) => [new Swap(lerpN(n, 10, 13))],
  rooms: () => [
    start({ room: 3 }),
    terrain((b) => b.gap(2.5).flat(4).spikes(2).flat(4)),
    checkpoint(),
    gong(),
    checkpoint(),
    humanStairs({ toss: true }),
    checkpoint(),
    run('grump gap popper stomper'),
    checkpoint(),
    hoop({ lid: 'held' }),
    checkpoint(),
    breather(),
    crateWall(),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), trustBridge()], { speed: () => 58 }),
    checkpoint(),
    run('stomper gap stomper stomper'),
    checkpoint(),
    seesaw(),
    checkpoint(),
    redButtons(),
    checkpoint(),
    throwGap({ far: 'gong' }),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(26))]),
    checkpoint(),
    danceFloor({ rounds: 2 }),
    checkpoint(),
    exit(),
  ],
});
