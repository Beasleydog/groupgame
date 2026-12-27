import { PUZZLES, ballShot, chase, checkpoint, defineLevel, exit, headwind, start, stormCrate, terrain, cannonDoor, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Wind that only a huddle can beat, and then one it cannot. */
export const blowingOver = defineLevel({
  id: 'blowing-over', name: 'Blowing Over', hint: 'Nobody can walk into this alone.',
  theme: THEMES.storm, ability: 'shove',
  rooms: () => [
    start(),
    run('grump spikes crumble'),
    checkpoint(),
    headwind({ tiles: 9 }),
    checkpoint(),
    run('spitter gap crumble stomper'),
    checkpoint(),
    headwind({ tiles: 13, spikes: true }),
    checkpoint(),
    run('belt beam popper wide'),
    checkpoint(),
    hangout('ball'),
    checkpoint(),
    PUZZLES.draught(),
    ballShot(),
    checkpoint(),
    cannonDoor(),
    checkpoint(),
    stormCrate(),
    checkpoint(),
    run('beam spitgap perch ledge'),
    checkpoint(),
    chase([terrain((b) => b.flat(7)), headwind({ tiles: 14 })], { speed: () => 92 }),
    exit(),
  ],
});
