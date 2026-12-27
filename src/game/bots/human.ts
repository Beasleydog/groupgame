import { apart, overlaps, type Rect } from '../core/body.ts';
import { TICK } from '../core/constants.ts';
import type { GameEvent } from '../core/events.ts';
import { Player } from '../core/player.ts';
import { REACTIONS, type Reaction } from '../core/reactions.ts';
import { Rng } from '../core/rng.ts';
import type { World } from '../core/world.ts';
import { Button } from '../entities/button.ts';
import { Chaser } from '../entities/chaser.ts';
import { DanceFloor } from '../entities/dance-floor.ts';
import { Drum } from '../entities/drum.ts';
import { Echo } from '../entities/echo.ts';
import { Ember } from '../entities/ember.ts';
import { Flipper } from '../entities/flip.ts';
import { Gale } from '../entities/gale.ts';
import { Grump } from '../entities/grump.ts';
import { Laser } from '../entities/laser.ts';
import { Ration } from '../entities/ration.ts';
import { Popper } from '../entities/popper.ts';
import { Spikes } from '../entities/spikes.ts';
import { Stomper } from '../entities/stomper.ts';
import { Watcher } from '../entities/watcher.ts';
import { Tether } from '../modifiers/tether.ts';
import { Bot, BotCrew, type Script, type Solver } from './bot.ts';

/** What sort of person this is. Chances are per second unless they say otherwise. */
export interface Temper {
  name: string;
  /** Seconds to notice that it is time to do something. */
  reaction: number;
  /** Chance of spoiling any one jump over a gap. */
  clumsy: number;
  /** Messing about while waiting: hopping, pacing, pulling faces. */
  restless: number;
  /** Shoving, throwing and other things friends do to each other. */
  mischief: number;
  /** Jumping along the way for no reason. */
  bouncy: number;
}

/** One for each seat. The last one spawns in front, so leads the way. */
export const TEMPERS: Temper[] = [
  { name: 'Dozy', reaction: 0.16, clumsy: 0.02, restless: 0.05, mischief: 0.004, bouncy: 0.02 },
  { name: 'Joker', reaction: 0.09, clumsy: 0.014, restless: 0.14, mischief: 0.05, bouncy: 0.12 },
  { name: 'Newbie', reaction: 0.13, clumsy: 0.035, restless: 0.08, mischief: 0.01, bouncy: 0.06 },
  { name: 'Careful', reaction: 0.11, clumsy: 0.006, restless: 0.04, mischief: 0, bouncy: 0 },
  { name: 'Bouncy', reaction: 0.07, clumsy: 0.018, restless: 0.2, mischief: 0.015, bouncy: 0.25 },
  { name: 'Pro', reaction: 0.05, clumsy: 0.003, restless: 0.08, mischief: 0.02, bouncy: 0.08 },
  { name: 'Leader', reaction: 0.06, clumsy: 0.01, restless: 0.08, mischief: 0.01, bouncy: 0.05 },
];

const face = (id: Reaction) => REACTIONS.findIndex((r) => r.id === id);
/** Places where a stray jump costs everybody. People mostly know better there. */
const TOUCHY = [Ration, Flipper, Watcher, Echo, Drum, Ember, Gale];

/**
 * Plays the way people do. It knows the way through each room, as every Bot does, but it thinks
 * first, reacts late, spoils jumps, gets bored, shoves its friends and laughs when they fall.
 * After each failure at the same spot everybody pulls themselves together a bit, so it always
 * gets there in the end. Everything still goes through the inputs a person has.
 */
export class Human extends Bot {
  readonly temper: Temper;
  private rng: Rng;
  /** 1 at first, less after every failure since the last checkpoint. */
  loose = 1;
  private going = 0;
  private act: Script | null = null;
  private wasWaiting = false; private waitingNow = false;
  private home: number | null = null;
  /** Not where we meant to be: shoved, or wandered off. */
  private astray = false;
  private mood: { id: number; at: number } | null = null;
  private confused = 0;
  private late = -1;
  private tap = 0;
  private hopping = 0;
  private grudge: number | null = null;
  private jitters = false;
  private seen = new Set<string>();

  constructor(w: World, slot: number, solver: Solver, seed: number) {
    super(w, slot, solver);
    this.temper = TEMPERS[(slot + Math.max(0, TEMPERS.length - w.n)) % TEMPERS.length];
    this.rng = new Rng(seed * 31 + slot * 7919);
  }
  private chance(perSecond: number) { return this.rng.next() < perSecond * TICK; }

