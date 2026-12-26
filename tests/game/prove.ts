import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels/index.ts';
import { play } from '../../src/game/bots/play.ts';

/** Bots play every level through the real physics. If they cannot finish it, neither can people. */
export function proveLevels(sizes: number[]) {
  describe.each(sizes)('%i players', (n) => {
    it.each(LEVELS.map((l) => [l.id, l] as const))('can finish %s', (_, level) => {
      const r = play(level, n, 150);
      expect(r.won, `stuck after ${r.time.toFixed(0)}s: ${r.log.join(' | ')}`).toBe(true);
    }, 30_000);
  });
}
