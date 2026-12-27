import { airlift, breather, checkpoint, crateWall, defineLevel, drumLedge, exit, highHoop, hoop, humanStairs, run, seesaw, start, stompLaunch, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Every way up there is, all of them needing everybody. */
export const goingUp = defineLevel({
  id: 'going-up', name: 'Going Up', hint: 'Every way up is somebody else.',
  theme: THEMES.sky, ability: 'grab',
  rooms: () => [
    start(),
    run('up popper up perch'),
    checkpoint(),
    hoop({ lid: 'held' }),
    checkpoint(),
    humanStairs({ toss: true }),
    checkpoint(),
    stompLaunch(),
    checkpoint(),
    run('ledge grump crumble spikes'),
    checkpoint(),
    seesaw(),
    checkpoint(),
    breather(),
    highHoop(),
    checkpoint(),
    airlift(),
    checkpoint(),
    run('crumble gap poppers stomper'),
    checkpoint(),
    drumLedge({ up: 8 }),
    checkpoint(),
    crateWall(),
    checkpoint(),
    run('down popper grump perch'),
    checkpoint(),
    throwGap({ far: 'gong' }),
    checkpoint(),
    exit(),
  ],
});
