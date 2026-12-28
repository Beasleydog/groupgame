import { describe, expect, it } from 'vitest';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

// See tests/bundle.ts.
const { LEVELS, play } = await import(/* @vite-ignore */ pathToFileURL(resolve('node_modules/.cache/groupgame/play.mjs')).href) as typeof import('../../src/game/levels/index.ts') & typeof import('../../src/game/bots/play.ts');

/**
 * Bots play every level through the real physics. If they cannot finish it, neither can people.
 * This is the only place whole levels are played: tests about one level should build just the room they are about.
 * One group size and every other level (half 0 or 1) per file, because the test runner plays files side by side.
 */
export function proveLevels(n: number, half: 0 | 1) {
  describe(`${n} players`, () => {
    it.each(LEVELS.filter((_, i) => i % 2 === half).map((l) => [l.id, l] as const))('can finish %s', (_, level) => {
      const r = play(level, n);
      expect(r.won, `stuck after ${r.time.toFixed(0)}s: ${r.log.join(' | ')}`).toBe(true);
      // Tangled up once can happen to anybody. Twice means there is a spot where it always does.
      expect(r.resets, `went back to a checkpoint: ${r.log.join(' | ')}`).toBeLessThan(2);
    }, 120_000);
  });
}
