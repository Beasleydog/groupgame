import { apart } from '../game/core/body';
import { INK, PAPER, type Gfx } from '../game/core/gfx';
import type { World } from '../game/core/world';
import { Bells } from '../game/entities/bells';
import { Mover } from '../game/entities/mover';

type Point = { x: number; y: number };
interface Wire { from: { props: { x: number; y: number; w?: number } }; bells: Bells | null; to: Mover; name: string; not: boolean; on: boolean; at: number }
const GO = '#7be08a', STOP = '#ff5a68';

/**
 * Shows what works what. Whenever something is switched, a spark runs from it to every door, lid and bridge that listens:
 * green if that lets it move, red if that brings it back. Doors that want several things at once have a lamp for each.
 */
export class Wires {
  private source?: World['entities'];
  private wires: Wire[] = [];

  update(w: World) {
    if (this.source !== w.entities) {
      this.source = w.entities;
      const from = new Map<string, Wire['from'][]>();
      for (const e of w.entities) {
        const p = e.props as { emits?: unknown; x?: unknown; y?: unknown };
        if (typeof p.emits === 'string' && typeof p.x === 'number' && typeof p.y === 'number') from.set(p.emits, [...(from.get(p.emits) ?? []), e as unknown as Wire['from']]);
      }
      this.wires = w.entities.filter((e): e is Mover => e instanceof Mover && !!e.props.when).flatMap((to) =>
        [...new Set(to.props.when!.split(/[&|]/).map((t) => t.trim()))].flatMap((term) => {
          const not = term.startsWith('!'), name = not ? term.slice(1).trim() : term;
          return (from.get(name) ?? []).map((f) => ({ from: f, bells: f instanceof Bells ? f : null, to, name, not, on: w.signals.level(name) >= 1, at: -9 }));
        }));
    }
    for (const r of this.wires) {
      const on = w.signals.level(r.name) >= 1;
      if (on === r.on) continue;
      r.on = on;
      // What is open for good no longer cares, except about the switch that did it.
      if ((on || r.not) && !(r.to.state.gone && w.time - r.at < 1)) r.at = w.time;
    }
  }

  /** Behind everybody. */
  draw(g: Gfx, w: World, view: { dim: 0 | 1 }, minX: number, maxX: number) {
    const c = g.c;
    for (const r of this.wires) {
      const since = w.time - r.at, seen = since < 1.5;
      if ((!seen && !r.bells) || apart(r.to, view)) continue;
      const a = start(r), b = { x: r.to.slab.cx, y: r.to.slab.y + Math.min(20, r.to.slab.h / 2) };
      if (Math.max(a.x, b.x) < minX || Math.min(a.x, b.x) > maxX) continue;
      const bend = { x: (a.x + b.x) / 2, y: Math.min(a.y, b.y) - 50 };
      const path = () => { c.beginPath(); c.moveTo(a.x, a.y); c.quadraticCurveTo(bend.x, bend.y, b.x, b.y); };
      const good = r.on !== r.not;
      c.save(); c.lineCap = 'round';
      if (r.bells) { path(); c.lineWidth = 7; c.strokeStyle = INK; c.stroke(); path(); c.lineWidth = 3; c.strokeStyle = r.on ? GO : '#9d98b5'; c.stroke(); }
      if (seen) {
        const k = Math.min(1, since / 0.4);
        c.globalAlpha = Math.min(1, (1.5 - since) * 1.4) * 0.75;
        c.beginPath();
        for (let i = 0; i <= 16; i++) { const p = along(a, bend, b, (i / 16) * k); c.lineTo(p.x, p.y); }
        c.lineWidth = 4; c.strokeStyle = good ? GO : STOP; c.stroke();
        c.globalAlpha = 1;
        if (k < 1) { const p = along(a, bend, b, k); g.circle(p.x, p.y, 7, good ? GO : STOP, 2.5); }
      }
      c.restore();
    }
  }

  /** On the doors, over the scenery. */
  lamps(g: Gfx, w: World, view: { dim: 0 | 1 }, minX: number, maxX: number) {
    const done = new Set<Mover>();
    for (const { to } of this.wires) {
      if (done.has(to) || to.state.gone || to.slab.x > maxX || to.slab.right < minX || apart(to, view)) continue;
      done.add(to);
      const ways = to.props.when!.split('|').map((way) => way.split('&').map((t) => t.trim()).filter((t) => !t.startsWith('!')));
      const lit = ways.map((way) => way.flatMap((name) => {
        const wire = this.wires.find((r) => r.to === to && r.name === name && !r.not), on = w.signals.level(name) >= 1;
        if (!wire) return [];
        return wire.bells ? Array.from({ length: wire.bells.props.need }, (_, i) => on || i < wire.bells!.up) : [on];
      }));
      const most = lit.reduce((a, b) => (b.length > a.length ? b : a), []);
      if (!most.length || (most.length < 2 && !this.wires.some((r) => r.to === to && r.bells))) continue;
      // Another way in has been found, so these no longer matter.
      if (lit.some((l) => l !== most && l.length && l.every(Boolean))) continue;
      const { x, y, w: wide } = to.props, cx = x + wide / 2, cy = y - 15;
      g.box(cx - most.length * 8 - 5, cy - 10, most.length * 16 + 10, 20, INK, 10, 0);
      most.forEach((on, i) => g.circle(cx + (i - (most.length - 1) / 2) * 16, cy, 5.5, on ? GO : mixed, 1.6));
    }
  }
}
const mixed = PAPER + '55';
const start = (r: Wire): Point => { const { x, y, w = 0 } = r.from.props; return r.bells ? { x: x + w, y: y + 8 } : { x: x + w / 2, y: y - 6 }; };
const along = (a: Point, m: Point, b: Point, t: number): Point => ({ x: (1 - t) ** 2 * a.x + 2 * t * (1 - t) * m.x + t * t * b.x, y: (1 - t) ** 2 * a.y + 2 * t * (1 - t) * m.y + t * t * b.y });
