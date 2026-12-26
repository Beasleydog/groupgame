import { expect, it } from 'vitest';
import { awards } from '../../src/host/awards.ts';

const none = { deaths: 0, kills: 0, jumps: 0, shoves: 0, throws: 0, coins: 0 };

it('gives seven people seven different titles, even when all they did was jump', () => {
  const titles = awards([19, 19, 21, 20, 18, 15, 12].map((jumps) => ({ ...none, jumps })));
  expect(new Set(titles).size).toBe(7);
  expect(titles[2]).toBe('Never stopped jumping · 21');
});
it('names whoever did the most, once', () => {
  const titles = awards([{ ...none, kills: 3, jumps: 30 }, { ...none, kills: 1, jumps: 9 }, { ...none, coins: 2, jumps: 30 }]);
  expect(titles[0]).toBe('Most likely to be blamed · 3');
  expect(titles[2]).toBe('Coin goblin · 2');
  expect(titles[1]).not.toContain('·');
});
