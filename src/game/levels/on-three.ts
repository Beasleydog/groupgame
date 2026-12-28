import { airTraffic, checkpoint, defineLevel, drumLedge, exit, gong, goodBoy, popTheLid, run, splitTheSky, start, terrain, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Counting to three: jump together, fly through shutters, pop ceiling lids, boop Evil Levi, and split the sky. */
export const onThree = defineLevel({
  id: 'on-three', name: 'On Three', hint: 'One, two, three, jump. Or is it one, two, jump?',
  theme: THEMES.peach, ability: 'grab',
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'gap popper grump wide' : 'gap popper wide', { room: 2 }),
    checkpoint(),
    gong(),
    checkpoint(),
    throwGap({ far: 'gong' }),
    checkpoint(),
    airTraffic(),
    checkpoint(),
    terrain((b) => b.flat(1.5)),
    run(n >= 4 ? 'spikes grump gap poppers' : 'spikes grump gap popper'),
    checkpoint(),
    popTheLid(),
    checkpoint(),
    terrain((b) => b.flat(0.5)),
    run(n >= 4 ? 'launcher ice levi' : 'launcher wide'),
    checkpoint(),
    terrain((b) => b.sign("Who's a good boy?", 0.4, 4.2).flat(0.5)),
    goodBoy(),
    checkpoint(),
    drumLedge({ up: 7.5 }),
    checkpoint(),
    splitTheSky(),
    terrain((b) => b.rise(1).flat(1.5).rise(1).flat(1.5).rise(1).flat(1.8).sign('10 / 10!', -1.2, 3.8)),
    exit(),
  ],
});
