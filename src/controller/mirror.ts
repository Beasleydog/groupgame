import type { FeedMessage } from '../shared/protocol';
import { Replayer, type Op, type Scene } from '../host/feed';
import { compose, paint } from '../host/share';
import { Renderer } from '../host/renderer';
import { Prize } from '../host/prize';
import { Audio } from '../host/audio';

/** Further behind than this many ticks is not a hiccup, but somebody who just came in. */
const BEHIND = 90;
/** Milliseconds of each frame to spend on catching up. */
const BUDGET = 11;

/**
 * The game on a computer that joined with the code. It gets what everybody pressed, runs the same world as the
 * big screen, and draws it itself: sharp, and only as late as the connection.
 */
export class Mirror {
  private id = 0;
  private next = 0;
  /** Came before the one it should have come after. */
  private early = new Map<number, Op[]>();
  private missing = 0;
  private queue: Op[] = [];
  /** How many ticks are waiting. */
  private waiting = 0;
  /** How many it likes to have waiting. More on a connection that comes in bursts. */
  private cushion = 1;
  private dry = 0;
  private acc = 0;
  private then = 0;
  private frame = 0;
  private replay = new Replayer();
  private scene?: Scene;
  private prize?: Prize;
  private view: Renderer;
  private audio = new Audio();
  constructor(
    private game: HTMLCanvasElement,
    private over: HTMLCanvasElement,
    private on: { ask(id: number): void; ready(): void; lost(): void },
  ) {
    this.view = new Renderer(game, () => [game.clientWidth || 1, game.clientHeight || 1]);
  }
  set sound(on: boolean) {
    this.audio.setVolume(on ? 0.65 : 0);
    if (on) this.audio.unlock();
  }
  /** From the beginning. Also after anything went missing. */
  start() {
    this.replay = new Replayer();
    this.scene = undefined;
    this.queue = [];
    this.early.clear();
    this.waiting = this.next = this.missing = this.acc = 0;
    this.on.ask((this.id = Math.max(Date.now(), this.id + 1)));
    cancelAnimationFrame(this.frame);
    this.then = performance.now();
    this.frame = requestAnimationFrame(this.draw);
  }
  stop() {
    cancelAnimationFrame(this.frame);
    if (this.id) this.on.ask(0);
    this.id = 0;
  }
  receive(text: string) {
    let m: FeedMessage;
    try {
      m = JSON.parse(text);
    } catch {
      return;
    }
    if (!this.id || m.w !== this.id || m.n < this.next || !Array.isArray(m.o)) return;
    this.early.set(m.n, m.o as Op[]);
    for (let ops; (ops = this.early.get(this.next)); this.next++) {
      this.early.delete(this.next);
      for (const op of ops) {
        this.queue.push(op);
        if (typeof op === 'number') this.waiting += op;
      }
    }
    this.missing = this.early.size ? this.missing || performance.now() : 0;
    if (this.dry && this.waiting) {
      // It ran out for a moment, rather than the game standing still.
      if (performance.now() - this.dry < 250) this.cushion = Math.min(12, this.cushion + 1);
      this.dry = 0;
    }
  }
  /** Everything up to and including the next tick. False if there is none. */
  private tick(seen: boolean) {
    for (let op; (op = this.queue.shift()) !== undefined; ) {
      if (typeof op === 'object' && op[0] === 'v') this.show(op[1]);
      else if (typeof op !== 'number') this.replay.do(op);
      else {
        if (op > 1) this.queue.unshift(op - 1);
        this.waiting--;
        this.replay.do(1, seen ? (w) => this.view.before(w) : undefined);
      }
      const w = this.replay.world;
      if (w) for (const e of w.drainEvents())
        if (seen) {
          this.view.event(e, w);
          this.audio.event(e, 'x' in e ? Math.max(-1, Math.min(1, (2 * e.x) / w.level.bounds.right - 1)) : 0);
        }
      if (typeof op === 'number') return true;
    }
    return false;
  }
  private show(s: Scene) {
    const first = !this.scene;
    this.scene = s;
    this.view.outfits = s.outfits;
    this.view.tolls = s.tolls;
    if (s.prize) {
      if (this.prize?.level !== s.prize.level || s.prize.t < 0.1) this.prize = new Prize(s.prize.level, s.prize.n);
      this.prize.sync(s.prize.t, s.prize.by, s.prize.at);
    } else this.prize = undefined;
    if (first) this.on.ready();
  }
  private draw = (now: number) => {
    this.frame = requestAnimationFrame(this.draw);
    const dt = Math.min(0.25, Math.max(0, (now - this.then) / 1000));
    this.then = now;
    if (this.missing && performance.now() - this.missing > 1000) return this.start();
    if (this.waiting > BEHIND) {
      const until = performance.now() + BUDGET;
      while (this.waiting > this.cushion && performance.now() < until) this.tick(false);
      this.acc = 0;
    } else {
      // A little faster or slower than the clock, to keep the cushion as it should be.
      this.cushion = Math.max(1, this.cushion - dt * 0.1);
      this.acc = Math.min(8, this.acc + dt * 60 * Math.max(0.9, Math.min(3, 1 + (this.waiting - this.cushion - 1) * 0.05)));
      while (this.acc >= 1 && this.waiting) {
        this.tick(true);
        this.acc--;
      }
      if (this.acc >= 1) {
        this.acc = 1;
        this.dry ||= performance.now();
      }
      // What comes after the last tick does not wait for the next one: menus stop the clock.
      if (!this.waiting) this.tick(true);
    }
    if (this.replay.lost) {
      this.stop();
      this.on.lost();
      return;
    }
    const w = this.replay.world,
      s = this.scene;
    if (!w || !s || !this.game.clientWidth) return;
    const { over } = this,
      wide = Math.round(over.clientWidth * devicePixelRatio),
      high = Math.round(over.clientHeight * devicePixelRatio);
    if (this.prize) {
      this.prize.t += dt;
      this.prize.draw(over, w, s.names, s.outfits);
      return;
    }
    this.view.draw(w, s.names, Math.min(1, this.acc), dt, (slot) => (s.aloud[w.controls[slot]] ? w.secrets.get(slot) : undefined));
    if (over.width !== wide || over.height !== high) {
      over.width = wide;
      over.height = high;
    }
    const c = over.getContext('2d')!,
      k = wide / 1280;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.clearRect(0, 0, wide, high);
    c.setTransform(k, 0, 0, k, 0, 0);
    paint(c, high / k, w, compose(s, w));
  };
}
