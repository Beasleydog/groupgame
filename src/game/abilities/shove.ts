import type { Ability } from './index.ts';
import { Player } from '../core/player.ts';

/** Knock whoever is in front of you off their feet. Has no legitimate use. */
export const shove: Ability = {
  label: 'SHOVE',
  use(p, w) {
    if (p.cooldown > 0 || p.stun > 0) return;
    p.cooldown = 0.55;
    p.act = { kind: 'shove', at: w.time };
    const b = p.body, d = p.facing;
    const reach = { x: d > 0 ? b.right - 4 : b.x - 28, y: b.y - 4, w: 32, h: b.h + 8 };
    const hit = w.physics.query(reach, (o) => o !== b && o.owner instanceof Player);
    for (const o of hit) {
      const v = o.owner as Player;
      v.launch(d * 400, -240);
      v.stun = 0.3;
      w.blame(v, p.slot);
      w.stats[p.slot].shoves++;
      w.emit({ type: 'buzz', player: v.slot, ms: 60 });
    }
    if (hit.length) w.emit({ type: 'burst', x: hit[0].cx, y: hit[0].cy, color: '#ffffff', n: 8 });
    w.emit({ type: 'sound', name: hit.length ? 'shove' : 'honk', x: b.cx, y: b.cy });
  },
};
