import { Dark } from '../modifiers/dark.ts';
import { checkpoint, codeLock, defineLevel, exit, flipTower, hotPotato, start, terrain, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Freeze, with a lit bomb in your hands. */
export const bombSquad = defineLevel({
  id: 'bomb-squad', name: 'Bomb Squad', hint: 'In the dark. With a bomb. Being watched.',
  theme: THEMES.night, ability: 'shove', modifiers: () => [new Dark()],
  rooms: () => [
    start({ sign: 'At least the bomb\nknows where it is.' }),
    hotPotato([terrain((b) => b.flat(2).gap(2.4).flat(4).rise(2).flat(5).gap(2.4).flat(4))]),
    checkpoint(),
    flipTower({ floors: 4 }),
    checkpoint(),
    watched([codeLock()], { sign: 'Whisper.' }),
    checkpoint(),
    watched([hotPotato([terrain((b) => b.flat(12))], { fuse: 8 })], { sign: 'The fuse does not stop\nwhen you do.' }),
    exit(),
  ],
});
