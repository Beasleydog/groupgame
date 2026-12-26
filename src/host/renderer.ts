import { Gfx, INK, PAPER, GOLD } from '../game/core/gfx';
import type { World } from '../game/core/world';
import type { Player } from '../game/core/player';
import type { GameEvent } from '../game/core/events';
import { TILE } from '../game/core/constants';
import { Swap } from '../game/modifiers/swap';
import { Sign } from '../game/entities/sign';
import { Checkpoint } from '../game/entities/checkpoint';
import { Exit } from '../game/entities/exit';
import { Button } from '../game/entities/button';
export const colors = [
  '#ff5d5d',
  '#3fa7ff',
  '#ffd23f',
  '#4ecb71',
  '#b06bff',
  '#ff8f3f',
  '#ff7ac6',
  '#71e4e4',
  '#c7ee57',
  '#efa998',
  '#a09fff',
  '#fafafa',
];
export const color = (i: number) => colors[i % colors.length];
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string };
export class Renderer {
  private world?: World;
  private camera = { x: 0, y: 0, width: 0 };
  private old = new WeakMap<object, { x: number; y: number }>();
  private source?: World['entities'];
  private sorted: World['entities'] = [];
  private landed = new Map<number, number>();
  private ghosts = new Map<number, { x: number; y: number; time: number }>();
  private particles: Particle[] = [];
  private shake = 0;
  private showUntil = 4;
  constructor(private canvas: HTMLCanvasElement) {}
  before(w: World) {
    for (const b of w.physics.bodies) {
      if (!b.owner) continue;
      const pos = this.old.get(b);
      if (pos) {
        pos.x = b.x;
        pos.y = b.y;
      } else this.old.set(b, { x: b.x, y: b.y });
    }
    for (const p of this.particles) {
      p.x += p.vx;
      p.y += p.vy;
      p.vy += 0.21;
      p.life--;
    }
    if (this.particles.length) this.particles = this.particles.filter((p) => p.life > 0);
    this.shake *= 0.8;
  }
  event(e: GameEvent, w: World) {
    if (e.type === 'land') this.landed.set(e.player, w.time);
    if (e.type === 'death') this.ghosts.set(e.player, { ...e, time: w.time });
    if (e.type === 'sound' && e.name === 'swap') this.showUntil = w.time + 4;
    if (e.type === 'shake') this.shake = e.amount;
    if (e.type === 'burst')
      for (let i = 0; i < e.n; i++)
        this.particles.push({
          ...e,
          vx: Math.random() * 8 - 4,
          vy: -Math.random() * 7,
          life: 18 + Math.random() * 18,
        });
  }
  draw(w: World, names: string[], alpha: number, dt: number) {
    const canvas = this.canvas,
      W = innerWidth,
      H = innerHeight,
      d = devicePixelRatio;
    if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) {
      canvas.width = Math.round(W * d);
      canvas.height = Math.round(H * d);
    }
    const c = canvas.getContext('2d', { alpha: false })!,
      theme = w.def.theme,
      g = new Gfx(c, theme, w.time);
    c.setTransform(d, 0, 0, d, 0, 0);
    c.fillStyle = theme.sky;
    c.fillRect(0, 0, W, H);
    const lobby = w.def.id === 'lobby';
    const alive = w.players.filter((p) => p.present);
    const xs = alive.map((p) => p.body.cx),
      ys = alive.map((p) => p.body.bottom);
    const cam = this.camera;
    if (alive.length) {
      const left = Math.min(...xs),
        right = Math.max(...xs),
        high = Math.min(...ys),
        low = Math.max(...ys);
      const bounds = w.level.bounds;
      const width = clamp(
        lobby ? bounds.right + 100 : Math.max(right - left + 400, ((low - high + 360) * W) / H),
        22 * TILE,
        46 * TILE,
      );
      const x =
        width > bounds.right
          ? bounds.right / 2
          : clamp((left + right) / 2, width / 2 - 45, bounds.right - width / 2 + 45);
      const y = lobby
        ? ((-width * H) / W) * 0.31
        : Math.min(low - ((width * H) / W) * 0.23, (low + high) / 2 - 65);
      const k = this.world === w ? 1 - Math.exp(-dt * 6) : 1;
      cam.width += (width - cam.width) * k;
      cam.x += (x - cam.x) * k;
      cam.y += (y - cam.y) * k;
    }
    if (this.world !== w) {
      this.world = w;
      this.showUntil = 4;
      this.particles = [];
      this.landed.clear();
      this.ghosts.clear();
    }
    const scale = W / cam.width;
    c.fillStyle = theme.far;
    const offset = 0.1 * W - cam.x * 0.22 * scale;
    const first = Math.floor(-offset / (0.24 * W)) - 1;
    for (let i = first; i < first + 7; i++) {
      const x = i * 0.24 * W + offset;
      c.beginPath();
      c.roundRect(x, H * (0.45 + 0.09 * Math.sin(i * 4)) - cam.y * 0.06 * scale, W * 0.32, H, H * 0.24);
      c.fill();
    }
    c.save();
    c.translate(W / 2 + this.shake * (Math.random() - 0.5), H / 2 + this.shake * (Math.random() - 0.5));
    c.scale(scale, scale);
    c.translate(-cam.x, -cam.y);
    c.lineJoin = 'round';
    c.lineCap = 'round';
    // A rebuild replaces the entity array, even when the World itself is reused.
    if (this.source !== w.entities) {
      this.source = w.entities;
      this.sorted = [...w.entities].sort((a, b) => a.z - b.z);
    }
    const minX = cam.x - cam.width / 2 - 6,
      maxX = cam.x + cam.width / 2 + 6;
    const layer = (lo: number, hi: number) => {
      for (const e of this.sorted)
        if (e.z >= lo && e.z < hi) {
          if (e instanceof Sign && (e.props.x > maxX || e.props.x + 900 < minX)) continue;
          if (
            (e instanceof Checkpoint || e instanceof Exit || e instanceof Button) &&
            (e.props.x > maxX + 150 || e.props.x + 600 < minX)
          )
            continue;
          c.save();
          if (e instanceof Sign) {
            // Leave room for the initial stack of name tags above the spawn.
            if (e.props.x < 300) c.translate(0, -63);
            const edge = cam.x + cam.width / 2 - e.props.x;
            c.globalAlpha = clamp((edge - 70) / 180, 0, 1);
          }
          const b = e.bodies[0],
            old = b && this.old.get(b);
          if (old) c.translate((old.x - b.x) * (1 - alpha), (old.y - b.y) * (1 - alpha));
          e.draw(g, w);
          c.restore();
        }
    };
    layer(-Infinity, 22);
    const solids = w.level.solids.filter((s) => s.h < 2000 && s.x < maxX && s.x + s.w > minX);
    for (const s of solids) {
      if (s.oneWay) {
        g.box(s.x, s.y, s.w, s.h, theme.trim, 8);
        continue;
      }
      g.box(s.x, s.y, s.w, s.h, theme.ground, 4, 4);
      g.box(s.x, s.y, s.w, Math.min(13, s.h), theme.trim, 4, 3);
    }
    // Seal vertical seams where adjacent floor slabs meet at different heights.
    for (const s of solids)
      if (s.h > 800) {
        const next = solids.find((n) => n.x === s.x + s.w && n.h > 800);
        if (next) {
          c.fillStyle = theme.ground;
          c.fillRect(next.x - 4, Math.max(s.y, next.y) + 15, 8, 850);
        }
      }
    layer(22, 50);
    const labels: { x: number; y: number; text: string; slot: number }[] = [];
    if (names.length)
      for (const p of w.players) {
        const b = p.body,
          old = this.old.get(b);
        const x = b.cx + (old ? old.x - b.x : 0) * (1 - alpha),
          y = b.bottom + (old ? old.y - b.y : 0) * (1 - alpha);
        if (p.dead) {
          const ghost = this.ghosts.get(p.slot);
          if (ghost) {
            c.save();
            c.translate(ghost.x, ghost.y - (w.time - ghost.time) * 72);
            c.globalAlpha = 0.82;
            g.box(-14, -20, 28, 31, PAPER, 13);
            g.box(-12, -29, 24, 5, GOLD, 3);
            for (const i of [-1, 1]) g.circle(5 * i, -9, 2, INK, 0);
            c.restore();
          }
          continue;
        }
        if (!p.present) continue;
        const dx = cam.width / 2 - 22,
          dy = H / scale / 2 - 28;
        if (Math.abs(x - cam.x) > dx || Math.abs(y - cam.y) > dy) {
          c.save();
          c.translate(cam.x + clamp(x - cam.x, -dx, dx), cam.y + clamp(y - cam.y, -dy, dy));
          c.rotate(Math.atan2(y - cam.y, x - cam.x));
          g.poly(
            [
              [-12, -12],
              [14, 0],
              [-12, 12],
            ],
            color(p.slot),
          );
          c.restore();
          continue;
        }
        c.save();
        c.translate(x, y);
        this.hero(g, p);
        c.restore();
        if (p.emote && p.emote.until > w.time) {
          g.circle(x, y - 77, 20, PAPER);
          g.text(['😂', '😡', '👏', '💀'][p.emote.id], x, y - 76, 22);
        } else if (lobby || w.time < this.showUntil)
          labels.push({ x, y: y - 65, text: names[w.controls[p.slot]] ?? '', slot: p.slot });
      }
    layer(50, Infinity);
    for (const m of w.modifiers) m.draw?.(g, w);
    for (const p of this.particles) g.circle(p.x, p.y, Math.min(5, p.life * 0.42), p.color, 1);
    const placed = alive.map((p) => ({ x: p.body.cx, y: p.body.cy, w: p.body.w }));
    for (const l of labels) {
      c.font = '800 13px "M PLUS Rounded 1c"';
      const width = c.measureText(l.text).width + 18;
      const x = clamp(l.x, cam.x - cam.width / 2 + width / 2 + 3, cam.x + cam.width / 2 - width / 2 - 3);
      let y = l.y;
      while (
        placed.some(
          (r, i) =>
            Math.abs(x - r.x) < (r.w + width) / 2 + 2 &&
            Math.abs(y - r.y) < (i < alive.length ? 39 : 22),
        )
      )
        y -= 23;
      placed.push({ x, y, w: width });
      c.strokeStyle = INK;
      c.lineWidth = 1.5;
      c.beginPath();
      c.moveTo(l.x, l.y + 14);
      c.lineTo(x, y);
      c.stroke();
      g.box(x - width / 2, y - 10, width, 20, color(l.slot), 10, 2);
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(l.text, x, y);
    }
    c.restore();
    const swap = w.modifiers.find((m) => m instanceof Swap);
    if (swap && swap.countdown <= 3)
      g.text('SWAP IN ' + Math.ceil(swap.countdown), W / 2, H * 0.28, H * 0.085);
  }
  private hero(g: Gfx, p: Player) {
    const c = g.c,
      t = g.time,
      b = p.body,
      fill = color(p.slot);
    const run = Math.sin(t * 24 + p.slot) * Math.min(1, Math.abs(b.vx) / 120);
    const strain =
      p.pushing ||
      p.holding ||
      this.world?.players.some(
        (q) =>
          q !== p && q.present && Math.abs(q.body.bottom - b.y) < 2 && Math.abs(q.body.cx - b.cx) < 26,
      );
    const stretch = p.grounded
      ? -0.19 * clamp(1 - (t - (this.landed.get(p.slot) ?? -1)) * 7, 0, 1)
      : Math.min(0.14, Math.abs(b.vy) / 4800);
    c.scale(1 - stretch, 1 + stretch);
    for (const side of [-1, 1]) {
      const kick = p.heldBy ? Math.sin(t * 35) * 7 : run * 4;
      g.box(side * 7 - 4 + kick, -9 - Math.max(0, side * kick), 8, 9, INK, 4, 1);
      if (p.heldBy || strain) g.circle(14 * side, -15 + side * kick, 4, fill, 2);
    }
    c.save();
    c.translate(0, -34);
    switch (p.slot % 12) {
      case 0:
        for (const i of [-1, 1]) g.circle(9 * i, 0, 5, fill, 2.5);
        break;
      case 1:
        g.poly(
          [
            [0, 2],
            [-9, -7],
            [-1, -6],
            [1, -3],
            [5, -10],
            [10, -9],
            [8, -4],
          ],
          '#89e977',
          2,
        );
        break;
      case 2:
        for (const i of [-1, 1])
          g.poly(
            [
              [5 * i, 2],
              [13 * i, -9],
              [12 * i, 5],
            ],
            PAPER,
            2,
          );
        break;
      case 3:
        g.box(-1, -9, 2, 12, INK, 1, 1);
        g.circle(0, -10, 4, GOLD, 2);
        break;
      case 4:
        for (const i of [-1, 1])
          g.poly(
            [
              [0, -1],
              [10 * i, -7],
              [10 * i, 4],
            ],
            '#ff658b',
            2,
          );
        g.circle(0, -1, 3, GOLD, 2);
        break;
      case 5:
        g.poly(
          [
            [-9, 3],
            [-6, -7],
            [-2, -4],
            [2, -10],
            [5, -5],
            [10, -7],
            [8, 3],
          ],
          '#ff505f',
          2,
        );
        break;
      case 6:
        g.box(-8, -9, 16, 10, INK, 3);
        g.box(-12, -3, 24, 5, GOLD, 2, 2);
        break;
      default:
        for (let i = 0; i < p.slot - 5; i++) g.circle((i - (p.slot - 6) / 2) * 4, -2, 3, fill, 2);
    }
    c.restore();
    g.box(-b.w / 2, -b.h, b.w, b.h - 4, fill, 9, 2.8);
    const blink = (t + p.slot * 0.69) % 3.7 < 0.11;
    for (const i of [-1, 1]) {
      const x = i * 5 + p.facing * 2;
      if (b.vy > 450) g.circle(x, -22, 4.6, 'white', 1.2);
      g.box(x - 1.9, -23, 3.8, blink ? 1 : 6, INK, 2, 0);
      if (strain)
        g.poly(
          [
            [x - 3 * i, -24],
            [x + 3 * i, -28],
            [x + 3 * i, -26],
          ],
          INK,
          1,
        );
    }
    if (strain) g.box(-5, -14, 10, 5, PAPER, 2, 1.6);
    else if (p.heldBy || b.vy > 450) g.circle(0, -12, 2.5, INK, 0);
  }
}
