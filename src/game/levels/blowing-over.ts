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
    headwind({ tiles: 9 }),
    checkpoint(),
    windbreak(),
    checkpoint(),
    run(n >= 4 ? 'spitgap popper crumble beam' : 'spitgap popper beam'),
    checkpoint(),
    boomerang(),
    checkpoint(),
    breather(),
    foxhole(),
    checkpoint(),
    run(n >= 4 ? 'spitgrump spitgap perch' : 'grump spitgap perch'),
    checkpoint(),
    windShift(),
    checkpoint(),
    jetstream(),
    checkpoint(),
    fakeExit({ sign: 'Storm cleared!\n(Probably)' }),
    exit(),
  ],
});
