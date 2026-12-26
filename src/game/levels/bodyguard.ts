import { bodyguard, checkpoint, defineLevel, exit, piggyback, start, umbrella } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Sun shields moon, moon carries sun, sun carries moon. */
export const bodyguardLevel = defineLevel({
  id: 'bodyguard', name: 'Bodyguard', hint: 'Orange light does nothing to sun. It does plenty to moon.',
  theme: THEMES.noon, ability: 'shove', teams: true,
  rooms: () => [
    start({ sign: 'Moon, stay behind somebody.' }),
    bodyguard(),
    checkpoint(),
    umbrella({ sign: 'Now it comes from above.' }),
    checkpoint(),
    piggyback({ tiles: 9 }),
    checkpoint(),
    umbrella({ count: 5 }),
    bodyguard({ tiles: 18 }),
    exit(),
  ],
});
