import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { INK, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

/** From the first jump to the flip. Anyone else who jumps by then is part of the same jump. */
export const FLIP_DELAY = 0.22;
const DEAF = 0.16;

/** Collect distinct jumps inside the area, then swap once. Towers only need one vote. */
export class Flipper extends Entity<{ x: number; y: number; w: number; h: number; need?: number; emits: string }> {
  override z = 1;
  on = false;
  private fuse = 0;
  private deaf = 0;
  private flash = 0;
  readonly voted = new Set<number>();
  /** A flip is coming; the ground shakes. */
  get due() { return this.fuse > 0; }

  override update(w: World) {
    this.deaf -= TICK; this.flash *= 0.9;
    if (this.fuse > 0) {
      this.fuse -= TICK;
      if (this.fuse <= 0) {
        this.on = !this.on; this.deaf = DEAF; this.flash = 1;
        w.emit({ type: 'sound', name: 'flip', x: this.props.x + this.props.w / 2, y: this.props.y });
      }
    } else if (this.deaf <= 0) {
      for (const p of w.playersIn(this.props)) if (p.jumpedAt === w.time) this.voted.add(p.slot);
      if (this.voted.size >= (this.props.need ?? 1)) {
        this.voted.clear();
        this.fuse = FLIP_DELAY;
      }
    }
    if (this.on) w.signals.emit(this.props.emits);
  }
  override draw(g: Gfx, world: World) {
    if (this.props.need && !this.due && this.deaf <= 0) {
      const inside = world.players.filter(p => p.present && (this.dim === undefined || this.dim === p.body.dim)
        && p.body.cx >= this.props.x && p.body.cx < this.props.x + this.props.w
        && p.body.bottom >= this.props.y && p.body.y < this.props.y + this.props.h);
      for (const p of inside) if (!this.voted.has(p.slot)) {
        const x = p.body.cx, y = p.body.y - 22;
        g.poly([[x - 8, y + 6], [x, y - 5], [x + 8, y + 6]], '#ffc531', 2);
      }
      if (inside.length) g.count(this.voted.size, this.props.need, inside[0].body.cx, inside[0].body.y - 66);
    }
    if (this.flash < 0.03) return;
    const { x, y, w, h } = this.props;
    g.c.save(); g.c.globalAlpha = this.flash * 0.22; g.c.fillStyle = '#ffffff'; g.c.fillRect(x, y, w, h); g.c.restore();
  }
}

const LOOK = ['#ff6f91', '#38c6c0'];

/** Ground that exists only while `when` holds. Pink and teal take turns. */
export class FlipBlock extends Entity<{ x: number; y: number; w: number; h: number; when: string; tone: 0 | 1; oneWay?: boolean }> {
  override z = 21;
  readonly slab = this.body(this.props);
  private wobble = false;
  private flipper?: Flipper;
  override init(w: World) {
    const mine = this.props.when.replace('!', '').trim();
    this.flipper = w.entities.find((e): e is Flipper => e instanceof Flipper && e.props.emits === mine);
    this.slab.active = w.signals.test(this.props.when);
  }
  override move(w: World) {
    this.slab.active = w.signals.test(this.props.when);
    this.wobble = !!this.flipper?.due;
  }
  override draw(g: Gfx) {
    const { x, y, w, h, tone } = this.props, c = g.c, on = this.slab.active, j = this.wobble && on ? Math.sin(g.time * 80) * 2 : 0;
    if (on) {
      g.box(x + j, y, w, h, LOOK[tone], 6);
      c.fillStyle = INK;
      for (let i = x + 20; i < x + w - 12; i += 40) {
        c.beginPath();
        if (tone) c.rect(i - 4 + j, y + h / 2 - 4, 8, 8); else c.arc(i + j, y + h / 2, 4.5, 0, 7);
        c.fill();
      }
      return;
    }
    c.save(); c.globalAlpha = 0.75; c.setLineDash([9, 9]); c.lineWidth = 3; c.strokeStyle = LOOK[tone];
    c.beginPath(); c.roundRect(x + 2, y + 2, w - 4, h - 4, 6); c.stroke(); c.restore();
  }
}
