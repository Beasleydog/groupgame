import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { DANGER, INK, PAPER, type Gfx } from '../core/gfx.ts';
import { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';

/**
 * A big trampoline that adds people up. Whoever lands within a moment of each other is thrown up
 * together, and the height depends on how many that was. All `need` of them reach `lift` px.
 */
export class Drum extends Entity<{ x: number; y: number; w: number; need: number; lift: number }> {
  override z = 20;
  readonly skin = this.body({ x: this.props.x, y: this.props.y, w: this.props.w, h: 30 });
  private standing = new Set<number>();
  private flying = new Set<number>();
  private landed = new Set<number>();
  private window = 0;
  private dent = 0;
  private last = 0;
  private lastAt = -9;

  /** Enough speed to rise h px. */
  static speed(h: number) { return Math.sqrt(2 * 2400 * h) + 20; }

  override update(w: World) {
    const { need, lift } = this.props;
    this.dent *= 0.9;
    const on = new Set<number>();
    for (const b of w.physics.loadOn(this.skin)) if (b.owner instanceof Player) on.add(b.owner.slot);
    // Only a landing somebody jumped for counts. Otherwise one hop would bounce for ever.
    for (const s of on) if (!this.standing.has(s) && this.flying.has(s) && w.time - w.players[s].jumpedAt < 1.3) {
      if (!this.landed.size) this.window = 0.2;
      this.landed.add(s);
    }
    this.standing = on;
    this.flying = new Set(w.players.filter((p) => p.present && !p.grounded).map((p) => p.slot));
    if (!this.landed.size) return;
    this.window -= TICK;
    if (this.window > 0) return;
    const hit = [...this.landed].filter((s) => on.has(s)), k = Math.min(1, hit.length / need);
    this.landed.clear();
    if (!hit.length) return;
    this.last = hit.length; this.lastAt = w.time; this.dent = 0.4 + 0.6 * k;
    // Alone it is a normal hop. It only gets silly near the full group.
    const h = 90 + (lift - 90) * k ** 2.2;
    for (const s of hit) { w.players[s].launch(w.players[s].body.vx, -Drum.speed(h)); if (k === 1) w.emit({ type: 'buzz', player: s, ms: 60 }); }
    w.emit({ type: 'sound', name: 'drum', x: this.skin.cx, y: this.skin.y });
    if (k === 1) { w.emit({ type: 'shake', amount: 6 }); w.emit({ type: 'burst', x: this.skin.cx, y: this.skin.y, color: PAPER, n: 18 }); }
  }
  override draw(g: Gfx, w: World) {
    const { x, y, w: width, need } = this.props, d = this.dent * 13;
    g.box(x + 5, y + 6, width - 10, 34, DANGER, 8);
    g.c.fillStyle = INK;
    for (let i = x + 22; i < x + width - 16; i += 28) g.poly([[i, y + 14], [i + 9, y + 34], [i - 9, y + 34]], '#ffd43d', 2);
    const c = g.c;
    c.beginPath(); c.moveTo(x + 4, y); c.quadraticCurveTo(x + width / 2, y + d * 2, x + width - 4, y); c.lineTo(x + width - 4, y + 11);
    c.quadraticCurveTo(x + width / 2, y + 11 + d * 2, x + 4, y + 11); c.closePath();
    c.fillStyle = PAPER; c.fill(); c.lineWidth = 3; c.strokeStyle = INK; c.stroke();
    if (w.time - this.lastAt < 1.1) g.count(this.last, need, x + width / 2, y - 130);
  }
}
