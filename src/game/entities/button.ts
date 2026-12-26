import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { Player } from '../core/player.ts';
import { DANGER, INK, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

export interface ButtonProps {
  /** Left edge and floor height. */
  x: number; y: number; w?: number;
  /** Signal sent while enough people stand on it. */
  emits: string;
  /** People needed. Anyone stacked on top counts too. */
  need?: number;
  /** Stays down for good once pressed. */
  latch?: boolean;
  /** Stays down this many seconds after people step off. */
  linger?: number;
  /** A box counts as everybody. */
  boxes?: boolean;
  /** Red, and looks like a bad idea. */
  evil?: boolean;
}

export class Button extends Entity<ButtonProps, { down: boolean }> {
  override state = { down: false };
  override persistent = this.props.latch ?? false;
  override z = 12;
  have = 0;
  private left = 0;
  private sink = 0;

  get width() { return this.props.w ?? 48; }

  override update(w: World) {
    const { x, y, emits, latch, linger = 0, need = 1, boxes, evil } = this.props;
    const people = new Set<Player>();
    let box = false;
    for (const b of w.physics.query({ x: x + 2, y: y - 6, w: this.width - 4, h: 6 }, (o) => o.dynamic)) {
      if (b.bottom !== y) continue;
      for (const o of [b, ...w.physics.loadOn(b)]) {
        if (o.owner instanceof Player) people.add(o.owner);
        else if (boxes) box = true;
      }
    }
    this.have = box ? need : people.size;
    const pressed = this.have >= need;
    this.left = pressed ? linger : this.left - TICK;
    const down = pressed || this.left > 0 || (!!latch && this.state.down);
    if (pressed && people.size) w.culprit.set(emits, [...people][people.size - 1].slot);
    if (down !== this.state.down) {
      this.state.down = down;
      w.emit({ type: 'sound', name: down ? 'press' : 'release', x, y });
      if (down && evil) w.emit({ type: 'shake', amount: 5 });
    }
    if (down) w.signals.emit(emits);
    const want = down ? 1 : (0.55 * Math.min(this.have, need)) / need;
    this.sink += (want - this.sink) * 0.3;
  }
  override draw(g: Gfx) {
    const { x, y, need = 1, evil } = this.props, w = this.width, h = 14 - this.sink * 9;
    g.box(x + 4, y - h, w - 8, h + 2, evil ? DANGER : this.state.down ? '#7be08a' : '#ffffff', 5);
    g.c.fillStyle = INK; g.c.fillRect(x - 2, y - 3, w + 4, 5);
    if (need > 1 && !(this.props.latch && this.state.down)) g.count(this.have, need, x + w / 2, y - 92);
  }
}
