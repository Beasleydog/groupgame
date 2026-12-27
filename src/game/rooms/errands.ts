import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import type { Player } from '../core/player.ts';
import type { Power } from '../core/powers.ts';
import { SNACKS, type Snack } from '../core/snacks.ts';
import { Bramble } from '../entities/bramble.ts';
import { Button } from '../entities/button.ts';
import { Cracked } from '../entities/cracked.ts';
import { Grump } from '../entities/grump.ts';
import { Hat } from '../entities/hat.ts';
import { Mover } from '../entities/mover.ts';
import { Plate } from '../entities/snack.ts';
import type { LevelBuilder } from '../level/builder.ts';
import { crowd } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import type { Ref, Room } from './room.ts';

// A puzzle is a row of little sheds you can see into and walk over. Each is shut in its own way and has something in
// it that opens another, usually one you have already gone past. Nobody is told the order: it is there to be seen.

/** Something to wear or something to eat. */
export type Tool = Power | Snack;
/**
 * How a shed is shut. bush: burn it. hole: be tiny. crack: run at it with a mouth on fire. shelf: not a shed but a
 * ledge, too high unless you come down on it from the ceiling. held: open only while everybody else stands on the pad.
 */
export type Lock = 'bush' | 'hole' | 'crack' | 'shelf' | 'held';
/** Without a lock it is just standing there. */
export interface Shed { lock?: Lock; holds: Tool }
const KEY: Record<Lock, Tool | null> = { bush: 'fire', hole: 'pea', crack: 'chili', shelf: 'cake', held: null };

const isSnack = (t: Tool): t is Snack => t in SNACKS;
const HOLE = 26, INSIDE = 54, ROOF = 36, FRONT = 40, LEDGE = 150, CEILING = 5.4;

/** The order things have to be opened in to end up with `goals`. Anything the puzzle does not need is left out. */
export function plan(sheds: readonly Shed[], goals: readonly Tool[]): number[] {
  const order: number[] = [];
  const get = (tool: Tool, asked: Tool[]) => {
    const i = sheds.findIndex((s) => s.holds === tool), { lock } = sheds[i] ?? {};
    if (i < 0 || asked.includes(tool)) throw new Error('No way to get ' + tool);
    if (!lock || order.includes(i)) return;
    const key = KEY[lock];
    if (key) get(key, [...asked, tool]);
    order.push(i);
  };
  for (const g of goals) get(g, []);
  return order;
}

function laySheds(sheds: readonly Shed[], b: LevelBuilder, r: Ref, guard = false) {
  const from = b.x, high = sheds.some((s) => s.lock === 'shelf');
  sheds.forEach(({ lock, holds }, i) => {
    // Somebody lives halfway along, and everything worth having is on the other side of them.
    if (guard && i === Math.ceil(sheds.length / 2)) b.flat(2.6).add(Grump, { x: b.x, to: b.x + 4.4 * TILE, y: b.y }).flat(6.6);
    const thing = (x: number, up = 0) => { if (isSnack(holds)) b.add(Plate, { x, y: b.y - up, kind: holds }); else b.add(Hat, { x, y: b.y - up, kind: holds }); b.mark(r('thing' + i), x - b.x); };
    if (lock === 'held') button(b, r('pad' + i)).flat(1);
    b.flat(1.8);
    if (!lock) { thing(b.x); b.flat(0.8); return; }
    if (lock === 'shelf') { b.block(0, LEDGE / TILE, 3, 0.4, true); thing(b.x + 60, LEDGE); b.mark(r('shed' + i)).flat(3.4); return; }
    if (lock === 'bush' || lock === 'crack') {
      const at = { x: b.x, y: b.y, w: FRONT, h: INSIDE + ROOF };
      if (lock === 'bush') b.add(Bramble, at); else b.add(Cracked, at);
      b.flatPx(FRONT);
    }
    const inner = lock === 'hole' || lock === 'held', w = inner ? 142 : 92;
    b.mark(r('shed' + i)).block(0, (INSIDE + ROOF) / TILE, w / TILE, ROOF / TILE).block((w - 16) / TILE, INSIDE / TILE, 16 / TILE, INSIDE / TILE);
    if (inner) {
      // Whoever gets in lets everybody else in.
      b.add(Button, { x: b.x + 22, y: b.y, w: 44, need: 1, emits: r('in' + i), latch: true });
      if (lock === 'hole') b.add(Mover, { x: b.x, y: b.y - INSIDE, w: 14, h: INSIDE - HOLE, dy: HOLE - INSIDE, when: r('in' + i), stay: true, look: 'gate', speed: 200 });
      else b.add(Mover, { x: b.x, y: b.y - INSIDE, w: 14, h: INSIDE, dy: INSIDE + 2, when: `${r('pad' + i)} | ${r('in' + i)}`, look: 'gate', speed: 300 });
    }
    // Near the front, because eating a bun in there would be a mistake.
    thing(b.x + (inner ? 100 : holds === 'bun' ? 8 : 44)); b.flatPx(w).flat(0.6);
  });
  b.flat(1);
  if (high) {
    const len = (b.x - from) / TILE;
    b.block(-len, CEILING + 3, len, 3).block(-len, CEILING + 0.2, 0.5, 1).block(-0.5, CEILING + 0.2, 0.5, 1);
  }
}