  // --- noticing things ----------------------------------------------------------
  feel(id: Reaction, within = 0.8) { this.mood = { id: face(id), at: this.w.time + this.temper.reaction + this.rng.next() * within }; }
  swapped() { this.confused = this.rng.range(0.5, 1.6) * this.temper.reaction; }
  someoneDied(victim: number, blame: number | null) {
    this.act = null;
    if (victim === this.slot) return;
    if (blame === this.slot) this.feel('laugh', 0.2);
    else if (this.rng.next() < 0.75) this.feel(this.rng.next() < 0.35 + 0.4 * this.loose ? 'laugh' : this.rng.next() < 0.6 ? 'rage' : 'cry');
    if (blame !== null && this.rng.next() < 0.5) this.grudge = blame;
  }
  override restart() {
    super.restart();
    this.act = this.mood = null; this.home = null; this.going = this.hopping = this.tap = this.confused = 0; this.late = -1;
  }

  /** Between rooms: have a look at what is ahead. The quick ones walk up to it while the rest think. */
  override *enter(room: string): Script {
    if (this.tied || this.seen.has(room) || this.w.entities.some((e) => e instanceof Chaser && e.x > this.b.x - 900 && e.x < e.props.endAt && e.x > e.props.x)) return;
    this.seen.add(room);
    const think = this.rng.range(0.05, 0.5);
    if (this.temper.reaction < 0.08 && this.rng.next() < 0.6 && this.open(1, 200) && !this.touchy(220)) yield* this.go(this.b.cx + this.rng.range(50, 130), { max: 0.5 });
    yield* this.idle(think);
  }

  /** A few seconds of nonsense, and then somebody says come on. */
  override *play(end: number): Script {
    const { rng } = this;
    yield* this.go(Math.min(end - 40, this.b.cx + rng.range(140, Math.max(160, end - this.b.cx - 60))), { max: 2.5 });
    for (let t = this.w.time + rng.range(2, 4.5); this.w.time < t;) {
      if (rng.next() < 0.5) { this.p.react(this.w, rng.pick([face('dance'), face('dance'), face('cheer'), face('laugh')])); yield* this.idle(rng.range(0.6, 1.6)); }
      else if (rng.next() < 0.45) yield* this.pester(null);
      else yield* this.bounce(1 + rng.int(2));
      yield* this.idle(0.15);
    }
  }

  // --- hands ---------------------------------------------------------------------
  override *go(to: number | (() => number), o: { tol?: number; through?: boolean; max?: number } = {}): Script {
    // Correcting your place is instant; setting off somewhere takes a moment to decide.
    const far = typeof to === 'number' && Math.abs(to - this.b.cx) > 70;
    // On a rope you go when the others go.
    if (far && !o.max && !this.tied) yield* this.idle(this.temper.reaction * this.rng.range(0.3, 1.3) * this.loose);
    this.going++;
    yield* super.go(to, o);
    this.going--;
  }
  /** Three, two, one, and never quite at the same time. */
  override *hop(): Script {
    let wait = this.temper.reaction * this.rng.next() * 0.7;
    if (this.rng.next() < this.temper.clumsy * 2.5 * this.loose) wait += 0.3;
    for (let t = 0; t < wait; t += TICK) yield;
    yield* super.hop();
  }
  /** Now and then a bit late to jump, which is cutting it fine. */
  protected override get notice() { return 0.15 - (Math.floor(this.w.time * 2) * 7 + this.slot * 3) % 11 * 0.004 * this.loose; }
  protected override look(s: number, dist: number) {
    const v = super.look(s, dist);
    if (v !== 'jump') { if (v === 'wait' || this.late <= 0) this.late = -1; return v; }
    if (this.tied || this.open(s, 40)) return v; // not a gap: a wall, a spring, somebody in the way
    if (this.late < 0) {
      this.late = Math.round(this.rng.next() * 3 * this.loose);
      if (this.rng.next() < this.temper.clumsy * this.loose) {
        if (this.rng.next() < 0.5) this.late = 15; // never pressed it in time
        else this.tap = 3; // barely touched it
      }
    }
    return this.late-- > 0 ? 'walk' : v;
  }

