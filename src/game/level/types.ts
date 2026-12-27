import type { Entity } from '../core/entity.ts';
import type { Dim, Rect } from '../core/body.ts';
import type { World } from '../core/world.ts';
import type { LevelBuilder } from './builder.ts';
import type { AbilityId } from '../abilities/index.ts';

export interface Theme { sky: string; far: string; ground: string; trim: string; /** What is on the horizon. */ scene?: 'hills' | 'peaks' | 'mesa' | 'forest' | 'city' | 'isles' }

/** Where a rule holds, once `when` does. */
export interface Area { x0: number; x1: number; when?: string }

/** A rule that applies to a whole level, or a stretch of it, instead of to one thing: a rope, swapped controls... */
export interface Modifier {
  readonly name: string;
  /** Left out, it is the whole level. */
  area?: Area;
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
  /** What the other dimension looks like, in levels that have one. */
  otherSide?: Theme;
  /** What the action button does here. */
  ability: AbilityId;
  /** Sun and moon matter here, so everyone wears their badge. */
  teams?: boolean;
  modifiers?: (n: number) => Modifier[];
  /** Lay the level out for n players. Must give the same result every time for the same n. */
  build(b: LevelBuilder, n: number): void;
}

export interface BuiltLevel {
  solids: (Rect & { oneWay?: boolean; dim?: Dim })[];
  entities: Entity[];
  /** Rules for parts of the level. */
  rules: Modifier[];
  spawn: { x: number; y: number };
  marks: Record<string, number>;
  /** Ground level at each mark. */
  heights: Record<string, number>;
  bounds: { left: number; right: number; top: number; killY: number };
}
