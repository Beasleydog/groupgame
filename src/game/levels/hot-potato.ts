import { bellWell, bombMail, breather, checkpoint, crateWall, defineLevel, exit, headers, hoop, hotPotato, run, shelled, start, terrain, tied } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Learn to pass, cross a gap, then save a handoff for the spikes. */
export const hotPotatoLevel = defineLevel({
  id: 'hot-potato', name: 'Hot Potato', hint: 'Do not be the one holding it.',
  theme: THEMES.ember, ability: 'grab',
  rooms: () => [
    start(),
    run('beam popper grump'),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(14).rise(1).flat(8).rise(-1).flat(9))]),
    checkpoint(),
    headers(),
    checkpoint(),
    run('beamgap crumble popper spikes'),
    checkpoint(),
    shelled([hotPotato([terrain((b) => b.flat(12).rise(1).flat(8).gap(2).flat(10))])]),
    checkpoint(),
    breather(),
    bellWell(),
    checkpoint(),
    tied([hoop({ lid: 'crate' })]),
    checkpoint(),
    run('stomper spitter beam perch'),
    checkpoint(),
    bombMail(),
    checkpoint(),
    crateWall(),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(8).rise(1).flat(8).gap(2).flat(8).rise(1).flat(7).gap(2).flat(8).rise(-2).flat(7).spikes(1.4).flat(11))]),
    checkpoint(),
    exit(),
  ],
});
