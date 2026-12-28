import { apart, Body } from './body.ts';
import { PLAYER, TICK } from './constants.ts';
import { dirOf, NO_INPUT, type Input } from './input.ts';
import { REACTIONS } from './reactions.ts';
import { usePower, type Power } from './powers.ts';
import { digest, HOT, SNACKS, type Snack } from './snacks.ts';
import type { World } from './world.ts';
import { abilities } from '../abilities/index.ts';

/** How far a footstep carries you, in pixels. */
const STRIDE = 56;

const approach = (v: number, to: number, d: number) => (v < to ? Math.min(to, v + d) : Math.max(to, v - d));

export type Team = 0 | 1;
/** Neighbours are always on opposite sides, and sun is never outnumbered. */
export const teamOf = (slot: number): Team => (slot % 2) as Team;

export class Player {
  readonly body: Body;
  facing = 1;
  grounded = false;
  input: Input = NO_INPUT;
  dead = false;
  /** Through the exit door. */
  exited = false;
  /** Seconds without control. */
  stun = 0;
  /** Flying after a throw: no steering until this runs out or we land. */
  thrown = 0;
  heldBy: Player | null = null;
  holding: Body | null = null;
  escape = 0;
  cooldown = 0;
  /** Multiplies jump and speed; entities may set it each tick. */
  blame: { by: number; at: number } | null = null;
  /** The reaction being acted out, an index into REACTIONS. Moving ends it. */
  emote: { id: number; from: number; until: number } | null = null;
  pushing = false;
  /** The hat it is wearing. */
  power: Power | null = null;
  /** What it last ate, until it wears off. */
  snack: { kind: Snack; until: number } | null = null;
  /** The last thing its hands did, for drawing. */
  act: { kind: 'grab' | 'throw' | 'poke' | 'power'; at: number } | null = null;
  /** Turned to stone: cannot move, be moved, or be hurt. */
  stone = false;
  /** World time of the last jump. Mechanics about jumping together read this. */
  jumpedAt = -9;
  /** Extra horizontal ground speed this tick, set by conveyors. */
  drift = 0;
  /** Ground traction multiplier (1 = normal ground, <1 = slippery Ice). */
  slip = 1;
  private coyote = 0;
  private buffer = 0;
  private rising = false;
  /** Ground covered since the last footstep. */
  private stride = 0;
  private lastX = 0;

  constructor(readonly slot: number, x: number, y: number) {
    this.body = new Body({ x, y: y - PLAYER.h, w: PLAYER.w, h: PLAYER.h, dynamic: true, pushable: true });
    this.body.dim = 0;
    this.body.owner = this;
    this.body.person = true;
    this.lastX = x;
  }

  /** Sun (0) or moon (1), for things that treat the two differently. */
  get team(): Team { return teamOf(this.slot); }
  get present(): boolean { return !this.dead && !this.exited; }
  get dir(): number { return this.stone || this.stun > 0 || this.heldBy || this.thrown > 0 ? 0 : dirOf(this.input); }

  /** Falls up, and walks on ceilings. */
  get upside(): boolean { return this.snack?.kind === 'cake'; }
  /** How many people it counts as on a button or behind a crate. */
  get weight(): number { return this.snack ? SNACKS[this.snack.kind].weight : 1; }

  /** Decide on speeds. Movement itself happens in World, in an order that keeps groups smooth. */
  think(w: World) {
    const b = this.body, i = this.input;
    digest(this, w);
    this.stun = Math.max(0, this.stun - TICK);
    this.cooldown = Math.max(0, this.cooldown - TICK);
    this.thrown = this.grounded && this.thrown < 0.3 ? 0 : Math.max(0, this.thrown - TICK);

    if (this.heldBy) { this.thinkHeld(w); return; }

    if (w.caller !== this.slot && i.actionPressed) {
      if (this.power) { if (!this.poke(w, true)) usePower(this, w); }
      else if (!this.poke(w)) abilities[w.def.ability].use?.(this, w);
    }
    abilities[w.def.ability].hold?.(this, w, i.action && !this.power);

    // A mouth on fire does not stop to think.
    const dir = this.dir || (this.snack?.kind === 'chili' && !this.stone && this.stun <= 0 && this.thrown <= 0 ? this.facing : 0);
    if (this.emote && (this.emote.until < w.time || dir || i.jumpPressed)) this.emote = null;
    if (dir) this.facing = dir;
    const hot = this.snack?.kind === 'chili' && !this.stone, fall = this.upside ? -1 : 1;
    const full = PLAYER.speed * (this.holding ? 0.8 : 1) * (hot ? HOT : 1), top = full * (hot ? 1 : i.pace ?? 1);
    const groundFric = PLAYER.friction * this.slip;
    const groundAccel = PLAYER.accelGround * (this.slip < 1 ? Math.max(0.24, this.slip * 2.8) : 1);
    // Already going faster than running (thrown, bounced): steering that way must not slow you down. Easing off a run does.
    if (dir && b.vx * dir > top) b.vx = approach(b.vx, dir * top, (this.grounded ? groundFric : PLAYER.airFriction * (b.vx * dir > full ? 0.3 : 1)) * TICK);
    else if (dir) b.vx = approach(b.vx, dir * top, (this.grounded ? groundAccel : PLAYER.accelAir) * TICK);
    else if (this.thrown <= 0) b.vx = approach(b.vx, 0, (this.grounded && this.stun <= 0 ? groundFric : PLAYER.airFriction) * TICK);

    this.coyote = this.grounded ? PLAYER.coyote : this.coyote - TICK;
    this.buffer = i.jumpPressed ? PLAYER.jumpBuffer : this.buffer - TICK;
    if (this.buffer > 0 && this.coyote > 0 && this.stun <= 0 && !this.stone) this.jump(w);
    if (this.rising && !i.jump && b.vy * fall < 0) { b.vy *= PLAYER.jumpCut; this.rising = false; }
    if (b.vy * fall >= 0) this.rising = false;
    b.vy = fall * Math.min(PLAYER.maxFall, b.vy * fall + PLAYER.gravity * TICK);
  }

