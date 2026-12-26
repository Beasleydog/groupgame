import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, PAPER, type Gfx } from '../core/gfx.ts';
import { face } from '../core/faces.ts';
import { REACTIONS } from '../core/reactions.ts';
import type { World } from '../core/world.ts';

const TILES = ['#ff6f91', '#38c6c0', '#ffc531', '#b06bff'];

/**
 * Wants everybody doing the same reaction at once, `rounds` times over. The screen above says which
 * one; with `secret` it is blank, and only one phone knows, so that person has to act it out.
 */
export class DanceFloor extends Entity<{ x: number; y: number; w: number; rounds: number; emits: string; secret?: boolean }, { done: boolean }> {
  override state = { done: false };
  override persistent = true;
  override z = 23;
  steps: number[] = [];
  at = 0;
  have = 0;
  /** Whoever knows this round's move. */
  dancer = 0;
  private flash = 0;

  override init(w: World) {
    this.steps = [];
    while (this.steps.length < this.props.rounds) {
      // The first four: every kind of controller has those.
      const k = w.rng.int(4);
      if (k !== this.steps[this.steps.length - 1]) this.steps.push(k);
    }
    this.dancer = w.rng.int(w.n);
  }
  get wants() { return this.steps[this.at]; }

  override update(w: World) {
    const { x, y, w: width, emits, secret } = this.props;
    this.flash = Math.max(0, this.flash - TICK * 1.6);
    if (this.state.done) { w.signals.emit(emits); return; }
    const on = w.playersIn({ x, y: y - 200, w: width, h: 200 });
    this.have = on.filter((p) => p.emote?.id === this.wants).length;
    if (secret) {
      w.secrets.clear();
      if (on.length) w.secrets.set(this.dancer, `Everyone must copy you: ${REACTIONS[this.wants].label}`);
    }
    if (this.have < w.n) return;
    this.flash = 1; this.at++; this.dancer = (this.dancer + 1) % w.n;
    for (const p of w.players) p.emote = null;
    w.emit({ type: 'burst', x: x + width / 2, y: y - 120, color: TILES[this.at % 4], n: 26 });
    this.state.done = this.at >= this.steps.length;
    if (this.state.done) w.secrets.clear();
    w.emit({ type: 'sound', name: this.state.done ? 'unlock' : 'rune', x: x + width / 2, y });
  }
  override draw(g: Gfx, w: World) {
    const { x, y, w: width, secret } = this.props, c = g.c, n = Math.round(width / 40), tile = width / n, cx = x + width / 2;
    for (let i = 0; i < n; i++) {
      const lit = (i + Math.floor(g.time * 2.4)) % 4;
      c.globalAlpha = this.state.done ? 0.9 : 0.35 + 0.45 * Math.abs(Math.sin(g.time * 3.8 + i * 2.1));
      g.box(x + i * tile, y, tile, 12, TILES[lit], 3, 2.5);
    }
    c.globalAlpha = 1;
    const sy = y - 200;
    g.box(cx - 3, sy - 260, 6, 230, INK, 0, 0);
    g.box(cx - 58, sy - 46, 116, 92, INK, 14, 0);
    g.box(cx - 50, sy - 38, 100, 76, this.flash > 0 || this.state.done ? '#7be08a' : PAPER, 9, 0);
    if (this.state.done) g.text('♪', cx, sy + 2, 54);
    else {
      if (secret) g.text('?', cx, sy - 4, 48); else face(g, this.wants, cx, sy - 6, 23, g.time);
      for (let i = 0; i < this.steps.length; i++) g.circle(cx + (i - (this.steps.length - 1) / 2) * 13, sy + 29, 4, i < this.at ? '#7be08a' : '#cfc6b4', 1.5);
      if (this.have) g.count(this.have, w.n, cx, sy + 66);
    }
  }
}
