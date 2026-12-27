import { checkpoint, defineLevel, exit, hat, hotPotato, start, terrain, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Learn to pass, cross a gap, then save a handoff for the spikes. */
export const hotPotatoLevel = defineLevel({
  id: 'hot-potato', name: 'Hot Potato', hint: 'Do not be the one holding it.',
  theme: THEMES.ember, ability: 'shove',
  rooms: () => [
    start(),
    run('beam popper grump'),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(14).rise(1).flat(8).rise(-1).flat(9))]),
    checkpoint(),
    run('beamgap crumble popper spikes'),
    checkpoint(),
    hangout('ball'),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(8).gap(2).flat(9).rise(1).flat(8).gap(2).flat(8).rise(-1).flat(12))]),
    checkpoint(),
    run('stomper spitter beam perch'),
    checkpoint(),
    hat('water', 0),
    hotPotato([terrain((b) => b.flat(8).rise(1).flat(8).gap(2).flat(8).rise(1).flat(7).gap(2).flat(8).rise(-2).flat(7).spikes(1.4).flat(11))]),
    exit(),
  ],
});