/** Everything a bot needs to know to run errands here. */
class Errands {
  readonly boxes: { x0: number; x1: number; i: number }[];
  constructor(readonly bot: Bot, readonly r: Ref, readonly sheds: readonly Shed[], readonly later: readonly Tool[]) {
    this.boxes = sheds.flatMap(({ lock }, i) => (lock && lock !== 'shelf' ? [{ i, x0: bot.at(r('shed' + i)), x1: bot.at(r('shed' + i)) + (lock === 'hole' || lock === 'held' ? 142 : 92) }] : []));
  }
  private get floor() { return this.bot.floorAt(this.r('thing' + this.sheds.findIndex((s) => s.lock !== 'shelf'))); }
  private thing(tool: Tool) { const i = this.sheds.findIndex((s) => s.holds === tool); return { i, x: this.bot.at(this.r('thing' + i)) }; }
  wearer(tool: Tool) { return this.bot.w.players.find((p) => p.present && p.power === tool); }
  open(i: number): boolean {
    const { lock, holds } = this.sheds[i], { bot } = this, x = bot.at(this.r('shed' + i)) - FRONT;
    if (lock === 'bush') return bot.w.entities.some((e) => e instanceof Bramble && e.props.x === x && e.state.gone);
    if (lock === 'crack') return bot.w.entities.some((e) => e instanceof Cracked && e.props.x === x && e.state.gone);
    if (lock === 'shelf') return !!this.wearer(holds);
    return bot.on(this.r('in' + i));
  }
  /** Where the front of a shed is right now. */
  private front(b: { x0: number; i: number }) { const { lock } = this.sheds[b.i]; return (lock === 'bush' || lock === 'crack') && !this.open(b.i) ? b.x0 - FRONT : b.x0; }

  /** Whose turn it is. Everybody works this out for themselves, from the same things, so they agree. */
  actor(turn: number, tool: Tool | null, fetching = false): Player {
    const { players } = this.bot.w, line = players.map((_, k) => players[(k + turn) % players.length]).filter((p) => p.present);
    const has = tool && line.find((p) => (isSnack(tool) ? p.snack?.kind === tool : p.power === tool));
    if (has) return has;
    const spare = (p: Player) => !p.power, done = (p: Player) => !this.later.includes(p.power!);
    return ((tool && !isSnack(tool)) || fetching ? (line.find(spare) ?? line.find(done)) : line[0]) ?? line[0];
  }

