import { breather, checkpoint, defineLevel, exit, fakeExit, run, start } from '../rooms/index.ts';
import { alleyOop, bucketBrigade, doggyBounce, skipThePond, slingshotSquad, vipBooth } from '../rooms/yeet-rooms.ts';
import { THEMES } from './themes.ts';

/** Throwing people, for their own good. */
export const yeet = defineLevel({
  id: 'yeet', name: 'Yeet', hint: 'Everybody flies today.',
  theme: THEMES.candy, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'Grab a friend.\nAim for the sky!' }),
    run(n >= 4 ? 'crumble sleeplevi stomper' : 'crumble wide stomper'),
    checkpoint(),
    skipThePond(),
    checkpoint(),
    doggyBounce(),
    checkpoint(),
    run(n >= 4 ? 'spitgap perch launcher spitter' : 'spitgap perch spitter'),
    checkpoint(),
    breather(),
    alleyOop(),
    checkpoint(),
    vipBooth(),
    checkpoint(),
    fakeExit({ sign: 'VIP Exit\n(Thrown guests only)' }),
    checkpoint(),
    run(n >= 4 ? 'rclevi popper crumble launcher' : 'sleeplevi popper crumble wide'),
    checkpoint(),
    slingshotSquad(),
    checkpoint(),
    bucketBrigade(),
    exit({ locked: true }),
  ],
});
