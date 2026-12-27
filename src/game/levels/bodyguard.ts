import { bodyguard, breather, bully, checkpoint, defineLevel, exit, piggyback, ration, rearView, run, shelled, sieve, start, swapped, umbrella, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Sun shields moon, moon carries sun, sun carries moon. */
export const bodyguardLevel = defineLevel({
  id: 'bodyguard', name: 'Bodyguard', hint: 'Orange light does nothing to sun. It does plenty to moon.',
  theme: THEMES.noon, ability: 'grab', teams: true,
  rooms: () => [
    start(),
    run('grumps belt stomper'),
    checkpoint(),
    bodyguard(),
    checkpoint(),
    run('spitter beam popper wide'),
    checkpoint(),
    umbrella(),
    checkpoint(),
    watched([ration({ hurdles: ['gap', 'wall'], spare: 1 })]),
    checkpoint(),
    breather(),
    swapped([bodyguard({ tiles: 9 })]),
    checkpoint(),
    rearView(),
    checkpoint(),
    run('stomper spitter gap perch'),
    checkpoint(),
    shelled([piggyback({ tiles: 9 })]),
    checkpoint(),
    bully(),
    checkpoint(),
    sieve({ floors: 2 }),
    checkpoint(),
    watched([umbrella({ count: 3 })]),
    checkpoint(),
    exit(),
  ],
});
