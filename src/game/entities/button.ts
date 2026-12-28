import { apart, type Body } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { Player } from '../core/player.ts';
import { DANGER, GOLD, INK, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';
import { EvilLevi } from './evil-levi.ts';
import { Grump } from './grump.ts';
import { Mover } from './mover.ts';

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
  /** Wants precisely `need` people. One too many is as bad as one too few. */
  exact?: boolean;
  /** Echoes do not count. */
  live?: boolean;
  /** Let go of horizontal input to be counted. */
  stop?: boolean;
  /** A box counts as everybody. */
  boxes?: boolean;
  /** Extra people already across an obstacle substitute for missing counterweights. */
  across?: number;
  /** Nobody needs to stand here any more once this is on, so it stops counting out loud. */
  until?: string;
  /** Red, and looks like a bad idea. */
  evil?: boolean;
  /** Signal sent while too many people/weight are on the pad (and the pad's job isn't done yet). */
  overload?: string;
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
    const { x, y, emits, latch, linger = 0, need = 1, boxes, evil, exact, live } = this.props;
    const people = new Set<Body>();
    let box = false;
    for (const b of w.physics.query({ x: x + 2, y: y - 6, w: this.width - 4, h: 6 }, (o) => o.dynamic || o.person)) {
      if (b.bottom !== y) continue;
      for (const o of [b, ...w.physics.loadOn(b)]) {
        if (this.props.stop && o.owner instanceof Player && o.owner.dir !== 0) continue;
        if (o.person && !(live && !(o.owner instanceof Player))) people.add(o);
        else if (boxes) box = true;
      }
    }
    const far = this.props.across;
    const extra = far === undefined ? 0 : Math.max(0, w.players.filter(p => p.body.cx >= far).length - 1);
    // Somebody who ate a bun counts as several.
    const heavy = [...people].reduce((n, b) => n + (b.owner instanceof Player ? b.owner.weight : 1), 0);
    // It does not care whose feet they are (and a booped Evil Levi sitting on a pad counts double!).
    const pests = w.of(Grump).filter((e) => !e.state.gone && !apart(e, this) && e.props.y === y && Math.abs(e.x - x - this.width / 2) < this.width / 2).length
      + w.of(EvilLevi).filter((e) => !e.state.gone && !apart(e, this) && e.props.y === y && Math.abs(e.x - x - this.width / 2) < this.width / 2).reduce((sum, e) => sum + e.weight, 0);
    this.have = box ? need : heavy + extra + pests;
    const pressed = exact ? this.have === need : this.have >= need;
    this.left = pressed ? linger : this.left - TICK;
    const down = pressed || this.left > 0 || (!!latch && this.state.down);
    const last = [...people].reverse().find((b) => b.owner instanceof Player)?.owner;
    if (pressed && last instanceof Player) w.culprit.set(emits, last.slot);
    if (down !== this.state.down) {
      this.state.down = down;
      w.emit({ type: 'sound', name: down ? 'press' : 'release', x, y });
      if (down && evil) w.emit({ type: 'shake', amount: 5 });
    }
    if (down) w.signals.emit(emits);
    if (this.props.overload && this.have > need && !this.over(w)) w.signals.emit(this.props.overload);
    const want = down ? 1 : (0.55 * Math.min(this.have, need)) / need;
    this.sink += (want - this.sink) * 0.3;
  }
  /** Has everything it was for been done? Its door stays open, or somebody pressed whatever took over from it. */
  private over(w: World) {
    const { emits, until } = this.props;
    if (until && w.signals.test(until)) return true;
    this.moves ??= w.entities.filter((e): e is Mover => e instanceof Mover && !!e.props.stay && !!e.props.when?.split(/[!&| ]+/).includes(emits));
    return this.moves.length > 0 && this.moves.every((m) => m.state.gone);
  }
  private moves: Mover[] | null = null;
  override draw(g: Gfx, w: World) {
    const { x, y, need = 1, evil, latch, linger = 0, boxes, live, stop } = this.props, wide = this.width, h = 14 - this.sink * 9;
    // White wants somebody to stay on it. A gold dome is pressed once and that is that.
    if (latch && !this.state.down) g.box(x + 6, y - h - 5, wide - 12, h + 12, evil ? DANGER : GOLD, 14);
    else g.box(x + 4, y - h, wide - 8, h + 2, evil ? DANGER : this.state.down ? '#7be08a' : '#ffffff', 5);
    // Running out: the green drains away.
    if (linger > 0.7 && this.left > 0 && this.left < linger - TICK) {
      const full = wide + 4, k = this.left / linger;
      g.box(x - 2, y - 27, full, 9, INK, 5, 0); g.box(x, y - 25, Math.max(5, (full - 4) * k), 5, k < 0.3 ? DANGER : '#7be08a', 3, 0);
    }
    if (live && stop) {
      // The one that starts the camera looks like it.
      const cx = x + wide / 2, cy = y - (need > 1 ? 126 : 92);
      g.poly([[cx + 10, cy], [cx + 21, cy - 8], [cx + 21, cy + 8]], INK, 0); g.box(cx - 16, cy - 10, 28, 20, INK, 5, 0); g.circle(cx - 3, cy, 5.5, DANGER, 0);
    }
    g.c.fillStyle = INK; g.c.fillRect(x - 2, y - 3, wide + 4, 5);
    if ((need < 2 && !this.props.exact) || (this.props.latch && this.state.down) || this.over(w)) return;
    if (boxes && need > w.n) {
      // More than there are people: it is waiting for a crate.
      const cx = x + wide / 2, cy = y - 62 + Math.sin(g.time * 4) * 3, c = g.c;
      if (this.have >= need) return;
      c.save(); c.globalAlpha = 0.85; g.box(cx - 15, cy - 15, 30, 30, '#d9964f', 4); c.lineWidth = 3; c.strokeStyle = '#7c4a2b';
      c.beginPath(); c.moveTo(cx - 9, cy - 9); c.lineTo(cx + 9, cy + 9); c.moveTo(cx + 9, cy - 9); c.lineTo(cx - 9, cy + 9); c.stroke();
      c.restore(); g.poly([[cx - 8, cy + 23], [cx + 8, cy + 23], [cx, cy + 32]], GOLD, 2);
      return;
    }
    if (this.props.exact) g.exactly(this.have, need, x + wide / 2, y - 92);
    else g.count(this.have, need, x + wide / 2, y - 92);
  }
}