  /** Was at the edge of the screen when its feet were last on the ground. */
  pinned = false;
  /** Waits at the edge of the screen instead of dragging the others along, and does not shove hard. Bots that show a level can be done do. */
  polite = false;

  jump(w: World, scale = 1) {
    const load = Math.min(3, w.physics.loadOn(this.body).size);
    this.body.vy = -PLAYER.jumpVelocity * PLAYER.loadedJump[load] * scale * (this.upside ? -1 : 1);
    this.coyote = this.buffer = 0;
    this.rising = true;
    this.grounded = false;
    this.jumpedAt = w.time;
    w.emit({ type: 'jump', x: this.body.cx, y: this.body.bottom, player: this.slot });
  }

  /** Prod whatever is in front of us. False if there is nothing that minds. */
  private poke(w: World, hatted = false): boolean {
    if (this.stun > 0 || this.holding || this.cooldown > 0) return false;
    const b = this.body, reach = { x: this.facing > 0 ? b.right - 8 : b.x - 26, y: b.y - 6, w: 34, h: b.h + 8 };
    const thing = w.entities.find((e) => e.poke && (!hatted || e.always) && !apart(e, b) && e.poke(reach, this, w));
    if (!thing) return false;
    this.cooldown = 0.12;
    this.act = { kind: 'poke', at: w.time };
    return true;
  }

  /** Laugh, stamp, dance and so on. */
  react(w: World, id: number) {
    if (!this.present || this.heldBy) return;
    this.emote = { id, from: w.time, until: w.time + REACTIONS[id].seconds };
    w.emit({ type: 'emote', player: this.slot, id, x: this.body.cx, y: this.body.cy });
  }

  /** Launched by something other than a jump, so letting go of jump does not cut it short. */
  launch(vx: number, vy: number) {
    this.body.vx = vx; this.body.vy = vy;
    this.rising = false; this.grounded = false; this.coyote = 0;
  }

  private thinkHeld(w: World) {
    const h = this.heldBy!;
    this.body.vx = this.body.vy = 0;
    // Being held does not tie your own hands: turn round, and throw whoever you are holding.
    this.facing = dirOf(this.input) || this.facing;
    if (this.holding && this.input.actionPressed && w.caller !== this.slot) abilities[w.def.ability].use?.(this, w);
    if (this.input.jumpPressed) {
      this.escape++;
      w.emit({ type: 'sound', name: 'tick', x: this.body.cx, y: this.body.cy });
    }
    const onHead = Math.abs(this.body.bottom - h.body.y) <= 2 && Math.abs(this.body.cx - h.body.cx) < 8;
    if (this.escape >= 4) { release(h); this.jump(w); }
    else if (!onHead || h.holding !== this.body || !h.present) release(h);
  }

  /** Footsteps, for ground covered on your own feet: not for being carried, or walking into a wall. */
  private walk(w: World, was: boolean) {
    const b = this.body, moved = Math.abs(b.x - this.lastX - b.carriedX);
    this.lastX = b.x;
    // Half a stride in hand, so the first step is heard straight away.
    if (!this.grounded || !was || !this.dir) { this.stride = STRIDE / 2; return; }
    this.stride += Math.min(moved, 12);
    if (this.stride < STRIDE) return;
    this.stride = 0;
    w.emit({ type: 'step', x: b.cx, y: b.bottom, player: this.slot });
  }

  landedOrBlocked(okX: boolean, okY: boolean, w: World) {
    const b = this.body;
    if (!okX) {
      this.pushing = this.dir !== 0;
      // Somebody who has started to slide goes faster than a crate.
      const sliding = this.pushing && !this.polite && w.physics.beside(b, this.dir).some((o) => o.owner instanceof Player && o.leaned >= PLAYER.heaveAfter);
      b.vx = this.pushing ? Math.sign(b.vx) * Math.min(Math.abs(b.vx), (sliding ? PLAYER.heaveSpeed : PLAYER.shoveSpeed) + 10) : 0;
    } else this.pushing = false;
    const fell = b.vy;
    if (!okY) b.vy = 0;
    const was = this.grounded;
    this.grounded = this.upside ? b.vy <= 0 && w.physics.ceilingOver(b) : b.vy >= 0 && w.physics.groundUnder(b) !== null;
    this.walk(w, was);
    if (this.grounded && !was && Math.abs(fell) > 200) w.emit({ type: 'land', x: b.cx, y: b.bottom, player: this.slot });
  }
}

/** Out of the stack altogether: p lets go of who it holds, and whoever holds p lets go too. */
export function letGo(p: Player) { release(p); if (p.heldBy) release(p.heldBy); }

/** Let go of whatever p is holding. */
export function release(p: Player) {
  const held = p.holding?.owner;
  if (held instanceof Player) { held.heldBy = null; held.escape = 0; }
  p.holding = null;
}
