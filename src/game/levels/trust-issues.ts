import { PUZZLES, belt, checkpoint, danceFloor, defineLevel, exit, fakeExit, guardedKey, lies, start, thicket, cannonDoor, run, underFire, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Everything here can be done politely. It will not be. */
export const trustIssues = defineLevel({
  id: 'trust-issues', name: 'Trust Issues', hint: 'Every red button here is a choice. Pull a face to answer one.',
  theme: THEMES.bile, ability: 'shove',
  rooms: () => [
    start(),
    run('spitter gap wide'),
    checkpoint(),
    belt(),
    checkpoint(),
    run('stomper popper grump spitter'),
    checkpoint(),
    lies({ count: 2 }),
    checkpoint(),
    hangout('prank'),
    checkpoint(),
    cannonDoor(),
    checkpoint(),
    fakeExit({ sign: 'You made it!\nFirst one in gets a prize.' }),
    PUZZLES.breakIn(),
    thicket(),
    checkpoint(),
    danceFloor(),
    checkpoint(),
    underFire(),
    checkpoint(),
    guardedKey(),
    exit({ locked: true }),
  ],
});
