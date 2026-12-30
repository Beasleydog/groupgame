import { Gfx, INK, PAPER, GOLD } from '../game/core/gfx';
import type { World } from '../game/core/world';
import type { Player } from '../game/core/player';
import type { GameEvent } from '../game/core/events';
import { SCREEN, TILE } from '../game/core/constants';
import { Swap } from '../game/modifiers/swap';
import { Sign } from '../game/entities/sign';
import { Glance } from '../game/entities/glance';
import { Checkpoint } from '../game/entities/checkpoint';
import { Exit } from '../game/entities/exit';
import { Button } from '../game/entities/button';
import { RIFT } from '../game/entities/rift';
import { apart, type Dim } from '../game/core/body';
import { drawHero, Rig } from './hero';
import { POWERS } from '../game/core/powers';
import { backdrop, ground } from './scenery';
import { Wires } from './wires';
import { Tags, type Tag } from './tags';

/** One camera. The screen has two while the group is in two dimensions. */
interface View {
  dim: Dim;
  x: number;
  y: number;
  width: number;
}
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
/** Closest anybody's middle comes to the side of the screen. */
const EDGE = 32;
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
type Particle = { x: number; y: number; vx: number; vy: number; life: number; color: string; /** Falls this much each tick. */ g?: number; size?: number };
export class Renderer {
  private world?: World;
  private views: View[] = [
    { dim: 0, x: 0, y: 0, width: 0 },
    { dim: 1, x: 0, y: 0, width: 0 },
  ];
  /** How much of the screen the first dimension has: 1 is all of it. */
  private share = 1;
  private old = new WeakMap<object, { x: number; y: number }>();
  private source?: World['entities'];
  private sorted: World['entities'] = [];
  private landed = new Map<number, number>();
  private ghosts = new Map<number, { x: number; y: number; time: number }>();
  private particles: Particle[] = [];
  private rigs = new Map<number, Rig>();
  private shake = 0;
  private showUntil = 4;
  private wires = new Wires();
  private tags = new Tags();
  /** `size`: how big it is shown, where that is not the whole window. */
  constructor(private canvas: HTMLCanvasElement, private size: () => readonly [number, number] = () => [innerWidth, innerHeight]) {}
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
      p.vy += p.g ?? 0.21;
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
    if (e.type === 'step' && Math.random() < 0.5) this.particles.push({ x: e.x, y: e.y - 2, vx: Math.random() - 0.5, vy: -0.5, life: 11, color: '#ffffff', g: 0.01 });
    if (e.type === 'land') for (const s of [-1, 1]) this.particles.push({ x: e.x + s * 8, y: e.y - 2, vx: s * 1.3, vy: -0.6, life: 13, color: '#ffffff', g: 0.02 });
    if (e.type === 'power') {
      const { color, glow, reach, tall } = POWERS[e.kind], n = e.kind === 'wind' ? 26 : 20;
      for (let i = 0; i < n; i++) {
        const life = 14 + Math.random() * 12, up = (Math.random() - 0.5) * tall;
        this.particles.push({ x: e.x, y: e.y + up * 0.25, vx: (e.dir * reach * (0.4 + Math.random() * 0.7)) / life, vy: (up * 0.8) / life, life,
          color: i % 3 ? color : glow, g: e.kind === 'fire' ? -0.09 : e.kind === 'water' ? 0.16 : 0, size: e.kind === 'spark' ? 3 : 7 });
      }
    }
    if (e.type === 'burst')
      for (let i = 0; i < e.n; i++)
        this.particles.push({
          ...e,
          vx: Math.random() * 8 - 4,
          vy: -Math.random() * 7,
          life: 18 + Math.random() * 18,
        });
  }
  /** `whisper`: what somebody without a private screen should be told, shown over their head. */
  /** What each person has won so far, by slot: ids from the wardrobe. */
  outfits: string[][] = [];
  /** How often each person has died, ever, in the order of the names. */
  tolls: number[] = [];

  draw(w: World, names: string[], alpha: number, dt: number, whisper: (slot: number) => string | undefined = () => undefined) {
    const canvas = this.canvas,
      [W, H] = this.size(),
      d = devicePixelRatio;
    if (canvas.width !== Math.round(W * d) || canvas.height !== Math.round(H * d)) {
      canvas.width = Math.round(W * d);
      canvas.height = Math.round(H * d);
    }
    const c = canvas.getContext('2d', { alpha: false })!;
    const fresh = this.world !== w;
    if (fresh) {
      this.world = w;
      this.showUntil = 4;
      this.particles = [];
      this.landed.clear();
      this.rigs.clear();
      this.ghosts.clear();
      this.tags.clear();
    }
    this.tags.update(w, dt);
    this.wires.update(w);
    const alive = w.players.filter((p) => p.present);
    const count = (dim: Dim) => alive.filter((p) => p.body.dim === dim).length;
    // While everybody is dead or home, leave the screen as it was.
    const share = !alive.length ? this.share : count(1) ? (count(0) ? 0.5 : 0) : 1;
    this.share = fresh ? share : this.share + (share - this.share) * (1 - Math.exp(-dt * 9));
    if (Math.abs(this.share - share) < 0.004) this.share = share;
    const top = H * this.share;
    c.setTransform(d, 0, 0, d, 0, 0);
    if (top >= 1) this.view(c, w, this.views[0], 0, top, names, alpha, dt, fresh, whisper);
    if (top <= H - 1) this.view(c, w, this.views[1], top, H - top, names, alpha, dt, fresh, whisper);
    if (top >= 1 && top <= H - 1) {
      // The tear between the two worlds.
      c.beginPath();
      for (let x = 0; x <= W + 20; x += 20) c.lineTo(x, top + Math.sin(x * 0.031 + w.time * 3) * 4 + Math.sin(x * 0.011 - w.time * 2) * 4);
      c.lineWidth = 15;
      c.strokeStyle = INK;
      c.stroke();
      c.lineWidth = 6;
      c.strokeStyle = RIFT;
      c.stroke();
    }
    const swap = w.modifiers.find((m) => m instanceof Swap);
    if (swap && swap.countdown <= 3) {
      // In the row of the clock, where the level never paints words.
      const g = new Gfx(c, w.def.theme, w.time), h = H * 0.1;
      g.box(W / 2 - h * 2.1, H * 0.025, h * 4.2, h, GOLD, h * 0.3, 4);
      g.text('SWAP IN ' + Math.ceil(swap.countdown), W / 2, H * 0.025 + h * 0.53, h * 0.68);
    }
  }
  /** One dimension, in the strip of screen from `top` down. */
  private view(
    c: CanvasRenderingContext2D,
    w: World,
    cam: View,
    top: number,
    H: number,
    names: string[],
    alpha: number,
    dt: number,
    fresh: boolean,
    whisper: (slot: number) => string | undefined,
  ) {
    const [W] = this.size(),
      theme = cam.dim ? (w.def.otherSide ?? w.def.theme) : w.def.theme,
      g = new Gfx(c, theme, w.time);
    g.dim = cam.dim;
    g.hue = color;
    c.save();
    c.beginPath();
    c.rect(0, top, W, H);
    c.clip();
    c.translate(0, top);
    const lobby = w.def.id === 'lobby';
    const here = (p: Player) => p.body.dim === cam.dim;
    const alive = w.players.filter((p) => p.present && here(p));
    // Both cameras follow the whole group sideways, so the same place is in the same spot of each.
    const xs = w.players.filter((p) => p.present).map((p) => p.body.cx),
      ys = alive.map((p) => p.body.bottom);
    if (alive.length) {
      const left = Math.min(...xs),
        right = Math.max(...xs),
        high = Math.min(...ys),
        low = Math.max(...ys);
      const bounds = w.level.bounds;
      const tall = Math.max(
        ...[0, 1].map((dim) => {
          const feet = w.players.filter((p) => p.present && p.body.dim === dim).map((p) => p.body.bottom);
          return feet.length ? Math.max(...feet) - Math.min(...feet) : 0;
        }),
      );
      const width = clamp(
        // Always the same size. Only people on different floors, too far apart for the height of it, get more.
        lobby ? bounds.right + 100 : ((tall + 130) * W) / H,
        SCREEN,
        46 * TILE,
      );
      const x =
        width > bounds.right
          ? bounds.right / 2
          : clamp((left + right) / 2, width / 2 - 45, bounds.right - width / 2 + 45);
      const half = (width * H) / W / 2;
      // Something down there that people should see before they jump.
      const deep = w.entities.filter((e): e is Glance => e instanceof Glance && !apart(e, cam) && x > e.props.x - 330 && x < e.props.x + e.props.w + 200 && !(e.props.until && w.signals.test(e.props.until)));
      const y = lobby
        ? ((-width * H) / W) * 0.31
        : Math.max(Math.min(low - half * 0.46, (low + high) / 2 - 24), ...deep.map((e) => e.props.y + 24 - half));
      const k = fresh || !cam.width ? 1 : 1 - Math.exp(-dt * 6);
      cam.width += (width - cam.width) * k;
      cam.x += (x - cam.x) * k;
      cam.y += (y - cam.y) * k;
      if (!lobby) {
        // The screen may be late, but never so late that somebody runs or flies out of it.
        cam.width = Math.max(cam.width, right - left + EDGE * 2);
        cam.x = clamp(cam.x, right + EDGE - cam.width / 2, left - EDGE + cam.width / 2);
        cam.y = Math.min(cam.y, high - 60 + (cam.width * H) / W / 2);
      }
    }
    if (!cam.width) Object.assign(cam, this.views[1 - cam.dim], { dim: cam.dim });
    const scale = W / cam.width;
    backdrop(c, theme, W, H, cam, w.time);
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
        if (e.z >= lo && e.z < hi && !apart(e, cam)) {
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
    this.wires.draw(g, w, cam, minX, maxX);
    layer(-Infinity, 22);
    const solids = w.level.solids.filter((s) => !apart(s, cam) && s.h < 2000 && s.x < maxX && s.x + s.w > minX);
    for (const s of solids) {
      if (s.oneWay) {
        g.box(s.x, s.y, s.w, s.h, theme.trim, 8);
        continue;
      }
      ground(c, theme, s, minX, maxX);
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
    this.wires.lamps(g, w, cam, minX, maxX);
    const still: Tag[] = [];
    const whispers: { x: number; y: number; text: string }[] = [];
    const labels: { x: number; y: number; text: string; slot: number }[] = [];
    if (names.length)
      for (const p of w.players) {
        const b = p.body,
          old = this.old.get(b);
        const x = b.cx + (old ? old.x - b.x : 0) * (1 - alpha),
          y = b.bottom + (old ? old.y - b.y : 0) * (1 - alpha);
        if (!here(p)) {
          // Only a shadow of whoever is on the other side.
          if (p.present) {
            c.save();
            c.globalAlpha = 0.16;
            c.translate(x, y);
            g.box(-14, -36, 28, 36, color(p.slot), 9, 2);
            c.restore();
          }
          continue;
        }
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
        let rig = this.rigs.get(p.slot);
        if (!rig) this.rigs.set(p.slot, (rig = new Rig()));
        drawHero(g, w, p, color(p.slot), this.landed.get(p.slot) ?? -1, rig, this.outfits[p.slot], this.tolls[w.controls[p.slot]], this.tags.shown(p.slot) > 0.5 ? '' : names[w.controls[p.slot]]);
        c.restore();
        const text = names[w.controls[p.slot]] ?? '';
        if (this.tags.shown(p.slot)) still.push({ slot: p.slot, x, y, text, color: color(p.slot) });
        const secret = whisper(p.slot);
        if (secret) whispers.push({ x, y, text: secret });
        else if (!this.tags.shown(p.slot) && (lobby || w.time < this.showUntil)) labels.push({ x, y: y - 65, text, slot: p.slot });
      }
    layer(50, Infinity);
    for (const m of w.modifiers) m.draw?.(g, w);
    for (const p of this.particles) g.circle(p.x, p.y, Math.min(p.size ?? 5, p.life * 0.42), p.color, p.g === undefined ? 1 : 0);
    // Clear of the clock along the top, and in the lobby of the code and the list.
    const tall = H / scale;
    this.tags.draw(c, w, cam.dim, still, alive.filter((p) => !still.some((s) => s.slot === p.slot)).map((p) => ({ x: p.body.cx, y: p.body.bottom })),
      { left: cam.x - cam.width / 2 + 6, right: cam.x + cam.width / 2 - 6, top: cam.y - tall / 2 + (lobby ? tall * 0.44 : 76 / scale), bottom: cam.y + tall / 2 - 6, scale }, dt);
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
    for (const l of whispers) {
      c.font = '800 14px "M PLUS Rounded 1c"';
      const width = c.measureText(l.text).width + 22;
      const x = clamp(l.x, cam.x - cam.width / 2 + width / 2 + 3, cam.x + cam.width / 2 - width / 2 - 3);
      let y = l.y - 66;
      while (placed.some((r, i) => Math.abs(x - r.x) < (r.w + width) / 2 + 2 && Math.abs(y - r.y) < (i < alive.length ? 33 : 28))) y -= 26;
      placed.push({ x, y, w: width });
      g.poly([[l.x - 5, y + 10], [l.x + 5, y + 10], [l.x, y + 21]], PAPER, 2);
      g.box(x - width / 2, y - 13, width, 26, PAPER, 10, 2);
      c.fillStyle = INK;
      c.textAlign = 'center';
      c.textBaseline = 'middle';
      c.fillText(l.text, x, y + 1);
    }
    c.restore();
    c.restore();
  }
}
