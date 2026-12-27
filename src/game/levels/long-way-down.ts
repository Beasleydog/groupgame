import { checkpoint, defineLevel, exit, flipDrop, hat, magpie, sieve, slalom, start, thicket, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** A level that only goes down. */
export const longWayDown = defineLevel({
  id: 'long-way-down', name: 'Long Way Down', hint: 'The way on is down. All of you, please.',
  theme: THEMES.slate, ability: 'shove', teams: true,
  rooms: () => [
    start(),
    run('popper crumble belt beamgap'),
    checkpoint(),
    slalom({ ledges: 2 }),
    checkpoint(),
    run('spitgap ledge popper'),
    checkpoint(),
    flipDrop({ floors: 4 }),
    checkpoint(),
    hangout('bounce'),
    checkpoint(),
    run('stomper grump ledge spitgap'),
    checkpoint(),
    hat('fire', 0),
    magpie(),
    thicket(),
    checkpoint(),
    run('beamgap gap grumps'),
    checkpoint(),
    sieve(),
    exit(),
  ],
});