  /** Walk to x over whatever sheds are on the way, or into one, until `stop`. */
  *travel(x: number, stop: () => boolean = () => false): Script {
    const { bot } = this, low = () => bot.b.bottom > this.floor - INSIDE - 8;
    // Each leg gets a tick of its own, so that a leg that goes nowhere cannot hold up the world.
    const above = () => !low() && this.boxes.some((b) => x > this.front(b) - 24 && x < b.x1);
    for (let t = 0; t < 40 && !stop() && (Math.abs(x - bot.b.cx) > 9 || above()); t++) {
      const { cx } = bot.b, inside = this.boxes.find((b) => low() && cx > b.x0 - 4 && cx < b.x1 && !(x > b.x0 && x < b.x1));
      if (inside) { yield* this.walk(this.front(inside) - 46, stop); yield; continue; }
      // Into a shed from the far side or off its roof: down in front of it first.
      const into = this.boxes.find((b) => x > this.front(b) - 24 && x < b.x1 && (cx > b.x1 || above() || (!low() && cx > this.front(b) - 20)));
      if (into) { yield* this.walk(this.front(into) - 46, stop); yield; continue; }
      // Straight off a roof, whoever is standing down there.
      const under = this.boxes.find((b) => cx > this.front(b) - 16 && cx < b.x1 + 16);
      if (!low() && under && bot.p.grounded && (x < this.front(under) || x > under.x1)) {
        for (let k = 0; k < 90 && !stop() && !low(); k++) { bot.steer(x < cx ? -1 : 1); bot.jump = k % 30 > 24; yield; }
        yield; continue;
      }
      const next = x > cx ? this.boxes.filter((b) => this.front(b) > cx - 4 && b.x1 < x).sort((a, b) => a.x0 - b.x0)[0] : undefined;
      if (!next || !low()) { yield* this.walk(next ? this.front(next) - 46 : x, stop); if (!next) return; if (low()) yield* this.vault(next); yield; continue; }
      yield* this.walk(this.front(next) - 46, stop);
      if (!stop()) yield* this.vault(next);
    }
  }
  private *vault(over: { x0: number; x1: number; i: number }): Script {
    const { bot } = this, top = this.floor - INSIDE - ROOF;
    while (!bot.p.grounded) yield;
    bot.jump = true; bot.right = true; yield;
    for (let t = 0; t < 90 && (!bot.p.grounded || t < 4); t++) { bot.jump = bot.b.vy < 0; bot.right = true; yield; }
    while (bot.b.bottom <= top + 6 && bot.p.grounded && bot.b.x < over.x1) { bot.right = true; yield; }
  }
  private *walk(x: number, stop: () => boolean): Script {
    const { bot } = this, side = Math.sign(x - bot.b.cx);
    // No stopping with a mouth on fire. Going past it will have to do.
    if (this.has('chili')) { while (!stop() && this.has('chili') && Math.sign(x - bot.b.cx) === side) { bot.steer(side); yield; } return; }
    const go = bot.go(x, { max: 6, tol: 8 });
    while (!stop() && !go.next().done) yield;
  }
  private *press(dir: number): Script { const { bot } = this; for (let t = 0; t < 12 && bot.p.facing !== dir; t++) { bot.steer(dir); yield; } yield* bot.press(); yield* bot.idle(0.18); }

  has(tool: Tool) { const { p } = this.bot; return isSnack(tool) ? p.snack?.kind === tool : p.power === tool; }
  *get(tool: Tool): Script {
    const { x } = this.thing(tool);
    for (let t = 0; t < 8 && !this.has(tool); t++) { yield* this.travel(x - (tool === 'bun' ? 25 : 17)); yield* this.press(1); }
  }
  /** One go at opening shed i. If it does not work out, the caller asks again. */
  *unlock(i: number): Script {
    const { bot, r } = this, { lock, holds } = this.sheds[i], x0 = bot.at(r('shed' + i)), key = KEY[lock!], done = () => this.open(i);
    if (key) yield* this.get(key);
    if (key && !this.has(key)) return;
    const lost = () => done() || (!!key && !this.has(key));
    if (lock === 'bush') { yield* this.travel(x0 - FRONT - 36, lost); yield* this.press(1); yield* bot.idle(1); }
    if (lock === 'crack') { if (bot.b.cx > x0 - 130 || this.boxes.some((b) => b.i !== i && bot.b.cx < b.x1 && b.x1 < x0)) yield* this.travel(Math.max(x0 - 150, ...this.boxes.filter((b) => b.x1 < x0).map((b) => b.x1 + 20)), lost); while (!lost()) { bot.right = true; yield; } }
    if (lock === 'hole' || lock === 'held') {
      yield* this.travel(x0 - 32, lost);
      yield* bot.until(() => lock === 'hole' || bot.on(r('pad' + i)) || done());
      for (let t = 0; t < 180 && !lost(); t++) { bot.steer(Math.sign(x0 + 44 - bot.b.cx)); yield; }
    }
    if (lock === 'shelf') {
      const x = bot.at(r('thing' + i)), hangs = () => { const d = x - 14 - bot.b.cx; if (Math.abs(d) > 6) bot.steer(Math.sign(d)); };
      // Eaten indoors: out through the front, along its ceiling.
      const home = this.boxes.find((b) => bot.b.cx > b.x0 - 4 && bot.b.cx < b.x1);
      if (home) while (bot.p.upside && bot.b.right > home.x0 - 2 && bot.b.bottom > this.floor - INSIDE) { bot.left = true; yield; }
      while (bot.p.upside || !bot.p.grounded) { hangs(); yield; }
      for (let t = 0; t < 4 && !this.has(holds) && bot.b.bottom < this.floor - 100; t++) { yield* bot.walk(x - 16); yield* this.press(1); }
    }
  }
}

