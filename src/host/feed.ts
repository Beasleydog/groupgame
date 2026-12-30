import { World, type DeathMode } from '../game/core/world';
import type { Input } from '../game/core/input';
import { resume } from '../game/core/resume';
import { LEVELS, lobby } from '../game/levels';

/**
 * Everything that happens to the world on the big screen, so that a computer elsewhere can run the same world and
 * draw it by itself. The simulation does the same thing for the same inputs, so the inputs are all it takes.
 */
export type Op =
  /** This many ticks with the last inputs. */
  | number
  /** A level from the beginning: id, people, mode, seed. */
  | ['s', string, number, DeathMode, number]
  /** The lobby, with everybody where they were: x, y, vx, vy. */
  | ['l', number, number[][]]
  /** The same level for another group, as in `resume`. */
  | ['g', (number | null)[]]
  | ['r']
  | ['m', DeathMode]
  | ['e', number, number]
  /** Inputs from now on, by seat, after a mask of which slots are polite bots. A pair has a pace as well. */
  | ['i', number, ...(number | [number, number])[]]
  /** Where everybody should be by now. */
  | ['h', number[]]
  /** What else is on the screen. Not part of the history: only the last one matters. */
  | ['v', Scene];

/** What is on the big screen besides the world. */
export interface Scene {
  screen: string;
  names: string[];
  outfits: string[][];
  tolls: number[];
  /** Seats without a private screen, whose secrets are over their heads. */
  aloud: boolean[];
  /** The level being looked at, or null for the way out. */
  level?: string | null;
  banner?: string[];
  until?: number;
  /** `t` is when this was sent. */
  prize?: { level: string; n: number; by: number | null; at: number; t: number };
}

const pack = (i: Input): number | [number, number] => {
  const b = +i.left | (+i.right << 1) | (+i.jump << 2) | (+i.action << 3) | (+i.jumpPressed << 4) | (+i.actionPressed << 5);
  return i.pace === undefined || i.pace === 1 ? b : [b, i.pace];
};
const unpack = (p: number | [number, number]): Input => {
  const [b, pace] = typeof p === 'number' ? [p, 1] : p;
  return { left: !!(b & 1), right: !!(b & 2), jump: !!(b & 4), action: !!(b & 8), jumpPressed: !!(b & 16), actionPressed: !!(b & 32), pace };
};
/** Rounded, because browsers do not agree on the last digit of a sine. */
function where(w: World) {
  let rest = 0;
  for (const b of w.physics.bodies) if (b.dynamic || b.pushable) rest += b.x + b.y;
  return [w.players.filter((p) => p.present).length * 100, Math.round(rest / 4), ...w.players.flatMap((p) => (p.present ? [Math.round(p.body.x), Math.round(p.body.y)] : [0, 0]))];
}
/** Further off than this, and it is another game. */
const OFF = 12;
const CHECK = 60;

export class Recorder {
  /** Since the last fresh world. */
  private log: Op[] = [];
  private fresh: Op[] = [];
  private last = '';
  private since = 0;
  /** How long the history is. */
  ticks = 0;
  private put(to: Op[], op: Op) {
    const end = to.length - 1;
    if (typeof op === 'number' && typeof to[end] === 'number') (to[end] as number) += op;
    else to.push(op);
  }
  add(op: Op) {
    if (typeof op === 'object' && (op[0] === 's' || op[0] === 'l')) {
      this.log = [];
      this.ticks = 0;
      this.last = '';
    }
    this.put(this.log, op);
    this.put(this.fresh, op);
  }
  /** Before every step. */
  step(w: World, inputs: readonly Input[]) {
    let polite = 0;
    for (const p of w.players) if (p.polite) polite |= 1 << p.slot;
    const op: Op = ['i', polite, ...inputs.map(pack)],
      key = JSON.stringify(op);
    if (key !== this.last) {
      this.add(op);
      this.last = key;
    }
    this.add(1);
    this.ticks++;
  }
  /** After every step, for whoever is following along. */
  check(w: World) {
    if (++this.since < CHECK) return;
    this.since = 0;
    this.fresh.push(['h', where(w)]);
  }
  /** What is new since the last time. */
  take() {
    const ops = this.fresh;
    this.fresh = [];
    return ops;
  }
  /** Everything it takes to get from nothing to now. */
  history(): readonly Op[] {
    return this.log;
  }
}

/** The other end: does it all again. */
export class Replayer {
  world?: World;
  /** It did not turn out the same, or it is a level this page does not know. */
  lost = false;
  private inputs: Input[] = [];
  private polite = 0;
  /** `before` is called ahead of each tick. */
  do(op: Op, before?: (w: World) => void) {
    if (this.lost) return;
    const w = this.world;
    if (typeof op === 'number') {
      if (!w) return;
      for (let i = 0; i < op; i++) {
        before?.(w);
        for (const p of w.players) p.polite = !!(this.polite & (1 << p.slot));
        w.step(this.inputs);
      }
      return;
    }
    if (op[0] === 's') {
      const def = LEVELS.find((d) => d.id === op[1]);
      if (def) this.world = new World(def, op[2], op[3], op[4]);
      else this.lost = true;
    } else if (op[0] === 'l') {
      this.world = new World(lobby, op[1]);
      op[2].forEach(([x, y, vx, vy], i) => Object.assign(this.world!.players[i].body, { x, y, vx, vy }));
    } else if (!w) return;
    else if (op[0] === 'g') this.world = resume(w, op[1]);
    else if (op[0] === 'r') w.respawn();
    else if (op[0] === 'm') Object.assign(w, { mode: op[1] });
    else if (op[0] === 'e') w.players[op[1]]?.react(w, op[2]);
    else if (op[0] === 'i') {
      const [, polite, ...all] = op;
      this.polite = polite;
      this.inputs = all.map(unpack);
    } else if (op[0] === 'h') {
      const mine = where(w);
      this.lost = mine.length !== op[1].length || mine.some((n, i) => Math.abs(n - op[1][i]) > OFF);
    }
  }
}
