import { belt, checkpoint, crumbles, defineLevel, exit, guardedKey, lies, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Everything here can be done politely. It will not be. */
export const trustIssues = defineLevel({
  id: 'trust-issues', name: 'Trust Issues', hint: 'Every red button here is a choice.',
  theme: THEMES.bile, ability: 'shove',
  rooms: () => [
    start({ sign: 'The red button makes\nthe belt go backwards.' }),
    belt(),
    checkpoint(),
    crumbles({ sign: 'It holds. For a bit.' }),
    checkpoint(),
    lies({ count: 2, sign: 'Step over it.' }),
    checkpoint(),
    guardedKey(),
    exit({ locked: true }),
  ],
});
