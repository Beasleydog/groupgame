import type { Theme } from '../level/types.ts';

export const INK = '#1d1a2b';
export const PAPER = '#fff6e5';
export const DANGER = '#ff3b4e';
export const GOLD = '#ffc531';

/** The drawing surface handed to entities: a canvas context plus the shapes this game is made of. */
export class Gfx {
  constructor(readonly c: CanvasRenderingContext2D, public theme: Theme, public time: number) {}

  /** Rounded box with the house outline. */
  box(x: number, y: number, w: number, h: number, fill: string, r = 6, line = 3) {
    const c = this.c;
    c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, w / 2, h / 2));
    c.fillStyle = fill; c.fill();
    if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); }
  }
  circle(x: number, y: number, r: number, fill: string, line = 3) {
    const c = this.c;
    c.beginPath(); c.arc(x, y, r, 0, Math.PI * 2);
    c.fillStyle = fill; c.fill();
    if (line) { c.lineWidth = line; c.strokeStyle = INK; c.stroke(); }
  }
  poly(points: [number, number][], fill: string, line = 3) {
    const c = this.c;
    c.beginPath(); points.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath();
    c.fillStyle = fill; c.fill();
    if (line) { c.lineWidth = line; c.lineJoin = 'round'; c.strokeStyle = INK; c.stroke(); }
  }
  text(s: string, x: number, y: number, size: number, fill = INK, align: CanvasTextAlign = 'center') {
    const c = this.c;
    c.font = `${size}px "Darumadrop One", sans-serif`;
    c.textAlign = align; c.textBaseline = 'middle'; c.fillStyle = fill; c.fillText(s, x, y);
  }
  /** "2/3": how many people are here out of how many are needed. */
  count(have: number, need: number, x: number, y: number) {
    const ok = have >= need;
    const label = `${Math.min(have, need)}/${need}`;
    this.box(x - 22, y - 13, 44, 26, ok ? '#7be08a' : PAPER, 13, 3);
    this.text(label, x, y + 1, 18);
  }
}
