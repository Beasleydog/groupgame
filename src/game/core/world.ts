import { Body, overlaps, type Rect } from './body.ts';
import { BLAME_WINDOW, BOX_PUSH_SPEED, DEATH_PAUSE, PLAYER, TICK } from './constants.ts';
import type { Entity } from './entity.ts';
import type { GameEvent } from './events.ts';
import { dirOf, NO_INPUT, type Input } from './input.ts';
import { Physics } from './physics.ts';
import { Player } from './player.ts';
import { Rng } from './rng.ts';
import { Signals } from './signals.ts';
import { LevelBuilder, slotX } from '../level/builder.ts';
import type { BuiltLevel, LevelDef, Modifier } from '../level/types.ts';

/**
 * together: one death sends everybody to the last checkpoint.
 * brutal:   one death sends everybody to the start.
 * gentle:   only the one who died goes back.
 */
export type DeathMode = 'together' | 'brutal' | 'gentle';

export interface PlayerStats { deaths: number; kills: number; jumps: number; shoves: number; throws: number; coins: number }
interface Snapshot { center: { x: number; y: number }; states: Map<number, object>; coins: number[] }

/** Something that needs `need` people behind it before it moves. Implemented by Box. */
export interface Heavy { heavy: number; pushers: number }
const isHeavy = (o: unknown): o is Heavy => typeof (o as Heavy)?.heavy === 'number';

/**
 * One running level. Pure simulation: no DOM, no clock, no Math.random. Give it the same inputs
 * and it does the same thing, which is what lets the tests play every level with every group size.
 */
export class World {
  physics!: Physics;
  readonly signals = new Signals();
  /** Who last triggered a signal, so the right person gets blamed. */
  readonly culprit = new Map<string, number>();
  readonly rng: Rng;
  readonly modifiers: Modifier[];
  readonly stats: PlayerStats[];
  entities: Entity[] = [];
  players: Player[] = [];
  level!: BuiltLevel;
  /** Seconds since the level started, deaths included. */
  time = 0;
  ticks = 0;
  phase: 'play' | 'dying' | 'won' = 'play';
  lastDeath: { player: number; cause: string; blame: number | null } | null = null;
  /** Which player slot each input drives. Changed by modifiers. */
  controls: number[];
  events: GameEvent[] = [];
  private snapshot: Snapshot | null = null;
  private respawnIn = 0;
  private soloRespawns: { slot: number; at: number }[] = [];

  constructor(readonly def: LevelDef, readonly n: number, readonly mode: DeathMode = 'together', seed = 1) {
    this.rng = new Rng(seed);
    this.modifiers = def.modifiers?.(n) ?? [];
    this.controls = Array.from({ length: n }, (_, i) => i);
    this.stats = this.controls.map(() => ({ deaths: 0, kills: 0, jumps: 0, shoves: 0, throws: 0, coins: 0 }));
    this.rebuild();
  }

  emit(e: GameEvent) { this.events.push(e); }
  drainEvents() { const e = this.events; this.events = []; return e; }

  // --- building and resetting -------------------------------------------------

  private rebuild() {
    const b = new LevelBuilder(this.n);
    this.def.build(b, this.n);
    this.level = b.done();
    this.physics = new Physics();
    this.physics.onCrush = (victim, by) => {
      const p = victim.owner;
      if (p instanceof Player && (by.owner as { crush?: boolean })?.crush) this.kill(p, 'got squashed');
    };
    for (const s of this.level.solids) this.physics.add(new Body({ ...s, solid: true }));
    this.entities = this.level.entities;
    this.entities.forEach((e, i) => { e.id = i; });
    this.signals.clear();

    const snap = this.snapshot;
    const at = snap?.center;
    this.players = this.controls.map((_, i) => at
      ? new Player(i, slotX(i, this.n, at.x), at.y)
      : new Player(i, this.level.spawn.x + i * (PLAYER.w + 6), this.level.spawn.y));

    for (const e of this.entities) e.init(this);
    if (snap) for (const e of this.entities) {
      const s = snap.states.get(e.id);
      if (s) { e.state = structuredClone(s); e.restored(this); }
    }
    for (const e of this.entities) for (const body of e.bodies) this.physics.add(body);
    for (const p of this.players) this.physics.add(p.body);
    for (const m of this.modifiers) m.reset?.(this);
    this.phase = 'play';
    this.soloRespawns = [];
  }

