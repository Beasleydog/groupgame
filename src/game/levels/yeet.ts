import { airlift, breather, checkpoint, crateWall, danceFloor, defineLevel, exit, headers, hoop, run, shelled, start, stompLaunch, throwForKey, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Throwing people, for their own good. */
export const yeet = defineLevel({
  id: 'yeet', name: 'Yeet', hint: 'Everybody flies today.',
  theme: THEMES.candy, ability: 'grab',
  rooms: () => [
    start(),
    run('crumble wide stomper'),
    checkpoint(),
    airlift(),
    checkpoint(),
    hoop({ sway: true }),
    checkpoint(),
    shelled([throwGap({ far: 'gong' })]),
    checkpoint(),
    run('spitgap perch popper spitter'),
    checkpoint(),
    breather(),
    crateWall(),
    checkpoint(),
    headers(),
    checkpoint(),
    shelled([danceFloor({ rounds: 2 })]),
    checkpoint(),
    run('grumps popper crumble wide'),
    checkpoint(),
    stompLaunch({ up: 8 }),
    checkpoint(),
    throwForKey(),
    exit({ locked: true }),
  ],
});
