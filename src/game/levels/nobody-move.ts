import { bigGuy, breather, checkpoint, defineLevel, exit, express, run, shyGhost, start, terrain, watched } from '../rooms/index.ts';
import { sinkingFeeling, sitStay, skyFreeze, tiptoeFreeze } from '../rooms/watcher-rooms.ts';
import { THEMES } from './themes.ts';

/** Red light, green light. Somebody who is being carried is not moving, which is good to know. */
export const nobodyMove = defineLevel({
  id: 'nobody-move', name: 'Nobody Move', hint: 'It hates it when people move.',
  theme: THEMES.night, ability: 'grab',
  rooms: (n) => [
    start(),
    tiptoeFreeze(),
    checkpoint(),
    run(n >= 4 ? 'spitgrump gap beam ice' : 'spitgrump gap beam'),
    checkpoint(),
    terrain((b) => b.flat(0.6)),
    express(),
    checkpoint(),
    breather(),
    run('grumps popper stomper'),
    checkpoint(),
    sitStay(),
    checkpoint(),
    sinkingFeeling(),
    checkpoint(),
    shyGhost(),
    checkpoint(),
    breather(),
    run('spitgap beamgap perch'),
    checkpoint(),
    skyFreeze(),
    checkpoint(),
    watched([bigGuy({ tiles: 19, walls: [5, 10, 15] })], { shut: 2.8, open: 1.4 }),
    checkpoint(),
    exit(),
  ],
});
