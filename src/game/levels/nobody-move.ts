import { bigGuy, breather, checkpoint, defineLevel, exit, express, run, start, terrain, watched } from '../rooms/index.ts';
import { sinkingFeeling, sitStay, skyFreeze, tiptoeFreeze } from '../rooms/watcher-rooms.ts';
import { THEMES } from './themes.ts';

/** Red light, green light. Somebody who is being carried is not moving, which is good to know. */
export const nobodyMove = defineLevel({
  id: 'nobody-move', name: 'Nobody Move', hint: 'It hates it when people move.',
  theme: THEMES.night, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'Red light, green light!\nFreeze when it blinks!' }),
    tiptoeFreeze(),
    checkpoint(),
    run(n >= 4 ? 'sleeplevi gap launcher ice' : 'sleeplevi gap launcher'),
    checkpoint(),
    terrain((b) => b.sign('Carry the spicy one!\n(Held = not moving!)', 0.4, 4.8).flat(0.6)),
    express(),
    checkpoint(),
    breather(),
    run('rclevi popper stomper'),
    checkpoint(),
    sitStay(),
    checkpoint(),
    sinkingFeeling(),
    checkpoint(),
    breather(),
    run('launcher beamgap perch'),
    checkpoint(),
    skyFreeze(),
    checkpoint(),
    watched([bigGuy({ tiles: 19, walls: [5, 10, 15], sign: 'RED LIGHT BUS!\nFreeze on his back!' })], { shut: 2.8, open: 1.4 }),
    checkpoint(),
    exit(),
  ],
});
