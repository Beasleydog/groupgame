import { SCREEN } from '../game/core/constants';
import { edge, mix } from '../game/core/gfx';
import type { Theme } from '../game/level/types';
import type { Rect } from '../game/core/body';

/** The same number for the same place every time, 0 to 1. */
const at = (n: number) => { const s = Math.sin(n * 127.1 + 11.7) * 43758.5453; return s - Math.floor(s); };

type Ctx = CanvasRenderingContext2D;
type Scene = NonNullable<Theme['scene']>;
/** One thing on the horizon, standing on y = 0 at x = 0 and s high. Big and plain: nothing back there may look like something to stand on. */
const SHAPES: Record<Scene, { every: number; high: number; draw(c: Ctx, s: number, k: number): void }> = {
  hills: { every: 330, high: 150, draw(c, s) { c.moveTo(-s * 2.3, 0); c.bezierCurveTo(-s * 1.1, 0, -s * 0.9, -s, 0, -s); c.bezierCurveTo(s * 0.9, -s, s * 1.1, 0, s * 2.3, 0); } },
  peaks: { every: 250, high: 250, draw(c, s, k) { const m = (k - 0.5) * s * 0.3; c.moveTo(-s * 0.95, 0); c.lineTo(m - s * 0.1, -s * 0.95); c.quadraticCurveTo(m, -s * 1.02, m + s * 0.1, -s * 0.95); c.lineTo(m + s * 0.38, -s * 0.52); c.lineTo(m + s * 0.5, -s * 0.58); c.lineTo(s * 1.1, 0); } },
  mesa: { every: 430, high: 170, draw(c, s, k) { const w = s * (0.45 + k * 0.7), r = s * 0.09; c.moveTo(-w - s * 0.75, 0); c.quadraticCurveTo(-w - s * 0.16, -s * 0.12, -w - s * 0.08, -s * 0.55); c.lineTo(-w, -s + r); c.quadraticCurveTo(-w, -s, -w + r, -s); c.lineTo(w * 0.5, -s); c.lineTo(w * 0.56, -s * 0.84); c.lineTo(w - r, -s * 0.84); c.quadraticCurveTo(w, -s * 0.84, w + s * 0.04, -s * 0.5); c.quadraticCurveTo(w + s * 0.16, -s * 0.12, w + s * 0.75, 0); } },
  forest: { every: 150, high: 210, draw(c, s, k) {
    const t = s * 0.055; c.rect(-t, -s * 0.7, t * 2, s * 0.7);
    for (const [x, y, r] of [[0, 0.78, 0.27], [-0.24, 0.6, 0.21], [0.25, 0.63 - k * 0.08, 0.2], [0.02, 0.55, 0.24]]) { c.moveTo(x * s + r * s, -y * s); c.arc(x * s, -y * s, r * s, 0, 7); }
  } },
  city: { every: 105, high: 210, draw(c, s, k) { const w = 34 + k * 26 + s * 0.06; c.rect(-w, -s, w * 2, s); if (k > 0.6) { c.moveTo(-w, -s); c.lineTo(0, -s - w * 0.75); c.lineTo(w, -s); } else if (k > 0.3) c.rect(-w * 0.55, -s - 16, w * 0.8, 16); else c.rect(w * 0.2, -s - 44, 4, 44); } },
  isles: { every: 460, high: 105, draw(c, s, k) { c.moveTo(-s * 2, 0); c.bezierCurveTo(-s * 1.4, -s * 0.2, -s * 1.1, -s * (0.6 + k * 0.4), -s * 0.3, -s * (0.6 + k * 0.4)); c.bezierCurveTo(s * 0.3, -s, s * 0.9, -s * 0.9, s * 1.1, -s * 0.4); c.quadraticCurveTo(s * 1.4, -s * 0.1, s * 2.1, 0); } },
};
/** Furthest first. `pace`: how much of the camera's movement it follows. */
const LAYERS = [{ pace: 0.035, base: 0.7, size: 1, tone: 0.2 }, { pace: 0.085, base: 0.8, size: 0.86, tone: 0.5 }, { pace: 0.17, base: 0.93, size: 0.74, tone: 0.85 }];

/**
 * What is behind everything: a big low sun, slow clouds and three ranges of the same scenery, each nearer one a little darker
 * and standing in the haze of the one behind. It goes by how far the camera has moved and never by how much of the level it
 * shows, so it holds still when people spread out over floors.
 */
