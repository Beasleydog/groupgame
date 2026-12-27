import { airlift, breather, checkpoint, defineLevel, drumLedge, exit, gong, humanStairs, jellyLedge, run, start, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Counting to three. Everything after this assumes you can. */
export const onThree = defineLevel({
  id: 'on-three', name: 'On Three', hint: 'One, two, three, jump. Or is it one, two, jump?',
  theme: THEMES.peach, ability: 'grab',
  rooms: () => [
    start(),
    run('gap popper wide', { room: 2 }),
    checkpoint(),
    gong(),
    checkpoint(),
    throwGap({ far: 'gong' }),
    checkpoint(),
    run('spikes grump gap poppers'),
    checkpoint(),
    drumLedge({ up: 5 }),
    checkpoint(),
    breather(),
    humanStairs({ toss: true }),
    checkpoint(),
    run('popper grump wide perch'),
    checkpoint(),
    jellyLedge(),
    checkpoint(),
    airlift(),
    checkpoint(),
    drumLedge({ up: 9 }),
    checkpoint(),
    exit(),
  ],
});
