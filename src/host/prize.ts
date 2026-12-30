import { Gfx, GOLD, INK, PAPER } from '../game/core/gfx';
import type { World } from '../game/core/world';
import { drawHero, Rig } from './hero';
import { color } from './renderer';
import { PRIZES } from './wardrobe';

const DROP = 1.3, SHOW = 3.2, GIVE_UP = 20;

/** After a level: one thing to wear, and everybody wants it. The first to press action has it. */
export class Prize {
  /** Seconds since it came up. */
  t = 0;
  /** Which seat got it, and when. */
  by: number | null = null;
  private at = 0;
  private rigs: Rig[] = [];
  constructor(readonly level: string, private readonly n: number) {}
  get item() { return PRIZES[this.level]; }
  /** Not until it has landed, so that whoever was still mashing buttons has no head start. */
  get open() { return this.by === null && this.t >= DROP; }
  get over() { return this.by !== null ? this.t - this.at > SHOW : this.t > GIVE_UP; }
  /** As it is on the big screen, for somebody watching elsewhere. */
  sync(t: number, by: number | null, at: number) { this.t = t; this.by = by; this.at = at; }
  get since() { return this.at; }
  claim(seat: number) { if (this.open) { this.by = seat; this.at = this.t; } }

  draw(canvas: HTMLCanvasElement, w: World, names: string[], outfits: readonly (readonly string[])[]) {
    const c = canvas.getContext('2d')!, ratio = Math.min(2, devicePixelRatio), { clientWidth: cw, clientHeight: ch } = canvas;
    if (canvas.width !== Math.round(cw * ratio)) { canvas.width = Math.round(cw * ratio); canvas.height = Math.round(ch * ratio); }
    const s = Math.min(canvas.width / 1280, canvas.height / 720), t = this.t, g = new Gfx(c, w.def.theme, t);
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#2b2350'; c.fillRect(0, 0, canvas.width, canvas.height);
    c.setTransform(s, 0, 0, s, (canvas.width - 1280 * s) / 2, (canvas.height - 720 * s) / 2);
    // Rays, slowly turning, from wherever the prize is.
    c.save(); c.translate(640, 300);
    for (let i = 0; i < 14; i++) { c.rotate(Math.PI / 7); c.save(); c.rotate(t * 0.18); c.beginPath(); c.moveTo(0, 0); c.lineTo(1100, -120); c.lineTo(1100, 120); c.closePath(); c.fillStyle = i % 2 ? '#3b3168' : '#33295c'; c.fill(); c.restore(); }
    c.restore();
    c.fillStyle = '#1f1940'; c.fillRect(-900, 560, 3080, 500);
    const won = this.by !== null, since = won ? t - this.at : 0, k = Math.min(1, since / 0.45), glide = k * k * (3 - 2 * k);

    const gap = Math.min(150, 1000 / Math.max(6, this.n)), half = Math.ceil(this.n / 2);
    // Two groups, with the prize between them.
    const place = (i: number) => (i < half ? 640 - 130 - (half - 1 - i) * gap : 640 + 130 + (i - half) * gap);
    for (const i of [...w.players.keys()].sort((a, b) => (a === this.by ? 1 : 0) - (b === this.by ? 1 : 0))) {
      const p = w.players[i], me = i === this.by, x = place(i) + (me ? (640 - place(i)) * glide : 0), y = 600 - (me ? Math.sin(glide * Math.PI) * 150 + glide * 104 : 0);
      p.facing = me ? 1 : x < 640 ? 1 : -1; p.grounded = true; p.act = null; p.snack = null; p.power = null; p.stone = false; p.pushing = false; p.stun = 0; p.heldBy = null; p.holding = null; p.body.vx = p.body.vy = 0; p.body.w = 28; p.body.h = 36;
      // Winner cheers. Everybody else takes it well, or does not.
      p.emote = won && (!me || k === 1) ? { id: me ? 5 : [4, 1, 0, 2][(i * 3 + this.level.length) % 4], from: this.at, until: 1e9 } : null;
      const wait = won ? 0 : Math.abs(Math.sin(t * 5 + i * 1.3)) * (this.open ? 12 : 3);
      c.save(); c.translate(x, y - wait); c.scale(2.7, 2.7); drawHero(g, w, p, color(i), -1, (this.rigs[i] ??= new Rig()), outfits[i]); c.restore();
      const label = names[i] ?? ''; c.font = '800 21px "M PLUS Rounded 1c"'; const wide = c.measureText(label).width + 22;
      if (!me || k === 1) { const ny = me ? 540 : 624; g.box(x - wide / 2, ny, wide, 31, color(i), 15, 2.4); c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = INK; c.fillText(label, x, ny + 16); }
    }
    // The stand, and what is on it.
    if (!won || k < 1) {
      const fall = Math.min(1, t / (DROP * 0.75)), y = 470 - (1 - fall * fall) * 620 - (fall === 1 ? Math.abs(Math.sin(t * 3)) * 10 : 0);
      g.box(566, 500, 148, 104, '#e05a72', 12, 4); g.box(552, 484, 176, 26, '#ff7f8e', 10, 4);
      if (!won) { c.save(); c.translate(640, y - 20); c.scale(5.2, 5.2); if (this.item.place !== 'head') c.translate(this.item.place === 'back' ? 0 : 0, -6); this.item.draw(g, t); c.restore(); }
    } else { g.box(566, 500, 148, 104, '#e05a72', 12, 4); g.box(552, 484, 176, 26, '#ff7f8e', 10, 4); }
    const title = won ? `${names[this.by!] ?? 'Somebody'} gets it!` : this.item.name;
    g.text(title, 640, 88, 62, PAPER);
    if (!won) { const beat = this.open ? 1 + Math.sin(t * 9) * 0.05 : 1; c.save(); c.translate(640, 158); c.scale(beat, beat); g.text(this.open ? 'First to press ACTION wears it!' : 'Wait for it…', 0, 0, 34, GOLD); c.restore(); if (t > GIVE_UP - 6) g.text(String(Math.ceil(GIVE_UP - t)), 640, 204, 30, PAPER); }
    else g.text(this.item.name, 640, 158, 34, GOLD);
    if (won) for (let i = 0; i < 70; i++) {
      const q = since * (0.5 + ((i * 37) % 50) / 100), x = 640 + Math.sin(i * 12.9) * 620 * Math.min(1, q * 1.6), y = 230 - Math.abs(Math.cos(i * 7.3)) * 260 * Math.sin(Math.min(1, q) * Math.PI) + q * q * 230;
      c.save(); c.translate(x, y); c.rotate(q * 7 + i); g.box(-6, -4, 12, 8, ['#ff6f91', '#38c6c0', GOLD, '#8b7bd8', '#7be08a'][i % 5], 2, 0); c.restore();
    }
  }
}
