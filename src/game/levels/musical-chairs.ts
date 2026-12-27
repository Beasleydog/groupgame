import { Swap } from '../modifiers/swap.ts';
import { bigGuy, breather, chase, checkpoint, danceFloor, dark, defineLevel, exit, highHoop, hoist, humanStairs, run, scales, shelled, start, teamWalls, terrain, tied, watched } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Swapping bodies means swapping sides. */
export const musicalChairs = defineLevel({
  id: 'musical-chairs', name: 'Musical Chairs', hint: 'You will not be who you were.',
  theme: THEMES.bile, ability: 'grab', teams: true, modifiers: () => [new Swap(14)],
  rooms: () => [
    start({ room: 3 }),
    run('gap belt grump stomper'),
    checkpoint(),
    teamWalls(),
    checkpoint(),
    watched([humanStairs({ toss: true })]),
    checkpoint(),
    run('spitter beam wide'),
    checkpoint(),
    shelled([scales()]),
    checkpoint(),
    breather(),
    watched([teamWalls({ count: 2 })]),
    checkpoint(),
    hoist(),
    checkpoint(),
    run('popper spitter ledge perch'),
    checkpoint(),
    highHoop(),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), bigGuy({ tiles: 15, walls: [8] })], { speed: () => 45 }),
    checkpoint(),
    run('stomper crumble spikes'),
    checkpoint(),
    dark([tied([danceFloor({ secret: true })])]),
    checkpoint(),
    exit(),
  ],
});
