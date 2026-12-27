import { Dark } from '../modifiers/dark.ts';
import { bombMail, breather, checkpoint, codeLock, defineLevel, exit, flipTower, hat, hoop, hotPotato, run, start, terrain, tied, twoLanes, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Freeze, with a lit bomb in your hands. */
export const bombSquad = defineLevel({
  id: 'bomb-squad', name: 'Bomb Squad', hint: 'In the dark. With a bomb. Being watched.',
  theme: THEMES.night, ability: 'grab', modifiers: () => [new Dark()],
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
    hoop({ lid: 'held', sway: true }),
    checkpoint(),
    breather(),
    twoLanes({ beams: true }),
    checkpoint(),
    watched([codeLock()]),
    checkpoint(),
    run('spitter crumble poppers grumps'),
    checkpoint(),
    tied([hotPotato([terrain((b) => b.flat(14).rise(1).flat(8).rise(-1).flat(9))])]),
    checkpoint(),
    bombMail(),
    checkpoint(),
    hat('water', 0),
    watched([hotPotato([terrain((b) => b.flat(71))], { fuse: 2.6 })]),
    checkpoint(),
    exit(),
  ],
});
