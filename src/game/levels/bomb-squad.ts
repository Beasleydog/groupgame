import { Dark } from '../modifiers/dark.ts';
import { checkpoint, codeLock, defineLevel, exit, flipTower, hat, hotPotato, start, terrain, watched, run, twoLanes, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Freeze, with a lit bomb in your hands. */
export const bombSquad = defineLevel({
  id: 'bomb-squad', name: 'Bomb Squad', hint: 'In the dark. With a bomb. Being watched.',
  theme: THEMES.night, ability: 'shove', modifiers: () => [new Dark()],
  rooms: () => [
    start(),
    run('grumps ledge beam poppers'),
    checkpoint(),
    hotPotato([terrain((b) => b.flat(19).rise(1).flat(15).rise(-1).flat(12).gap(2).flat(14))]),
    checkpoint(),
    run('popper grump stomper spitgap'),
    checkpoint(),
    flipTower({ floors: 4 }),
    checkpoint(),
    hangout('ball'),
    checkpoint(),
    twoLanes({ beams: true }),
    checkpoint(),
    watched([codeLock()]),
    checkpoint(),
    run('spitter crumble poppers grumps'),
    checkpoint(),
    hat('water', 0),
    watched([hotPotato([terrain((b) => b.flat(71))], { fuse: 2.6 })]),
    exit(),
  ],
});
