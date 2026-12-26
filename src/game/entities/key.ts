import { Entity } from '../core/entity.ts';
import { overlaps } from '../core/body.ts';
import { GOLD, type Gfx } from '../core/gfx.ts';
import type { World } from '../core/world.ts';
import { Exit } from './exit.ts';

/** Follows whoever touched it last. Bumping into the holder steals it. Opens every locked exit. */
export class Key extends Entity<{ x: number; y: number; when?: string }, { by: number | null; used: boolean }> {
  override state = { by: null as number | null, used: false };
  override persistent = true;
  override z = 60;
  x = this.props.x;
  y = this.props.y;
  private safe = 0;

  override restored(w: World) {
    const p = this.state.by === null ? null : w.players[this.state.by];
    if (p) { this.x = p.body.cx; this.y = p.body.y - 30; }
  }
  override update(w: World) {
    const s = this.state;
    if (s.used) return;
    this.safe -= 1 / 60;
    const holder = s.by === null ? null : w.players[s.by];
    if (holder && !holder.present) {
      if (holder.dead && w.mode === 'gentle') { s.by = null; this.x = this.props.x; this.y = this.props.y; }
      return;
    }
    if (!holder) {
      if (this.props.when && !w.signals.test(this.props.when)) return;
      const p = w.playersIn({ x: this.x - 16, y: this.y - 16, w: 32, h: 32 })[0];
      if (p) this.take(p.slot, w, 'key');
      return;
    }
    const b = holder.body;
    this.x += (b.cx - holder.facing * 26 - this.x) * 0.16;
    this.y += (b.y - 14 - this.y) * 0.16;
    for (const e of w.entities) if (e instanceof Exit && !e.state.open && overlaps(e.area, b)) { e.unlock(w); s.used = true; return; }
    if (this.safe <= 0) {
      const reach = { x: b.x - 3, y: b.y - 1, w: b.w + 6, h: b.h + 2 };
      const thief = w.playersIn(reach).find((p) => p !== holder && (p.dir !== 0 || !p.grounded));
      if (thief) this.take(thief.slot, w, 'steal');
    }
  }
  private take(slot: number, w: World, sound: 'key' | 'steal') {
    this.state.by = slot; this.safe = 0.9;
    w.emit({ type: 'sound', name: sound, x: this.x, y: this.y });
    w.emit({ type: 'burst', x: this.x, y: this.y, color: GOLD, n: 10 });
  }
  override draw(g: Gfx) {
    if (this.state.used) return;
    const x = this.x, y = this.y + Math.sin(g.time * 3) * 4;
    g.box(x - 3, y - 4, 22, 7, GOLD, 2, 2.5); g.box(x + 11, y, 6, 10, GOLD, 2, 2.5);
    g.circle(x - 7, y, 9, GOLD); g.circle(x - 7, y, 3, g.theme.sky, 2);
  }
}
