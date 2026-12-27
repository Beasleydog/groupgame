import { Entity } from '../core/entity.ts';
import { INK, mix, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';
import { Drum } from './drum.ts';

/**
 * A long plank over a log. When something heavy lands on the left end, `when` says so, everybody standing on the right end
 * goes up `lift` px. People are nowhere near heavy enough. x is its left end, y the floor; the right end is `pad` px long.
 */
export class Catapult extends Entity<{ x: number; y: number; w: number; pad: number; lift: number; when: string }> {
  override z = 18;
  private was = false;
  private tip = 0;
  override update(w: World) {
    const { x, y, w: width, pad, lift, when } = this.props, hit = w.signals.test(when);
    this.tip += ((hit ? 1 : 0) - this.tip) * (hit ? 0.6 : 0.06);
    if (hit && !this.was) {
      const flown = w.playersIn({ x: x + width - pad, y: y - 170, w: pad, h: 170 }).filter((p) => p.grounded && p.body.bottom > y - 170);
      for (const p of flown) { p.launch(0, -Drum.speed(lift)); w.emit({ type: 'buzz', player: p.slot, ms: 90 }); }
      if (flown.length) w.emit({ type: 'sound', name: 'boing', x: x + width - pad / 2, y });
    }
    this.was = hit;
  }
  override draw(g: Gfx) {
    const { x, y, w, pad } = this.props, c = g.c, log = x + w - pad - 26, up = 26, at = (k: number) => y - 5 - k * up;
    // The end people stand on lies on the floor, until it does not.
    const left = at(1 - this.tip), right = at(this.tip * 1.3);
    g.circle(log, y - 10, 11, '#b07a56', 2.6); g.circle(log, y - 10, 4, '#e0ab80', 2);
    c.lineCap = 'round';
    for (const [wide, hue] of [[13, INK], [8, mix('#e0ab80', '#ffffff', 0.15)]] as const) { c.beginPath(); c.moveTo(x + 6, left); c.lineTo(log, y - 21 + 6); c.lineTo(x + w - 6, right); c.lineWidth = wide; c.strokeStyle = hue; c.lineJoin = 'round'; c.stroke(); }
    for (let k = x + w - pad + 14; k < x + w - 10; k += 34) g.poly([[k - 8, y - 14], [k, y - 24], [k + 8, y - 14]], '#ffc531', 2);
  }
}
