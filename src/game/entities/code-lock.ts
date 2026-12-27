import { apart, type Dim } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { DANGER, GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

export const RUNES = ['▲', '●', '■', '★'];
const TINT = ['#ff6f91', '#38c6c0', '#7c8cff', '#ffa51f'];
export const RUNE_W = 52;
const ordinal = (i: number) => ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][i] ?? `${i + 1}th`;

export function rune(g: Gfx, i: number, x: number, y: number, r: number, line = 2.5) {
  const c = TINT[i];
  if (i === 0) g.poly([[x, y - r], [x + r, y + r * 0.8], [x - r, y + r * 0.8]], c, line);
  else if (i === 1) g.circle(x, y, r * 0.92, c, line);
  else if (i === 2) g.box(x - r * 0.85, y - r * 0.85, r * 1.7, r * 1.7, c, 3, line);
  else g.poly(Array.from({ length: 10 }, (_, k): [number, number] => { const a = -Math.PI / 2 + (k * Math.PI) / 5, q = k % 2 ? r * 0.48 : r * 1.1; return [x + Math.cos(a) * q, y + Math.sin(a) * q]; }), c, line);
}

/**
 * Four blocks to headbutt in the right order. Nobody knows the order: each person is told one step
 * of it, on their own phone, so the only way through is for everyone to talk.
 * xs are the blocks' left edges; y is the bottom of the blocks.
 */
export class CodeLock extends Entity<{ xs: number[]; y: number; /** Optional per-block bottom Ys (defaults to `y`). */ ys?: number[]; /** Optional status panel Y (defaults to `y - 108`). */ panelY?: number; zone: { x: number; w: number }; length: number; emits: string; /** Which dimension each block is in, if they are split up. */ dims?: Dim[] }, { done: boolean }> {
  override state = { done: false };
  override persistent = true;
  override z = 22;
  readonly blocks = this.props.xs.map((x, i) => this.body({ x, y: (this.props.ys?.[i] ?? this.props.y) - 44, w: RUNE_W, h: 44 }));
  code: number[] = [];
  at = 0;
  armed = false;
  private bump = [0, 0, 0, 0];
  private wrongAt = -9;

  override init(w: World) {
    this.blocks.forEach((b, i) => { b.dim = this.props.dims?.[i]; });
    this.code = [];
    // Never the same twice running: it would look like a mistake when somebody hits it.
    while (this.code.length < this.props.length) { const k = w.rng.int(4); if (k !== this.code[this.code.length - 1]) this.code.push(k); }
  }
  override update(w: World) {
    this.bump = this.bump.map((b) => b * 0.8);
    const { zone, y, emits } = this.props;
    if (this.state.done) { w.signals.emit(emits); return; }
    const near = w.players.some((p) => p.present && p.body.cx > zone.x && p.body.cx < zone.x + zone.w);
    const caller = w.players[this.at % w.n];
    if (near && !this.armed && caller.input.actionPressed) {
      this.armed = true;
      w.emit({ type: 'sound', name: 'press', x: caller.body.cx, y });
    }
    if (near) {
      if (!this.armed) w.caller = caller.slot;
      for (const p of w.players) {
        const mine = this.code.map((k, i) => ({ k, i })).filter(({ i }) => i % w.n === p.slot);
        w.secrets.set(p.slot, (w.caller === p.slot ? 'Action! ' : '') + mine.map(({ k, i }) => `${ordinal(i)} ${RUNES[k]}`).join('   '));
      }
    }
    if (!this.armed) return;
    this.blocks.forEach((b, i) => {
      if (!this.armed) return;
      const hit = w.players.find((p) => p.present && !apart(p.body, b) && p.body.y === b.bottom && p.body.x < b.right && p.body.right > b.x && w.time - p.jumpedAt < 0.4 && !p.grounded
        && Math.min(p.body.right, b.right) - Math.max(p.body.x, b.x) > PART);
      if (!hit || this.bump[i] > 0.05) return;
      this.bump[i] = 1;
      this.armed = false;
      if (this.code[this.at] === i) {
        this.at++;
        w.emit({ type: 'sound', name: 'rune', x: b.cx, y }); w.emit({ type: 'burst', x: b.cx, y: b.y, color: TINT[i], n: 8 });
        if (this.at === this.code.length) {
          this.state.done = true; w.secrets.clear();
          w.emit({ type: 'sound', name: 'unlock', x: b.cx, y });
          w.emit({ type: 'burst', x: zone.x + zone.w / 2, y: y - 90, color: GOLD, n: 30 });
        }
      } else {
        this.at = 0; this.wrongAt = w.time;
        w.emit({ type: 'sound', name: 'wrong', x: b.cx, y }); w.emit({ type: 'shake', amount: 5 });
      }
    });
  }
  override draw(g: Gfx, w: World) {
    const bad = w.time - this.wrongAt < 0.6;
    this.blocks.forEach((b, i) => {
      if (apart(b, g)) return;
      const up = this.bump[i] * -9;
      g.box(b.x, b.y + up, b.w, b.h, this.state.done ? '#b6f3bf' : PAPER, 9, 3.5);
      rune(g, i, b.cx, b.cy + up, 13);
    });
    const { zone, y, panelY } = this.props, n = this.code.length, cx = zone.x + zone.w / 2, py = panelY ?? y - 108;
    g.box(cx - n * 17 - 10, py - 20, n * 34 + 20, 40, bad ? DANGER : INK, 12, 0);
    for (let i = 0; i < n; i++) {
      const x = cx + (i - (n - 1) / 2) * 34;
      if (i < this.at) rune(g, this.code[i], x, py, 10, 0);
      else g.circle(x, py, 5, i === this.at ? (this.armed ? '#7be08a' : GOLD) : '#6f6888', 0);
    }
  }
}
/** A grazed corner is not a headbutt. */
const PART = 9;
