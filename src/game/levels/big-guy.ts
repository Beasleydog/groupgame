import { bigGuy, breather, chase, checkpoint, defineLevel, exit, run, start, terrain } from '../rooms/index.ts';
import { flipEscalator, galeConvoy, giantDoorstop, safariBus, shieldConvoy } from '../rooms/big-guy-rooms.ts';
import { THEMES } from './themes.ts';

/** Seven people driving one animal. Uses the jump from On Three. */
export const bigGuyLevel = defineLevel({
  id: 'big-guy', name: 'Big Guy', hint: 'Lean and he walks. Jump together and he jumps.',
  theme: THEMES.mint, ability: 'grab',
  rooms: (n) => [
    start({ room: 4 }),
    run(n >= 4 ? 'spitgrump popper wide ice' : 'spitgrump popper wide'),
    checkpoint(),
    bigGuy({ tiles: 14, walls: [8] }),
    checkpoint(),
    safariBus(),
    checkpoint(),
    breather(),
    flipEscalator(),
    checkpoint(),
    run(n >= 4 ? 'rclevi gap launcher ice' : 'rclevi gap launcher'),
    checkpoint(),
    giantDoorstop(),
    checkpoint(),
    shieldConvoy(),
    checkpoint(),
    chase([terrain((b) => b.flat(4)), galeConvoy()], { speed: () => 38 }),
    checkpoint(),
    terrain((b) => b.sign('Best bus driver ever!', 0.4, 4.4).flat(1.5)),
    exit(),
  ],
});
