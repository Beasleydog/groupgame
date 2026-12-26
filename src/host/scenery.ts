import { edge, mix } from '../game/core/gfx';
import type { Theme } from '../game/level/types';
import type { Rect } from '../game/core/body';

/** The same number for the same place every time, 0 to 1. */
const at = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

/** Sky, clouds and hills. Three layers, each further away and paler than the one before it. */
export function backdrop(c: CanvasRenderingContext2D, theme: Theme, W: number, H: number, cam: { x: number; y: number }, scale: number, t: number) {
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, mix(theme.sky, theme.far, 0.35)); sky.addColorStop(0.7, mix(theme.sky, '#ffffff', 0.35)); sky.addColorStop(1, mix(theme.sky, '#ffffff', 0.55));
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  const u = H / 720;
  c.fillStyle = '#ffffff';
  for (let i = 0; i < 6; i++) {
    const wide = W + 400 * u, x = ((((i * 0.19 + at(i) * 0.08) * wide - cam.x * 0.05 * scale + t * (5 + i)) % wide) + wide) % wide - 200 * u, y = (50 + at(i + 9) * 210) * u, r = (17 + at(i + 3) * 17) * u;
    c.globalAlpha = 0.5;
    c.beginPath(); c.ellipse(x, y, r * 2.6, r * 0.8, 0, 0, 7); c.ellipse(x - r * 0.8, y - r * 0.6, r, r * 0.9, 0, 0, 7); c.ellipse(x + r * 0.7, y - r * 0.85, r * 1.25, r * 1.15, 0, 0, 7); c.fill();
  }
  c.globalAlpha = 1;
  for (let k = 0; k < 3; k++) {
    const slide = cam.x * scale * (0.08 + k * 0.1), base = H * (0.56 + k * 0.11) - cam.y * scale * (0.02 + k * 0.025), tall = (78 - k * 15) * u, tone = mix(theme.far, theme.sky, 0.55 - k * 0.27);
    const y = (x: number) => { const q = (x + slide) / u; return base + (Math.sin(q * 0.0046 + k * 2) * 0.62 + Math.sin(q * 0.011 + k * 5) * 0.3) * tall; };
    // Trees on the ridge: lollipops, firs and bushes.
    const step = (118 - k * 14) * u, first = Math.floor(slide / step) - 1;
    for (let i = first; i * step - slide < W + step; i++) {
      const x = (i + at(i + k * 50) * 0.7) * step - slide, kind = at(i * 3 + k), size = (13 + at(i * 7 + k) * 15) * u * (0.8 + k * 0.28), g = y(x) + 4;
      if (kind > 0.72) continue;
      c.fillStyle = mix(tone, theme.ground, 0.22); c.fillRect(x - size * 0.12, g - size * 1.1, size * 0.24, size * 1.2);
      c.fillStyle = mix(tone, theme.trim, 0.2);
      c.beginPath();
      if (kind < 0.3) c.arc(x, g - size * 1.6, size, 0, 7);
      else if (kind < 0.55) for (const j of [0, 1, 2]) { const v = g - size * (0.5 + j * 0.75), q = size * (1 - j * 0.24); c.moveTo(x - q, v); c.quadraticCurveTo(x, v + size * 0.18, x + q, v); c.lineTo(x, v - size * 1.2); }
      else { c.ellipse(x - size * 0.6, g - size * 0.3, size * 0.8, size * 0.65, 0, 0, 7); c.ellipse(x + size * 0.5, g - size * 0.4, size * 0.95, size * 0.8, 0, 0, 7); }
      c.fill();
    }
    c.fillStyle = tone;
    c.beginPath(); c.moveTo(0, H);
    for (let x = 0; x <= W + 24; x += 24) c.lineTo(x, y(x));
    c.lineTo(W + 24, H); c.fill();
  }
}

