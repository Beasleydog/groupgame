import type { Entity } from '../core/entity.ts';
import type { Rect } from '../core/body.ts';
import type { World } from '../core/world.ts';
import type { LevelBuilder } from './builder.ts';
import type { AbilityId } from '../abilities/index.ts';

export interface Theme { sky: string; far: string; ground: string; trim: string }

/** A rule that applies to a whole level instead of a place in it: a rope, swapped controls... */
export interface Modifier {
  readonly name: string;
  /** May change who controls whom. Returns, for each player slot, the slot whose input drives it. */
  remap?(w: World, slots: number[]): number[];
  move?(w: World): void;
  update?(w: World): void;
  draw?(g: import('../core/gfx.ts').Gfx, w: World): void;
  reset?(w: World): void;
}

export interface LevelDef {
  /** Permanent: progress is saved under this. */
  id: string;
  name: string;
  /** One line shown when it starts. */
  hint: string;
  theme: Theme;
  /** What the action button does here. */
  ability: AbilityId;
  modifiers?: (n: number) => Modifier[];
  /** Lay the level out for n players. Must give the same result every time for the same n. */
  build(b: LevelBuilder, n: number): void;
}

export interface BuiltLevel {
  solids: (Rect & { oneWay?: boolean })[];
  entities: Entity[];
  spawn: { x: number; y: number };
  marks: Record<string, number>;
  bounds: { left: number; right: number; top: number; killY: number };
}
