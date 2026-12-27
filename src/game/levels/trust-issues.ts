import { belt, breather, cannonDoor, checkpoint, crateShield, danceFloor, defineLevel, exit, fakeExit, guardedKey, hoop, redButtons, run, shelled, start, stompLaunch, throwGap, underFire } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Everything here can be done politely. It will not be. */
export const trustIssues = defineLevel({
  id: 'trust-issues', name: 'Trust Issues', hint: 'Every red button here is a choice. Pull a face to answer one.',
  theme: THEMES.bile, ability: 'grab',
  rooms: () => [
    start(),
    run('spitter gap wide'),
    checkpoint(),
    belt(),
    checkpoint(),
    cannonDoor(),
    checkpoint(),
    redButtons(),
    checkpoint(),
    shelled([throwGap()]),
    checkpoint(),
    breather(),
    run('stomper popper grump spitter'),
    checkpoint(),
    underFire(),
    checkpoint(),
    shelled([hoop({ lid: 'jump' })]),
    checkpoint(),
    fakeExit({ sign: 'You made it!\nFirst one in gets a prize.' }),
    checkpoint(),
    shelled([danceFloor()]),
    checkpoint(),
    crateShield(),
    checkpoint(),
    stompLaunch(),
    checkpoint(),
    guardedKey(),
    exit({ locked: true }),
  ],
});