export function backdrop(c: Ctx, theme: Theme, W: number, H: number, cam: { x: number; y: number }, t: number) {
  const scene = theme.scene ?? 'hills', night = scene === 'city', u = H / 720, px = W / SCREEN, haze = mix(theme.sky, '#ffffff', night ? 0.2 : 0.5);
  const sky = c.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, mix(theme.sky, theme.far, 0.7)); sky.addColorStop(0.45, theme.sky); sky.addColorStop(0.85, haze);
  c.fillStyle = sky; c.fillRect(0, 0, W, H);
  const sx = W * 0.74 - cam.x * px * 0.006 % (W * 0.3), sy = H * 0.36, glow = c.createRadialGradient(sx, sy, 60 * u, sx, sy, 330 * u);
  glow.addColorStop(0, '#ffffff59'); glow.addColorStop(1, '#ffffff00');
  c.fillStyle = glow; c.fillRect(0, 0, W, H);
  c.globalAlpha = 0.4; c.fillStyle = '#ffffff'; c.beginPath(); c.arc(sx, sy, 78 * u, 0, 7); c.fill();
  c.globalAlpha = 1;
  // Long flat clouds, in two rows.
  for (let i = 0; i < 5; i++) {
    const row = i % 2, wide = W + 760 * u, x = ((((i / 5 + at(i) * 0.1) * wide - cam.x * px * (0.014 + row * 0.012) + t * (3 + row * 3) * u) % wide) + wide) % wide - 380 * u, y = (90 + row * 105 + at(i + 9) * 50) * u, r = (30 + at(i + 3) * 16) * u;
    c.globalAlpha = 0.26 + row * 0.1; c.fillStyle = '#ffffff';
    c.beginPath(); c.roundRect(x - r * 3.6, y - r * 0.55, r * 7.2, r * 0.95, r * 0.48);
    c.roundRect(x - r * 1.9, y - r * 1.15, r * 3.2, r * 1.3, r * 0.6); c.roundRect(x - r * 0.4, y - r * 1.65, r * 1.9, r * 1.5, r * 0.75);
    c.fill();
  }
  c.globalAlpha = 1;
  const { every, high, draw } = SHAPES[scene];
  LAYERS.forEach(({ pace, base, size, tone }, k) => {
    const slide = cam.x * px * pace, foot = H * base - Math.max(-90 * u, Math.min(90 * u, cam.y * px * pace * 0.35)), step = every * u * size, reach = Math.ceil((high * 2.6 * u) / step);
    const body = mix(mix(theme.sky, theme.far, 0.9), theme.ground, 0.05 + tone * 0.2), pale = c.createLinearGradient(0, foot - high * size * u, 0, foot + 70 * u);
    const top = mix(haze, body, 0.3 + tone * 0.7);
    pale.addColorStop(0, top); pale.addColorStop(1, mix(top, haze, 0.6));
    c.fillStyle = pale; c.beginPath();
    const first = Math.floor(slide / step) - reach, last = Math.ceil((slide + W) / step) + reach;
    const each = (go: (s: number, q: number) => void) => {
      for (let i = first; i <= last; i++) {
        const q = at(i * 1.7 + k * 31), s = high * size * (0.55 + at(i + k * 77) * 0.6);
        c.save(); c.translate((i + (at(i * 2.9 + k * 13) - 0.5) * 0.5) * step - slide, foot + 2); c.scale(u, u); go(s, q); c.restore();
      }
    };
    each((s, q) => draw(c, s, q));
    c.rect(0, foot, W, H - foot); c.fill('nonzero');
    if (scene === 'peaks' && k < 2) {
      c.fillStyle = mix(top, '#ffffff', 0.45); c.beginPath();
      each((s, q) => { const m = (q - 0.5) * s * 0.3; c.moveTo(m - s * 0.24, -s * 0.8); c.lineTo(m - s * 0.1, -s * 0.95); c.quadraticCurveTo(m, -s * 1.02, m + s * 0.1, -s * 0.95); c.lineTo(m + s * 0.2, -s * 0.8); c.lineTo(m + s * 0.08, -s * 0.72); c.lineTo(m, -s * 0.8); c.lineTo(m - s * 0.12, -s * 0.71); });
      c.fill();
    }
    if (night && k) {
      c.fillStyle = mix(top, '#ffe08a', 0.5); c.beginPath();
      each((s, q) => { const w = 34 + q * 26 + s * 0.06; for (let y = 22; y < s - 12; y += 26) for (let x = -1; x < 2; x++) if (at(y * 3.1 + x * 7 + q * 900) > 0.62) c.rect(x * w * 0.55 - 4, -s + y - 6, 8, 11); });
      c.fill();
    }
    if (scene === 'isles') {
      c.fillStyle = '#ffffff40';
      for (let i = Math.floor(slide / (170 * u)) - 1; i * 170 * u < slide + W; i++) { const q = at(i + k * 9); c.beginPath(); c.roundRect((i + q) * 170 * u - slide, foot + (12 + q * 34) * u, (50 + q * 60) * u, 3.4 * u, 2 * u); c.fill(); }
    }
  });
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