export interface ErrandProps {
  /** Hats to have on by the end, for whatever comes after this. */
  wants?: Power[];
  /** End at a gate that weighs more than all of you, so that somebody has to bring the bun. */
  heavy?: boolean;
  /** Hats people already have and will still want, which nobody should put down in here. */
  keep?: Power[];
  /** A Grump halfway along, to get past on every errand. Hats and snacks are good for more than doors. */
  guard?: boolean;
}
/** Sheds, and a way out that needs what is in some of them. */
export const errands = (sheds: Shed[], { wants = [], heavy = false, keep = [], guard = true }: ErrandProps): Room => {
  const goals: Tool[] = [...wants, ...(heavy ? ['bun' as const] : [])], order = plan(sheds, goals);
  return {
    lay(b, r) {
      b.flatPx(crowd(b.n, 0)); laySheds(sheds, b, r, guard);
      if (!heavy) { b.mark(r('home'), crowd(b.n) / 2).flatPx(crowd(b.n)); return; }
      button(b, r('all'), b.n + 2, { latch: true, w: crowd(b.n, 3) }).flat(1.5); b.mark(r('home'), -crowd(b.n, 3) / 2 - 60);
      gate(b, r('all'), r('gate'), { stay: true }).flat(1.5);
    },
    *solve(bot, r) {
      // What is still going to be needed after each step, so nobody puts a useful hat back.
      const jobs = new Errands(bot, r, sheds, [...order.map((i) => KEY[sheds[i].lock!]), ...wants, ...keep].filter((t): t is Tool => !!t));
      const place = bot.at(r('home')) + (bot.slot - (bot.n - 1) / 2) * (PLAYER.w + 4);
      // Not so far off that whoever is fetching something runs into the edge of the screen.
      const reach = () => Math.min(...bot.w.players.filter((p) => p.present).map((p) => p.body.cx)) + 560 + bot.slot * 28;
      function* wait(want: number, done: () => boolean): Script { while (!done()) { const spot = Math.min(want, reach()); if (Math.abs(spot - bot.b.cx) > 22) yield* jobs.travel(spot, () => done() || spot > reach() + 90); yield* bot.idle(0.05); } }
      let turn = 0;
      for (const i of order) {
        const done = () => jobs.open(i), { lock } = sheds[i], me = () => jobs.actor(turn, KEY[lock!], lock === 'shelf') === bot.p;
        while (!done()) {
          if (me()) yield* jobs.unlock(i);
          else if (lock === 'held') {
            const rest = bot.w.players.filter((p) => p !== jobs.actor(turn, null));
            yield* wait(bot.at(r('pad' + i)) + (rest.indexOf(bot.p) - (rest.length - 1) / 2) * (PLAYER.w + 5), () => done() || me());
          } else yield* wait(place, () => done() || me());
          yield;
        }
        turn++;
      }
      for (const hat of wants) {
        const got = () => !!jobs.wearer(hat), me = () => jobs.actor(turn, hat) === bot.p;
        // Everybody else goes on ahead, and out of the shed it is in.
        while (!got()) { if (me()) yield* jobs.get(hat); else yield* wait(place, () => got() || me()); yield; }
        turn++;
      }
      if (heavy) {
        const open = () => bot.on(r('all')), x = bot.at(r('all'));
        while (!open()) {
          if (jobs.actor(turn, 'bun') === bot.p) { yield* jobs.get('bun'); yield* jobs.travel(x - bot.n * 17 + 4, () => open() || !jobs.has('bun')); }
          else yield* wait(x + 50 + (bot.slot - bot.n / 2) * 30, () => open() || jobs.actor(turn, 'bun') === bot.p);
          yield;
        }
        yield* bot.idle(0.5);
      }
      if (!heavy) yield* wait(place, () => bot.w.players.every((p) => !p.present || p.body.cx > place - 480));
      // Everybody out of the sheds: nothing after this knows its way round one.
      for (let k = 0; !heavy && k < 12 && Math.abs(place - bot.b.cx) > 60; k++) { yield* jobs.travel(place); yield; }
      yield* jobs.travel(heavy ? bot.at(r('gate')) + 40 : place);
    },
  };
};

