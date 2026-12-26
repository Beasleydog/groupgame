import { describe, expect, it, vi } from 'vitest';
import { plan, PUZZLES } from '../../src/game/rooms/errands.ts';
import { tryRoom } from './lab.ts';

// These play whole rooms and levels, which takes a while on a busy computer.
vi.setConfig({ testTimeout: 60_000 });

describe('puzzles of sheds', () => {
  it('opens things in the order they need each other, and nothing else', () => {
    expect(plan([{ lock: 'bush', holds: 'bun' }, { lock: 'hole', holds: 'fire' }, { holds: 'pea' }, { lock: 'held', holds: 'wind' }], ['bun'])).toEqual([1, 0]);
  });
  it('refuses a puzzle nobody could solve', () => {
    expect(() => plan([{ lock: 'bush', holds: 'fire' }], ['fire'])).toThrow();
    expect(() => plan([{ holds: 'fire' }], ['water'])).toThrow();
  });
  it.each(Object.keys(PUZZLES).flatMap((k) => [2, 7].map((n) => [k, n] as const)))('%s can be done by %i', (k, n) => {
    const r = tryRoom('puzzle-' + k, n);
    expect(r.won).toBe(true);
    expect(r.resets).toBe(0);
  });
});
