import { describe, expect, it } from 'vitest';
import { LEVELS } from '../../src/game/levels/index.ts';
import { play } from '../../src/game/bots/play.ts';

/**
 * Bots play every level through the real physics. If they cannot finish it, neither can people.
 * One group size and every other level (half 0 or 1) per file, because the test runner plays files side by side.
 */
export function proveLevels(n: number, half: 0 | 1) {
  describe(`${n} players`, () => {
    it.each(LEVELS.filter((_, i) => i % 2 === half).map((l) => [l.id, l] as const))('can finish %s', (_, level) => {
      const r = play(level, n);
      expect(r.won, `stuck after ${r.time.toFixed(0)}s: ${r.log.join(' | ')}`).toBe(true);
    }, 120_000);
  });
}
