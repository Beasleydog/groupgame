import type { Body } from '../core/body.ts';
import { TICK } from '../core/constants.ts';
import { Entity } from '../core/entity.ts';
import { DANGER, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';

export interface SecretBridgeProps {
  /** Left X of each column. */
  xs: number[];
  /** Width of each stone. */
  w: number;
  /** Low stone Y (floor) and high stone Y (overhead one-way). */
  lowY: number; highY: number;
  /** X range where blind runners stand; players inside see a blind prompt. */
  gauntletX: number; gauntletEnd: number;
  /** Lookout zones: each zone receives alternating steps (zone i gets steps matching index % zones.length === i). */
  lookouts: { x: number; w: number }[];
  /** Optional signal that turns the whole bridge solved/safe. */
  done?: string;
}

/**
 * Paired TOP ▲ / BOT ▼ mirage stepping stones over a hazard. Non-persistent so w.rng re-randomizes
 * on every death! Live per-column phone clues go ONLY to players inside the Lookout zones; landing
 * on the real stone flashes green & advances the clue, while the fake stone honks and breaks away.
 */
export class SecretBridge extends Entity<SecretBridgeProps> {
  override z = 20;
  /** True = TOP ▲ is real; False = BOT ▼ is real. */
  real: boolean[] = [];
  progress = 0;
  private slabs: { top: Body; bot: Body; ok: boolean; brokeTop: number; brokeBot: number }[] = [];

  safeY(i: number) {
    return this.real[i] ? this.props.highY : this.props.lowY;
  }

  override init(w: World) {
    const { xs, w: width, lowY, highY } = this.props;
    this.real = xs.map(() => w.rng.int(2) === 1);
    this.progress = 0;
    this.slabs = xs.map((x) => ({
      top: this.body({ x, y: highY, w: width, h: 18, oneWay: true }),
      bot: this.body({ x, y: lowY, w: width, h: 18, oneWay: true }),
      ok: false,
      brokeTop: 0,
      brokeBot: 0,
    }));
  }

  override update(w: World) {
    const { gauntletX, gauntletEnd, lookouts, done } = this.props;
    const finished = !!done && w.signals.test(done);

    for (let i = 0; i < this.slabs.length; i++) {
      const s = this.slabs[i];
      if (s.brokeTop > 0) s.brokeTop = Math.max(0, s.brokeTop - TICK);
      if (s.brokeBot > 0) s.brokeBot = Math.max(0, s.brokeBot - TICK);
      if (finished) continue;

      const realBody = this.real[i] ? s.top : s.bot;
      const fakeBody = this.real[i] ? s.bot : s.top;

      if (!s.ok && w.physics.ridersOf(realBody).some((b) => b.person)) {
        s.ok = true;
        if (i + 1 > this.progress) this.progress = i + 1;
        w.emit({ type: 'sound', name: 'rune', x: realBody.cx, y: realBody.y });
        w.emit({ type: 'burst', x: realBody.cx, y: realBody.y, color: '#7be08a', n: 10 });
      }
      if (fakeBody.active && w.physics.ridersOf(fakeBody).some((b) => b.person)) {
        fakeBody.active = false;
        if (this.real[i]) s.brokeBot = 0.6; else s.brokeTop = 0.6;
        w.emit({ type: 'sound', name: 'honk', x: fakeBody.cx, y: fakeBody.y });
        w.emit({ type: 'burst', x: fakeBody.cx, y: fakeBody.y, color: DANGER, n: 14 });
        w.emit({ type: 'shake', amount: 5 });
      }
    }

    if (finished) return;
    const step = Math.min(this.progress, this.real.length - 1);
    const active = w.players.some((p) => p.present && p.body.cx >= (lookouts[0]?.x ?? gauntletX) - 60 && p.body.cx <= gauntletEnd + 80);
    if (!active) return;

    const clue = `Step ${step + 1}: ${this.real[step] ? 'TOP ▲' : 'BOT ▼'}`;
    for (const p of w.players) {
      if (!p.present) continue;
      if (p.body.cx >= gauntletX && p.body.cx <= gauntletEnd) {
        w.secrets.set(p.slot, 'BLIND! Listen to the lookouts!');
        continue;
      }
      const zi = lookouts.findIndex((z) => p.body.cx >= z.x && p.body.cx <= z.x + z.w);
      if (zi >= 0) {
        if (step % lookouts.length === zi) w.secrets.set(p.slot, clue);
        else w.secrets.set(p.slot, `Step ${step + 1}: Other lookout!`);
      }
    }
  }

  override draw(g: Gfx) {
    const { w: width } = this.props, c = g.c;
    this.slabs.forEach((s, i) => {
      const drawStone = (b: Body, isTop: boolean, broke: number) => {
        if (!b.active) {
          if (broke > 0) {
            c.save(); c.globalAlpha = broke;
            g.box(b.x, b.y + (0.6 - broke) * 40, width, 18, DANGER, 5, 2.5);
            c.restore();
          }
          return;
        }
        const verified = s.ok && (isTop === this.real[i]);
        const fill = verified ? '#7be08a' : isTop ? '#ffd8a8' : '#d0ebff';
        g.box(b.x, b.y, width, 18, fill, 5, 2.5);
        g.text(isTop ? '▲' : '▼', b.cx, b.cy + 1, 12, INK);
      };
      drawStone(s.top, true, s.brokeTop);
      drawStone(s.bot, false, s.brokeBot);
    });
    c.fillStyle = PAPER;
  }
}
