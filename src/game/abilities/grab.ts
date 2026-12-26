import type { Ability } from './index.ts';
import { Player, release } from '../core/player.ts';

export const THROW = { vx: 440, vy: 680 };

/** Lift a teammate over your head; again to throw. They can mash jump to wriggle free. */
export const grab: Ability = {
  label: 'GRAB',
  use(p, w) {
    if (p.stun > 0) return;
    const b = p.body, d = p.facing;
    if (p.holding) {
      const o = p.holding, v = o.owner;
      release(p);
      p.cooldown = 0.3;
      p.act = { kind: 'throw', at: w.time };
      if (v instanceof Player) {
        v.launch(d * THROW.vx, -THROW.vy);
        v.thrown = 0.4;
        w.blame(v, p.slot);
        w.stats[p.slot].throws++;
        w.emit({ type: 'buzz', player: v.slot, ms: 80 });
      }
      w.emit({ type: 'sound', name: 'throw', x: b.cx, y: b.y });
      return;
    }
    if (p.cooldown > 0 || !p.grounded) return;
    const near = { x: d > 0 ? b.right - 6 : b.x - 20, y: b.y - 6, w: 26, h: b.h + 10 };
    const above = { x: b.x, y: b.y - 6, w: b.w, h: 6 };
    const usable = (o: typeof b) => {
      const v = o.owner;
      return o !== b && v instanceof Player && !v.heldBy && !v.holding && w.physics.loadOn(o).size === 0;
    };
    const o = w.physics.query(above, usable)[0] ?? w.physics.query(near, usable)[0];
    if (!o) { w.emit({ type: 'sound', name: 'honk', x: b.cx, y: b.cy }); return; }
    const x = Math.round(b.cx - o.w / 2), y = b.y - o.h;
    if (!w.physics.isFree({ x, y, w: o.w, h: o.h }, [o, b])) return;
    o.x = x; o.y = y; o.rx = o.ry = 0; o.vx = o.vy = 0;
    const v = o.owner as Player;
    p.act = { kind: 'grab', at: w.time };
    p.holding = o; v.heldBy = p; v.escape = 0;
    w.emit({ type: 'sound', name: 'grab', x: b.cx, y: b.y });
    w.emit({ type: 'buzz', player: v.slot, ms: 40 });
  },
};
