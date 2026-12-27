import { bigGuy, breather, checkpoint, defineLevel, exit, express, headwind, hoop, rearView, redButtons, run, shyGhost, start, terrain, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Red light, green light. Somebody who is being carried is not moving, which is good to know. */
export const nobodyMove = defineLevel({
  id: 'nobody-move', name: 'Nobody Move', hint: 'It hates it when people move.',
  theme: THEMES.night, ability: 'grab',
  rooms: () => [
    start(),
    watched([terrain((b) => b.flat(14))], { shut: 2 }),
    checkpoint(),
    run('popper gap grump spitgap'),
    checkpoint(),
    watched([terrain((b) => b.flat(4).gap(2.4).flat(5).rise(1).flat(5).gap(2.4).flat(4))]),
    checkpoint(),
    express(),
    checkpoint(),
    breather(),
    shyGhost(),
    checkpoint(),
    run('spitter belt gap stomper'),
    checkpoint(),
    watched([hoop({ lid: 'jump' })]),
    checkpoint(),
    watched([redButtons({ count: 3 })]),
    checkpoint(),
    headwind({ tiles: 11, spikes: true }),
    checkpoint(),
    run('ledge spitter poppers perch'),
    checkpoint(),
    breather(),
    rearView(),
    checkpoint(),
    watched([bigGuy({ tiles: 15 })]),
    checkpoint(),
    exit(),
  ],
});