  override tick() {
    this.waitingNow = false;
    const { mood, p, w } = this;
    if (mood && w.time >= mood.at) {
      if (p.present && p.grounded && !this.dancing()) p.react(w, mood.id);
      this.mood = null;
    }
    return super.tick();
  }
  protected override get frozen() {
    if (this.confused <= 0) return false;
    this.confused -= TICK;
    return true;
  }
  /** Last word on the buttons, after the script has had its say. */
  protected override perform() {
    this.wasWaiting = this.waitingNow;
    if (!this.waitingNow) { this.act = null; this.home = null; }
    if (this.hopping > 0) { this.hopping--; this.jump ||= this.b.vy < 0 || this.p.grounded; }
    const s = this.right ? 1 : this.left ? -1 : 0;
    if (this.going && s && this.p.grounded && !this.jump && !this.queued && this.chance(this.temper.bouncy * this.loose) && this.open(s, 260) && !this.touchy() && this.alone(s)) {
      this.jump = true; this.hopping = 3 + this.rng.int(14);
    }
    if (this.jump && this.tap > 0 && --this.tap === 0) this.tap = -30;
    if (this.tap < 0) { this.tap++; this.jump = false; }
    this.flinch();
  }
  /** Keeping still is hard. */
  private flinch() {
    const eye = this.w.entities.find((e): e is Watcher => e instanceof Watcher && !apart(e, this.b) && overlaps(e.props, this.b));
    if (!eye?.active) { this.jitters = false; return; }
    if (this.jitters) return;
    this.jitters = true;
    if (this.rng.next() < this.temper.clumsy * 0.4 * this.loose && !(eye.props.off && this.on(eye.props.off))) this.right = true;
  }

  // --- waiting about ---------------------------------------------------------------
  /** Called on every tick with nothing to do. */
  protected override idling() {
    super.idling();
    this.waitingNow = true;
    const { b, p } = this;
    if (!this.wasWaiting) { this.home = null; this.astray = false; }
    if (this.left || this.right || !p.present || p.heldBy) { this.act = null; return; }
    if (this.act) { if (this.act.next().done) this.act = null; return; }
    if (!p.grounded) { this.astray ||= p.thrown > 0 || p.stun > 0; return; }
    if (this.home === null) this.home = b.cx; else this.home += b.carriedX;
    // Got shoved: wander back.
    const off = this.home - b.cx;
    if (p.stun > 0 || p.thrown > 0) this.astray = true;
    if (Math.abs(off) <= 16) this.astray = false;
    if (this.astray && this.open(Math.sign(off), Math.abs(off))) { this.steer(Math.sign(off)); return; }
    if (p.emote || this.w.caller === this.slot || !this.steady()) return;
    const careful = this.touchy() ? 0.03 : 1, k = this.loose * careful, { temper, rng } = this;
    if (this.grudge !== null && k > 0.3 && this.chance(0.8)) { this.act = this.pester(this.grudge); this.grudge = null; return; }
    if (this.chance(temper.mischief * k)) { this.act = this.pester(null); return; }
    if (this.chance(temper.restless * k)) {
      this.act = rng.next() < 0.55 ? this.bounce(1 + rng.int(3)) : this.pace();
      return;
    }
    if (this.chance(temper.restless * 0.22) && !this.dancing()) p.react(this.w, rng.pick([face('dance'), face('dance'), face('rage'), face('laugh'), face('cheer'), face('dead')]));
  }
  private *bounce(times: number): Script {
    for (let i = 0; i < times; i++) {
      for (let t = 4 + this.rng.int(16); t > 0; t--) { this.jump = true; yield; }
      do yield; while (!this.p.grounded);
      for (let t = this.rng.int(8); t > 0; t--) yield;
    }
  }
  private *pace(): Script {
    const s = this.rng.next() < 0.5 ? 1 : -1, n = 4 + this.rng.int(9);
    if (!this.open(s, 90)) return;
    this.astray = true;
    for (let i = 0; i < n; i++) { this.steer(s); yield; }
    for (let i = this.rng.int(30); i > 0; i--) yield;
    // `home` brings us back.
  }
  /** Shove whoever is next to us, or pick them up and throw them. */
  private *pester(who: number | null): Script {
    const { b, w } = this;
    const near = w.players.filter((o) => o !== this.p && o.present && !apart(o.body, b) && (who === null || o.slot === who) && Math.abs(o.body.cy - b.cy) < 12 && Math.abs(o.body.cx - b.cx) < 60);
    if (!near.length) return;
    const v = this.rng.pick(near), s = Math.sign(v.body.cx - b.cx) || 1;
    // Mostly they check there is somewhere to land.
    if (!this.open(s, 240) && this.rng.next() > 0.12 * this.loose) return;
    for (let t = 0; t < 14 && this.p.facing !== s || t < 2; t++) { this.steer(s); yield; }
    this.action = true; yield; yield;
    if (this.p.holding) {
      for (let t = 20 + this.rng.int(40); t > 0; t--) yield;
      this.action = true; yield; yield;
    }
    if (this.rng.next() < 0.6) this.feel('laugh', 0.3);
  }

