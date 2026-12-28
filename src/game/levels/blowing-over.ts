import { breather, checkpoint, defineLevel, exit, fakeExit, headwind, run, start } from '../rooms/index.ts';
import { boomerang, foxhole, jetstream, windShift, windbreak } from '../rooms/wind-rooms.ts';
import { THEMES } from './themes.ts';

/** Wind that only a huddle can beat, and then storms that bend crates, balls, jumps, and throws. */
export const blowingOver = defineLevel({
  id: 'blowing-over', name: 'Blowing Over', hint: 'Nobody can walk into this alone.',
  theme: THEMES.storm, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'Forecast: 100% windy' }),
    run(n >= 4 ? 'sleeplevi spikes crumble ice' : 'sleeplevi spikes crumble'),
    checkpoint(),
    headwind({ tiles: 9, sign: 'Huddle up!' }),
    checkpoint(),
    windbreak(),
    checkpoint(),
    run(n >= 4 ? 'launcher popper crumble beam' : 'launcher popper beam'),
    checkpoint(),
    boomerang(),
    checkpoint(),
    breather(),
    foxhole(),
    checkpoint(),
    run(n >= 4 ? 'rclevi spitgap perch' : 'levi spitgap perch'),
    checkpoint(),
    windShift(),
    checkpoint(),
    jetstream(),
    checkpoint(),
    fakeExit({ sign: 'Storm cleared!\n(Probably)' }),
    exit(),
  ],
});
