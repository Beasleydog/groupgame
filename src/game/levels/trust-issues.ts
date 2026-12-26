import { belt, checkpoint, danceFloor, defineLevel, exit, fakeExit, guardedKey, lies, start, trustBridge } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Everything here can be done politely. It will not be. */
export const trustIssues = defineLevel({
  id: 'trust-issues', name: 'Trust Issues', hint: 'Every red button here is a choice.',
  theme: THEMES.bile, ability: 'shove',
  rooms: () => [
    start({ sign: 'The red button makes\nthe belt go backwards.' }),
    belt(),
    checkpoint(),
    lies({ count: 2, sign: 'Step over it.' }),
    checkpoint(),
    fakeExit({ sign: 'You made it!\nFirst one in gets a prize.' }),
    trustBridge({ sign: 'Last trust exercise.\nWe promise.' }),
    checkpoint(),
    danceFloor({ sign: 'No entry without dancing. All of you, same move.\nUse the faces on your phone, or press down.' }),
    checkpoint(),
    guardedKey(),
    exit({ locked: true }),
  ],
});
