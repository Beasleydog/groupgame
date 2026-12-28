/** Every tunable number that defines how the game feels. Distances in px, time in seconds. */
export const TILE = 40;
export const TICK = 1 / 60;
/** Most players the level designs account for. */
export const MAX_DESIGN_PLAYERS = 7;

export const PLAYER = {
  w: 28,
  h: 36,
  speed: 265,
  accelGround: 2600,
  accelAir: 1700,
  friction: 3000,
  airFriction: 700,
  gravity: 2400,
  maxFall: 900,
  /** 100px jump: clears 2 tiles alone, one more tile for each teammate underneath. */
  jumpVelocity: 713,
  /** Releasing jump early multiplies upward speed by this. */
  jumpCut: 0.45,
  coyote: 0.1,
  jumpBuffer: 0.13,
  /** Jump speed multiplier when carrying 1, 2, 3+ people on your head. */
  loadedJump: [1, 0.55, 0.42, 0.34],
  /** How fast you shove someone you run into, and how fast a bigger crowd moves somebody who leans against it. */
  shoveSpeed: 120,
  /** How fast once you keep at it for this long, which is hardly any time: running into people should do something. */
  heaveSpeed: 220,
  heaveAfter: 0.1,
  crowdSpeed: 90,
} as const;

/** How much of a level the screen shows, side to side. It never zooms out for people who wander off. */
export const SCREEN = 22 * TILE;
/** So the screen has edges. Whoever walks on takes the screen along, and its other edge pushes whoever stayed behind. */
export const PACK = SCREEN - 85;

export const BOX_PUSH_SPEED = 110;
/** Pause between somebody dying and everybody going back. Long enough to point fingers. */
export const DEATH_PAUSE = 1.7;
/** A shove, throw or bounce is blamed for a death this long afterwards. */
export const BLAME_WINDOW = 2.5;
