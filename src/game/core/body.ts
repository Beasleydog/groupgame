/**
 * An axis-aligned box in the physics world. Positions are always whole pixels
 * (the fraction is kept in rx/ry), so there are no epsilon bugs and stacks never jitter.
 */
export interface BodyOptions {
  x: number; y: number; w: number; h: number;
  /** Blocks other bodies. Non-solid bodies are pass-through but still hit walls. */
  solid?: boolean;
  /** Only blocks things landing on it from above. */
  oneWay?: boolean;
  /** Can be moved by others pushing it or standing under it. */
  pushable?: boolean;
  /** Falls and is blocked by solids. Kinematic bodies (movers) are not dynamic. */
  dynamic?: boolean;
}

export class Body {
  y: number; h: number;
  private left: number; private wide: number;
  /** Told whenever this moves sideways, so it can be found by where it is. Set by Physics. */
  index: { moved(b: Body): void } | null = null;
  /** Owned by Physics: place in its list, and the columns it is filed under. */
  order = 0; from = 0; to = -1;
  vx = 0; vy = 0;
  rx = 0; ry = 0;
  solid: boolean; oneWay: boolean; pushable: boolean; dynamic: boolean;
  /** Set false to take the body out of the world without removing it. */
  active = true;
  /** Sliding sideways leaves riders where they are, so it can be pulled out from under them. */
  slick = false;
  /** Which dimension it is in. Left out means both. */
  dim: Dim | undefined;
  /** Bodies this one lets straight through, such as ground that is only there for some people. */
  ghostTo: ((o: Body) => boolean) | null = null;
  /** Counts as somebody, to a button: players do, and so do their echoes. */
  person = false;
  /** Whoever owns this body: a Player or an Entity. */
  owner: unknown = null;

  // --- scratch values owned by Physics, reset every tick ---
  movedX = 0; movedY = 0;
  carriedX = 0; carriedY = 0;
  /** Whole pixels others may still push this body this tick, per direction. */
  pushLeft = 0; pushRight = 0;
  pushAcc = 0;
  /** How long somebody has been shoving it. */
  leaned = 0;
  /** Who pushed it most recently. */
  lastPusher: Body | null = null;

  constructor(o: BodyOptions) {
    this.left = Math.round(o.x); this.y = Math.round(o.y);
    this.wide = Math.round(o.w); this.h = Math.round(o.h);
    this.solid = o.solid ?? true;
    this.oneWay = o.oneWay ?? false;
    this.pushable = o.pushable ?? false;
    this.dynamic = o.dynamic ?? false;
  }
  get x() { return this.left; }
  set x(v: number) { this.left = v; if (this.index) this.index.moved(this); }
  get w() { return this.wide; }
  set w(v: number) { this.wide = v; if (this.index) this.index.moved(this); }
  get right() { return this.left + this.wide; }
  get bottom() { return this.y + this.h; }
  get cx() { return this.left + this.wide / 2; }
  get cy() { return this.y + this.h / 2; }
}

/** The usual world, and the one on the other side of a rift. */
export type Dim = 0 | 1;
/** In different dimensions? Things with no dimension are in both. */
export const apart = (a: { dim?: Dim }, b: { dim?: Dim }) => a.dim !== undefined && b.dim !== undefined && a.dim !== b.dim;

/** Do these two go through each other? */
export const ghosts = (a: Body, b: Body) => apart(a, b) || !!(a.ghostTo?.(b) || b.ghostTo?.(a));

export interface Rect { x: number; y: number; w: number; h: number }

export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
