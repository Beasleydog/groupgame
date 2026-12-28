import { apart, overlaps, type Body } from '../core/body.ts';
import { TICK } from '../core/constants.ts';
import { Entity } from '../core/entity.ts';
import { INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';
import { Ball } from './ball.ts';
import { Box } from './box.ts';

const LOOSE = [Ball, Box];

export interface PortalProps {
  /** Center-bottom of the portal pad/arch. */
  x: number; y: number;
  /** Shared pair identifier linking two portals. */
  pair: string;
  /** 'floor' = 72x16 glowing floor pad; 'wall' = 28x96 vertical warp arch. */
  kind?: 'wall' | 'floor';
  /** Optional signal expression powering this portal; always powered when omitted. */
  when?: string;
  /** If true, this portal only receives warped objects and never triggers outgoing warps. */
  receiveOnly?: boolean;
  /** Optional fixed exit horizontal/vertical velocities; otherwise preserves incoming velocity. */
  exitVx?: number; exitVy?: number;
  /** Neon accent color (default cyan '#38d9a9'). */
  color?: string;
  /** Filter which objects can enter ('all' default, 'cargo' = Box/Ball only, 'player' = players only). */
  accepts?: 'all' | 'cargo' | 'player';
}

/**
 * Paired linked warp pads/arches that teleport players, crates, and beach balls across rooms
 * or parallel dimensions. Both endpoints must be powered to activate.
 */
export class Portal extends Entity<PortalProps> {
  override z = 18;
  private partner: Portal | null = null;
  private cool = new Map<Body, number>();
  private flash = 0;
  private active = !this.props.when;

  override init(w: World) {
    this.partner = w.entities.find((e): e is Portal => e instanceof Portal && e !== this && e.props.pair === this.props.pair) ?? null;
  }

  private powered(w: World) {
    return !this.props.when || w.signals.test(this.props.when);
  }

  private triggerRect() {
    const { x, y, kind = 'floor' } = this.props;
    return kind === 'wall'
      ? { x: x - 14, y: y - 96, w: 28, h: 96 }
      : { x: x - 36, y: y - 16, w: 72, h: 16 };
  }

  private placeAt(b: Body, dst: Portal) {
    const { x, y, kind = 'floor' } = dst.props;
    b.dim = dst.dim ?? b.dim;
    b.rx = b.ry = 0;
    if (kind === 'wall') {
      b.x = Math.round(x - b.w / 2);
      b.y = Math.round(y - 48 - b.h / 2);
    } else {
      b.x = Math.round(x - b.w / 2);
      b.y = Math.round(y - b.h - 4);
    }
  }

  private markCool(b: Body, dst: Portal) {
    this.cool.set(b, 0.55);
    dst.cool.set(b, 0.55);
    this.flash = dst.flash = 1;
  }

  override update(w: World) {
    this.flash *= 0.86;
    for (const [b, t] of this.cool) {
      if (t <= TICK) this.cool.delete(b);
      else this.cool.set(b, t - TICK);
    }
    const dst = this.partner;
    this.active = this.powered(w) && !!dst && dst.powered(w);
    if (!this.active || !dst || this.props.receiveOnly) return;

    const area = this.triggerRect();
    const { accepts = 'all', color = '#38d9a9' } = this.props;

    if (accepts !== 'cargo') {
      for (const p of w.players) {
        if (!p.present || p.heldBy || apart(p.body, this) || this.cool.has(p.body) || !overlaps(p.body, area)) continue;
        const { vx, vy } = p.body;
        this.placeAt(p.body, dst);
        p.body.vx = dst.props.exitVx ?? vx;
        p.body.vy = dst.props.exitVy ?? vy;
        p.grounded = false;
        this.markCool(p.body, dst);
        w.emit({ type: 'sound', name: 'swap', x: this.props.x, y: this.props.y });
        w.emit({ type: 'burst', x: this.props.x, y: this.props.y - 20, color, n: 10 });
        w.emit({ type: 'burst', x: dst.props.x, y: dst.props.y - 20, color: dst.props.color ?? color, n: 10 });
        w.emit({ type: 'buzz', player: p.slot, ms: 40 });
      }
    }

    if (accepts !== 'player') {
      for (const e of w.of<Ball | Box>(LOOSE)) {
        if (e instanceof Box) {
          const b = e.crate;
          if (apart(b, this) || this.cool.has(b) || !overlaps(b, area)) continue;
          e.dim = dst.dim;
          this.placeAt(b, dst);
          b.vx = dst.props.exitVx ?? 0;
          b.vy = dst.props.exitVy ?? 0;
          this.markCool(b, dst);
          w.emit({ type: 'sound', name: 'swap', x: this.props.x, y: this.props.y });
          w.emit({ type: 'burst', x: this.props.x, y: this.props.y - 24, color, n: 10 });
          w.emit({ type: 'burst', x: dst.props.x, y: dst.props.y - 24, color: dst.props.color ?? color, n: 10 });
        } else if (e instanceof Ball && e.state.out) {
          const b = e.skin;
          if (apart(b, this) || this.cool.has(b) || !overlaps(b, area)) continue;
          const { vx, vy } = b;
          e.dim = dst.dim;
          this.placeAt(b, dst);
          b.vx = dst.props.exitVx ?? vx;
          b.vy = dst.props.exitVy ?? vy;
          e.boost(b.vy);
          this.markCool(b, dst);
          w.emit({ type: 'sound', name: 'swap', x: this.props.x, y: this.props.y });
          w.emit({ type: 'burst', x: this.props.x, y: this.props.y - 24, color, n: 10 });
          w.emit({ type: 'burst', x: dst.props.x, y: dst.props.y - 24, color: dst.props.color ?? color, n: 10 });
        }
      }
    }
  }

  override draw(g: Gfx) {
    const { x, y, kind = 'floor', color = '#38d9a9' } = this.props, c = g.c;
    const pulse = 0.5 + 0.5 * Math.sin(g.time * 6);
    if (kind === 'wall') {
      const cy = y - 48;
      if (!this.active) {
        c.save(); c.globalAlpha = 0.45; c.strokeStyle = '#8b879e'; c.lineWidth = 3; c.setLineDash([7, 6]);
        c.beginPath(); c.ellipse(x, cy, 12, 44, 0, 0, Math.PI * 2); c.stroke(); c.restore();
        return;
      }
      c.save();
      c.globalAlpha = 0.28 + 0.22 * pulse + 0.35 * this.flash;
      c.fillStyle = color;
      c.beginPath(); c.ellipse(x, cy, 17, 48, 0, 0, Math.PI * 2); c.fill();
      c.globalAlpha = 0.95;
      c.strokeStyle = color; c.lineWidth = 4;
      c.beginPath(); c.ellipse(x, cy, 11, 42, 0, 0, Math.PI * 2); c.stroke();
      c.strokeStyle = PAPER; c.lineWidth = 2;
      c.beginPath(); c.ellipse(x, cy, 6, 30 + pulse * 4, 0, 0, Math.PI * 2); c.stroke();
      c.restore();
      return;
    }
    // Floor pad
    const tint = this.active ? color : '#8b879e';
    g.box(x - 36, y - 10, 72, 12, INK, 5, 0);
    g.box(x - 32, y - 8, 64, 8, tint, 4, 1.8);
    if (!this.active) return;
    c.save();
    c.globalAlpha = 0.25 + 0.2 * pulse + 0.35 * this.flash;
    c.fillStyle = color;
    c.beginPath(); c.ellipse(x, y - 12, 30, 8 + pulse * 3, 0, 0, Math.PI * 2); c.fill();
    c.strokeStyle = PAPER; c.lineWidth = 2;
    c.beginPath(); c.ellipse(x, y - 11, 20, 4, 0, 0, Math.PI * 2); c.stroke();
    c.restore();
  }
}
