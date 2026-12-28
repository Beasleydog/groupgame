import { breather, cannonDoor, checkpoint, defineLevel, exit, fakeExit, redButtons, run, start } from '../rooms/index.ts';
import { doubleCross, dropTheBass, shieldSpring, tiptoeTrap, wrongLever } from '../rooms/trust-rooms.ts';
import { THEMES } from './themes.ts';

/** Everything here can be done politely. It will not be. */
export const trustIssues = defineLevel({
  id: 'trust-issues', name: 'Trust Issues', hint: 'Every red button here is a choice. Pull a face to answer one.',
  theme: THEMES.bile, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'Trust your friends.\nMostly.' }),
    run(n >= 4 ? 'spitter levi wide' : 'spitter gap wide'),
    checkpoint(),
    cannonDoor(),
    checkpoint(),
    redButtons({ count: 3 }),
    checkpoint(),
    tiptoeTrap(),
    checkpoint(),
    breather(),
    run(n >= 4 ? 'launcher rclevi stomper spitter' : 'launcher stomper spitter'),
    checkpoint(),
    shieldSpring(),
    checkpoint(),
    dropTheBass(),
    checkpoint(),
    fakeExit({ sign: 'You made it!\nFirst one in gets a prize.' }),
    checkpoint(),
    run(n >= 4 ? 'sleeplevi poppers beam spitter' : 'sleeplevi popper beam'),
    checkpoint(),
    wrongLever(),
    checkpoint(),
    doubleCross(),
    exit({ locked: true }),
  ],
});
