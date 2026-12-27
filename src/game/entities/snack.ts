import { overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { PAPER, type Gfx } from '../core/gfx.ts';
import type { Player } from '../core/player.ts';
import { drawSnack, eat, SNACKS, type Snack } from '../core/snacks.ts';
import type { World } from '../core/world.ts';

/** A plate of something. Action eats it, and another one is served a few seconds later. x is its middle, y the floor. */
export class Plate extends Entity<{ x: number; y: number; kind: Snack; /** Seconds until the next helping. */ every?: number; /** A bigger helping lasts longer. */ seconds?: number }> {
  override z = 14;
  override readonly always = true;
  /** Seconds until there is something on it. */
  empty = 0;
  override poke(reach: Rect, p: Player, w: World) {
    const { x, y, kind, every = 4, seconds } = this.props;
    if (this.empty || !overlaps(reach, { x: x - 18, y: y - 44, w: 36, h: 44 }) || !eat(p, kind, w, seconds)) return false;
    this.empty = every;
    return true;
  }
  override update() { this.empty = Math.max(0, this.empty - TICK); }
  override draw(g: Gfx) {
    const { x, y, kind } = this.props, c = g.c, s = SNACKS[kind], hop = Math.abs(Math.sin(g.time * 3 + x)) * 4;
    g.box(x - 5, y - 17, 10, 17, '#c98f66', 3, 2.2); g.box(x - 25, y - 22, 50, 7, PAPER, 4, 2.4);
    if (this.empty) { c.beginPath(); c.arc(x, y - 36, 9, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * (1 - this.empty / (this.props.every ?? 4))); c.lineWidth = 4; c.strokeStyle = s.color; c.stroke(); return; }
    c.save(); c.translate(x, y - 24 - hop); drawSnack(g, kind, g.time); c.restore();
  }
}
