import { Entity } from '../core/entity.ts';
import { GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** Becomes the respawn point once every player has reached it, so nobody gets stranded behind. */
export class Checkpoint extends Entity<{ x: number; y: number; w: number }, { touched: number[]; done: boolean }> {
  override state = { touched: [] as number[], done: false };
  override persistent = true;
  override z = 5;
  private raise = 0;

  override update(w: World) {
    const s = this.state, { x, y, w: width } = this.props;
    this.raise += ((s.done ? 1 : s.touched.length / w.n) - this.raise) * 0.12;
    if (s.done || w.phase !== 'play') return;
    for (const p of w.playersIn({ x: x - width / 2, y: y - 260, w: width, h: 260 })) {
      if (!s.touched.includes(p.slot)) s.touched.push(p.slot);
    }
    if (w.players.every((p) => p.exited || s.touched.includes(p.slot))) {
      s.done = true;
      w.saveCheckpoint(x, y);
    }
  }
  override restored() { this.raise = 1; }
  override draw(g: Gfx, w: World) {
    const { x, y } = this.props, h = 110, fy = y - 34 - (h - 40) * this.raise;
    g.box(x - 4, y - h, 8, h, PAPER, 4);
    const wave = Math.sin(g.time * 4) * 4;
    g.poly([[x + 4, fy - 16], [x + 50, fy - 4 + wave], [x + 4, fy + 12]], this.state.done ? GOLD : '#b9b4c6');
    if (!this.state.done && this.state.touched.length) g.text(`${this.state.touched.length}/${w.n}`, x, y - h - 18, 20, INK);
  }
}
