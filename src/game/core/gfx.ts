import type { Dim } from './body.ts';
import type { Theme } from '../level/types.ts';

export const INK = '#1d1a2b';
export const PAPER = '#fff6e5';
export const DANGER = '#ff3b4e';
export const GOLD = '#ffc531';
/** Sun and moon. */
export const TEAM = ['#ffa51f', '#7c8cff'];
export const TEAM_NAME = ['sun', 'moon'];

const shades = new Map<string, string>();
/** A colour moved towards another: mix('#ff0000', INK, 0.5). Keeps any alpha it had. */
export function mix(from: string, to: string, k: number) {
  const key = from + to + k;
  let out = shades.get(key);
  if (!out) {
    const at = (s: string, i: number) => parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
    out = `#${[0, 1, 2].map((i) => Math.round(at(from, i) + (at(to, i) - at(from, i)) * k).toString(16).padStart(2, '0')).join('')}${from.slice(7)}`;
    shades.set(key, out);
  }
  return out;
}
/** The outline that goes with a fill: a deep shade of it, never plain black. */
export const edge = (fill: string) => (/^#[0-9a-f]{6}/i.test(fill) ? mix(fill, '#3b2350', 0.62).slice(0, 7) : INK);

/** The drawing surface handed to entities: a canvas context plus the shapes this game is made of. */
export class Gfx {
  constructor(readonly c: CanvasRenderingContext2D, public theme: Theme, public time: number) {}

  /** The dimension being drawn, when the screen is split. */
  dim: Dim | undefined;

  /** The colour of whoever has this slot. The host fills it in. */
  hue: (slot: number) => string = () => PAPER;

  /** Rounded box with the house outline. */
  box(x: number, y: number, w: number, h: number, fill: string, r = 6, line = 3) {
    const c = this.c;
    c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
    c.fillStyle = fill; c.fill();
    // A soft shine along the top of anything big enough to have one.
    if (line && w > 16 && h > 10) {
      const q = Math.min(r, w / 2, h / 2), low = Math.min(9, h * 0.2);
      c.fillStyle = '#ffffff33'; c.beginPath(); c.roundRect(x + 2, y + 1, w - 4, Math.min(7, h * 0.3), Math.min(q, 4)); c.fill();
      if (h > 22) { c.fillStyle = '#3b235018'; c.beginPath(); c.roundRect(x, y + h - low, w, low, [0, 0, Math.min(q, low), Math.min(q, low)]); c.fill(); }
      c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
    }
    if (line) { c.lineWidth = line; c.strokeStyle = edge(fill); c.stroke(); }
  }
  circle(x: number, y: number, r: number, fill: string, line = 3) {
    const c = this.c;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill; c.fill();
    if (line) { c.lineWidth = line; c.strokeStyle = edge(fill); c.stroke(); }
  }
  poly(points: [number, number][], fill: string, line = 3) {
    const c = this.c;
    c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
    c.fillStyle = fill; c.fill();
    if (line) { c.lineWidth = line; c.lineJoin = 'round'; c.strokeStyle = edge(fill); c.stroke(); }
  }
  text(s: string, x: number, y: number, size: number, fill = INK, align: CanvasTextAlign = 'center') {
    const c = this.c;
    c.font = `${size}px "Darumadrop One", sans-serif`;
    c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = fill; c.fillText(s, x, y);
  }
  /** "= 3": exactly this many. Goes red when there are too many. */
  exactly(have: number, need: number, x: number, y: number) {
    this.box(x - 30, y - 15, 60, 30, have === need ? '#7be08a' : have > need ? DANGER : PAPER, 8, 3);
    this.text(`= ${need}`, x, y + 1, 20, have > need ? '#ffffff' : INK);
  }
  /** Sun is a disc with rays, moon a crescent: told apart by shape as well as colour. */
  emblem(team: number, x: number, y: number, r: number, line = 2) {
    const c = this.c;
    if (team === 0) {
      c.save(); c.translate(x, y);
      for (let i = 0; i < 8; i++) { c.rotate(Math.PI / 4); this.box(-r * 0.13, -r * 1.05, r * 0.26, r * 0.45, TEAM[0], 1, 0); }
      c.restore();
      this.circle(x, y, r * 0.6, TEAM[0], line);
      return;
    }
    c.beginPath();
    c.arc(x, y, r * 0.85, Math.PI * 0.3, Math.PI * 1.7);
    c.arc(x + r * 0.42, y, r * 0.62, Math.PI * 1.55, Math.PI * 0.45, true);
    c.closePath(); c.fillStyle = TEAM[1]; c.fill();
    if (line) { c.lineWidth = line; c.strokeStyle = INK; c.lineJoin = 'round'; c.stroke(); }
  }
  /** "2/3": how many people are here out of how many are needed. */
  count(have: number, need: number, x: number, y: number) {
    const ok = have >= need;
    const label = `${Math.min(have, need)}/${need}`;
    this.box(x - 22, y - 13, 44, 26, ok ? '#7be08a' : PAPER, 13, 3);
    this.text(label, x, y + 1, 18);
  }
}
