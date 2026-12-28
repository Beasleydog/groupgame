import { GOLD, INK, mix, type Gfx } from '../core/gfx.ts';
import type { Player } from '../core/player.ts';

/** A springy mat let into the floor, for places that want people in the air: it gives under feet, and its arrows hop. */
export function jumpStrip(g: Gfx, x: number, y: number, w: number, on: boolean, people: readonly Player[]) {
  const c = g.c, fill = on ? '#7be08a' : '#3f6fd8';
  // Whoever stands on it presses it down a little.
  const feet = people.filter((p) => p.present && p.grounded && Math.abs(p.body.bottom - y) < 3 && p.body.right > x && p.body.x < x + w).map((p) => p.body.cx);
  const sag = (at: number) => Math.max(0, ...feet.map((f) => 4 * Math.max(0, 1 - Math.abs(at - f) / 30)));
  g.box(x - 3, y - 1, w + 6, 25, INK, 7, 0);
  c.beginPath(); c.moveTo(x, y + 21);
  for (let at = 0; at < w; at += 8) c.lineTo(x + at, y - 1 + sag(x + at));
  c.lineTo(x + w, y - 1 + sag(x + w)); c.lineTo(x + w, y + 21); c.closePath();
  c.fillStyle = fill; c.fill(); c.lineWidth = 3; c.strokeStyle = mix(fill, '#ffffff', 0.55);
  c.beginPath(); for (let at = 0; at <= w; at += 8) c.lineTo(x + Math.min(at, w), y + sag(x + at)); c.stroke();
  const n = Math.max(1, Math.floor(w / 34)), gap = w / n;
  for (let i = 0; i < n; i++) {
    const cx = x + (i + 0.5) * gap, hop = Math.max(0, Math.sin(g.time * 5 - i * 0.5)) * 4, cy = y + 13 + sag(cx) - (on ? 4 : hop);
    c.beginPath(); c.moveTo(cx - 7, cy + 4); c.lineTo(cx, cy - 4); c.lineTo(cx + 7, cy + 4);
    c.lineWidth = 4; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = on ? '#ffffff' : GOLD; c.stroke();
  }
}
