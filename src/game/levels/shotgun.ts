import { bigGuy, bodyguard, chase, checkpoint, defineLevel, exit, start, terrain, umbrella } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Big Guy with a seating plan. */
export const shotgun = defineLevel({
  id: 'shotgun', name: 'Shotgun', hint: 'Sun rides up front. For everyone\'s sake.',
  theme: THEMES.peach, ability: 'shove', teams: true,
  rooms: () => [
    start({ sign: 'Same big guy.\nWorse road.' }),
    bodyguard({ tiles: 9 }),
    checkpoint(),
    bigGuy({ tiles: 16, escort: true }),
    checkpoint(),
    umbrella({ count: 3 }),
    checkpoint(),
    chase([terrain((b) => b.sign('He is not fast.', 0, 5).flat(6)), bigGuy({ tiles: 24, walls: [6, 16] })], { speed: (n) => Math.max(50, 99 - 7 * n) }),
    exit(),
  ],
});
