import { bigGuy, checkpoint, crateButton, danceFloor, defineLevel, drumLedge, exit, shyGhost, start, terrain, watched, run, underFire, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Red light, green light. Shoving somebody while it looks is murder, and works. */
export const nobodyMove = defineLevel({
  id: 'nobody-move', name: 'Nobody Move', hint: 'It hates it when people move.',
  theme: THEMES.night, ability: 'shove',
  rooms: () => [
    start(),
    watched([terrain((b) => b.flat(14))], { shut: 2 }),
    checkpoint(),
    run('popper gap grump spitgap'),
    checkpoint(),
    watched([terrain((b) => b.flat(4).gap(2.4).flat(5).rise(1).flat(5).gap(2.4).flat(4))]),
    checkpoint(),
    run('spitter belt gap stomper'),
    checkpoint(),
    hangout('disco'),
    checkpoint(),
    shyGhost(),
    checkpoint(),
    underFire(),
    checkpoint(),
    watched([crateButton()]),
    checkpoint(),
    run('stompers beam wide'),
    checkpoint(),
    hangout('bounce'),
    checkpoint(),
    watched([drumLedge({ up: 6 }), terrain((b) => b.flat(6))]),
    checkpoint(),
    run('ledge spitter poppers perch'),
    checkpoint(),
    watched([bigGuy({ tiles: 15 })]),
    danceFloor({ rounds: 2 }),
    exit(),
  ],
});
