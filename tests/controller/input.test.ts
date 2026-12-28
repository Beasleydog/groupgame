import { it, expect } from 'vitest';
import { DEAD, FULL, REACH, RISE, Stick, Input, zone } from '../../src/controller/input';

it('gives the left half to the stick and the right half to the buttons, either way up', () => {
  for (let x = 0; x < 800; x++) {
    const expected = x < 400 ? 'stick' : 'action';
    expect(zone(x, 100, 800, 390, 60)).toBe(expected);
    expect(zone(290, x, 390, 800, 60)).toBe(expected);
    expect(zone(350, x, 390, 800, 60)).toBe('strip');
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
function thumb(x = 200, y = 200) {
  const s = new Stick(), at = { x, y, t: 0 };
  s.start(x, y, 0);
  /** Moves like a thumb: slow, fast, slow, seen 60 times a second. Says how many jumps it was. */
  const go = (dx: number, dy: number, ms: number) => {
    const { x, y, t } = at;
    let jumps = 0;
    for (let gone = 16; gone < ms + 16; gone += 16) {
      const k = Math.min(1, gone / ms), e = k * k * (3 - 2 * k);
      Object.assign(at, { x: x + dx * e, y: y + dy * e, t: t + gone });
      if (s.move(at.x, at.y, at.t)) jumps++;
    }
    return jumps;
  };
  return { s, at, go };
}
it('stands still where it lands, and goes faster the further it is dragged', () => {
  for (const side of [-1, 1]) {
    const { s, go } = thumb();
    expect(s.bits).toBe(0);
    go(side * (DEAD - 2), 0, 50); expect(s.bits).toBe(0);
    go(side * 4, 0, 50); expect(s.bits).toBe(side < 0 ? 1 : 2); expect(s.pace).toBeLessThan(30);
    let was = 0;
    for (let i = 0; i < 4; i++) { go(side * 9, 0, 50); expect(s.pace).toBeGreaterThan(was); was = s.pace; }
    expect(s.pace).toBe(100);
    s.end(); expect(s.bits).toBe(0);
  }
});
it('eases off again on the way back, and turns round soon however far the thumb went', () => {
  const { s, go } = thumb();
  go(200, 0, 200); expect(s.pace).toBe(100);
  go(-(REACH - FULL) - 15, 0, 100); expect(s.bits).toBe(2); expect(s.pace).toBeLessThan(90);
  go(-REACH, 0, 100); expect(s.bits).toBe(1);
});
it('does not stutter on the edge of standing still', () => {
  const { s, go } = thumb();
  go(DEAD + 1, 0, 50);
  for (let i = 0; i < 6; i++) { go(i % 2 ? 3 : -3, 0, 32); expect(s.bits).toBe(2); }
});
it('jumps once for a slide up, fast or slow, at a slant, still running', () => {
  for (const [size, ms] of [[24, 60], [40, 200], [60, 90], [90, 160], [60, 500]])
    for (const slant of [-0.4, 0, 0.4]) {
      const { s, go } = thumb();
      go(FULL + 8, 0, 100);
      expect(go(slant * size, -size, ms), `${size}px in ${ms}ms, slant ${slant}`).toBe(1);
      expect(s.up).toBe(true);
      expect(s.bits).toBe(2);
    }
});
it('jumps on the spot', () => {
  const { s, go } = thumb();
  expect(go(2, -40, 100)).toBe(1);
  expect(s.bits).toBe(0);
});
it('holds jump until the thumb comes down, and jumps again for every slide', () => {
  for (const back of [0.3, 0.6, 1]) {
    const { s, go } = thumb(100, 300);
    let n = 0;
    for (let i = 0; i < 5; i++) { n += go(0, -35, 90); expect(s.up).toBe(true); n += go(0, 35 * back, 110); expect(s.up).toBe(false); }
    expect(n, `back ${back}`).toBe(5);
  }
});
it('does not take sliding across in an arc, or creeping up, for a jump', () => {
  const { go } = thumb(120);
  let n = 0;
  for (let i = 0; i < 6; i++) n += go(i % 2 ? -140 : 140, i % 2 ? 45 : -45, 130);
  n += go(5, -70, 3000);
  expect(n).toBe(0);
});
it('fades in on the way up, and still jumps after a rest half way', () => {
  const { s, at, go } = thumb();
  expect(s.rise).toBe(0);
  expect(go(0, -RISE / 2, 60)).toBe(0); expect(s.rise).toBeGreaterThan(0.3); expect(s.rise).toBeLessThan(1);
  at.t += 600;
  expect(go(0, -RISE, 60)).toBe(1); expect(s.rise).toBe(1);
});
it('sends a new speed too, and nothing that says nothing', () => {
  const input = new Input();
  expect(input.set(2, 40)).toBe(true);
  expect(input.set(2, 40)).toBe(false);
  expect(input.set(2, 60)).toBe(true);
  expect(input.packet).toMatchObject({ b: 2, v: 60 });
});
