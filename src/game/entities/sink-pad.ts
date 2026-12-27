import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { DANGER, INK, PAPER, type Gfx } from '../core/gfx.ts';
import { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';

export interface SinkPadProps {
  /** Left edge and flush ground height. */
  x: number; y: number; w?: number;
  /** Signal sent while enough people stand on it (plus linger). */
  emits: string;
  /** People needed on this pad. */
  need?: number;
  /** How far down the pad sinks into the pit before hitting spikes. */
  depth?: number;
  /** Base sinking speed (px/s) with 1 rider. */
  sinkSpeed?: number;
  /** Extra sinking speed per additional rider (px/s). */
  perRider?: number;
  /** Spring return speed when empty (px/s). */
  riseSpeed?: number;
  /** Grace time (seconds) keeping the signal alive after hopping off. */
  linger?: number;
  /** Once this signal is true, the pad rises flush and locks safe. */
  until?: string;
}

/**
 * A hydraulic pressure pad mounted over a spike pit. Standing on it sends its signal — and steadily sinks you
 * toward the spikes underneath. Jump off to let it spring back up, or juggle multiple pads with friends!
 */
export class SinkPad extends Entity<SinkPadProps, { down: boolean; locked: boolean }> {
  override state = { down: false, locked: false };
  override persistent = true;
  override z = 14;
  readonly pad = this.body({ x: this.props.x, y: this.props.y, w: this.props.w ?? 64, h: 18 });
  have = 0;
  private left = 0;
  private tickWarn = 0;

  get width() { return this.props.w ?? 64; }
  get depth() { return this.props.depth ?? 80; }
  /** Fraction sunk toward spikes (0 = flush at top, 1 = spike level). */
  get sunk() { return Math.max(0, Math.min(1, (this.pad.y - this.props.y) / this.depth)); }

  override restored() {
    if (this.state.locked) this.pad.y = this.props.y;
  }

  override move(w: World) {
    const { y, sinkSpeed = 34, perRider = 14, riseSpeed = 100, until } = this.props;
    if (until && w.signals.test(until)) this.state.locked = true;
    const riders = [...w.physics.loadOn(this.pad)].filter((b) => b.person || b.pushable);
    const weight = riders.reduce((sum, b) => sum + (b.owner instanceof Player ? b.owner.weight : 1), 0);
    if (!this.state.locked && weight > 0) {
      const target = y + this.depth + 16;
      const dy = Math.min(target - this.pad.y, (sinkSpeed + Math.max(0, weight - 1) * perRider) * TICK);
      if (dy > 0) w.physics.moveY(this.pad, dy);
    } else if (this.pad.y > y) {
      const dy = Math.max(y - this.pad.y, -riseSpeed * TICK);
      if (dy < 0) w.physics.moveY(this.pad, dy);
    }
  }

  override update(w: World) {
    const { emits, need = 1, linger = 0.55, until } = this.props;
    if (until && w.signals.test(until)) this.state.locked = true;
    const people = [...w.physics.loadOn(this.pad)].filter((b) => b.person);
    this.have = people.reduce((sum, b) => sum + (b.owner instanceof Player ? b.owner.weight : 1), 0);
    const pressed = this.have >= need;
    this.left = pressed ? linger : Math.max(0, this.left - TICK);
    const down = pressed || this.left > 0;
    const last = people.at(-1)?.owner;
    if (pressed && last instanceof Player) w.culprit.set(emits, last.slot);
    if (down !== this.state.down) {
      this.state.down = down;
      w.emit({ type: 'sound', name: down ? 'press' : 'release', x: this.pad.cx, y: this.pad.y });
    }
    if (down) w.signals.emit(emits);
    if (!this.state.locked && this.sunk > 0.6 && this.have > 0) {
      this.tickWarn -= TICK;
      if (this.tickWarn <= 0) { this.tickWarn = 0.25; w.emit({ type: 'sound', name: 'tick', x: this.pad.cx, y: this.pad.y }); }
    } else this.tickWarn = 0;
  }

  override draw(g: Gfx) {
    const { x, y, need = 1 } = this.props, b = this.pad, bottom = y + this.depth + 24;
    const danger = !this.state.locked && this.sunk > 0.6;
    const jitter = danger && this.have > 0 ? Math.sin(g.time * 48) * 1.6 : 0;

    // Hydraulic piston shaft & guide rails down into the pit
    g.c.fillStyle = '#4a4658';
    g.c.fillRect(b.cx - 6, b.bottom - 2, 12, Math.max(0, bottom - b.bottom + 2));
    g.c.fillStyle = '#2d2a38';
    g.c.fillRect(x + 2, y, 4, bottom - y);
    g.c.fillRect(x + b.w - 6, y, 4, bottom - y);

    // Sinking pad body + glowing top cap
    const topColor = this.state.locked ? '#8ce99a' : danger && Math.floor(g.time * 12) % 2 === 0 ? DANGER : this.state.down ? '#7be08a' : PAPER;
    g.box(b.x + jitter, b.y, b.w, b.h, '#5c586e', 4);
    g.box(b.x + 3 + jitter, b.y - 4, b.w - 6, 9, topColor, 4);
    // Yellow-black hazard stripes on the hydraulic plate
    g.c.fillStyle = '#ffd43b';
    for (let sx = b.x + 8 + jitter; sx < b.right - 10; sx += 14) g.c.fillRect(sx, b.y + 8, 7, 5);
    g.c.fillStyle = INK;
    g.c.fillRect(b.x + 2 + jitter, b.y + 5, b.w - 4, 2);

    if (need >= 2 && !this.state.locked) g.count(this.have, need, b.cx, b.y - 78);
  }
}
