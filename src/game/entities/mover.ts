import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { Player } from '../core/player.ts';
import { INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

export interface MoverProps {
  x: number; y: number; w: number; h: number;
  /** Where it goes, relative to where it starts. */
  dx?: number; dy?: number;
  /** Goes while this signal expression is true, comes back when it is not. */
  when?: string;
  /** Goes while at least this many people ride it. */
  riders?: number;
  /** With `riders`: once full it finishes the trip, and only comes back when it has been empty for a while. */
  trip?: boolean;
  /** Shuttles back and forth, waiting this many seconds at each end. */
  loop?: number;
  speed?: number;
  returnSpeed?: number;
  /** Once it starts it finishes, and stays there. */
  stay?: boolean;
  /** Kills people it squashes. Without this it waits for them to move. */
  crush?: boolean;
  /** Slides out from under people instead of carrying them along. */
  slick?: boolean;
  look?: 'gate' | 'platform' | 'floor' | 'wall';
}

/** A solid that travels between two places: doors, lifts, bridges, trapdoors and crushers. */
export class Mover extends Entity<MoverProps, { gone: boolean }> {
  override state = { gone: false };
  override persistent = this.props.stay ?? false;
  override z = 20;
  readonly crush = this.props.crush ?? false;
  readonly slab = this.body({ x: this.props.x, y: this.props.y, w: this.props.w, h: this.props.h });
  have = 0;
  private forward = true;
  private wait = this.props.loop ?? 0;
  private wasGoing = false;
  private onTrip = false;
  // After the first full boarding, an empty return is a rescue trip.
  private rescue = false;
  private empty = 0;

  private get goal() {
    const p = this.props;
    return { x: Math.round(p.x + (p.dx ?? 0)), y: Math.round(p.y + (p.dy ?? 0)) };
  }
  override init() { this.slab.slick = this.props.slick ?? false; }
  override restored() { if (this.state.gone) { this.slab.x = this.goal.x; this.slab.y = this.goal.y; } }

  override move(w: World) {
    const p = this.props, b = this.slab;
    if (p.riders) this.have = [...w.physics.loadOn(b)].filter((o) => o.owner instanceof Player).length;
    let going: boolean;
    if (p.loop !== undefined) {
      const g = this.forward ? this.goal : p;
      if (b.x === Math.round(g.x) && b.y === Math.round(g.y)) {
        this.wait -= TICK;
        if (this.wait <= 0) { this.forward = !this.forward; this.wait = p.loop; }
      }
      going = this.forward && (!p.when || w.signals.test(p.when));
      if (p.when && !w.signals.test(p.when)) return;
    } else {
      going = (p.when ? w.signals.test(p.when) : true) && (p.riders ? this.have >= (this.rescue ? 1 : p.riders) : true);
      if (p.trip) {
        this.empty = this.have ? 0 : this.empty + TICK;
        if (going) this.onTrip = true;
        else if (this.onTrip && this.empty > 1.5) {
          this.onTrip = false;
          this.rescue = true;
        }
        going = this.onTrip;
      }
      if (p.stay) { if (going) this.state.gone = true; going = this.state.gone; }
    }
    if (going !== this.wasGoing) {
      this.wasGoing = going;
      if (p.look !== 'platform') w.emit({ type: 'sound', name: 'gate', x: b.cx, y: b.cy });
      // If somebody opened the floor under you, that is on them.
      const by = going && p.when ? w.culprit.get(p.when.replace(/[!&| ].*$/, '')) : undefined;
      if (by !== undefined) for (const o of w.physics.loadOn(b)) if (o.owner instanceof Player) w.blame(o.owner, by);
    }
    const g = going ? this.goal : { x: Math.round(p.x), y: Math.round(p.y) };
    const step = (going ? p.speed ?? 160 : p.returnSpeed ?? p.speed ?? 160) * TICK;
    const ex = g.x - b.x, ey = g.y - b.y, d = Math.hypot(ex, ey);
    if (d < 0.5) { b.rx = b.ry = 0; return; }
    const k = Math.min(1, step / d);
    if (ex) w.physics.moveX(b, ex * k);
    if (ey) w.physics.moveY(b, ey * k);
  }
  override draw(g: Gfx) {
    const b = this.slab, p = this.props;
    if (p.look === 'gate') {
      g.box(b.x, b.y, b.w, b.h, this.crush ? '#ff8b5c' : PAPER, 5);
      g.c.fillStyle = INK;
      for (let y = b.y + 14; y < b.bottom - 8; y += 20) g.c.fillRect(b.x + 6, y, b.w - 12, 4);
    } else if (p.look === 'wall') {
      // Sinks into the ground, so only what still sticks out of it shows.
      const h = p.y + p.h - b.y;
      if (h > 3) { g.box(b.x, b.y, b.w, h, g.theme.ground, 4); g.box(b.x, b.y, b.w, Math.min(h, 10), g.theme.trim, 4); }
    } else {
      g.box(b.x, b.y, b.w, b.h, p.look === 'floor' ? g.theme.trim : PAPER, 6);
      if (p.riders) g.count(this.have, this.rescue ? 1 : p.riders, b.cx, b.bottom + 22);
    }
  }
}
