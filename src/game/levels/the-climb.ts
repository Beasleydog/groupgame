import { breather, checkpoint, defineLevel, exit, leapLaunch, run, start } from '../rooms/index.ts';
import { bounceAndSink, doghouseScales, eclipseChimney, falseSummit, moonbrellaSkywalk } from '../rooms/climb-rooms.ts';
import { THEMES } from './themes.ts';

/** Act 5 Grand Finale: Better Halves — Sun and Moon climb all the way to the false (and true) summit together. */
export const theClimb = defineLevel({
  id: 'the-climb', name: 'The Climb', hint: 'Up. All of you. No, further up.',
  theme: THEMES.sky, ability: 'grab', teams: true,
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'up popper grump up beamgap' : 'up popper up beamgap'),
    checkpoint(),
    eclipseChimney(),
    checkpoint(),
    run(n >= 4 ? 'ledge rclevi poppers up' : 'ledge poppers up'),
    checkpoint(),
    bounceAndSink(),
    checkpoint(),
    breather(),
    moonbrellaSkywalk(),
    checkpoint(),
    run(n >= 4 ? 'grumps stomper belt up' : 'grumps stomper up'),
    checkpoint(),
    doghouseScales(),
    checkpoint(),
    leapLaunch({ up: 2 }),
    checkpoint(),
    falseSummit(),
    exit(),
  ],
});
