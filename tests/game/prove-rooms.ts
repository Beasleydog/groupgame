import { describe, expect, it } from 'vitest';
import { ROOMS, tryRoom } from './lab.ts';

/** The bots still get these wrong on their own. The two that are in a level do get through it there. This says so when it stops being true. */
const BEATEN = ['stairsShelled', 'hookLineLevi', 'terminalVelocity'];
const PARTS = 4;

/** Every room on its own. Shared out over a few files, because files run at the same time. */
export function proveRooms(part: number) {
  describe('every room on its own', () => {
    it.each(Object.keys(ROOMS).filter((_, i) => i % PARTS === part))('%s for 2, 4 and 7', (name) => {
      const tries = [2, 4, 7].map((n) => ({ n, ...tryRoom(name, n) })), stuck = tries.filter((r) => !r.won);
      if (BEATEN.includes(name)) expect(stuck.length, 'works now: take it off the list').toBeGreaterThan(0);
      else expect(stuck.map((r) => `${r.n} players: ${r.log.join(' | ')}`)).toEqual([]);
    }, 300_000);
  });
}
