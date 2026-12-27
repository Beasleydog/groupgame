import { Entity } from '../core/entity.ts';
import { GOLD, type Gfx } from '../core/gfx.ts';
import { drawHat, type Power } from '../core/powers.ts';
import type { World } from '../core/world.ts';

/** Coat hooks across a doorway. They have the hat off anybody who walks under, so that everybody has their hands free again. x is the middle, y the floor. */
export class Hook extends Entity<{ x: number; y: number }, { hats: Power[] }> {
  override state = { hats: [] as Power[] };
  override persistent = true;
  override z = 14;
  private swing = 0;
  override update(w: World) {
    this.swing *= 0.96;
    const { x, y } = this.props;
    for (const p of w.players) {
      if (!p.present || !p.power || Math.abs(p.body.cx - x) > 20 || Math.abs(p.body.bottom - y) > 160) continue;
      this.state.hats = [...this.state.hats, p.power]; p.power = null; this.swing = 1;
      w.emit({ type: 'sound', name: 'hat', x, y: y - 100 });
      w.emit({ type: 'burst', x, y: y - 96, color: GOLD, n: 12 });
    }
  }
  override draw(g: Gfx) {
    const { x, y } = this.props, c = g.c, { hats } = this.state, H = 132;
    for (const s of [-1, 1]) g.box(x + s * 62 - 6, y - H, 12, H, '#b07a56', 4, 2.4);
    g.box(x - 76, y - H - 12, 152, 18, '#c98f66', 6, 2.6);
    for (let i = 0; i < 4; i++) {
      const hx = x - 39 + i * 26, kind = hats[i];
      c.save(); c.translate(hx, y - H + 6); c.rotate(Math.sin(g.time * 9 + i) * 0.35 * this.swing);
      c.beginPath(); c.moveTo(0, 0); c.lineTo(0, 9); c.arc(-4, 9, 4, 0, Math.PI * 0.9); c.lineWidth = 3.4; c.strokeStyle = GOLD; c.stroke();
      if (kind) { c.translate(-1, 20); c.scale(0.8, 0.8); drawHat(g, kind, g.time); }
      c.restore();
    }
  }
}
