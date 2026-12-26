import { Entity } from '../core/entity.ts';
import { INK, TEAM, type Gfx } from '../core/gfx.ts';
import { Player, type Team } from '../core/player.ts';
import type { World } from '../core/world.ts';

/**
 * Real for one team, thin air for the other. A platform one half can stand on, or a wall that only
 * stops one half. Somebody of the other team can still ride across on a friend's head.
 */
export class TeamBlock extends Entity<{ x: number; y: number; w: number; h: number; team: Team; off?: string }> {
  override z = 21;
  readonly slab = this.body(this.props);
  override init() {
    this.slab.ghostTo = (o) => o.owner instanceof Player && o.owner.team !== this.props.team;
  }
  override update(w: World) {
    if (this.props.off) this.slab.active = !w.signals.test(this.props.off);
  }
  override draw(g: Gfx) {
    const { x, y, w, h, team } = this.props, c = g.c;
    c.save();
    if (!this.slab.active) c.globalAlpha = 0.18;
    c.beginPath(); c.roundRect(x, y, w, h, 7);
    c.save(); c.globalAlpha *= 0.62; c.fillStyle = TEAM[team]; c.fill(); c.restore();
    c.lineWidth = 3; c.strokeStyle = INK; c.setLineDash([12, 7]); c.stroke(); c.setLineDash([]);
    const tall = h > w, long = tall ? h : w, step = Math.max(44, long / Math.max(1, Math.round(long / 80)));
    for (let d = step / 2; d < long; d += step) g.emblem(team, tall ? x + w / 2 : x + d, tall ? y + d : y + h / 2, Math.min(11, Math.min(w, h) * 0.42), 1.5);
    c.restore();
  }
}
