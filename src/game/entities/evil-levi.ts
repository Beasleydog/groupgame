import { apart, overlaps, type Rect } from '../core/body.ts';
import { Entity } from '../core/entity.ts';
import { TICK } from '../core/constants.ts';
import { GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { Power } from '../core/powers.ts';
import type { Player } from '../core/player.ts';
import type { World } from '../core/world.ts';
import { Ball } from './ball.ts';

const W = 44, H = 36, DAZE = 4.2;

export interface EvilLeviProps {
  /** Patrol bounds [x, to], y is the floor. */
  x: number; to: number; y: number;
  /** Optional starting x position inside [x, to]. */
  startX?: number;
  speed?: number;
  /** Drives his red remote-control car with red sunglasses: faster and wider. */
  rc?: boolean;
  /** Starts curled up asleep ("sleeps on your windows"). Walking gently is safe; jumping nearby wakes him furious. */
  sleep?: boolean;
  /** Lunges faster when somebody enters his zone (default true). */
  lunge?: boolean;
}

/**
 * Evil Levi: a mischievous curly-coated black doodle dog wearing a tan stitched collar and bright blue tag
 * (or red bandana & sunglasses in his red RC car). Touching his fangs kills you; booping his fluffy head makes
 * him sit dizzy with his pink tongue out (counting as weight 2 on buttons) and bounces you high. Also chases balls!
 */
export class EvilLevi extends Entity<EvilLeviProps, { gone: boolean }> {
  override state = { gone: false };
  override persistent = true;
  override z = 41;
  x = this.props.startX ?? (this.props.x + this.props.to) / 2;
  dir = -1;
  /** Seconds left sitting dizzy after a nose/head boop. */
  daze = 0;
  /** Still curled up asleep until somebody jumps nearby. */
  asleep = !!this.props.sleep;
  /** Grace window right after waking from sleep before he can bite. */
  private wake = 0;
  /** Currently chasing a player or a ball at sprint speed. */
  lunging = false;
  private bark = 0;
  private exit: { vx: number; vy: number; dy: number; turn: number; t: number } | null = null;
  private squash = 0;

  get w() { return this.props.rc ? 54 : W; }
  get area(): Rect { return { x: this.x - this.w / 2, y: this.props.y - H, w: this.w, h: H }; }
  get awake() { return !this.state.gone && !this.daze && !this.asleep; }
  /** Sitting obediently on a button counts double! */
  get weight() { return this.daze > 0 ? 2 : 1; }

  boot(dir: number, w: World) { if (!this.state.gone) this.leave(dir * 380, -560, w); }
  private leave(vx: number, vy: number, w: World) {
    this.state.gone = true; this.exit = { vx, vy, dy: 0, turn: 0, t: 0 };
    w.emit({ type: 'sound', name: 'squeak', x: this.x, y: this.props.y });
    w.emit({ type: 'burst', x: this.x, y: this.props.y - 18, color: '#3c88d8', n: 18 });
  }
  override poke(reach: Rect, _p: Player, w: World) {
    if (this.state.gone || !this.daze || !overlaps(reach, this.area)) return false;
    this.squash = 1; w.emit({ type: 'sound', name: 'boing', x: this.x, y: this.props.y });
    return true;
  }
  override struck(kind: Power, area: Rect, p: Player, w: World) {
    if (this.state.gone || !overlaps(area, this.area)) return;
    const d = Math.sign(this.x - p.body.cx) || 1;
    this.asleep = false;
    if (kind === 'fire') this.leave(d * 40, -420, w);
    if (kind === 'wind') this.leave(d * 620, -640, w);
    if (kind === 'spark') this.daze = DAZE * 2;
    if (kind === 'water') {
      this.daze = DAZE;
      this.x = Math.max(this.props.x + this.w / 2, Math.min(this.props.to - this.w / 2, this.x + d * 54));
    }
  }
  override update(w: World) {
    this.squash *= 0.86;
    this.bark = Math.max(0, this.bark - TICK);
    this.wake = Math.max(0, this.wake - TICK);
    if (this.exit) {
      const e = this.exit; e.t += TICK; this.x += e.vx * TICK; e.dy += e.vy * TICK; e.vy += 1500 * TICK; e.turn += e.vx * TICK * 0.03;
      if (e.t > 2) this.exit = null;
    }
    if (this.state.gone) return;
    const { x, to, y, rc, lunge = true } = this.props;
    const baseSpeed = this.props.speed ?? (rc ? 132 : 66);
    this.daze = Math.max(0, this.daze - TICK);
    if (this.daze && this.daze < 0.1 && w.playersIn({ x: this.x - 44, y: y - H, w: 88, h: H }).length) this.daze = 0.1;

    // Sleeping Levi wakes up angry if anyone jumps or gets thrown near him.
    if (this.asleep) {
      const loud = w.players.some((p) => p.present && !apart(p.body, this) && p.body.cx > x - 40 && p.body.cx < to + 40 && Math.abs(p.body.bottom - y) < 120 && (w.time - p.jumpedAt < 0.15 || p.thrown > 0));
      if (loud) {
        this.asleep = false; this.bark = 0.7; this.wake = 0.65; this.squash = 0.9;
        w.emit({ type: 'sound', name: 'growl', x: this.x, y }); w.emit({ type: 'shake', amount: 4 });
      }
      return;
    }

    this.lunging = false;
    if (!this.daze) {
      let spd = baseSpeed;
      // Fetch! If a ball is inside his patrol zone, Evil Levi chases the ball and parks eagerly right under it.
      const ball = w.entities.find((e): e is Ball => e instanceof Ball && e.state.out && !apart(e, this) && e.skin.cx > x + 8 && e.skin.cx < to - 8 && Math.abs(e.skin.bottom - y) < 130);
      if (ball) {
        const d = ball.skin.cx - this.x;
        if (Math.abs(d) > 8) { this.dir = Math.sign(d); spd = baseSpeed * 1.9; this.lunging = true; }
        else { spd = 0; }
      } else if (lunge) {
        // Lunge toward a nearby player inside his patrol zone.
        const prey = w.players.filter((p) => p.present && !p.stone && !apart(p.body, this) && p.body.cx > x + 6 && p.body.cx < to - 6 && Math.abs(p.body.bottom - y) < 95)
          .sort((a, b) => Math.abs(a.body.cx - this.x) - Math.abs(b.body.cx - this.x))[0];
        if (prey && Math.abs(prey.body.cx - this.x) < 190 && Math.abs(prey.body.cx - this.x) > 10) {
          const want = Math.sign(prey.body.cx - this.x);
          if (want !== this.dir || !this.bark) { this.dir = want; if (!this.bark) { this.bark = 0.8; w.emit({ type: 'sound', name: 'growl', x: this.x, y }); } }
          spd = rc ? baseSpeed * 1.3 : baseSpeed * 1.65;
          this.lunging = true;
        }
      }
      const prevX = this.x;
      this.x += this.dir * spd * TICK;
      if (rc && w.ticks % 7 === 0) w.emit({ type: 'burst', x: this.x - this.dir * 24, y: y - 4, color: '#ffffff', n: 1 });
      if (this.x < x + this.w / 2) { this.x = x + this.w / 2; this.dir = 1; }
      if (this.x > to - this.w / 2) { this.x = to - this.w / 2; this.dir = -1; }
      // Respect closed doors and solid walls (so gates can physically cage Evil Levi!).
      const hit = this.area;
      for (const s of w.physics.bodies) {
        if (!s.active || !s.solid || s.dynamic || s.oneWay || apart(s, this) || !overlaps(hit, s)) continue;
        const leftSide = prevX < s.cx;
        this.x = Math.max(x + this.w / 2, Math.min(to - this.w / 2, leftSide ? s.x - this.w / 2 - 1 : s.right + this.w / 2 + 1));
        this.dir = leftSide ? -1 : 1;
        break;
      }
    }

    const me = this.area;
    for (const p of w.players) {
      if (!p.present || p.stone || apart(p.body, this) || !overlaps(p.body, { x: me.x + 4, y: me.y + 2, w: me.w - 8, h: me.h - 2 })) continue;
      if (p.snack?.kind === 'bun' || p.snack?.kind === 'chili') { this.leave(Math.sign(this.x - p.body.cx) * 380, -560, w); return; }
      if (this.daze > DAZE - 0.15) continue;
      if (this.daze && p.body.vy > 0) continue;
      // Booping his fluffy head makes him sit dizzy and launches the player extra high.
      if (p.body.vy > 60 || (p.body.vy > -40 && p.body.bottom < me.y + 16)) {
        this.daze = DAZE; this.squash = 1.5; p.launch(p.body.vx, -580);
        w.emit({ type: 'sound', name: 'boing', x: this.x, y: me.y });
        w.emit({ type: 'burst', x: this.x, y: me.y, color: '#3c88d8', n: 8 });
      } else if (!this.daze && this.wake <= 0) {
        w.kill(p, rc ? 'run over by Evil Levi' : 'bitten by Evil Levi');
        return;
      }
    }
  }

  override draw(g: Gfx) {
    if (this.state.gone && !this.exit) return;
    const { y, rc } = this.props, c = g.c, t = g.time, e = this.exit, dazed = this.daze > 0;
    const fur = dazed ? '#333142' : '#1b1a22', fluff = dazed ? '#4b485e' : '#31303d', chest = '#494657';
    c.save();
    c.translate(this.x, y + (e?.dy ?? 0));
    if (e) { c.globalAlpha = Math.max(0, 1 - e.t / 1.6); c.translate(0, -18); c.rotate(e.turn); c.translate(0, 18); }
    const sink = this.asleep ? 0.65 : dazed ? 0.8 : 1;
    const trot = dazed || this.asleep ? 0 : Math.sin(t * (this.lunging ? 22 : 14));
    c.scale(this.dir * (1 + this.squash * 0.2), sink - this.squash * 0.22);

    // Optional Red Remote-Control Car underneath Evil Levi!
    if (rc) {
      g.box(-26, -18, 52, 14, '#e63946', 5, 2.2);
      c.fillStyle = '#ffd43b'; c.fillRect(-22, -13, 44, 4);
      // Antenna at rear
      c.beginPath(); c.moveTo(-22, -18); c.lineTo(-26, -34); c.lineWidth = 2; c.strokeStyle = INK; c.stroke();
      g.circle(-26, -35, 2.5, '#ffd43b', 1.2);
      // Wheels
      for (const wx of [-15, 15]) { g.circle(wx, -5, 6, INK, 0); g.circle(wx, -5, 2.4, PAPER, 0); }
      c.translate(0, -13);
    }

    // Poodle-pom tail curving up at the back
    c.beginPath(); c.moveTo(-16, -15); c.quadraticCurveTo(-26, -21, -23, -29 + trot * 2);
    c.lineWidth = 3.2; c.strokeStyle = fur; c.lineCap = 'round'; c.stroke();
    g.circle(-23, -30 + trot * 2, 5.5, fur, 1.8);
    g.circle(-22, -31 + trot * 2, 2.5, fluff, 0);

    // Four stubby curly paws (hidden if in RC car)
    if (!rc) {
      for (const [i, lx] of [-13, -5, 6, 13].entries()) {
        const lift = Math.max(0, (i % 2 ? trot : -trot) * 4);
        g.box(lx - 4, -9 - lift, 8, 9, fur, 4, 1.6);
      }
    }

    // Fluffy cloud-like curly torso
    for (const [cx, cy, r] of [[-12, -15, 9], [-3, -17, 11], [6, -16, 10], [12, -14, 8], [-7, -21, 8], [3, -22, 8]] as const) {
      c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fillStyle = fur; c.fill();
    }
    // Subtle dark-slate curl highlights & lighter chest patch
    for (const [cx, cy, r] of [[-9, -20, 4], [0, -22, 4.5], [-14, -14, 3.5], [7, -20, 3.5]] as const) {
      c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fillStyle = fluff; c.fill();
    }
    c.beginPath(); c.ellipse(11, -12, 5, 5.5, 0, 0, Math.PI * 2); c.fillStyle = chest; c.fill();

    // Signature collar: warm tan stitched collar + bright blue circular tag (or red bandana in RC car!)
    if (rc) {
      g.poly([[4, -18], [17, -16], [12, -6]], '#e63946', 1.8);
    } else {
      c.beginPath(); c.moveTo(4, -18); c.quadraticCurveTo(12, -14, 17, -17);
      c.lineWidth = 5; c.strokeStyle = '#c89b6e'; c.lineCap = 'round'; c.stroke();
      c.setLineDash([2.5, 2.5]); c.lineWidth = 1.4; c.strokeStyle = '#fff5e6'; c.stroke(); c.setLineDash([]);
      // Bright blue circular Levi tag
      g.circle(15, -11, 4.2, '#3c88d8', 1.5);
    }

    // Big fluffy mop-top head + floppy shaggy ears
    const hy = this.asleep ? -17 : -25;
    for (const [cx, cy, r] of [[8, hy - 5, 8], [15, hy - 6, 8], [12, hy - 1, 9], [18, hy, 7.5], [4, hy - 1, 7]] as const) {
      c.beginPath(); c.arc(cx, cy, r, 0, Math.PI * 2); c.fillStyle = fur; c.fill();
    }
    // Floppy shaggy ear hanging down cheek
    c.beginPath(); c.ellipse(3, hy + 4, 5.5, 9, 0.25, 0, Math.PI * 2); c.fillStyle = fluff; c.fill(); c.lineWidth = 1.8; c.strokeStyle = INK; c.stroke();
    // Curl highlights on mop-top
    g.circle(10, hy - 7, 3.2, fluff, 0); g.circle(16, hy - 7, 2.8, fluff, 0);

    // Eyes: sleeping Zzz, dizzy spirals, red sunglasses (RC), or glowing evil red eyes!
    if (this.asleep) {
      c.beginPath(); c.moveTo(11, hy - 1); c.lineTo(17, hy - 1); c.lineWidth = 2.2; c.strokeStyle = PAPER; c.stroke();
    } else if (dazed) {
      for (const ex of [11, 18]) {
        c.beginPath();
        for (let a = 0; a < 7; a += 0.6) c.lineTo(ex + Math.cos(a + t * 6) * a * 0.45, hy - 2 + Math.sin(a + t * 6) * a * 0.45);
        c.lineWidth = 1.4; c.strokeStyle = PAPER; c.stroke();
      }
    } else if (rc) {
      // Iconic red-framed wayfarer sunglasses!
      g.box(9, hy - 6, 7, 5, '#111118', 1.5, 1.8);
      g.box(16, hy - 6, 7, 5, '#111118', 1.5, 1.8);
      c.strokeStyle = '#e63946'; c.lineWidth = 2; c.strokeRect(9, hy - 6, 7, 5); c.strokeRect(16, hy - 6, 7, 5);
    } else {
      for (const ex of [12, 19]) {
        g.circle(ex, hy - 2, 3.4, '#ff2e3d', 1.2);
        g.circle(ex + 0.9, hy - 2, 1.4, '#fff2b2', 0);
      }
      // Angry evil furrowed brow
      c.beginPath(); c.moveTo(8, hy - 7); c.lineTo(15, hy - 4); c.lineTo(22, hy - 7);
      c.lineWidth = 2.4; c.strokeStyle = '#ff6b6b'; c.lineCap = 'round'; c.stroke();
    }

    // Shiny oval button nose
    c.beginPath(); c.ellipse(21, hy + 2, 3.2, 2.3, 0, 0, Math.PI * 2); c.fillStyle = '#0c0b10'; c.fill();
    g.circle(20, hy + 1.2, 0.9, '#ffffffcc', 0);

    // Mouth: happy pink lolling tongue when booped/dazed, sharp fangs when awake!
    if (dazed) {
      c.beginPath(); c.ellipse(18, hy + 7, 3.5, 4.5, 0.15, 0, Math.PI * 2); c.fillStyle = '#ff7eb3'; c.fill(); c.lineWidth = 1.4; c.strokeStyle = INK; c.stroke();
    } else if (!this.asleep) {
      c.beginPath(); c.moveTo(13, hy + 5); c.lineTo(22, hy + 5); c.lineWidth = 2; c.strokeStyle = '#ff5964'; c.stroke();
      // Little sharp fangs
      g.poly([[15, hy + 5], [17, hy + 9], [18.5, hy + 5]], PAPER, 1);
      g.poly([[19.5, hy + 5], [21, hy + 9], [22.5, hy + 5]], PAPER, 1);
    }

    c.restore();

    // Overhead status indicators (unflipped!)
    if (this.asleep) {
      const bob = Math.sin(t * 2.5) * 4;
      g.text('z', this.x + 12, y - 34 + bob, 13, '#d7d3ff');
      g.text('Z', this.x + 21, y - 45 - bob, 17, '#ffffff');
    } else if (dazed && !e) {
      for (let i = 0; i < 3; i++) {
        const a = t * 4.5 + i * 2.1;
        g.text('🦴', this.x + Math.cos(a) * 18, y - (rc ? 54 : 44) + Math.sin(a) * 5, 12, GOLD);
      }
    } else if (this.bark > 0.3) {
      g.text('!', this.x + this.dir * 10, y - (rc ? 56 : 46), 20, '#ff2e3d');
    }
  }
}
