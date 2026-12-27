import { airTraffic, breather, checkpoint, defineLevel, drumLedge, exit, gong, goodBoy, popTheLid, run, splitTheSky, start, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Counting to three: jump together, fly through shutters, pop ceiling lids, boop Evil Levi, and split the sky. */
export const onThree = defineLevel({
  id: 'on-three', name: 'On Three', hint: 'One, two, three, jump. Or is it one, two, jump?',
  theme: THEMES.peach, ability: 'grab',
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'gap popper levi wide' : 'gap popper wide', { room: 2 }),
    checkpoint(),
    gong(),
    checkpoint(),
    throwGap({ far: 'gong' }),
    checkpoint(),
    airTraffic(),
    checkpoint(),
    breather(),
    run(n >= 4 ? 'spikes levi gap poppers' : 'spikes grump gap popper'),
    checkpoint(),
    popTheLid(),
    checkpoint(),
    run(n >= 4 ? 'launcher popper levi' : 'launcher wide'),
    checkpoint(),
    goodBoy(),
    checkpoint(),
    drumLedge({ up: 7.5 }),
    checkpoint(),
    splitTheSky(),
    exit(),
  ],
});
