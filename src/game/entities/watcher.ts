import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { DANGER, GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** Seconds the lid trembles before it opens. Everybody gets the same warning. */
export const WAKING = 0.8;
/** Long enough to skid to a stop, not long enough to finish a jump. */
const GRACE = 0.16;

/**
 * A huge eye. While it is shut, run. While it is open, nobody in the zone may move: not walk, not
 * fall, not be shoved by a friend. Being carried is fine, and so is being a statue.
 */
export class Watcher extends Entity<{ x: number; y: number; w: number; h: number; shut: number; open: number; off?: string }> {
  override z = 4;
  private clock = 0;
  private look = { x: 0, y: 0 };
  private lid = 0;
  private seen: number | null = null;
  private last = new Map<number, { x: number; y: number }>();

  get active() { return this.clock >= this.props.shut; }
  /** Seconds until it next opens; 0 while it is open. */
  get left() { return Math.max(0, this.props.shut - this.clock); }

  override update(w: World) {
    const { shut, open, off } = this.props, asleep = !!off && w.signals.test(off);
    const people = w.playersIn(this.props);
    if (asleep || (!people.length && this.clock < shut - WAKING)) this.clock = 0;
    else {
      const before = this.clock;
      this.clock = (this.clock + TICK) % (shut + open);
      const cross = (t: number) => before < t && this.clock >= t;
      if (cross(shut - WAKING)) w.emit({ type: 'sound', name: 'creak', x: this.props.x, y: this.props.y });
      if (cross(shut)) { w.emit({ type: 'sound', name: 'stare', x: this.props.x, y: this.props.y }); for (const p of people) w.emit({ type: 'buzz', player: p.slot, ms: 40 }); }
    }
    const watching = this.active && this.clock > shut + GRACE;
    let worst: { slot: number; d: number } | null = null;
    for (const p of w.players) {
      const b = p.body, was = this.last.get(p.slot);
      this.last.set(p.slot, { x: b.x, y: b.y });
      if (!p.present || !was || !people.includes(p)) continue;
      const d = Math.abs(b.x - was.x - b.carriedX) + Math.abs(b.y - was.y - b.carriedY);
      if (d > (worst?.d ?? 0)) worst = { slot: p.slot, d };
    }
    if (worst) this.seen = worst.slot;
    this.lid += ((this.active ? 1 : this.clock > shut - WAKING ? 0.16 + Math.sin(this.clock * 60) * 0.05 : 0) - this.lid) * (this.active ? 0.5 : 0.25);
    if (watching && worst) {
      const p = w.players[worst.slot];
      w.emit({ type: 'burst', x: p.body.cx, y: p.body.cy, color: DANGER, n: 18 });
      w.kill(p, 'moved');
    }
    const t = this.seen !== null ? w.players[this.seen]?.body : undefined;
    if (t) {
      const dx = t.cx - (this.props.x + this.props.w / 2), dy = t.cy - this.props.y, k = Math.max(1, Math.hypot(dx, dy) / 26);
      this.look.x += (dx / k - this.look.x) * 0.2; this.look.y += (dy / k - this.look.y) * 0.2;
    }
  }
  /** The warning and its timer need to stay visible even in dark rooms. */
  position(w: World) {
    const { x, w: width, y, h } = this.props;
    const people = w.players.filter((p) => p.present && p.body.cx > x && p.body.cx < x + width);
    const at = people.length ? people.reduce((s, p) => s + p.body.cx, 0) / people.length : x + width / 2;
    return { ex: Math.max(x + 90, Math.min(x + width - 90, at)), ey: y + h - 318 };
  }
  override draw(g: Gfx, w: World) {
    const c = g.c, { x, w: width, y, h, off } = this.props, gone = !!off && w.signals.test(off);
    const { ex, ey } = this.position(w), lid = this.lid, R = 74;
    if (this.active && !gone) { c.save(); c.globalAlpha = 0.13; c.fillStyle = DANGER; c.fillRect(x, y, width, h); c.restore(); }
    c.save(); c.translate(ex, ey);
    g.poly([[-R - 22, 0], [-R * 0.4, -R * 0.62], [R * 0.4, -R * 0.62], [R + 22, 0], [R * 0.4, R * 0.62], [-R * 0.4, R * 0.62]], g.theme.ground, 4);
    c.beginPath(); c.ellipse(0, 0, R, Math.max(3, R * 0.56 * lid), 0, 0, 7); c.fillStyle = PAPER; c.fill(); c.lineWidth = 4; c.strokeStyle = INK; c.stroke();
    if (lid > 0.1) {
      c.clip();
      g.circle(this.look.x, this.look.y, 25, this.active ? DANGER : GOLD, 3); g.circle(this.look.x * 1.15, this.look.y * 1.15, 11, INK, 0); g.circle(this.look.x - 7, this.look.y - 8, 5, '#ffffff', 0);
    }
    c.restore();
    if (gone) return;
    // Lashes, and a ring that says how long until it opens.
    const k = this.active ? 1 - (this.clock - this.props.shut) / this.props.open : 1 - this.left / this.props.shut;
    g.box(ex - 50, ey + 62, 100, 12, PAPER, 6, 3); g.box(ex - 48, ey + 64, Math.max(2, 96 * k), 8, this.active ? DANGER : '#7be08a', 4, 0);
  }
}
