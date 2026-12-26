import type { World } from './world.ts';
import { Body, type BodyOptions, type Dim, type Rect } from './body.ts';
import type { Player } from './player.ts';
import type { Power } from './powers.ts';
import type { Gfx } from './gfx.ts';

/**
 * Base class for everything in a level that is not a player or plain ground.
 * A mechanic is one file: a subclass holding its props, its behaviour and its drawing.
 *
 *  - `props`  what the level asked for. Never changes.
 *  - `state`  everything that does change and must survive a checkpoint. Plain JSON only.
 *  - bodies   made with `this.body()`. Physical presence in the world.
 *
 * When somebody dies the level is built afresh, then entities with `persistent = true` get the
 * state they had at the last checkpoint. Everything else starts over, so a room can never be
 * left in a state that cannot be solved.
 */
export abstract class Entity<P extends object = object, S extends object = object> {
  id = -1;
  /** Drawing order; players are drawn at 50. */
  z = 10;
  persistent = false;
  /** Which dimension it is in; left out means both. Set by the builder's `inDim`. */
  dim: Dim | undefined;
  state!: S;
  readonly bodies: Body[] = [];

  constructor(readonly props: P) {}

  protected body(o: BodyOptions): Body {
    const b = new Body(o);
    b.owner = this;
    this.bodies.push(b);
    return b;
  }

  /** The world exists and all entities are in it. */
  init(_w: World): void {}
  /** Before players move: move platforms here, so riders are carried first. */
  move(_w: World): void {}
  /** After players move: triggers, hazards, timers. */
  update(_w: World): void {}
  /** Poked even by people wearing a hat, who would otherwise use that. */
  readonly always?: boolean;
  /** Somebody pressed action with a finger in `reach`. Say true if that did anything here. */
  poke?(reach: Rect, p: Player, w: World): boolean;
  /** Somebody used a hat over `area`. */
  struck?(kind: Power, area: Rect, p: Player, w: World): void;
  /** Put bodies where `state` says, after a checkpoint restore. */
  restored(_w: World): void {}
  draw(_g: Gfx, _w: World): void {}
}

export type EntityClass<P extends object> = new (props: P) => Entity<P, any>;
