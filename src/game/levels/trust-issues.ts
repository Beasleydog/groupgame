import { PUZZLES, belt, checkpoint, danceFloor, defineLevel, exit, fakeExit, guardedKey, lies, start, thicket } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Everything here can be done politely. It will not be. */
export const trustIssues = defineLevel({
  id: 'trust-issues', name: 'Trust Issues', hint: 'Every red button here is a choice. Pull a face to answer one.',
  theme: THEMES.bile, ability: 'shove',
  rooms: () => [
    start(),
    belt(),
    checkpoint(),
    lies({ count: 2 }),
    checkpoint(),
    fakeExit({ sign: 'You made it!\nFirst one in gets a prize.' }),
    PUZZLES.breakIn(),
    thicket(),
    checkpoint(),
    danceFloor(),
    checkpoint(),
    guardedKey(),
    exit({ locked: true }),
  ],
});
