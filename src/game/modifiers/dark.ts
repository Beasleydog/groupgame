import { CodeLock } from '../entities/code-lock.ts';
import { Watcher } from '../entities/watcher.ts';
import { apart } from '../core/body.ts';
import type { Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';
import type { Area, Modifier } from '../level/types.ts';
import { applies } from './area.ts';

/**
 * Lights out. Everybody glows a little, and people standing close together glow a lot, so the group
 * sees furthest when it stays a group. Only changes what is seen: the simulation never asks.
 */
export class Dark implements Modifier {
  readonly name = 'dark';
  area?: Area;
  /** How dark it is by now: it falls as people walk in. */
  private night = 0;
  private cloth?: HTMLCanvasElement;
  private glow = new Map<number, number>();
  constructor(private near = 95) {}
  reset() { this.glow.clear(); }

  radius(w: World, slot: number) {
    const a = w.players[slot].body;
    const friends = w.players.filter((p) => p.present && p.slot !== slot && Math.hypot(p.body.cx - a.cx, p.body.cy - a.cy) < this.near).length;
    // A hat that is on fire is a lantern for whoever stands near it.
    if (w.players[slot].power === 'fire') return 340;
    return 95 + 235 * (w.n < 2 ? 1 : Math.min(1, friends / Math.min(3, w.n - 1)));
  }
  draw(g: Gfx, w: World) {
    const inside = w.players.filter((p) => applies(this, w, p)).length / Math.max(1, w.players.filter((p) => p.present).length);
    this.night = this.area ? this.night * 0.95 + Math.min(1, inside * 1.5) * 0.05 : 1;
    if (this.night < 0.01) return;
    const c = g.c, m = c.getTransform(), { width, height } = c.canvas;
    const k = (this.cloth ??= document.createElement('canvas'));
    if (k.width !== width >> 1 || k.height !== height >> 1) { k.width = width >> 1; k.height = height >> 1; }
    const d = k.getContext('2d')!;
    d.setTransform(1, 0, 0, 1, 0, 0);
    d.globalCompositeOperation = 'source-over';
    d.clearRect(0, 0, k.width, k.height);
    d.fillStyle = `rgba(16,12,30,${0.965 * this.night})`; d.fillRect(0, 0, k.width, k.height);
    d.globalCompositeOperation = 'destination-out';
    d.setTransform(m.a / 2, 0, 0, m.d / 2, m.e / 2, m.f / 2);
    // Backlight the code display and symbols so two separated players can still call them.
    for (const e of w.entities) if (e instanceof CodeLock && !apart(e, g) && !e.state.done) {
      const { zone, y } = e.props;
      if (!w.players.some(p => p.present && p.body.cx >= zone.x && p.body.cx <= zone.x + zone.w)) continue;
      d.fillStyle = '#000';
      d.beginPath(); d.roundRect(zone.x + zone.w / 2 - e.code.length * 17 - 11, y - 129, e.code.length * 34 + 22, 42, 12); d.fill();
      for (const b of e.blocks) if (!apart(b, g)) {
        d.beginPath(); d.roundRect(b.x - 2, b.y - 11, b.w + 4, b.h + 13, 9); d.fill();
      }
    }
    // A solo light only reaches 95px. The eye hangs 318px above the floor.
    for (const e of w.entities) if (e instanceof Watcher && !apart(e, g)) {
      const { ex, ey } = e.position(w);
      const halo = d.createRadialGradient(ex, ey, 98, ex, ey, 144);
      halo.addColorStop(0, '#000'); halo.addColorStop(1, 'transparent');
      d.fillStyle = halo;
      d.fillRect(ex - 144, ey - 144, 288, 288);
    }
    for (const p of w.players) {
      if (!p.present || apart(p.body, g)) continue;
      const want = this.radius(w, p.slot), r = (this.glow.get(p.slot) ?? want) * 0.93 + want * 0.07;
      this.glow.set(p.slot, r);
      const flick = r * (1 + Math.sin(g.time * 7 + p.slot * 2) * 0.015), x = p.body.cx, y = p.body.cy;
      const light = d.createRadialGradient(x, y, flick * 0.35, x, y, flick);
      light.addColorStop(0, 'rgba(0,0,0,1)'); light.addColorStop(0.65, 'rgba(0,0,0,.75)'); light.addColorStop(1, 'rgba(0,0,0,0)');
      d.fillStyle = light; d.beginPath(); d.arc(x, y, flick, 0, 7); d.fill();
    }
    c.save(); c.setTransform(1, 0, 0, 1, 0, 0); c.drawImage(k, 0, 0, width, height); c.restore();
  }
}
