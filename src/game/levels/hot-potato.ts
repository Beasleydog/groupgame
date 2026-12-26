import { checkpoint, defineLevel, exit, hotPotato, start, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** A bomb that goes round the group. Running off alone with it is the one thing that cannot work. */
export const hotPotatoLevel = defineLevel({
  id: 'hot-potato', name: 'Hot Potato', hint: 'Do not be the one holding it.',
  theme: THEMES.ember, ability: 'shove',
  rooms: () => [
    start({ sign: 'Touch somebody to pass it on.\nQuickly.' }),
    hotPotato([terrain((b) => b.flat(9))]),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(2).gap(2.4).flat(4).rise(1).flat(4).gap(2.4).flat(4).spikes(1.6).flat(4))]),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(1).rise(2).flat(5).rise(2).flat(6).gap(2.2).flat(6).rise(-3).flat(5).spikes(1.6).flat(6))], { fuse: 4.4 }),
    exit(),
  ],
});
