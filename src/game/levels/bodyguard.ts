import { bodyguard, bully, checkpoint, defineLevel, exit, piggyback, start, umbrella, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Sun shields moon, moon carries sun, sun carries moon. */
export const bodyguardLevel = defineLevel({
  id: 'bodyguard', name: 'Bodyguard', hint: 'Orange light does nothing to sun. It does plenty to moon.',
  theme: THEMES.noon, ability: 'shove', teams: true,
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
    hangout('ball'),
    checkpoint(),
    run('stomper spitter gap perch'),
    checkpoint(),
    piggyback({ tiles: 9 }),
    checkpoint(),
    run('beamgap crumble spikes'),
    checkpoint(),
    bully(),
    umbrella({ count: 5 }),
    exit(),
  ],
});
