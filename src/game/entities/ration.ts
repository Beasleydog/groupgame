import { Entity } from '../core/entity.ts';
import { DANGER, GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/**
 * The group shares this many jumps, and that is all there is. The one who uses a jump that is not
 * there takes everybody down, by name.
 */
export class Ration extends Entity<{ x: number; y: number; w: number; h: number; jumps: number; /** The jumps are each person's own, not the group's. */ each?: boolean; off?: string }> {
  override z = 5;
  used = 0;
  private spent = new Map<number, number>();
  leftFor(slot: number) { return this.props.each ? this.props.jumps - (this.spent.get(slot) ?? 0) : this.left; }
  private pop = 0;
  get left() { return this.props.jumps - this.used; }

  override update(w: World) {
    this.pop *= 0.88;
    if (this.props.off && w.signals.test(this.props.off)) return;
    for (const p of w.playersIn(this.props)) {
      if (p.jumpedAt !== w.time) continue;
      this.used++; this.pop = 1;
      this.spent.set(p.slot, (this.spent.get(p.slot) ?? 0) + 1);
      const left = this.leftFor(p.slot);
      w.emit({ type: 'sound', name: left > 0 ? 'tick' : 'wrong', x: p.body.cx, y: p.body.cy });
      if (left < 0) { w.kill(p, this.props.each ? 'was out of jumps' : 'used a jump we did not have'); return; }
    }
  }
  override draw(g: Gfx, w: World) {
    const { x, y, w: width, h, jumps, off } = this.props, c = g.c, done = !!off && w.signals.test(off);
    c.save(); c.globalAlpha = 0.16; c.fillStyle = PAPER; c.fillRect(x, y, width, h); c.restore();
    c.save(); c.setLineDash([10, 12]); c.lineWidth = 4; c.strokeStyle = PAPER;
    for (const lx of [x, x + width]) { c.beginPath(); c.moveTo(lx, y); c.lineTo(lx, y + h); c.stroke(); }
    c.restore();
    if (done) return;
    if (this.props.each) {
      for (const p of w.players) if (p.present && p.body.cx > x && p.body.cx < x + width) {
        for (let i = 0; i < jumps; i++) { const bx = p.body.cx + (i - (jumps - 1) / 2) * 17, by = p.body.y - 26; g.poly([[bx - 7, by + 6], [bx, by - 7], [bx + 7, by + 6]], i < this.leftFor(p.slot) ? GOLD : '#00000033', 2.5); }
      }
      return;
    }
    // The counter follows the group, because it is all anyone will be looking at.
    const near = w.players.filter((p) => p.present && p.body.cx > x && p.body.cx < x + width);
    const at = near.length ? near.reduce((s, p) => s + p.body.cx, 0) / near.length : x + 130;
    const row = Math.min(jumps, 10), wide = Math.max(110, row * 26 + 26), cx = Math.max(x + wide / 2 + 8, Math.min(x + width - wide / 2 - 8, at)), cy = y + h - 292;
    c.save(); c.translate(cx, cy); c.scale(1 + this.pop * 0.18, 1 + this.pop * 0.18);
    g.box(-wide / 2, -34, wide, 68, this.left <= 0 ? DANGER : PAPER, 14, 4);
    g.text(this.left === 1 ? '1 jump left' : `${Math.max(0, this.left)} jumps left`, 0, -14, 19, this.left <= 0 ? '#ffffff' : INK);
    for (let i = 0; i < row; i++) { const bx = (i - (row - 1) / 2) * 26; g.poly([[bx - 8, 20], [bx, 4], [bx + 8, 20]], i < this.left ? GOLD : '#00000022', i < this.left ? 2.5 : 0); }
    c.restore();
  }
}
