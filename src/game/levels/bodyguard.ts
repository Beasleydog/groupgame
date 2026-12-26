import { bodyguard, checkpoint, defineLevel, exit, piggyback, start, umbrella } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Sun shields moon, moon carries sun, sun carries moon. */
export const bodyguardLevel = defineLevel({
  id: 'bodyguard', name: 'Bodyguard', hint: 'Orange light does nothing to sun. It does plenty to moon.',
  theme: THEMES.noon, ability: 'shove', teams: true,
  rooms: () => [
    start({ sign: 'One sun ahead of each moon.' }),
    bodyguard(),
    checkpoint(),
    umbrella({ sign: 'Sun on top.\nMoon walks underneath.' }),
    checkpoint(),
    piggyback({ tiles: 9 }),
    checkpoint(),
    umbrella({ count: 5 }),
    exit(),
  ],
});
