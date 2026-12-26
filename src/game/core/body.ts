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
  x: number; y: number; w: number; h: number;
  vx = 0; vy = 0;
  rx = 0; ry = 0;
  solid: boolean; oneWay: boolean; pushable: boolean; dynamic: boolean;
  /** Set false to take the body out of the world without removing it. */
  active = true;
  /** Sliding sideways leaves riders where they are, so it can be pulled out from under them. */
  slick = false;
  /** Whoever owns this body: a Player or an Entity. */
  owner: unknown = null;

  // --- scratch values owned by Physics, reset every tick ---
  movedX = 0; movedY = 0;
  carriedX = 0; carriedY = 0;
  /** Whole pixels others may still push this body this tick, per direction. */
  pushLeft = 0; pushRight = 0;
  pushAcc = 0;
  /** Who pushed it most recently. */
  lastPusher: Body | null = null;

  constructor(o: BodyOptions) {
    this.x = Math.round(o.x); this.y = Math.round(o.y);
    this.w = Math.round(o.w); this.h = Math.round(o.h);
    this.solid = o.solid ?? true;
    this.oneWay = o.oneWay ?? false;
    this.pushable = o.pushable ?? false;
    this.dynamic = o.dynamic ?? false;
  }
  get right() { return this.x + this.w; }
  get bottom() { return this.y + this.h; }
  get cx() { return this.x + this.w / 2; }
  get cy() { return this.y + this.h / 2; }
}

export interface Rect { x: number; y: number; w: number; h: number }

export const overlaps = (a: Rect, b: Rect) =>
  a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
