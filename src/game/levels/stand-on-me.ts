import { breather, checkpoint, defineLevel, exit, humanStairs, keyShelf, pinGrump, run, start, throwGap, towerWallRoom } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Towers of people. The last one is as tall as the group can build. */
export const standOnMe = defineLevel({
  id: 'stand-on-me', name: 'Stand On Me', hint: 'Heads are floors.',
  theme: THEMES.mint, ability: 'grab',
  rooms: () => [
    start(),
    run('gap grump spikes perch'),
    checkpoint(),
    towerWallRoom({ max: 1 }),
    checkpoint(),
    run('spikes gap ledge wide'),
    checkpoint(),
    throwGap(),
    checkpoint(),
    breather(),
    pinGrump(),
    checkpoint(),
    humanStairs(),
    checkpoint(),
    run('perch ledge grumps spikes'),
    checkpoint(),
    humanStairs({ toss: true }),
    checkpoint(),
    keyShelf(),
    exit({ locked: true }),
  ],
});
