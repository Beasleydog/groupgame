import { bigGuy, checkpoint, crateButton, danceFloor, defineLevel, drumLedge, exit, start, terrain, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Red light, green light. Shoving somebody while it looks is murder, and works. */
export const nobodyMove = defineLevel({
  id: 'nobody-move', name: 'Nobody Move', hint: 'It hates it when people move.',
  theme: THEMES.night, ability: 'shove',
  rooms: () => [
    start({ sign: 'Run when it sleeps.\nWhen it looks, do not even blink.' }),
    watched([terrain((b) => b.flat(14))], { shut: 2 }),
    checkpoint(),
    watched([terrain((b) => b.flat(4).gap(2.4).flat(5).rise(1).flat(5).gap(2.4).flat(4))]),
    checkpoint(),
    watched([crateButton()], { sign: 'Who said stop pushing?' }),
    checkpoint(),
    watched([drumLedge({ up: 6 }), terrain((b) => b.flat(6))], { sign: 'Being in the air counts\nas moving.' }),
    checkpoint(),
    watched([bigGuy({ tiles: 15 })], { sign: 'Being carried does not.' }),
    danceFloor({ rounds: 2, sign: 'You may move now.\nIn fact, you must.' }),
    exit(),
  ],
});
