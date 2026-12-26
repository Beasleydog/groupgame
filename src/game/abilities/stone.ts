import { PLAYER, TICK } from '../core/constants.ts';
import type { Ability } from './index.ts';

/**
 * Hold to be a statue. Nothing hurts it, nothing moves it, beams stop at it, and it drops straight
 * down. So a friend can stand in the spikes and be the floor, for exactly as long as they hold on.
 */
export const stone: Ability = {
  label: 'STONE',
  hold(p, w, held) {
    const b = p.body, on = held && p.present && !p.heldBy;
    if (on !== p.stone) {
      p.stone = on;
      w.emit({ type: 'sound', name: 'stone', x: b.cx, y: b.cy });
      w.emit({ type: 'burst', x: b.cx, y: b.bottom, color: '#b9b4c6', n: 6 });
      if (on) w.emit({ type: 'buzz', player: p.slot, ms: 25 });
    }
    if (on) { b.vx = 0; b.vy = Math.min(PLAYER.maxFall, b.vy + PLAYER.gravity * TICK); }
  },
};
