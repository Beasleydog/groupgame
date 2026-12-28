import type { Ability } from './index.ts';
import type { Body } from '../core/body.ts';
import { Player, release } from '../core/player.ts';
import type { World } from '../core/world.ts';

export const THROW = { vx: 440, vy: 680 };

/** Somebody, whoever they carry, whoever that one carries, and so on up. */
function stackOf(o: Body): Body[] {
  const out: Body[] = [];
  for (let at: Body | null = o; at; at = at.owner instanceof Player ? at.owner.holding : null) out.push(at);
  return out;
}
/** Nobody else holds them, and nobody just stands on them: only people held by the one below come along. */
function liftable(o: Body, p: Player, w: World): boolean {
  const v = o.owner;
  if (o === p.body || !(v instanceof Player) || v.heldBy) return false;
  const stack = stackOf(o);
  return !stack.includes(p.body) && w.physics.loadOn(o).size === stack.length - 1;
}

/**
 * Lift a teammate over your head, with whoever they are holding; again to throw. Whoever is thrown keeps hold of their own
 * passenger, and can throw them on in the air. They can mash jump to wriggle free.
 */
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
        // They look where they are going, so what they throw on goes that way too.
        v.facing = d;
        w.blame(v, p.slot);
        w.emit({ type: 'buzz', player: v.slot, ms: 80 });
      }
      w.emit({ type: 'sound', name: 'throw', x: b.cx, y: b.y });
      return;
    }
    if (p.cooldown > 0 || !p.grounded) return;
    const near = { x: d > 0 ? b.right - 6 : b.x - 20, y: b.y - 6, w: 26, h: b.h + 10 };
    const above = { x: b.x, y: b.y - 6, w: b.w, h: 6 };
    const usable = (o: Body) => liftable(o, p, w);
    const o = w.physics.query(above, usable)[0] ?? w.physics.query(near, usable)[0];
    if (!o) { w.emit({ type: 'sound', name: 'honk', x: b.cx, y: b.cy }); return; }
    // The whole stack has to fit over our head, or nobody moves.
    const stack = stackOf(o);
    let feet = b.y;
    const spots = stack.map((q) => ({ x: Math.round(b.cx - q.w / 2), y: feet -= q.h, w: q.w, h: q.h }));
    if (!spots.every((r) => w.physics.isFree(r, [b, ...stack]))) return;
    stack.forEach((q, i) => { q.x = spots[i].x; q.y = spots[i].y; q.rx = q.ry = 0; q.vx = q.vy = 0; });
    const v = o.owner as Player;
    p.act = { kind: 'grab', at: w.time };
    p.holding = o; v.heldBy = p; v.escape = 0;
    w.emit({ type: 'sound', name: 'grab', x: b.cx, y: b.y });
    w.emit({ type: 'buzz', player: v.slot, ms: 40 });
  },
};