/** A slab of ground: soft earth with pebbles in it, and turf that droops over the edge. */
export function ground(c: CanvasRenderingContext2D, theme: Theme, s: Rect, minX: number, maxX: number) {
  const { x, y, w, h } = s, r = Math.min(9, w / 2, h / 2), turf = Math.min(13, h * 0.6), line = edge(theme.ground);
  c.beginPath(); c.roundRect(x, y, w, h, r);
  c.fillStyle = theme.ground; c.fill();
  const left = Math.max(x, minX), right = Math.min(x + w, maxX);
  if (h > 60) {
    c.fillStyle = mix(theme.ground, '#3b2350', 0.13);
    // Drawn to fit rather than masked: masks are slow.
    const deep = (q: number) => Math.min(y + h - 2, y + 82 + Math.sin(q * 0.013) * 13 + Math.sin(q * 0.041) * 5), foot = Math.min(y + h - 2, y + 900);
    c.beginPath(); c.moveTo(left, foot); c.lineTo(left, deep(left));
    for (let q = Math.ceil((left + 1) / 30) * 30; q < right; q += 30) c.lineTo(q, deep(q));
    c.lineTo(right, deep(right)); c.lineTo(right, foot); c.fill();
    const light = mix(theme.ground, '#ffffff', 0.17), dark = mix(theme.ground, '#3b2350', 0.27);
    for (let i = Math.floor(left / 46); i * 46 < right; i++) {
      const k = at(i + y), q = i * 46 + k * 40, v = y + 30 + at(i * 5 + y) * 190;
      if (q < x + 11 || q > x + w - 11 || v > y + h - 8) continue;
      c.fillStyle = v > y + 85 ? dark : light;
      c.beginPath(); c.ellipse(q, v, 3 + k * 5, 2.4 + k * 3, k, 0, 7); c.fill();
    }
  }
  c.beginPath(); c.roundRect(x, y, w, h, r); c.lineWidth = 3; c.strokeStyle = line; c.stroke();
  // Turf, with drips every so often.
  c.beginPath(); c.moveTo(left - (left === x ? 2 : 0), y + turf * 0.6);
  if (left === x) c.quadraticCurveTo(x - 2, y - 2, x + 8, y - 1.5); else c.lineTo(left, y - 1.5);
  if (right === x + w) { c.lineTo(right - 8, y - 1.5); c.quadraticCurveTo(right + 2, y - 2, right + 2, y + turf * 0.6); } else { c.lineTo(right, y - 1.5); c.lineTo(right, y + turf * 0.6); }
  const cell = 17;
  for (let i = Math.ceil(right / cell); i * cell > left; i--) {
    const a = Math.min(right + 2, i * cell), b = Math.max(left - 2, (i - 1) * cell), d = turf * (0.65 + at(i + y * 0.3) * 0.75);
    if (a > b) c.quadraticCurveTo((a + b) / 2, y + d * 1.45, b, y + turf * 0.55);
  }
  c.closePath(); c.fillStyle = theme.trim; c.fill(); c.lineWidth = 2.2; c.strokeStyle = edge(theme.trim); c.stroke();
  c.strokeStyle = mix(theme.trim, '#ffffff', 0.5); c.lineWidth = 2; c.lineCap = 'round'; c.beginPath(); c.moveTo(left + 7, y + 2.5); c.lineTo(Math.max(left + 7, right - 7), y + 2.5); c.stroke();
  // A few blades and flowers on wide ground, never enough to hide anything.
  if (w > 90 && h > 60) for (let i = Math.floor(left / 57); i * 57 < right; i++) {
    const k = at(i * 2.3 + y), q = i * 57 + k * 50;
    if (k > 0.62 || q < x + 8 || q > x + w - 8) continue;
    c.strokeStyle = edge(theme.trim); c.lineWidth = 1.8; c.beginPath();
    for (const j of [-1, 0, 1]) { c.moveTo(q + j * 2, y - 1); c.quadraticCurveTo(q + j * 3, y - 4, q + j * 5, y - 6 - (j ? 0 : 3)); }
    c.stroke();
    if (k < 0.14) { c.fillStyle = k < 0.07 ? '#fff6e5' : '#ff9db5'; for (let j = 0; j < 5; j++) { c.beginPath(); c.arc(q + Math.cos(j * 1.257) * 2.6, y - 11 + Math.sin(j * 1.257) * 2.6, 1.9, 0, 7); c.fill(); } c.fillStyle = '#ffc531'; c.beginPath(); c.arc(q, y - 11, 1.6, 0, 7); c.fill(); }
  }
}
