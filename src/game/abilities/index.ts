import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { grab } from './grab.ts';
import { shove } from './shove.ts';
import { stone } from './stone.ts';

/** What the action button does. A level picks one; add a file and an entry here to make another. */
export interface Ability {
  /** On the phone's button. Keep it to one short word. */
  label: string;
  /** On the press. */
  use?(p: Player, w: World): void;
  /** Every tick, for things that last as long as the button is held. */
  hold?(p: Player, w: World, held: boolean): void;
}
export type AbilityId = 'shove' | 'grab' | 'stone';
export const abilities: Record<AbilityId, Ability> = { shove, grab, stone };
