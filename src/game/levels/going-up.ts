import { breather, checkpoint, cloudNine, defineLevel, exit, run, seesaw, skyAlleyOop, skyLeapfrog, start, stompLaunch, topDog } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Every way up there is, all of them needing everybody. */
export const goingUp = defineLevel({
  id: 'going-up', name: 'Going Up', hint: 'Every way up is somebody else.',
  theme: THEMES.sky, ability: 'grab',
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'up popper levi up perch' : 'up popper up perch'),
    checkpoint(),
    stompLaunch(),
    checkpoint(),
    seesaw({ crate2p: true }),
    checkpoint(),
    skyLeapfrog(),
    checkpoint(),
    breather(),
    run(n >= 4 ? 'ledge rclevi crumble stomper' : 'ledge crumble stomper'),
    checkpoint(),
    skyAlleyOop(),
    checkpoint(),
    topDog(),
    checkpoint(),
    run(n >= 4 ? 'launcher sleeplevi poppers up' : 'launcher sleeplevi popper up'),
    checkpoint(),
    cloudNine(),
    checkpoint(),
    exit(),
  ],
});
