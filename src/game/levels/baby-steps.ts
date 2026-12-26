import { Coin } from '../entities/coin.ts';
import { checkpoint, defineLevel, everyone, exit, grumps, relay, start, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Buttons: some of you, then the others, then all of you. */
export const babySteps = defineLevel({
  id: 'baby-steps', name: 'Baby Steps', hint: 'Everybody gets out, or nobody does.',
  theme: THEMES.mango, ability: 'shove',
  rooms: () => [
    start(),
    terrain((b) => b.rise(1).flat(3).rise(1).flat(4).add(Coin, { x: b.x + 50, y: b.y - 110 }).gap(2.5).flat(3)),
    everyone(),
    checkpoint(),
    terrain((b) => b.spikes(2).flat(2)),
    grumps(),
    relay({ latch: true }),
    checkpoint(),
    relay(),
    everyone(),
    exit(),
  ],
});
