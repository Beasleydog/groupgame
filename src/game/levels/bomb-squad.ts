import { Dark } from '../modifiers/dark.ts';
import { checkpoint, codeLock, defineLevel, exit, flipTower, hotPotato, start, terrain, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Freeze, with a lit bomb in your hands. */
export const bombSquad = defineLevel({
  id: 'bomb-squad', name: 'Bomb Squad', hint: 'In the dark. With a bomb. Being watched.',
  theme: THEMES.night, ability: 'shove', modifiers: () => [new Dark()],
  rooms: () => [
    start({ sign: 'At least the bomb\nknows where it is.' }),
    hotPotato([terrain((b) => b.flat(19).rise(1).flat(15).rise(-1).flat(12).gap(2).flat(14))]),
    checkpoint(),
    flipTower({ floors: 4 }),
    checkpoint(),
    watched([codeLock()], { sign: 'Whisper.' }),
    checkpoint(),
    watched([hotPotato([terrain((b) => b.flat(71))], { fuse: 2.6 })], { sign: 'The fuse does not stop\nwhen you do.' }),
    exit(),
  ],
});