  /** Everybody goes back to the last checkpoint (or the start). */
  respawn(fromStart = false) {
    if (fromStart) {
      this.snapshot = null;
      for (const s of this.stats) s.coins = 0;
    } else if (this.snapshot) this.snapshot.coins.forEach((c, i) => { this.stats[i].coins = c; });
    else for (const s of this.stats) s.coins = 0;
    this.rebuild();
    this.emit({ type: 'respawn' });
  }

  saveCheckpoint(x: number, y: number) {
    const states = new Map<number, object>();
    for (const e of this.entities) if (e.persistent) states.set(e.id, structuredClone(e.state));
    this.snapshot = { center: { x, y }, states, coins: this.stats.map((s) => s.coins) };
    this.emit({ type: 'checkpoint', x, y });
  }

  // --- the tick -----------------------------------------------------------------

  step(inputs: readonly Input[]) {
    this.time += TICK; this.ticks++;
    if (this.phase === 'won') return;
    this.signals.flip();
    this.physics.beginTick();

    let slots = this.players.map((_, i) => i);
    for (const m of this.modifiers) if (m.remap) slots = m.remap(this, slots);
    this.controls = slots;
    this.players.forEach((p, i) => { p.input = p.present ? inputs[slots[i]] ?? NO_INPUT : NO_INPUT; p.drift = 0; });
    // People inside the exit can hop back out to help, or to cause trouble.
    this.players.forEach((p, i) => { if (p.exited && inputs[slots[i]]?.actionPressed) this.leaveExit(p); });

    this.budgetPushes();
    for (const e of this.entities) e.move(this);
    for (const m of this.modifiers) m.move?.(this);
    for (const p of this.players) if (p.present) p.think(this);
    this.moveBodies();
    for (const e of this.entities) e.update(this);
    for (const m of this.modifiers) m.update?.(this);
    this.checkFalls();
    this.advancePhase();
  }

  /** Work out what can be pushed this tick, and how far, from who is leaning on what. */
  private budgetPushes() {
    for (const b of this.physics.bodies) {
      if (!b.pushable || !b.active) continue;
      const fromLeft = this.pushersOn(b, 1), fromRight = this.pushersOn(b, -1);
      const net = fromLeft - fromRight;
      const owner = b.owner;
      let speed = 0;
      if (owner instanceof Player) {
        // Lean the other way and you cannot be moved. Stand still and you are cargo.
        if (owner.dir === 0 && net !== 0) speed = PLAYER.shoveSpeed;
      } else if (isHeavy(owner)) {
        owner.pushers = Math.max(fromLeft, fromRight);
        if (Math.abs(net) >= owner.heavy) speed = BOX_PUSH_SPEED;
      }
      if (!speed) { b.pushAcc = 0; continue; }
      b.pushAcc += speed * TICK;
      const whole = Math.floor(b.pushAcc);
      b.pushAcc -= whole;
      if (net > 0) b.pushRight = whole; else b.pushLeft = whole;
    }
  }

  /** How many people are leaning on b in direction s, counting those leaning on each other. */
  private pushersOn(b: Body, s: number): number {
    const seen = new Set<Body>([b]);
    const visit = (x: Body) => {
      for (const o of this.physics.beside(x, -s)) {
        if (seen.has(o) || !(o.owner instanceof Player) || o.owner.dir !== s) continue;
        seen.add(o); visit(o);
      }
    };
    visit(b);
    return seen.size - 1;
  }

