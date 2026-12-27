import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import type { Modifier } from '../level/types.ts';

/** Does this rule go for this person right now? */
export const applies = ({ area }: Modifier, w: World, p: Player) =>
  p.present && (!area || (p.body.cx >= area.x0 && p.body.cx <= area.x1 && (!area.when || w.signals.test(area.when))));
