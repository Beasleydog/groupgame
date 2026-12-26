import { it, expect } from 'vitest';
import { hit, Input } from '../../src/controller/input';
it('maps the entire play area and excludes the strip in either orientation', () => {
  for (let x = 0; x < 800; x++) {
    const expected = x < 200 ? 1 : x < 400 ? 2 : x < 560 ? 8 : 4;
    expect(hit(x, 100, 800, 390, 60)).toBe(expected);
    expect(hit(290, x, 390, 800, 60)).toBe(expected);
    expect(hit(350, x, 390, 800, 60)).toBe(0);
  }
});
it('counts each rising edge and wraps counters', () => {
  const input = new Input();
  for (let i = 0; i < 257; i++) {
    input.set(4);
    input.set(5);
    input.set(13);
    input.set(13);
    input.set(0);
  }
  expect(input.packet).toMatchObject({ a: 1, j: 1, b: 0 });
});
