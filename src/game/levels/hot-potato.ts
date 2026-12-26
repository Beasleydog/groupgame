import { checkpoint, defineLevel, exit, hotPotato, start, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Learn to pass, cross a gap, then save a handoff for the spikes. */
export const hotPotatoLevel = defineLevel({
  id: 'hot-potato', name: 'Hot Potato', hint: 'Do not be the one holding it.',
  theme: THEMES.ember, ability: 'shove',
  rooms: () => [
    start({ sign: 'Touch a gold arrow to pass.\nNo repeats until all have held it.' }),
    hotPotato([terrain((b) => b.flat(14).rise(1).flat(8).rise(-1).flat(9))]),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(8).gap(2).flat(9).rise(1).flat(8).gap(2).flat(8).rise(-1).flat(12))]),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(8).rise(1).flat(8).gap(2).flat(8).rise(1).flat(7).gap(2).flat(8).rise(-2).flat(7).spikes(1.4).flat(11))], {
      sign: 'Save a catcher for the spikes.',
    }),
    exit(),
  ],
});
