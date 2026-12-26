import { overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { GOLD, type Gfx } from '../core/gfx.ts';
import type { Player } from '../core/player.ts';
import { drawHat, POWERS, type Power } from '../core/powers.ts';
import type { World } from '../core/world.ts';

/** A stand with a hat on it. Action puts it on; the one you had stays here instead. x is its middle, y the floor. */
export class Hat extends Entity<{ x: number; y: number; kind: Power; /** Nothing on it yet. */ bare?: boolean }, { has: Power | null }> {
  override state = { has: (this.props.bare ? null : this.props.kind) as Power | null };
  override persistent = true;
  override z = 14;
  /** Somebody in a hat may still want this one. */
  override readonly always = true;
  private pop = 0;

  override poke(reach: Rect, p: Player, w: World) {
    const { x, y } = this.props;
    if ((!this.state.has && !p.power) || !overlaps(reach, { x: x - 16, y: y - 50, w: 32, h: 50 })) return false;
    [p.power, this.state.has] = [this.state.has, p.power];
    this.pop = 1;
    w.emit({ type: 'sound', name: 'hat', x, y });
    w.emit({ type: 'burst', x, y: y - 40, color: GOLD, n: 10 });
    return true;
  }
  override update() { this.pop *= 0.9; }
  override draw(g: Gfx) {
    const { x, y } = this.props, c = g.c, { has } = this.state;
    g.box(x - 13, y - 7, 26, 8, '#b07a56', 3, 2.2); g.box(x - 3, y - 27, 6, 22, '#c98f66', 2, 2.2); g.circle(x, y - 29, 6, '#e0ab80', 2.2);
    if (!has) return;
    const lift = Math.sin(g.time * 3 + x) * 2.5 - this.pop * 14;
    c.save(); c.globalAlpha = 0.35 + Math.sin(g.time * 4) * 0.1; g.circle(x, y - 46 + lift, 25, POWERS[has].glow, 0); c.restore();
    c.save(); c.translate(x, y - 34 + lift); c.scale(1.25, 1.25); drawHat(g, has, g.time); c.restore();
  }
}
