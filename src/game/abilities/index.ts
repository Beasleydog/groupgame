import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { grab } from './grab.ts';
import { shove } from './shove.ts';

/** What the action button does. A level picks one; add a file and an entry here to make another. */
export interface Ability {
  /** On the phone's button. Keep it to one short word. */
  label: string;
  use(p: Player, w: World): void;
}
export type AbilityId = 'shove' | 'grab';
export const abilities: Record<AbilityId, Ability> = { shove, grab };