  // --- judging a place ----------------------------------------------------------------
  /** Floor all the way for `d` px that way, and nothing nasty on it. */
  private open(s: number, d: number) {
    const { b, w } = this, feet = b.bottom;
    const strip: Rect = { x: s > 0 ? b.x : b.x - d, y: feet - 130, w: b.w + d, h: 140 };
    if (w.entities.some((e) => !apart(e, b) && ((e instanceof Spikes && overlaps(strip, { ...e.props, h: 20 }))
      || ((e instanceof Stomper || e instanceof Popper || e instanceof Grump) && Math.abs(e.props.x - (strip.x + strip.w / 2)) < strip.w / 2 + 110)
      || (e instanceof Laser && Math.abs(e.props.x - (strip.x + strip.w / 2)) < strip.w / 2 + 30)
      || (e instanceof Button && e.props.evil && overlaps(strip, { x: e.props.x, y: e.props.y - 10, w: 48, h: 12 }))))) return false;
    for (let k = 0; k <= d; k += 20) {
      if (!w.physics.bodies.some((o) => o.active && o.solid && !(o.owner instanceof Player) && !apart(o, b) && overlaps(o, { x: b.x + s * k, y: feet, w: b.w, h: 2 }))) return false;
    }
    return true;
  }
  /** Nobody right in front to land on. */
  private alone(s: number) { return !this.w.players.some((o) => o !== this.p && o.present && !apart(o.body, this.b) && (o.body.cx - this.b.cx) * s > 0 && (o.body.cx - this.b.cx) * s < 190); }
  /** Standing somewhere that a bit of fun does not bring down: not in a tower, not on a lift. */
  private steady() {
    const { b, w } = this, under = w.physics.groundUnder(b);
    return !!under && !under.owner && !w.physics.ridersOf(b).length && !this.p.holding && this.open(1, 34) && this.open(-1, 34)
      && !w.players.some((o) => o !== this.p && o.present && !o.grounded && Math.abs(o.body.cx - b.cx) < 40 && o.body.y < b.y);
  }
  private get tied() { return this.w.modifiers.some((m) => m instanceof Tether); }
  private touchy(ahead = 0) {
    const { b, w } = this;
    return this.tied || w.entities.some((e) => {
      if (apart(e, b)) return false;
      if (e instanceof Chaser) return e.x > e.props.x && e.x < e.props.endAt && b.x - e.x < 900;
      if (e instanceof Ember) return !e.state.done && Math.abs(e.props.x - b.x) < 1200;
      if (e instanceof Drum) return b.x + ahead > e.props.x - 60 && b.x < e.props.x + e.props.w + 60;
      if (!TOUCHY.some((T) => e instanceof T)) return false;
      const q = e.props as Rect & { off?: string };
      return !(q.off && w.signals.test(q.off)) && b.right + ahead > q.x - 20 && b.x < q.x + q.w + 20 && b.bottom > q.y && b.y < q.y + q.h;
    });
  }
  private dancing() { return this.w.entities.some((e) => e instanceof DanceFloor && !e.state.done && Math.abs(e.props.x + e.props.w / 2 - this.b.cx) < e.props.w); }
}

/** A sofa full of them. Same seed, same evening. */
export class HumanCrew extends BotCrew {
  declare readonly bots: Human[];
  private fails = 0;
  constructor(w: World, solver: Solver, seed = 1) { super(w, solver, (i) => new Human(w, i, solver, seed)); }
  get names() { return this.bots.map((b) => b.temper.name); }
  /** They get a while longer than bots before somebody picks "Back to checkpoint". */
  override patience = 80;
  override event(e: GameEvent) {
    super.event(e);
    if (e.type === 'death' && this.w.lastDeath?.player === e.player) for (const b of this.bots) b.someoneDied(e.player, e.blame);
    if (e.type === 'respawn') { this.fails++; this.patience += 20; for (const b of this.bots) b.loose = this.fails > 5 ? 0 : 0.55 ** this.fails; }
    if (e.type === 'checkpoint') {
      this.fails = 0; this.patience = 80;
      for (const b of this.bots) { b.loose = 1; if (b.temper.restless > 0.18) b.feel(b.slot % 2 ? 'cheer' : 'dance', 1); }
    }
    if (e.type === 'sound' && e.name === 'swap') for (const b of this.bots) b.swapped();
  }
}
