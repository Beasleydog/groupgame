import { overlaps, type Rect } from '../core/body.ts';
import { PLAYER, TICK } from '../core/constants.ts';
import type { Input } from '../core/input.ts';
import { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { Button } from '../entities/button.ts';
import { Checkpoint } from '../entities/checkpoint.ts';
import { Exit } from '../entities/exit.ts';
import { Key } from '../entities/key.ts';
import { Laser } from '../entities/laser.ts';
import { Spikes } from '../entities/spikes.ts';
import { Spring } from '../entities/spring.ts';

import { Tether } from '../modifiers/tether.ts';

/** One yield = one tick. */
export type Script = Generator<void, void, void>;
export type Stage = (b: Bot, n: number) => Script;
/** One stage per checkpoint. After a death every bot starts again at the stage it respawned in. */
export type Solver = Stage[];

const REACH = 200;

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
  private perched = false;
  private waited = 0;
  peers: Bot[] = [];

  constructor(readonly w: World, readonly slot: number, private solver: Solver) {}
  get p(): Player { return this.w.players[this.slot]; }
  get b() { return this.p.body; }
  get n() { return this.w.n; }
  /** Place in line, counted from the front: 0 is whoever spawned furthest right. */
  get role() { return this.n - 1 - this.slot; }
  /** A spot near a mark, spread out so people do not fight over the same pixel. */
  spread(mark: string, i = this.slot, count = this.n) { return this.at(mark) + (i - (count - 1) / 2) * 32; }
  private get key() { return this.w.entities.find((e): e is Key => e instanceof Key); }
  hasKey() { return this.key?.state.by === this.slot; }
  keyTaken() { return !!this.key && (this.key.state.by !== null || this.key.state.used); }
  doorOpen() { return this.w.entities.some((e) => e instanceof Exit && e.state.open); }
  at(mark: string) {
    const x = this.w.level.marks[mark];
    if (x === undefined) throw new Error(`no mark "${mark}"`);
    return x;
  }
  on(signal: string) { return this.w.signals.test(signal); }

  restart() {
    this.stage = this.w.entities.filter((e) => e instanceof Checkpoint && e.state.done).length;
    this.script = null;
  }
  tick(): Input {
    this.left = this.right = this.jump = this.action = this.queued = false;
    if (this.p.present && this.w.phase === 'play' && this.stage < this.solver.length) {
      this.script ??= this.solver[this.stage](this, this.n);
      if (this.script.next().done) { this.script = null; this.stage++; }
    } else this.queued = false;
    const i = {
      left: this.left, right: this.right, jump: this.jump, action: this.action,
      jumpPressed: this.jump && !this.before.jump, actionPressed: this.action && !this.before.action,
    };
    this.before = { jump: this.jump, action: this.action };
    return i;
  }

  // --- things a script can do ---------------------------------------------------
  *until(cond: () => boolean): Script { while (!cond()) { this.offHeads(); yield; } }
  /** Stand at x until `cond`, going back if somebody shoves us off it. */
  *hold(x: number, cond: () => boolean): Script {
    while (!cond()) { if (Math.abs(x - this.b.cx) > 14) yield* this.go(x); this.offHeads(); yield; }
  }
  *idle(s: number): Script { for (let t = 0; t < s; t += TICK) { this.offHeads(); yield; } }
  /** Do not stand around on somebody's head unless told to. */
  private offHeads() {
    const under = this.w.physics.groundUnder(this.b);
    if (!this.perched && !this.p.heldBy && under?.owner instanceof Player) this.steer(-1);
  }
  *hop(): Script { this.jump = true; yield; do { this.jump = this.b.vy < 0; yield; } while (!this.p.grounded); }
  /** Jump to the right and keep going until `done`. */
  *leap(done: () => boolean): Script { this.jump = true; yield; while (!done()) { this.jump = this.b.vy < 0; this.right = true; yield; } }
  *press(): Script { this.action = true; yield; yield; }

  /** Walk, jump and wait until standing at x. */
  *go(x: number, o: { tol?: number; through?: boolean } = {}): Script {
    const tol = o.tol ?? 6;
    x = Math.max(x, PLAYER.w / 2 + 2);
    let rising = false, hanging = 0, stuck = 0;
    this.perched = false;
    for (;;) {
      const b = this.b, d = x - b.cx;
      if ((Math.abs(d) <= tol || (o.through && d < 0)) && this.p.grounded) return;
      // Somebody is standing on our spot. Close enough.
      stuck = this.p.grounded && Math.abs(b.movedX) < 1 ? stuck + 1 : 0;
      if (stuck > 60 && Math.abs(d) < 45 && !o.tol) return;
      const s = Math.sign(d);
      rising = rising && b.vy < 0;
      if (rising) this.jump = true;
      // On the end of a rope: climb it.
      hanging = this.p.grounded || Math.abs(b.movedY) > 1 ? 0 : hanging + 1;
      if (hanging > 20 && hanging % 8 === 0 && !this.before.jump) rising = this.jump = true;
      // Wedged against somebody who wants the opposite: hop over them.
      if (stuck > 40 && stuck % (45 + this.slot * 7) === 0 && this.waited === 0) rising = this.jump = true;
      let walk = Math.abs(d) > tol;
      if (this.p.grounded) {
        const v = this.look(s, Math.abs(d));
        const held = this.leashed();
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
  /** On a rope: do not walk away from the person behind, or into the back of the one in front. */
  private leashed() {
    if (!this.w.modifiers.some((m) => m instanceof Tether)) return false;
    const behind = this.w.players[this.slot - 1], front = this.w.players[this.slot + 1];
    if (behind?.present && this.b.cx - behind.body.cx > (this.nearEdge(1) ? 46 : 85)) return true;
    return !!front?.present && front.body.cx - this.b.cx < 34 && front.dir !== 0;
  }
  steer(s: number) { if (s > 0) this.right = true; else if (s < 0) this.left = true; }

  private look(s: number, dist: number): 'walk' | 'jump' | 'wait' {
    const { b, w } = this, feet = b.bottom;
    const ahead = (d: number, width = b.w): Rect => ({ x: s > 0 ? b.right + d : b.x - d - width, y: b.y, w: width, h: b.h });

    for (const e of w.entities) {
      if (!(e instanceof Laser) || (e.props.aim !== 'down' && e.props.aim !== 'up')) continue;
      const gap = s > 0 ? e.props.x - 4 - b.right : b.x - e.props.x - 4;
      if (gap < -40 || gap > 46 || gap > dist) continue;
      if (gap > -2 && !this.clear(e, 0.55)) return 'wait';
    }
    for (const e of w.entities) {
      const danger = (e instanceof Button && e.props.evil) || e instanceof Spring;
      if (!danger || e.props.y !== feet) continue;
      // A spring in front of a cliff is there to be used.
      if (e instanceof Spring && !w.physics.isFree({ x: s > 0 ? e.props.x + 48 : e.props.x - 90, y: feet - 130, w: 90, h: 120 })) continue;
      const near = s > 0 ? e.props.x - b.right : b.x - (e.props.x + 48);
      if (near > -4 && near < 14 && near < dist) return 'jump';
    }
    const beam = w.entities.some((e) => e instanceof Laser && (e.props.x - b.cx) * s > 0 && (e.props.x - b.cx) * s < 190 && !this.clear(e, 1));
    let wall = feet;
    for (const o of w.physics.bodies) {
      if (!o.active || !o.solid || o === b || o.oneWay || !overlaps(ahead(0, 14), o)) continue;
      const v = o.owner;
      if (v instanceof Player) {
        if (dist > 44 && this.peers[v.slot]?.queued && this.waited < 2.5 + v.slot * 0.2) return 'wait';
        if (v.dir === s || v.body.vx * s > 40) continue;
        if (v.dir === 0 && dist > 44 && !beam && [50, 75, 100, 125, 150].every((k) => this.floor({ x: b.x + s * k, y: feet, w: b.w, h: 2 }))) return 'jump';
        // Leaning on someone who is waiting at an edge pushes them off it.
        if (v.dir === 0 && dist > 44 && (beam || this.waited < 4)) return 'wait';
      } else wall = Math.min(wall, o.y);
    }
    if (wall < feet && feet - wall <= 97) return 'jump';
    // Wait until whoever jumped before us has landed, and until nobody is standing on our head.
    const crowded = w.physics.ridersOf(b).length > 0 || w.players.some((o) => o !== this.p && o.present && !o.grounded && (o.body.cx - b.cx) * s > 0 && (o.body.cx - b.cx) * s < 120);
    const under = (d: number) => this.floor({ x: b.x + s * d, y: feet, w: b.w, h: 2 });
    // The body is wide, so its trailing edge holds it up until it is a full width past the ledge.
    if ([8, 12, 16, 20, 24, 30].every(under)) return 'walk';
    if (this.drop(b.x + s * 30, feet) && this.drop(b.x + s * 70, feet)) return 'walk';
    if (crowded) return 'wait';
    for (let d = 32; d < REACH; d += 6) {
      const r = { x: b.x + s * (b.w + d), y: feet - 90, w: 6, h: 230 };
      if (!w.physics.bodies.some((o) => o.active && o.solid && !(o.owner instanceof Player) && overlaps(r, o) && o.y >= r.y)) continue;
      return under(8) ? 'walk' : 'jump';
    }
    return 'wait';
  }
  /** Is there no ground d px ahead? */
  nearEdge(s: number, d = 46) { return !this.floor({ x: this.b.x + s * d, y: this.b.bottom, w: this.b.w, h: 2 }); }
  private floor(r: Rect) { return this.w.physics.bodies.some((o) => o.active && o.solid && o !== this.b && overlaps(r, o) && o.y >= r.y); }
  private drop(x: number, feet: number) {
    const col: Rect = { x, y: feet, w: this.b.w, h: 260 };
    const tops = this.w.physics.bodies.filter((o) => o.active && o.solid && !(o.owner instanceof Player) && overlaps(col, o)).map((o) => o.y);
    if (!tops.length) return false;
    const y = Math.min(...tops);
    if (y <= feet) return false; // that is the far side of a gap, not a way down
    return !this.w.entities.some((e) => e instanceof Spikes && overlaps({ x: x - 10, y: feet, w: this.b.w + 20, h: y - feet + 4 }, { x: e.props.x, y: e.props.y, w: e.props.w, h: 20 }));
  }
  /** Will this beam stay off for another `s` seconds? */
  private clear(l: Laser, s: number) {
    const { off, on = 0, pause = 0, phase = 0 } = l.props, cycle = on + pause;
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
      if (b.bottom !== t.y) yield* this.near(side);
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
  private *near(x: number): Script {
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
  constructor(readonly w: World, solver: Solver) { this.bots = w.players.map((_, i) => new Bot(w, i, solver)); for (const b of this.bots) b.peers = this.bots; }
  inputs(): Input[] { return this.bots.map((b) => b.tick()); }
  respawned() { for (const b of this.bots) b.restart(); }
}
