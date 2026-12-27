import { apart, overlaps, type Dim, type Rect } from '../core/body.ts';
import { PLAYER, TICK } from '../core/constants.ts';
import { Entity } from '../core/entity.ts';
import { edge, GOLD, PAPER, type Gfx } from '../core/gfx.ts';
import type { Power } from '../core/powers.ts';
import { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { Box } from './box.ts';
import { Grump } from './grump.ts';
import { Hoop } from './hoop.ts';

export interface BallProps {
  x: number; y: number; size?: number;
  /** People it takes to get it rolling. */
  need?: number;
  /** Settles here on the way, ready to be sent off, and comes back here. A kick does nothing to one of these: it needs a gust. */
  tee?: number;
  /** Only turns up once this signal is on, and stays. */
  when?: string;
}
interface Speed { vx: number; vy: number }
/** How a kick, a gust and somebody's head send it off, standing still. Moving adds to it. */
export const KICK: Speed = { vx: 300, vy: 640 }, BLOW: Speed = { vx: 640, vy: 560 }, HEAD: Speed = { vx: 250, vy: 560 };
/** Lighter than people are, so there is time to get under it. */
const GRAVITY = 1500;
const BOUNCE = { floor: 0.62, wall: 0.62, ring: 0.55 };

/** How far a ball sent off like this has gone when it comes down past `rise` px above where it left. Exactly as the game moves it. */
export function flight({ vx, vy }: Speed, rise: number) {
  let v = -vy, y = 0, t = 0;
  do { v += GRAVITY * TICK; y += v * TICK; t++; } while (v < 0 || y < -rise);
  return { dx: vx * TICK * t, time: TICK * t };
}

/** A beach ball. It rolls ahead of whoever runs into it, flies when kicked, bounces off everything, heads included, and always comes back. */
export class Ball extends Entity<BallProps, { teed: boolean; out: boolean }> {
  override state = { teed: false, out: !this.props.when };
  override persistent = true;
  override z = 26;
  readonly size = this.props.size ?? 44;
  readonly heavy = this.props.need ?? 1;
  /** For feet. One with a tee is rolled there and wants a gust. */
  private readonly light = this.props.tee === undefined;
  /** A hat is no reason not to kick it. */
  override readonly always = this.light;
  pushers = 0;
  readonly skin = this.body({ x: this.props.x - this.size / 2, y: this.props.y - this.size, w: this.size, h: this.size, dynamic: true });
  private hoops: Hoop[] = [];
  private turn = 0;
  private squash = 0;
  flying = false;
  private fall = 0;
  private idle = 0;
  private scored = false;
  private homeDim?: Dim;
  /** Who touched it last. */
  private by: number | null = null;
  private get home() { return this.props.tee !== undefined && this.state.teed ? this.props.tee : this.props.x; }
  /** Lying where it is meant to be sent off from. */
  get resting() { return this.state.out && !this.flying && Math.abs(this.skin.cx - this.home) < 7 && Math.abs(this.skin.vx) < 8 && (this.light || this.state.teed); }

  override init(w: World) { this.homeDim = this.dim; this.skin.active = this.state.out; this.hoops = w.entities.filter((e): e is Hoop => e instanceof Hoop && Math.abs(e.props.x - this.props.x) < 2000); }
  override restored() { this.skin.active = this.state.out; this.skin.x = Math.round(this.home - this.size / 2); }
  boost(vy: number) { this.skin.vy = vy; this.flying = true; this.idle = 0; }
  private send(vx: number, vy: number, p: Player, w: World) {
    const b = this.skin;
    b.vx = vx; b.vy = -vy; b.rx = b.ry = 0;
    this.squash = 1; this.flying = true; this.idle = 0; this.by = p.slot;
    w.emit({ type: 'sound', name: 'kick', x: b.cx, y: b.cy });
  }
  override poke(reach: Rect, p: Player, w: World) {
    if (!this.state.out || !overlaps(reach, this.skin)) return false;
    // A big one laughs at a single foot.
    if (!this.light) { this.squash = 1; if (w.physics.groundUnder(this.skin)) this.skin.vy = -160; w.emit({ type: 'sound', name: 'kick', x: this.skin.cx, y: this.skin.cy }); return true; }
    // A run-up carries it further, and a jump higher.
    this.send(p.facing * (KICK.vx + Math.max(0, p.body.vx * p.facing) * 0.55), KICK.vy + Math.max(0, -p.body.vy) * 0.25, p, w);
    return true;
  }
  override struck(kind: Power, area: Rect, p: Player, w: World) {
    if (kind === 'wind' && overlaps(area, this.skin)) this.send(p.facing * BLOW.vx, BLOW.vy, p, w);
  }
  /** Who is up against it and walking that way. Those behind them count for a big one. */
  private lean(s: number, w: World) {
    const b = this.skin, near = 3 + (this.heavy - 1) * 32;
    return w.players.filter((p) => p.present && p.dir === s && Math.abs(s > 0 ? p.body.right - b.x : p.body.x - b.right) < near && p.body.bottom > b.y + 8 && p.body.y < b.bottom);
  }
  override move(w: World) {
    if (!this.state.out) { if (w.signals.test(this.props.when!)) { this.state.out = this.skin.active = true; this.back(w); } return; }
    const b = this.skin, floor = w.physics.groundUnder(b);
    // The world pulls on everything as hard as it pulls on people. Give some of it back.
    b.vy -= (PLAYER.gravity - GRAVITY) * TICK;
    this.fall = b.vy;
    const right = this.lean(1, w), left = this.lean(-1, w);
    this.pushers = Math.max(right.length, left.length);
    const s = right.length >= this.heavy ? 1 : left.length >= this.heavy ? -1 : 0;
    if (!floor || (!this.light && this.resting)) return;
    if (!s) {
      const off = this.home - b.cx;
      b.vx = Math.abs(b.vx) < 7 ? 0 : b.vx * 0.985;
      // Its plate is a shallow dish: a ball that was only nudged settles back into it.
      if (this.light && Math.abs(off) < 36 && Math.abs(b.vx) < 60) b.vx = Math.abs(off) <= 1 ? 0 : Math.sign(off) * Math.min(60, 12 + Math.abs(off) * 4);
      return;
    }
    const by = s > 0 ? right : left;
    // Dribbling: it stays a step ahead of a runner.
    b.vx = s * Math.max(!this.light ? 170 : Math.max(...by.map((p) => Math.abs(p.body.vx))) * 1.12, Math.abs(b.vx));
    this.by = by[0].slot;
  }
  override update(w: World) {
    if (!this.state.out) return;
    const b = this.skin, { y, tee } = this.props;
    this.turn += b.movedX / (this.size / 2); this.squash *= 0.86;
    const floor = w.physics.groundUnder(b), head = floor?.owner instanceof Player ? floor.owner : null;
    if (Math.abs(b.vx) > 75 && !b.movedX) { b.vx *= -BOUNCE.wall; this.thump(w); }
    if (head && (this.fall > 100 || head.body.vy < -100)) {
      // Off a head it keeps its course. Moving under it bends that, and jumping into it sends it higher.
      const v = head.body.vx, s = Math.abs(b.vx) > 60 ? Math.sign(b.vx) : 0;
      // Coming straight down it goes off the way they are looking, so it cannot sit there bouncing.
      this.send(s * HEAD.vx + v * (s ? 0.35 : 0.9) + (s || Math.abs(v) > 60 ? 0 : head.facing * HEAD.vx * 0.5), HEAD.vy + Math.max(0, -head.body.vy) * 0.25, head, w);
    } else if (floor?.owner instanceof Box && floor.owner.props.bouncy && (this.fall > 60 || this.flying)) {
      // Trampoline Crate rockets the ball sky-high with a steady horizontal arc!
      const dir = Math.sign(b.vx) || 1;
      b.vx = dir * 255; b.vy = -860; b.rx = b.ry = 0; this.flying = true; this.squash = 1; this.idle = 0;
      w.emit({ type: 'sound', name: 'boing', x: b.cx, y: b.bottom });
      w.emit({ type: 'burst', x: b.cx, y: b.bottom, color: GOLD, n: 10 });
    } else if (floor && this.fall > 130) { b.vy = -this.fall * BOUNCE.floor; b.vx *= 0.9; this.squash = Math.min(1, this.fall / 600); }
    else if (floor && b.vy >= 0) this.flying = false;
    if (this.flying) for (const e of w.entities) if (e instanceof Grump && overlaps(b, e.area)) e.boot(Math.sign(b.vx) || 1, w);
    for (const h of this.hoops) this.ring(h, w);
    if (tee !== undefined && !this.state.teed && b.cx >= tee) { this.state.teed = true; b.vx = 0; w.emit({ type: 'sound', name: 'press', x: tee, y }); }
    // Lost, forgotten or done with: back to where it started.
    const wanted = w.players.some((p) => p.present && Math.abs(p.body.cx - b.cx) < 90 && Math.abs(p.body.cy - b.cy) < 120);
    this.idle = floor && !this.resting && (this.scored || !wanted) && Math.abs(b.vx) < 90 && (this.light || this.state.teed) ? this.idle + TICK : 0;
    if (b.y > y + 420 || this.idle > (this.scored ? 0.35 : 1.8)) this.back(w);
  }
  private back(w: World) {
    const b = this.skin;
    w.emit({ type: 'burst', x: b.cx, y: b.cy, color: PAPER, n: 8 });
    this.dim = b.dim = this.homeDim;
    b.x = Math.round(this.home - this.size / 2); b.y = this.props.y - this.size - 130; b.vx = b.vy = b.rx = b.ry = 0;
    this.flying = this.scored = false; this.idle = 0; this.fall = 0; this.by = null;
    w.emit({ type: 'burst', x: b.cx, y: b.cy, color: PAPER, n: 8 });
  }
  private thump(w: World) { this.squash = Math.max(this.squash, 0.6); w.emit({ type: 'sound', name: 'pass', x: this.skin.cx, y: this.skin.cy }); }
  /** The ring is two points and a board to bounce off, with a way through in between. */
  private ring(h: Hoop, w: World) {
    if (apart(this, h)) return;
    const b = this.skin, r = this.size / 2, { y, board = 78 } = h.props, was = b.cy - b.movedY;
    if (was < y && b.cy >= y && b.vy > 0 && b.cx > h.left && b.cx < h.right) { this.scored = true; b.vx *= 0.25; b.vy *= 0.6; h.score(w, this.by); return; }
    const hit = (px: number, py: number) => {
      const dx = b.cx - px, dy = b.cy - py, d = Math.hypot(dx, dy);
      if (d >= r || d < 1) return;
      const nx = dx / d, ny = dy / d, into = b.vx * nx + b.vy * ny;
      if (into >= 0) return;
      b.vx -= (1 + BOUNCE.ring) * into * nx; b.vy -= (1 + BOUNCE.ring) * into * ny;
      if (into < -80) this.thump(w);
    };
    hit(h.left, y); hit(h.right, y);
    if (board) hit(h.right + 3, Math.max(y - board, Math.min(y, b.cy)));
  }
  override draw(g: Gfx) {
    const b = this.skin, c = g.c, r = this.size / 2, { tee, x, y } = this.props;
    const plate = tee ?? x; g.box(plate - 24, y - 3, 48, 6, GOLD, 3, 2);
    if (!this.state.out) return;
    // A shadow says where it will come down.
    if (this.flying && b.bottom < y) { c.fillStyle = '#1d1a2b33'; c.beginPath(); c.ellipse(b.cx, y, r * 0.8, 4, 0, 0, 7); c.fill(); }
    // Stretched along the way it flies, flat when it hits something.
    const speed = Math.min(0.13, Math.hypot(b.vx, b.vy) / 6500) * (this.flying ? 1 : 0), way = Math.atan2(b.vy, b.vx);
    c.save(); c.translate(b.cx, b.bottom - r);
    c.rotate(way); c.scale(1 + speed, 1 - speed); c.rotate(-way);
    c.translate(0, r); c.scale(1 + this.squash * 0.2, 1 - this.squash * 0.2); c.translate(0, -r); c.rotate(this.turn);
    const hues = ['#ff6f91', PAPER, '#4cc9f0', PAPER, '#ffd23f', PAPER];
    hues.forEach((hue, i) => { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r - 1, (i * Math.PI) / 3, ((i + 1) * Math.PI) / 3); c.closePath(); c.fillStyle = hue; c.fill(); });
    c.beginPath(); c.arc(0, 0, r - 1, 0, 7); c.lineWidth = 3; c.strokeStyle = edge('#ff6f91'); c.stroke(); g.circle(0, 0, r * 0.2, PAPER, 2);
    c.restore();
    c.fillStyle = '#ffffff66'; c.beginPath(); c.ellipse(b.cx - r * 0.35, b.y + r * 0.5, r * 0.26, r * 0.15, -0.6, 0, 7); c.fill();
    if (this.heavy > 1 && !this.state.teed) g.count(this.pushers, this.heavy, b.cx, b.y - 24);
  }
}
