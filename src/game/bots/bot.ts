import { apart, ghosts, overlaps, type Body, type Rect } from '../core/body.ts';
import { PACK, PLAYER, TICK } from '../core/constants.ts';
import type { Entity } from '../core/entity.ts';
import type { GameEvent } from '../core/events.ts';
import type { Input } from '../core/input.ts';
import { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { Button } from '../entities/button.ts';
import { Checkpoint } from '../entities/checkpoint.ts';
import { Crumble } from '../entities/crumble.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Exit } from '../entities/exit.ts';
import { Grump } from '../entities/grump.ts';
import { Key } from '../entities/key.ts';
import { Laser } from '../entities/laser.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { Spikes } from '../entities/spikes.ts';
import { Popper } from '../entities/popper.ts';
import { Spitter } from '../entities/spitter.ts';
import { Spring } from '../entities/spring.ts';
import { Stomper } from '../entities/stomper.ts';

import { Tether } from '../modifiers/tether.ts';

/** One yield = one tick. */
export type Script = Generator<void, void, void>;
export type Stage = (b: Bot, n: number) => Script;
/** One stage per checkpoint. After a death every bot starts again at the stage it respawned in. */
export type Solver = Stage[];

const REACH = 200;
/** What bots watch out for, by what they do about it. */
const COMING = [Spitter, LeviLauncher, Grump, EvilLevi], TIMED = [Stomper, Popper, Crumble], HOPPED = [Button, Spring], PROWLERS = [Grump, EvilLevi];

/**
 * Plays a level through the same inputs a person has. `go` finds its own way over gaps, steps,
 * spikes and beams; the scripts in each room only say who stands where and in what order.
 */
export class Bot {
  left = false; right = false; jump = false; action = false;
  private before = { jump: false, action: false };
  private script: Script | null = null;
  stage = 0;
  /** Waiting for its turn at an edge. Others line up behind instead of climbing over. */
  queued = false;
  /** Waiting for something dangerous to pass, or behind somebody who is. Nobody climbs over that queue. */
  private wary = false;
  perched = false;
  private waited = 0;
  peers: Bot[] = [];
  /** Barriers passed, with everybody and with our own side of a rift. */
  private syncs = { all: 0, squad: 0 };

  constructor(readonly w: World, readonly slot: number, private solver: Solver) {}
  get p(): Player { return this.w.players[this.slot]; }
  get b() { return this.p.body; }
  /** Who this bot is working with: everybody, or its own side while the group is split. */
  squad: number[] | null = null;
  get n() { return this.squad?.length ?? this.w.n; }
  /** Everybody it is working with, itself included. */
  get mates(): Player[] { return this.squad ? this.squad.map((s) => this.w.players[s]) : this.w.players; }
  /** Its number within that group, back to front. */
  get seat() { return this.squad ? this.squad.indexOf(this.slot) : this.slot; }
  /** Place in line, counted from the front: 0 is whoever spawned furthest right. */
  get role() { return this.n - 1 - this.seat; }
  /** A spot near a mark, spread out so people do not fight over the same pixel. */
  spread(mark: string, i = this.seat, count = this.n) { return this.at(mark) + (i - (count - 1) / 2) * 32; }
  private get key() { return this.w.entities.find((e): e is Key => e instanceof Key); }
  hasKey() { return this.key?.state.by === this.slot; }
  keyTaken() { return !!this.key && (this.key.state.by !== null || this.key.state.used); }
  doorOpen() { return this.w.entities.some((e) => e instanceof Exit && e.state.open); }
  at(mark: string) {
    const x = this.w.level.marks[mark];
    if (x === undefined) throw new Error(`no mark "${mark}"`);
    return x;
  }
  /** Ground level at a mark. Not the same as where our own feet are: we may arrive mid-jump. */
  floorAt(mark: string) {
    const y = this.w.level.heights[mark];
    if (y === undefined) throw new Error(`no mark "${mark}"`);
    return y;
  }
  on(signal: string) { return this.w.signals.test(signal); }

  private tries = 0;
  restart() {
    this.tries++;
    this.stage = this.w.entities.filter((e) => e instanceof Checkpoint && e.state.done).length;
    this.script = null;
    this.syncs = { all: 0, squad: 0 };
    this.squad = null;
    this.votes.clear();
  }
  tick(): Input {
    this.left = this.right = this.jump = this.action = this.queued = false;
    if (this.p.grounded && !this.dodging) this.wary = false;
    if (this.p.present && this.w.phase === 'play' && this.stage < this.solver.length && !this.frozen) {
      this.script ??= this.attempt();
      if (this.script.next().done) { this.script = null; this.stage++; }
    } else this.queued = false;
    this.dodge();
    this.perform();
    if (this.w.caller === this.slot) this.action = !this.before.action;
    const i = {
      left: this.left, right: this.right, jump: this.jump, action: this.action,
      jumpPressed: this.jump && !this.before.jump, actionPressed: this.action && !this.before.action,
    };
    this.before = { jump: this.jump, action: this.action };
    return i;
  }

  /** Whatever else we are doing, jump over what is coming at us. */
  private dodge() {
    const { b, p } = this;
    if (!p.present || p.upside) { this.dodging = false; return; }
    if (this.dodging) {
      if (b.vy < 0) this.jump = true; else if (p.grounded) this.dodging = false;
      // Straight up and down, if we were waiting for something.
      if (this.wary || this.upright) this.left = this.right = false;
    }
    if (!p.grounded || this.jump || this.before.jump) return;
    // With a hole ahead that this jump would come down in, straight up is the way.
    this.upright = false;
    const hole = () => { const s = this.right ? 1 : this.left ? -1 : 0; return !!s && !this.cliff(s, 30) && [70, 110, 150, 185].some((k) => this.cliff(s, k)); };
    const v = this.right ? PLAYER.speed : this.left ? -PLAYER.speed : 0;
    for (const e of this.near<Spitter | LeviLauncher | Grump | EvilLevi>(COMING)) {
      if (e instanceof Spitter && Math.abs(e.props.y - b.bottom) < 40) for (const s of e.shots) {
        const gap = s.dir > 0 ? b.x - s.x - 13 : s.x - 13 - b.right, rel = e.speed - v * s.dir;
        if (gap > -10 && rel > 0 && gap < rel * this.notice) { this.dodging = this.jump = true; this.upright = hole(); }
      }
      if (e instanceof LeviLauncher && Math.abs(e.props.y - b.bottom) < 40) for (const ball of e.balls) {
        if (ball.y < b.y - 16) continue;
        const dir = Math.sign(ball.vx) || 1, gap = dir > 0 ? b.x - ball.x - 11 : ball.x - 11 - b.right, rel = Math.abs(ball.vx) - v * dir;
        if (gap > -10 && rel > 0 && gap < rel * this.notice) { this.dodging = this.jump = true; this.upright = hole(); }
      }
      // Standing in its way. Walking is `look`'s business.
      if ((e instanceof Grump || e instanceof EvilLevi) && e.awake && !v && Math.abs(e.props.y - b.bottom) < 4) {
        const gap = e.dir > 0 ? b.x - e.area.x - e.area.w : e.area.x - b.right;
        if (gap > -8 && gap < (e instanceof EvilLevi ? 22 : 9)) this.dodging = this.jump = true;
      } else if ((e instanceof Grump || e instanceof EvilLevi) && e.awake && v && !this.perched && Math.abs(e.props.y - b.bottom) < 4) {
        const gap = v > 0 ? e.area.x - b.right : b.x - e.area.x - e.area.w;
        const margin = e instanceof EvilLevi ? (e.dir * v < 0 ? 74 : 42) : (e.dir * v < 0 ? 46 : 26);
        if (gap > -8 && gap < margin) this.dodging = this.jump = true;
      }
    }
  }
  private dodging = false;
  private upright = false;
  /** Seconds before something hits that we jump. */
  protected get notice() { return 0.15; }

  // --- for bots with more of a character, see human.ts ----------------------------
  /** Not reacting at all right now. */
  protected get frozen() { return false; }
  /** A last change to the buttons, once the script has decided. */
  protected perform() {}
  /** About to start on a room of the level. */
  *enter(_room: string): Script {}

  /** After a death, everybody is a little quicker or slower than last time, as people are. */
  private *attempt(): Script {
    if (this.tries) yield* this.idle(((this.tries * 7 + this.slot * 3) % 5) * 0.07);
    yield* this.solver[this.stage](this, this.n);
  }

  // --- things a script can do ---------------------------------------------------
  *until(cond: () => boolean): Script { while (!cond()) { this.idling(); yield; } }
  /** Stand at x until `cond`, going back if somebody shoves us off it. */
  *hold(x: number, cond: () => boolean): Script {
    while (!cond()) { if (Math.abs(x - this.b.cx) > 14) yield* this.go(x); this.idling(); yield; }
  }
  /** Wait for everybody to get to this same line of their script, so what follows happens together. */
  *sync(all = !this.squad): Script {
    const k = all ? 'all' : 'squad', mine = ++this.syncs[k], who = all ? this.peers : this.peers.filter((p) => this.squad!.includes(p.slot));
    while (who.some((p) => p.syncs[k] < mine)) { this.idling(); yield; }
  }
  private votes = new Map<string, unknown>();
  /**
   * Sync, then decide something as a group: whoever looks first answers for everybody. Bots act one
   * after another, so each looking for itself can give two answers and leave them out of step.
   */
  *decide<T>(f: () => T): Generator<void, T, void> {
    yield* this.sync();
    const key = `${this.squad ? this.squad[0] : 'all'}:${this.squad ? this.syncs.squad : this.syncs.all}`, { votes } = this.peers[0];
    if (!votes.has(key)) votes.set(key, f());
    return votes.get(key) as T;
  }
  agree(cond: () => boolean) { return this.decide(cond); }
  /**
   * Stand in a queue whose front is at x, in this order (front first; by default the way we spawned).
   * People arrive in any old order, and walking to your place does not get you past a crowd.
   * `strict`: nobody may end up on a head either, where the queue would carry them off out of turn.
   */
  *lineUp(x: number, order = this.mates.map((p) => p.slot).reverse(), gap = PLAYER.w + 5, strict = false): Script {
    for (let tries = 0; tries < 3; tries++) {
      yield* this.shuffle(x, order, gap, strict);
      const cx = order.map((s) => this.w.players[s].body);
      if (yield* this.decide(() => cx.every((b, i) => !i || (strict ? b.right < cx[i - 1].x + 2 : b.cx < cx[i - 1].cx)))) return;
    }
  }
  private *shuffle(x: number, order: number[], gap: number, strict: boolean): Script {
    this.perched = false;
    // Long enough for the last in line to get past whatever is on the way.
    const patience = 3 + order.length * 0.7;
    const place = order.indexOf(this.slot), cx = (s: number) => this.w.players[s].body.cx;
    yield* this.settle();
    // Close up first, then one at a time to the back of the queue. Everybody goes through the same
    // number of syncs whether or not anything has to move, because they may not agree on that.
    const now = yield* this.decide(() => [...order].sort((a, b) => cx(b) - cx(a)));
    const mixed = order.some((s, i) => s !== now[i]);
    if (mixed) yield* this.go(x - now.indexOf(this.slot) * gap, { max: patience });
    yield* this.settle(); yield* this.sync();
    for (let k = 1; k < order.length; k++) {
      if (k === place && order.slice(0, k).some((s) => cx(s) < this.b.cx)) yield* this.go(Math.min(...order.map(cx)) - gap, { tol: 10, max: 3 });
      // Down off any head before the next one measures from us, or they come down on top of us.
      for (let t = 0; strict && k === place && t < 1 && this.w.physics.groundUnder(this.b)?.owner instanceof Player; t += TICK) { this.idling(); yield; }
      yield* this.settle(); yield* this.sync();
    }
    yield* this.idle(place * 0.08);
    yield* this.go(x - place * gap, { max: patience }); yield* this.settle(); yield* this.sync();
  }
  /** Straight up, all at once. */
  *together(x: number, tol = 6): Script { yield* this.go(x, { tol }); yield* this.settle(); yield* this.sync(); yield* this.hop(); }
  /** Until nobody is in the air. */
  *settle(): Script { yield* this.until(() => this.w.players.every((p) => !p.present || p.grounded)); }
  *idle(s: number): Script { for (let t = 0; t < s; t += TICK) { this.idling(); yield; } }
  /** Every tick spent waiting. Do not stand around on somebody's head unless told to. */
  protected idling() {
    const under = this.w.physics.groundUnder(this.b);
    if (!this.perched && this.p.grounded && this.giveWay()) { this.left = true; return; }
    if (!this.perched && !this.p.heldBy && under?.owner instanceof Player) this.steer(this.offTo ||= this.wayDown());
    else this.offTo = 0;
  }
  /** The way we are climbing down, kept until we are off: halfway along, both ends look as near. */
  private offTo = 0;
  /** Which end of the row of heads we are standing on is nearest, and not up against a wall. */
  private wayDown() {
    const { b } = this;
    let l = b.x, r = b.right;
    const row = this.w.players.filter((p) => p !== this.p && p.present && Math.abs(p.body.y - b.bottom) < 2 && !apart(p.body, b)).map((p) => p.body);
    for (let grew = true; grew;) {
      grew = false;
      for (const o of row) if (o.x < r + 3 && o.right > l - 3 && (o.x < l || o.right > r)) { l = Math.min(l, o.x); r = Math.max(r, o.right); grew = true; }
    }
    const open = (x: number) => !this.w.physics.near({ x, y: b.y, w: b.w, h: 1 }).some((o) => this.hard(o) && !(o.owner instanceof Player) && overlaps({ x, y: b.y, w: b.w, h: b.h + 20 }, o));
    const right = open(r + 2), left = open(l - b.w - 2);
    if (right !== left) return right ? 1 : -1;
    return r - b.cx <= b.cx - l ? 1 : -1;
  }
  *hop(): Script { this.jump = true; yield; do { this.jump = this.b.vy < 0; yield; } while (!this.p.grounded); }
  /** Walk along a floor we know is there, without looking for somewhere to jump. */
  *walk(x: number): Script {
    for (let t = 0; t < 240 && (Math.abs(x - this.b.cx) > 3 || Math.abs(this.b.vx) > 120); t++) {
      const d = x - this.b.cx;
      if (!(Math.abs(d) < 14 && Math.abs(this.b.vx) > 100)) this.steer(Math.sign(d));
      yield;
    }
  }
  /** Jump and come down at x, on whatever is there. */
  *hopTo(x: number): Script {
    this.perched = true;
    this.jump = true; yield;
    while (!this.p.grounded || this.b.vy < 0) {
      this.jump = this.b.vy < 0;
      const d = x - this.b.cx;
      if (Math.abs(d) > 5 && !(Math.abs(d) < 40 && Math.abs(this.b.vx) > 150 && Math.sign(this.b.vx) === Math.sign(d))) this.steer(Math.sign(d));
      yield;
    }
    this.perched = false;
  }
  /** Jump to the right and keep going until `done`. */
  *leap(done: () => boolean): Script { this.jump = true; yield; while (!done()) { this.jump = this.b.vy < 0; this.right = true; yield; } }
  *press(): Script { this.action = true; yield; yield; }

  /** Walk, jump and wait until standing at x. */
  *go(to: number | (() => number), o: { tol?: number; through?: boolean; /** Give up after this many seconds. */ max?: number } = {}): Script {
    const tol = o.tol ?? 6;
    let rising = false, hanging = 0, stuck = 0, spent = 0, last = this.b.cx, least = Infinity, tugged = 0;
    this.perched = false;
    for (;;) {
      const b = this.b, x = Math.max(typeof to === 'number' ? to : to(), PLAYER.w / 2 + 2), d = x - b.cx;
      if (typeof to === 'number' && (Math.abs(d) <= tol || (o.through && d < 0)) && this.p.grounded) return;
      if (o.max && (spent += TICK) > o.max && this.p.grounded) return;
      // Somebody is standing on our spot. Close enough.
      // Two people pushing at each other both tremble a little, which is not getting anywhere.
      if (!this.p.grounded || Math.abs(b.cx - last) > 6) { stuck = 0; last = b.cx; } else stuck++;
      if (stuck > 60 && Math.abs(d) < 45 && !o.tol && typeof to === 'number') return;
      const s = Math.sign(d);
      // Held here by the edge of the screen, because the others have gone on. Catch up instead.
      if (stuck > 30 && s < 0 && this.p.pinned && !this.roped && Math.abs(d) < 60 && !o.tol && typeof to === 'number') return;
      // Roped to people who have gone on: no amount of pulling gets us back there.
      if (s < 0 && typeof to === 'number' && this.roped) { if (b.cx < least - 8) { least = b.cx; tugged = 0; } else if (++tugged > 200 && this.p.grounded) return; }
      rising = rising && b.vy < 0;
      if (rising) this.jump = true;
      // On the end of a rope: climb it.
      hanging = this.p.grounded || Math.abs(b.movedY) > 1 ? 0 : hanging + 1;
      if (hanging > 20 && hanging % 8 === 0 && !this.before.jump) rising = this.jump = true;
      // Wedged against somebody who wants the opposite: hop over them.
      if (stuck > 40 && stuck % (45 + this.slot * 7) === 0 && this.waited === 0 && ![60, 100, 140].some((k) => this.cliff(s, k))) rising = this.jump = true;
      let walk = Math.abs(d) > tol;
      if (this.p.grounded && this.giveWay()) { this.left = true; yield; continue; }
      if (this.p.grounded) {
        const v = this.look(s, Math.abs(d));
        const held = s > 0 && this.leashed();
        this.queued = v === 'wait' || held;
        this.waited = this.queued ? this.waited + TICK : 0;
        if (this.queued) walk = false;
        else if (v === 'jump') { this.jump = !this.before.jump; rising = this.jump; }
      }
      // Ease off near the mark so we stop on it instead of sliding past.
      if (walk && !(Math.abs(d) < 26 && Math.abs(b.vx) > 90 && Math.sign(b.vx) === s && this.p.grounded)) this.steer(s);
      yield;
    }
  }
  private get hindmost() { return this.w.players.filter((p) => p.present).reduce((a, p) => (p.body.cx < a.body.cx ? p : a)); }
  /** Somebody at the far end of the screen is trying to go back, and it is us they are tied to. Step back for them. */
  private giveWay() {
    const last = this.hindmost, far = this.b.cx - last.body.cx;
    this.asked = last.pinned && this.peers[last.slot]?.left && far > PACK - 120 - this.n * 34 ? 0.4 : Math.max(0, this.asked - TICK);
    return this.asked > 0 && far > PACK - 150 - this.n * 34 && !this.cliff(-1, 40) && !this.cliff(-1, 80);
  }
  private asked = 0;
  private get roped() { return this.w.modifiers.some((m) => m instanceof Tether && m.holds(this.w, this.p)); }
  /** On a rope: do not walk away from the person behind, or into the back of the one in front. */
  private leashed() {
    if (!this.roped) return false;
    // On somebody's head there is only one thing to do, and it is not waiting.
    if (this.w.physics.groundUnder(this.b)?.owner instanceof Player) return false;
    const behind = this.w.players[this.slot - 1], front = this.w.players[this.slot + 1];
    // In the wrong order, and standing about will not put that right.
    if (front?.present && front.body.cx < this.b.cx) return false;
    if (behind?.present && this.b.cx - behind.body.cx > (this.nearEdge(1) ? 46 : 85) + 30 * this.w.players.filter((p) => p.present && p.body.cx > behind.body.cx && p.body.cx < this.b.cx).length) return true;
    return !!front?.present && front.body.cx - this.b.cx < 34 && front.dir !== 0;
  }
  steer(s: number) { if (s > 0) this.right = true; else if (s < 0) this.left = true; }

  protected look(s: number, dist: number): 'walk' | 'jump' | 'wait' {
    const { b, w } = this, feet = b.bottom;
    const ahead = (d: number, width = b.w): Rect => ({ x: s > 0 ? b.right + d : b.x - d - width, y: b.y, w: width, h: b.h });

    this.wary = false;
    const beware = () => { this.wary = true; return 'wait' as const; };
    for (const e of this.near(Laser)) {
      if ((e.props.aim !== 'down' && e.props.aim !== 'up') || e.short(b.y)) continue;
      const gap = s > 0 ? e.props.x - 4 - b.right : b.x - e.props.x - 4;
      if (gap < -40 || gap > 46 || gap > dist) continue;
      if (gap > -2 && !this.clear(e, 0.55)) return beware();
    }
    for (const e of this.near<Stomper | Popper | Crumble>(TIMED)) {
      if (e instanceof Stomper && Math.abs(e.props.y - feet) < 4) {
        const gap = s > 0 ? e.props.x - b.right : b.x - e.props.x - e.w;
        // Near enough to set it off, not near enough to be under it.
        if (gap > -3 && gap < 38 && gap < dist && (!e.clear(0.4 + (gap + e.w + b.w) / PLAYER.speed) || this.jammed(s > 0 ? e.props.x + e.w : e.props.x, s) || this.short(e.props.x + e.w))) return beware();
      }
      if (e instanceof Popper && Math.abs(e.props.y - feet) < 60) {
        const gap = (e.props.x - b.cx) * s;
        if (gap > 0 && gap < 86 && gap < dist + 40 && !e.clear(this.w, 0.72)) return beware();
      }
      if (e instanceof Crumble && Math.abs(e.props.y - feet) < 60 && e.left < 1) {
        const gap = s > 0 ? e.props.x - b.right : b.x - e.props.x - e.props.w;
        if (gap > -10 && gap < 86 && gap < dist) return beware();
      }
    }
    for (const e of this.near<Button | Spring>(HOPPED)) {
      const danger = (e instanceof Button && e.props.evil) || e instanceof Spring;
      if (!danger || e.props.y !== feet) continue;
      // A spring in front of a cliff is there to be used.
      if (e instanceof Spring && !w.physics.isFree({ x: s > 0 ? e.props.x + 48 : e.props.x - 90, y: feet - 130, w: 90, h: 120 })) continue;
      const near = s > 0 ? e.props.x - b.right : b.x - (e.props.x + 48);
      if (near > -4 && near < 14 && near < dist) return 'jump';
    }
    // Take off so as to come down behind it.
    for (const e of this.near<Grump | EvilLevi>(PROWLERS)) if (e.awake && Math.abs(e.props.y - feet) < 4) {
      const near = s > 0 ? e.area.x - b.right : b.x - e.area.x - e.area.w, closing = e.dir === -s;
      const reach = e instanceof EvilLevi ? (closing ? 88 : 48) : (closing ? 58 : 34);
      if (near > -20 && near < reach && near < dist) return 'jump';
    }
    const beam = this.near(Laser).some((e) => !e.short(b.y) && (e.props.x - b.cx) * s > 0 && (e.props.x - b.cx) * s < 190 && !this.clear(e, 1));
    let wall = feet;
    const front = ahead(0, 14);
    for (const o of w.physics.near(front)) {
      if (!this.hard(o) || o === b || o.oneWay || !overlaps(front, o)) continue;
      const v = o.owner;
      if (v instanceof Player) {
        if (dist > 44 && this.peers[v.slot]?.wary && this.waited < 9) return beware();
        if (dist > 44 && this.peers[v.slot]?.queued && this.waited < 2.5 + v.slot * 0.2) return 'wait';
        if (v.dir === s || v.body.vx * s > 40) continue;
        if (v.dir === 0 && dist > 44 && !beam && [50, 75, 100, 125, 150].every((k) => this.floor({ x: b.x + s * k, y: feet, w: b.w, h: 2 }))) return 'jump';
        // Leaning on someone who is waiting at an edge pushes them off it.
        if (v.dir === 0 && dist > 44 && (beam || this.waited < 4)) return 'wait';
      } else wall = Math.min(wall, o.y);
    }
    if (wall < feet && feet - wall <= 97) {
      // Not into the arms of whatever lives up there.
      const home = this.near<Grump | EvilLevi>(PROWLERS).some((e) => e.awake && Math.abs(e.props.y - wall) < 4 && (e.x - b.cx) * s > -20 && (e.x - b.cx) * s < 185);
      return home ? beware() : 'jump';
    }
    // Wait until whoever jumped before us has landed, and until nobody is standing on our head.
    const crowded = w.physics.ridersOf(b).length > 0 || w.players.some((o) => o !== this.p && o.present && !apart(o.body, b) && !o.grounded && (o.body.cx - b.cx) * s > 0 && (o.body.cx - b.cx) * s < 120);
    const under = (d: number) => this.floor({ x: b.x + s * d, y: feet, w: b.w, h: 2 });
    // The body is wide, so its trailing edge holds it up until it is a full width past the ledge.
    if ([8, 12, 16, 20, 24, 30].every(under)) return 'walk';
    if (this.drop(b.x + s * 30, feet) && this.drop(b.x + s * 70, feet)) return 'walk';
    // Unless what we are standing on is about to go.
    if (crowded && !(w.physics.groundUnder(b)?.owner instanceof Crumble)) return 'wait';
    for (let d = 32; d < REACH; d += 6) {
      const r = { x: b.x + s * (b.w + d), y: feet - 90, w: 6, h: 230 };
      if (!w.physics.near(r).some((o) => this.hard(o) && (!(o.owner instanceof Player) || o.owner.stone) && overlaps(r, o) && o.y >= r.y)) continue;
      return under(8) ? 'walk' : 'jump';
    }
    return 'wait';
  }
  /** Is somebody standing about just past x? */
  private jammed(x: number, s: number) { return this.w.players.some((p) => p !== this.p && p.present && !apart(p.body, this.b) && Math.abs(p.body.vx) < 60 && (p.body.cx - x) * s > -60 && (p.body.cx - x) * s < 44); }
  /** Would the edge of the screen stop us before we are past x? */
  private short(x: number) { return x + 50 - this.hindmost.body.cx > PACK; }
  /** All of a kind in the dimension we are in. */
  private near<T extends Entity>(kind: Parameters<typeof this.w.of<T>>[0]) {
    const all = this.w.of<T>(kind), { b } = this;
    return b.dim === undefined || !all.some((e) => apart(e, b)) ? all : all.filter((e) => !apart(e, b));
  }
  /** In the way, for this particular bot. */
  private hard(o: Body) { return o.active && o.solid && !ghosts(o, this.b); }
  /** Is there no ground d px ahead? */
  nearEdge(s: number, d = 46) { return !this.floor({ x: this.b.x + s * d, y: this.b.bottom, w: this.b.w, h: 2 }); }
  /** An edge with nothing safe below it. Stepping off somebody's head is not one. */
  private cliff(s: number, d: number) { return this.nearEdge(s, d) && !this.drop(this.b.x + s * d, this.b.bottom); }
  private floor(r: Rect) { return this.w.physics.near(r).some((o) => this.hard(o) && o !== this.b && overlaps(r, o) && o.y >= r.y); }
  private drop(x: number, feet: number) {
    const col: Rect = { x, y: feet, w: this.b.w, h: 260 };
    const tops = this.w.physics.near(col).filter((o) => this.hard(o) && !(o.owner instanceof Player) && overlaps(col, o)).map((o) => o.y);
    if (!tops.length) return false;
    const y = Math.min(...tops);
    if (y <= feet) return false; // that is the far side of a gap, not a way down
    return !this.near(Spikes).some((e) => !(e.props.off && this.on(e.props.off)) && overlaps({ x: x - 10, y: feet, w: this.b.w + 20, h: y - feet + 4 }, { x: e.props.x, y: e.props.y, w: e.props.w, h: 20 }));
  }
  /** Will this beam stay off for another `s` seconds? */
  clear(l: Laser, s: number) {
    const { off, team, on = 0, pause = 0, phase = 0 } = l.props;
    // Our own beam, or we have an umbrella.
    if (team !== undefined && (team === this.p.team || this.w.physics.ridersOf(this.b).some((r) => r.owner instanceof Player && r.owner.team === team))) return true;
    const cycle = on + pause;
    if (off && this.on(off)) return true;
    if (!cycle) return false;
    const t = (this.w.time + phase) % cycle;
    return t >= on && t + s < cycle;
  }

  /** Get on top of another player's head and stay there. */
  *mount(slot: number, from = -1): Script {
    this.perched = true;
    for (let tries = 0; ; tries++) {
      const t = this.w.players[slot].body, b = this.b;
      if (this.p.grounded && b.bottom === t.y && Math.abs(b.cx - t.cx) < 16) return;
      const side = t.cx + from * (PLAYER.w + 14);
      if (b.bottom !== t.y) yield* this.beside(side);
      this.jump = true; yield;
      while (!this.p.grounded || this.b.vy < 0) {
        this.jump = this.b.vy < 0;
        const d = t.cx - this.b.cx;
        // Rise beside them first, then drift over.
        if (this.b.bottom <= t.y + 2 || Math.abs(d) > PLAYER.w + 6) { if (Math.abs(d) > 3) this.steer(Math.sign(d - this.b.vx * 0.05)); }
        yield;
      }
      for (let k = 0; k < 12 && this.p.grounded && this.b.bottom === t.y; k++) {
        const d = t.cx - this.b.cx;
        if (Math.abs(d) > 3 && Math.abs(this.b.vx) < 60) this.steer(Math.sign(d));
        yield;
      }
      if (tries > 25) return;
    }
  }
  private *beside(x: number): Script {
    for (let k = 0; k < 150; k++) {
      const d = x - this.b.cx;
      if (Math.abs(d) < 5 && this.p.grounded && Math.abs(this.b.vx) < 30) return;
      if (Math.abs(d) > 4 && !(Math.abs(d) < 22 && Math.abs(this.b.vx) > 80)) this.steer(Math.sign(d));
      yield;
    }
  }
}

/** Everything needed to have bots play a level, one tick at a time. */
export class BotCrew {
  readonly bots: Bot[];
  /** When we last got anywhere. */
  private since = 0;
  /** Longer than any one stretch between checkpoints takes. */
  patience = 90;
  /** They wait at the edge of the screen for whoever is behind. */
  protected polite = true;
  constructor(readonly w: World, solver: Solver, make = (i: number) => new Bot(w, i, solver)) {
    this.bots = w.players.map((_, i) => make(i));
    for (const b of this.bots) b.peers = this.bots;
  }
  /** Tangled up for so long that people would pick "Back to checkpoint". */
  get stuck() { return this.w.phase === 'play' && this.w.time - this.since > this.patience; }
  /** A bot always knows which body it is in, so its input goes to whichever pad drives that body. */
  inputs(): Input[] {
    const out: Input[] = [];
    this.bots.forEach((b, i) => { this.w.players[i].polite = this.polite; out[this.w.controls[i]] = b.tick(); });
    return out;
  }
  /** Tell them everything the world announces. */
  event(e: GameEvent) {
    if (e.type === 'checkpoint' || e.type === 'death' || e.type === 'respawn') this.since = this.w.time;
    if (e.type === 'respawn') for (const b of this.bots) b.restart();
  }
}
