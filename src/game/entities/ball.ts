import { overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { edge, GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { Power } from '../core/powers.ts';
import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';

export interface BallProps {
  x: number; y: number; size?: number;
  /** People it takes to get it rolling. */
  need?: number;
  /** Settles here on the way, ready to be sent off. */
  tee?: number;
  /** The basket it is meant for, and what that switches on. */
  goal?: Rect; emits?: string;
}
/** How a poke and a gust send it off. */
export const KICK = { vx: 330, vy: 440 }, BLOW = { vx: 640, vy: 620 };

/** A beach ball. It keeps rolling when you let go, hops when poked, flies in a gust, and always comes back. */
export class Ball extends Entity<BallProps, { teed: boolean; done: boolean }> {
  override state = { teed: false, done: false };
  override persistent = true;
  override z = 25;
  readonly size = this.props.size ?? 52;
  readonly heavy = this.props.need ?? 1;
  pushers = 0;
  readonly skin = this.body({ x: this.props.x, y: this.props.y - this.size, w: this.size, h: this.size, dynamic: true });
  private turn = 0;
  private squash = 0;
  private flying = false;
  /** Resting on its tee: a push no longer moves it. */
  get resting() { return this.state.teed && !this.flying && !this.state.done; }

  override restored() {
    const { tee, goal } = this.props;
    if (this.state.teed && tee !== undefined) this.skin.x = Math.round(tee - this.size / 2);
    if (this.state.done && goal) { this.skin.x = Math.round(goal.x + goal.w / 2 - this.size / 2); this.skin.y = goal.y - this.size; this.skin.active = false; }
  }
  private send(d: number, v: { vx: number; vy: number }, p: Player, w: World) {
    const b = this.skin;
    b.vx = d * v.vx; b.vy = -v.vy; this.squash = 1; this.flying = true;
    w.culprit.set(this.props.emits ?? 'ball', p.slot);
  }
  override poke(reach: Rect, p: Player, w: World) {
    if (this.state.done || !overlaps(reach, this.skin)) return false;
    // A big one laughs at a single finger.
    this.squash = 1;
    if (this.heavy === 1) this.send(p.facing, KICK, p, w); else if (w.physics.groundUnder(this.skin)) this.skin.vy = -160;
    w.emit({ type: 'sound', name: 'kick', x: this.skin.cx, y: this.skin.cy });
    return true;
  }
  override struck(kind: Power, area: Rect, p: Player, w: World) {
    if (kind !== 'wind' || this.state.done || !overlaps(area, this.skin)) return;
    this.send(p.facing, BLOW, p, w);
    w.emit({ type: 'sound', name: 'kick', x: this.skin.cx, y: this.skin.cy });
  }
  override move(w: World) {
    const b = this.skin, was = b.vx, floor = w.physics.groundUnder(b);
    if (this.state.done) return;
    const lean = (s: number) => w.players.filter((p) => p.present && p.dir === s && (s > 0 ? Math.abs(p.body.right - b.x) < 3 + (this.heavy - 1) * 32 : Math.abs(p.body.x - b.right) < 3 + (this.heavy - 1) * 32) && p.body.bottom > b.y + 8 && p.body.y < b.bottom).length;
    const right = lean(1), left = lean(-1); this.pushers = Math.max(right, left);
    const s = right >= this.heavy ? 1 : left >= this.heavy ? -1 : 0;
    if (floor && !this.resting) b.vx = s ? s * Math.max(170, Math.abs(was)) : Math.abs(was) < 6 ? 0 : was * 0.985;
    if (this.resting) b.vx = 0;
  }
  override update(w: World) {
    const b = this.skin, { x, y, tee, goal, emits } = this.props, moved = b.movedX;
    this.turn += moved / (this.size / 2); this.squash *= 0.86;
    if (this.state.done) { if (emits) w.signals.emit(emits); return; }
    const floor = w.physics.groundUnder(b);
    if (Math.abs(b.vx) > 40 && !moved && floor) b.vx *= -0.45; // off a wall
    if (floor && this.flying && b.vy >= 0 && Math.abs(b.vx) < 60) this.flying = false;
    if (tee !== undefined && !this.state.teed && b.cx >= tee) { this.state.teed = true; b.vx = 0; w.emit({ type: 'sound', name: 'press', x: tee, y }); }
    if (goal && overlaps(b, goal) && b.vy >= 0) {
      this.state.done = true; b.active = false; b.vx = 0;
      b.x = Math.round(goal.x + goal.w / 2 - this.size / 2); b.y = goal.y + goal.h - this.size;
      w.emit({ type: 'burst', x: b.cx, y: b.y, color: GOLD, n: 26 }); w.emit({ type: 'sound', name: 'unlock', x: b.cx, y: b.cy });
    } else if (b.y > y + 420) {
      b.x = Math.round(this.state.teed && tee !== undefined ? tee - this.size / 2 : x); b.y = y - this.size - 170; b.vx = b.vy = 0; this.flying = false;
      w.emit({ type: 'burst', x: b.cx, y: b.cy, color: PAPER, n: 10 });
    }
  }
  override draw(g: Gfx) {
    const b = this.skin, c = g.c, r = this.size / 2, { goal, tee, y } = this.props;
    if (tee !== undefined && !this.state.done) { g.box(tee - 26, y - 4, 52, 7, GOLD, 3, 2); }
    if (goal) {
      const top = goal.y + goal.h * 0.4;
      c.beginPath(); c.moveTo(goal.x, top); c.lineTo(goal.x + 10, goal.y + goal.h); c.lineTo(goal.x + goal.w - 10, goal.y + goal.h); c.lineTo(goal.x + goal.w, top);
      c.fillStyle = '#ffffff44'; c.fill(); c.lineWidth = 2; c.strokeStyle = '#ffffffcc';
      for (let i = 1; i < 6; i++) { const k = i / 6; c.moveTo(goal.x + goal.w * k, top); c.lineTo(goal.x + 10 + (goal.w - 20) * k, goal.y + goal.h); }
      c.stroke();
    }
    c.save(); c.translate(b.cx, b.bottom); c.scale(1 + this.squash * 0.2, 1 - this.squash * 0.2); c.translate(0, -r); c.rotate(this.turn);
    const hues = ['#ff6f91', PAPER, '#4cc9f0', PAPER, '#ffd23f', PAPER];
    hues.forEach((hue, i) => { c.beginPath(); c.moveTo(0, 0); c.arc(0, 0, r - 1, (i * Math.PI) / 3, ((i + 1) * Math.PI) / 3); c.closePath(); c.fillStyle = hue; c.fill(); });
    c.beginPath(); c.arc(0, 0, r - 1, 0, 7); c.lineWidth = 3; c.strokeStyle = edge('#ff6f91'); c.stroke(); g.circle(0, 0, r * 0.2, PAPER, 2);
    c.restore();
    c.fillStyle = '#ffffff66'; c.beginPath(); c.ellipse(b.cx - r * 0.35, b.y + r * 0.5, r * 0.26, r * 0.15, -0.6, 0, 7); c.fill();
    if (this.heavy > 1 && !this.state.teed) g.count(this.pushers, this.heavy, b.cx, b.y - 24);
    if (goal) { g.box(goal.x - 5, goal.y + goal.h * 0.4 - 5, goal.w + 10, 9, '#ff7a4d', 4, 2.4); }
    c.fillStyle = INK;
  }
}