  private moveBodies() {
    const ph = this.physics;
    const movers = ph.bodies.filter((b) => b.dynamic && b.active);
    for (const b of movers) if (!(b.owner instanceof Player)) b.vy = Math.min(PLAYER.maxFall, b.vy + PLAYER.gravity * TICK);

    // Front of the queue first, so a group running together does not bump into itself.
    const okX = new Map<Body, boolean>(), okY = new Map<Body, boolean>();
    for (const b of [...movers].sort((a, c) => (a.vx > 0 && c.vx > 0 ? c.x - a.x : a.vx < 0 && c.vx < 0 ? a.x - c.x : c.vx - a.vx))) {
      const drift = b.owner instanceof Player ? b.owner.drift : 0;
      if (b.active) okX.set(b, ph.moveX(b, (b.vx + drift) * TICK));
    }
    for (const b of [...movers].sort((a, c) => (a.vy < 0 && c.vy < 0 ? a.y - c.y : c.bottom - a.bottom))) {
      if (b.active) okY.set(b, ph.moveY(b, b.vy * TICK));
    }
    for (const b of movers) {
      const p = b.owner;
      if (p instanceof Player) {
        p.landedOrBlocked(okX.get(b) ?? true, okY.get(b) ?? true, this);
        const pusher = b.lastPusher?.owner;
        if (pusher instanceof Player) this.blame(p, pusher.slot);
        b.lastPusher = null;
      } else if (!okY.get(b)) {
        if (b.vy > 300) this.emit({ type: 'sound', name: 'thud', x: b.cx, y: b.bottom });
        b.vy = 0;
      }
    }
  }

  // --- life and death ---------------------------------------------------------------

  blame(victim: Player, by: number) { if (by !== victim.slot) victim.blame = { by, at: this.time }; }

  kill(p: Player, cause: string) {
    if (!p.present || this.phase === 'won') return;
    p.dead = true;
    p.body.active = false;
    if (p.holding) { const h = p.holding.owner; if (h instanceof Player) h.heldBy = null; p.holding = null; }
    const blame = p.blame && this.time - p.blame.at < BLAME_WINDOW ? p.blame.by : null;
    this.emit({ type: 'death', x: p.body.cx, y: p.body.cy, player: p.slot, cause, blame });
    this.emit({ type: 'shake', amount: 10 });
    // Only the death that ruined it counts; the panic afterwards is free.
    if (this.phase === 'play') {
      this.stats[p.slot].deaths++;
      if (blame !== null) this.stats[blame].kills++;
      this.lastDeath = { player: p.slot, cause, blame };
    }
    if (this.mode === 'gentle') this.soloRespawns.push({ slot: p.slot, at: this.time + DEATH_PAUSE });
    else if (this.phase === 'play') { this.phase = 'dying'; this.respawnIn = DEATH_PAUSE; }
  }

  private checkFalls() {
    for (const p of this.players) if (p.present && p.body.y > this.level.bounds.killY) this.kill(p, 'fell');
  }

  private advancePhase() {
    if (this.phase === 'dying') {
      this.respawnIn -= TICK;
      if (this.respawnIn <= 0) this.respawn(this.mode === 'brutal');
      return;
    }
    for (const r of this.soloRespawns.filter((x) => x.at <= this.time)) {
      this.soloRespawns.splice(this.soloRespawns.indexOf(r), 1);
      const at = this.snapshot?.center ?? { x: this.level.spawn.x + 100, y: this.level.spawn.y };
      const old = this.players[r.slot];
      this.physics.remove(old.body);
      const p = new Player(r.slot, slotX(r.slot, this.n, at.x), at.y);
      this.players[r.slot] = p;
      this.physics.add(p.body);
    }
    if (this.players.every((p) => p.exited)) { this.phase = 'won'; this.emit({ type: 'win' }); }
  }

  enterExit(p: Player) {
    if (this.phase !== 'play') return;
    p.exited = true; p.body.active = false;
    if (p.holding) { const h = p.holding.owner; if (h instanceof Player) h.heldBy = null; p.holding = null; }
    this.emit({ type: 'exit', x: p.body.cx, y: p.body.cy, player: p.slot });
  }
  private leaveExit(p: Player) {
    p.exited = false; p.body.active = true;
    p.body.x -= 70; p.cooldown = 0.4;
  }

  /** Living players whose body touches r. */
  playersIn(r: Rect): Player[] { return this.players.filter((p) => p.present && overlaps(r, p.body)); }
}

export { dirOf };
