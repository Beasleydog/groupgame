import type { Gfx } from './gfx.ts';
import { INK } from './gfx.ts';

const SKIN = ['#ffd23f', '#ff5d5d', '#ff9ad5', '#cfd3e6', '#7cc4ff', '#8be493'];

/** A reaction as a round badge, for signs and screens. People act it out with their own faces. */
export function face(g: Gfx, id: number, x: number, y: number, r: number, t = 0) {
  const c = g.c;
  c.save(); c.translate(x, y); c.scale(r / 20, r / 20);
  if (id === 0) c.rotate(Math.sin(t * 14) * 0.09);
  if (id === 2) c.translate(0, -Math.abs(Math.sin(t * 7)) * 3);
  g.circle(0, 0, 19, SKIN[id], 3);
  features(g, id, 1, t);
  c.restore();
}

/** Just the eyes and mouth, around the origin, sized for a head about 28 wide. */
export function features(g: Gfx, id: number, k: number, t: number) {
  const c = g.c;
  c.save(); c.scale(k, k); c.lineCap = 'round'; c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = 2.6;
  const line = (...p: number[]) => { c.beginPath(); c.moveTo(p[0], p[1]); for (let i = 2; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.stroke(); };
  for (const s of [-1, 1]) {
    if (id === 0 || id === 5) line(s * 3.5, -3, s * 6.5, -6.5, s * 9.5, -3);
    if (id === 1) { g.box(s * 6 - 2, -4, 4, 5, INK, 2, 0); line(s * 2.5, -5, s * 10, -9); }
    if (id === 2) { g.box(s * 6 - 5, -8, 10, 7, INK, 3, 0); line(-3, -6, 3, -6); }
    if (id === 3) { line(s * 6 - 3, -7, s * 6 + 3, -1); line(s * 6 + 3, -7, s * 6 - 3, -1); }
    if (id === 4) { line(s * 3.5, -5, s * 6.5, -3, s * 9.5, -5); g.box(s * 6.5 - 1.6, -1 + ((t * 26) % 8), 3.2, 5, '#3fa7ff', 2, 0); }
  }
  c.beginPath();
  if (id === 0 || id === 5) { c.arc(0, 2, 7, 0, Math.PI); c.closePath(); c.fillStyle = '#8c1c34'; c.fill(); c.stroke(); }
  if (id === 1) { g.box(-6.5, 4, 13, 6, '#ffffff', 2, 2); line(-2, 4, -2, 10); line(2.4, 4, 2.4, 10); }
  if (id === 2) { c.arc(0, 2, 5, 0.15 * Math.PI, 0.85 * Math.PI); c.stroke(); }
  if (id === 3) { line(-5, 7, 5, 7); g.box(0.5, 7, 5, 6, '#ff7a90', 3, 1.8); }
  if (id === 4) { c.ellipse(0, 7, 4.5, 3 + Math.abs(Math.sin(t * 9)) * 2, 0, 0, 7); c.fillStyle = '#8c1c34'; c.fill(); c.stroke(); }
  c.restore();
}
