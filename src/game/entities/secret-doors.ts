import { apart } from '../core/body.ts';
import { TICK } from '../core/constants.ts';
import { Entity } from '../core/entity.ts';
import { DANGER, GOLD, INK, PAPER, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';
import { RUNE_W, RUNES, rune } from './code-lock.ts';

export interface SecretDoorsProps {
  /** Four doors [▲, ●, ■, ★]: first two are Ground tier, last two are Upper tier. */
  doors: { x: number; y: number }[];
  /** Horizontal room span where phone deduction clues are broadcast. */
  zone: { x: number; w: number };
  /** Signal emitted once both split-tier rounds are cleared. */
  emits: string;
}

const TRAPS = ['Levi', 'Fake', 'Chomp'] as const;
const PART = 9;

/**
 * Four two-tier Rune Doors (▲ ● downstairs, ■ ★ upstairs), played over 2 guaranteed split-tier
 * rounds. Nobody is told the safe door: phones receive elimination trap clues + an alternating
 * Action! Armer. Hitting a wrong door triggers an instant comedic trap gag and resets the room.
 */
export class SecretDoors extends Entity<SecretDoorsProps, { done: boolean }> {
  override state = { done: false };
  override persistent = true;
  override z = 22;
  readonly blocks = this.props.doors.map((d) => this.body({ x: d.x, y: d.y - 44, w: RUNE_W, h: 44 }));
  rounds: number[] = [];
  round = 0;
  armed = false;
  private bump = [0, 0, 0, 0];
  private trapGag: { idx: number; kind: string; t: number } | null = null;

  get safe(): number { return this.rounds[this.round] ?? 0; }

  override init(w: World) {
    const groundSafe = w.rng.int(2);       // 0 (▲) or 1 (●)
    const upperSafe = 2 + w.rng.int(2);    // 2 (■) or 3 (★)
    this.rounds = w.rng.int(2) === 0 ? [groundSafe, upperSafe] : [upperSafe, groundSafe];
    this.round = 0;
    this.armed = false;
    this.trapGag = null;
  }

  override update(w: World) {
    this.bump = this.bump.map((b) => b * 0.8);
    if (this.trapGag) {
      this.trapGag.t -= TICK;
      if (this.trapGag.t <= 0) this.trapGag = null;
    }
    const { zone, emits } = this.props;
    if (this.state.done) { w.signals.emit(emits); return; }

    const near = w.players.some((p) => p.present && p.body.cx >= zone.x && p.body.cx <= zone.x + zone.w);
    const callerSlot = (this.round + (w.n >= 4 ? 3 : 0)) % w.n;
    const caller = w.players[callerSlot];
    if (near && !this.armed && caller?.input.actionPressed) {
      this.armed = true;
      w.emit({ type: 'sound', name: 'press', x: caller.body.cx, y: caller.body.y });
    }

    if (near) {
      if (!this.armed) w.caller = callerSlot;
      const safe = this.safe;
      const wrong = [0, 1, 2, 3].filter((k) => k !== safe);
      for (const p of w.players) {
        const prefix = w.caller === p.slot ? 'Action! ' : '';
        if (w.n === 2) {
          if (p.slot === 0) w.secrets.set(p.slot, `${prefix}TRAPS: ${RUNES[wrong[0]]} (${TRAPS[0]}), ${RUNES[wrong[1]]} (${TRAPS[1]})`);
          else w.secrets.set(p.slot, `${prefix}TRAP: ${RUNES[wrong[2]]} (${TRAPS[2]})`);
        } else if (w.n === 3) {
          w.secrets.set(p.slot, `${prefix}NOT ${RUNES[wrong[p.slot]]} (${TRAPS[p.slot]})`);
        } else {
          // 4–7p: 3 trap eliminators + 1 Armer + tier hints for extra players.
          const order = Array.from({ length: w.n }, (_, i) => (callerSlot + i) % w.n);
          const pos = order.indexOf(p.slot);
          if (pos === 0) w.secrets.set(p.slot, `${prefix}ARMER! Ask which door is safe!`);
          else if (pos <= 3) w.secrets.set(p.slot, `NOT ${RUNES[wrong[pos - 1]]} (${TRAPS[pos - 1]})`);
          else w.secrets.set(p.slot, safe >= 2 ? 'SAFE IS UPSTAIRS!' : 'SAFE IS GROUND!');
        }
      }
    }

    if (!this.armed) return;
    this.blocks.forEach((b, i) => {
      if (!this.armed) return;
      const hit = w.players.find((p) => p.present && !apart(p.body, b) && p.body.y === b.bottom && p.body.x < b.right && p.body.right > b.x && w.time - p.jumpedAt < 0.4 && !p.grounded
        && Math.min(p.body.right, b.right) - Math.max(p.body.x, b.x) > PART);
      if (!hit || this.bump[i] > 0.05) return;
      this.bump[i] = 1;
      this.armed = false;
      if (i === this.safe) {
        this.round++;
        w.emit({ type: 'sound', name: 'rune', x: b.cx, y: b.y });
        w.emit({ type: 'burst', x: b.cx, y: b.y, color: '#7be08a', n: 12 });
        if (this.round >= this.rounds.length) {
          this.state.done = true;
          w.secrets.clear();
          w.emit({ type: 'sound', name: 'unlock', x: b.cx, y: b.y });
          w.emit({ type: 'burst', x: zone.x + zone.w / 2, y: b.y - 40, color: GOLD, n: 30 });
        }
      } else {
        const wrongIdx = [0, 1, 2, 3].filter((k) => k !== this.safe).indexOf(i);
        const kind = TRAPS[wrongIdx] ?? 'Trap';
        this.trapGag = { idx: i, kind, t: 0.45 };
        w.emit({ type: 'sound', name: kind === 'Fake' ? 'honk' : kind === 'Levi' ? 'growl' : 'wrong', x: b.cx, y: b.y });
        w.emit({ type: 'burst', x: b.cx, y: b.y, color: DANGER, n: 18 });
        w.emit({ type: 'shake', amount: 7 });
        w.kill(hit, `opened the ${kind} door`);
      }
    });
  }

  override draw(g: Gfx) {
    this.blocks.forEach((b, i) => {
      const up = this.bump[i] * -9;
      const isGag = this.trapGag?.idx === i;
      const fill = this.state.done ? '#b6f3bf' : isGag ? DANGER : this.armed ? '#fff8d6' : PAPER;
      g.box(b.x, b.y + up, b.w, b.h, fill, 9, 3.5);
      rune(g, i, b.cx, b.cy + up, 13);
      if (isGag && this.trapGag) g.text(this.trapGag.kind.toUpperCase() + '!', b.cx, b.y - 16, 13, DANGER);
    });
    const { zone } = this.props, cx = zone.x + zone.w / 2, py = this.blocks[0].y - 52;
    g.box(cx - 46, py - 16, 92, 32, INK, 10, 0);
    for (let r = 0; r < this.rounds.length; r++) {
      const x = cx + (r - 0.5) * 32;
      g.circle(x, py, 7, r < this.round || this.state.done ? '#7be08a' : r === this.round ? (this.armed ? GOLD : '#ffffff') : '#6f6888', 0);
    }
  }
}
