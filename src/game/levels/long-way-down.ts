import { breather, checkpoint, defineLevel, exit, flipDrop, hat, humanStairs, magpie, run, scales, shelled, sieve, slalom, start, tied, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** A level that only goes down. */
export const longWayDown = defineLevel({
  id: 'long-way-down', name: 'Long Way Down', hint: 'The way on is down. All of you, please.',
  theme: THEMES.slate, ability: 'grab', teams: true,
  rooms: () => [
    start(),
    run('popper crumble belt beamgap'),
    checkpoint(),
    slalom({ ledges: 2 }),
    checkpoint(),
    run('spitgap ledge popper'),
    checkpoint(),
    tied([flipDrop({ floors: 4 })]),
    checkpoint(),
    breather(),
    sieve({ floors: 2 }),
    checkpoint(),
    run('stomper grump ledge spitgap'),
    checkpoint(),
    hat('fire', 0),
    magpie(),
    humanStairs({ toss: true, bush: true }),
    checkpoint(),
    watched([slalom({ ledges: 2 })]),
    checkpoint(),
    shelled([scales()]),
    checkpoint(),
    run('beamgap gap grumps'),
    checkpoint(),
    sieve(),
    checkpoint(),
    exit(),
  ],
});