/** The puzzles themselves, shortest first. Read each from left to right: that is how people meet it. */
export const PUZZLES = {
  /** You walk past the thorns, find a flame, and go back for what was behind them. */
  goBack: () => errands([{ lock: 'bush', holds: 'bun' }, { holds: 'fire' }], { heavy: true }),
  /** The pea is at the far end from the hole. It will wear off if you dawdle. */
  peaRun: () => errands([{ lock: 'bush', holds: 'bun' }, { lock: 'hole', holds: 'fire' }, { holds: 'pea' }], { heavy: true }),
  /** Fire is the way to the water, and then the fire goes on burning things. */
  trade: () => errands([{ lock: 'bush', holds: 'water' }, { lock: 'held', holds: 'fire' }], { wants: ['fire', 'water'] }),
  /** Dessert first: over the ceiling to the fire, back to the thorns, and out with the chili. */
  overhead: () => errands([{ holds: 'cake' }, { lock: 'bush', holds: 'bun' }, { lock: 'shelf', holds: 'fire' }], { heavy: true }),
  /** One way in needs a friend outside. The one after that needs the smallest of you. */
  innerDoor: () => errands([{ lock: 'hole', holds: 'fire' }, { lock: 'bush', holds: 'bun' }, { lock: 'held', holds: 'pea' }], { heavy: true }),
  /** Run at the wall, then rob the ledge. */
  breakIn: () => errands([{ holds: 'chili' }, { lock: 'crack', holds: 'cake' }, { lock: 'shelf', holds: 'fire' }], { wants: ['fire'] }),
  /** Two hats that need each other, on two different heads. */
  pantry: () => errands([{ lock: 'bush', holds: 'chili' }, { lock: 'crack', holds: 'water' }, { lock: 'hole', holds: 'fire' }, { holds: 'pea' }], { wants: ['fire', 'water'] }),
  /** Rain is behind a wall, lightning is upstairs. */
  storm: () => errands([{ lock: 'shelf', holds: 'spark' }, { holds: 'chili' }, { lock: 'crack', holds: 'cake' }, { lock: 'held', holds: 'water' }], { wants: ['spark', 'water'], guard: false }),
  /** The wind is locked up behind something small, behind a door somebody has to hold. */
  draught: () => errands([{ lock: 'hole', holds: 'wind' }, { lock: 'held', holds: 'pea' }], { wants: ['wind'] }),
  /** A bun, thorns, and a door that needs somebody on each side of it. */
  countOff: () => errands([{ lock: 'held', holds: 'fire' }, { lock: 'bush', holds: 'chili' }, { lock: 'crack', holds: 'bun' }], { heavy: true }),
  /** The way up is inside something very small. */
  upAndOver: () => errands([{ lock: 'hole', holds: 'cake' }, { lock: 'shelf', holds: 'wind' }, { holds: 'pea' }], { wants: ['wind'] }),
  /** Whoever burns the thorns should not be the one who eats the cake. For people who still need their water. */
  upstairs: () => errands([{ lock: 'bush', holds: 'cake' }, { lock: 'shelf', holds: 'spark' }, { holds: 'fire' }], { wants: ['spark'], keep: ['water'] }),
  /** One light, and somebody small has to fetch it. */
  lamp: () => errands([{ lock: 'hole', holds: 'fire' }, { holds: 'pea' }], { wants: ['fire'] }),
  /** Everything. */
  banquet: () => errands([{ lock: 'hole', holds: 'cake' }, { lock: 'bush', holds: 'bun' }, { lock: 'shelf', holds: 'fire' }, { holds: 'chili' }, { lock: 'crack', holds: 'pea' }], { heavy: true, guard: false }),
} satisfies Record<string, () => Room>;
