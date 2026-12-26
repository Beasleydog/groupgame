import { Entity } from '../core/entity.ts';
import { GOLD, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** A marked crossing. Each sun can escort one moon, in either stacking order or in front. */
export class Escort extends Entity<{ x: number; y: number; mode: 'ride' | 'cover' | 'lead' }> {
  override z = 12;
  private partners = new Map<number, number>();

  override update(w: World) {
    const { x, mode } = this.props;
    const crossed = new Set(this.partners.values());
    for (const p of w.players) {
      if (!p.present || p.team !== 1 || this.partners.has(p.slot) || p.body.cx < x || p.body.cx > x + 40) continue;
      const sun = w.players.find(s => {
        if (!s.present || s.team !== 0 || crossed.has(s.slot)) return false;
        if (mode === 'lead') return s.body.cx > p.body.cx;
        const top = mode === 'ride' ? p : s, base = top === p ? s : p;
        return Math.abs(top.body.cx - base.body.cx) < 30 && Math.abs(top.body.bottom - base.body.y) < 10;
      });
      if (!sun) { w.kill(p, mode === 'lead' ? 'needed another sun ahead' : 'needed a sun of their own'); return; }
      this.partners.set(p.slot, sun.slot);
      crossed.add(sun.slot);
    }
  }

  override draw(g: Gfx, w: World) {
    const { x, y } = this.props;
    if (this.partners.size >= Math.floor(w.n / 2)) return;
    const c = g.c;
    c.save(); c.strokeStyle = GOLD; c.lineWidth = 3; c.setLineDash([6, 8]);
    c.beginPath(); c.moveTo(x, y); c.lineTo(x, y - 106); c.stroke(); c.restore();
    g.emblem(0, x - 17, y - 122, 14);
    g.emblem(1, x + 17, y - 122, 14);
    g.count(this.partners.size, Math.floor(w.n / 2), x, y - 163);
  }
}
