import { breather, checkpoint, curbService, defineLevel, exit, humanStairs, run, skylight, standingRoom, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Heads are floors: a chimney to climb, a narrow pad to pack onto, a doorstep to get scooped off, and human stairs to the top. */
export const standOnMe = defineLevel({
  id: 'stand-on-me', name: 'Stand On Me', hint: 'Heads are floors.',
  theme: THEMES.mint, ability: 'grab',
  rooms: () => [
    start(),
    skylight(),
    checkpoint(),
    run('gap grump perch'),
    checkpoint(),
    standingRoom(),
    checkpoint(),
    breather(),
    curbService(),
    run('ledge spikes wide'),
    checkpoint(),
    humanStairs(),
    checkpoint(),
    run('perch grumps'),
    checkpoint(),
    humanStairs({ toss: true, key: true }),
    exit({ locked: true }),
  ],
});
