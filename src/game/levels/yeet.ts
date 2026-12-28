import { breather, checkpoint, defineLevel, exit, fakeExit, leapLaunch, rocketStages, run, start } from '../rooms/index.ts';
import { alleyOop, bucketBrigade, slingshotSquad, vipBooth } from '../rooms/yeet-rooms.ts';
import { THEMES } from './themes.ts';

/** Throwing people, for their own good. */
export const yeet = defineLevel({
  id: 'yeet', name: 'Yeet', hint: 'Everybody flies today.',
  theme: THEMES.candy, ability: 'grab',
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'crumble beam stomper' : 'crumble wide stomper'),
    checkpoint(),
    leapLaunch(),
    checkpoint(),
    rocketStages(),
    checkpoint(),
    run(n >= 4 ? 'spitgap perch grumps spitter' : 'spitgap perch spitter'),
    checkpoint(),
    breather(),
    alleyOop(),
    checkpoint(),
    vipBooth(),
    checkpoint(),
    fakeExit({ sign: 'VIP Exit\n(Thrown guests only)' }),
    checkpoint(),
    run(n >= 4 ? 'rclevi poppers crumble wide' : 'sleeplevi popper crumble wide'),
    checkpoint(),
    slingshotSquad(),
    checkpoint(),
    bucketBrigade(),
    exit({ locked: true }),
  ],
});
