import { it, expect } from 'vitest';
import { GAP, RISE, Walk, Input, zone } from '../../src/controller/input';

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
const MID = 200;
function thumb(x: number, y = 200) {
  const w = new Walk(MID), at = { x, y, t: 0 };
  w.start(x, y, 0);
  /** Moves like a thumb: slow, fast, slow, seen 60 times a second. Says how many jumps it was. */
  const go = (dx: number, dy: number, ms: number) => {
    const { x, y, t } = at;
    let jumps = 0;
    for (let gone = 16; gone < ms + 16; gone += 16) {
      const k = Math.min(1, gone / ms), e = k * k * (3 - 2 * k);
      Object.assign(at, { x: x + dx * e, y: y + dy * e, t: t + gone });
      if (w.move(at.x, at.y, at.t)) jumps++;
    }
    return jumps;
  };
  return { w, at, go };
}
it('runs the way of the side it lands on, at once, and stands still in the gap', () => {
  expect(thumb(100).w.bits).toBe(1);
  expect(thumb(300).w.bits).toBe(2);
  expect(thumb(MID).w.bits).toBe(0);
  const { w } = thumb(100);
  w.end();
  expect(w.bits).toBe(0);
});
it('turns round by sliding across, and does not flutter on an edge', () => {
  const { w, go } = thumb(140);
  go(120, 0, 150); expect(w.bits).toBe(2);
  go(-120, 0, 150); expect(w.bits).toBe(1);
  go(MID - GAP - 140, 0, 100);
  for (let i = 0; i < 6; i++) { go(i % 2 ? -4 : 4, 0, 32); expect(w.bits).toBe(1); }
});
it('jumps once for a slide up, fast or slow, at a slant, still going the same way', () => {
  for (const [size, ms] of [[30, 60], [40, 200], [60, 90], [90, 160], [60, 500]])
    for (const slant of [-0.5, 0, 0.5])
      for (const x of [160, 240, 100]) {
        const { w, go } = thumb(x), way = w.bits;
        // Far enough over is really the other side.
        const over = x + slant * size;
        expect(go(slant * size, -size, ms), `${size}px in ${ms}ms, slant ${slant}`).toBe(1);
        expect(w.up).toBe(true);
        if (Math.abs(over - MID) < GAP || Math.sign(over - MID) === Math.sign(x - MID)) expect(w.bits).toBe(way);
      }
});
it('jumps on the spot from the gap', () => {
  const { w, go } = thumb(MID);
  expect(go(0, -40, 100)).toBe(1);
  expect(w.bits).toBe(0);
});
it('holds jump until the thumb comes down, and jumps again for every slide', () => {
  for (const back of [0.3, 0.6, 1]) {
    const { w, go } = thumb(100, 300);
    let n = 0;
    for (let i = 0; i < 5; i++) { n += go(0, -35, 90); expect(w.up).toBe(true); n += go(0, 35 * back, 110); expect(w.up).toBe(false); }
    expect(n, `back ${back}`).toBe(5);
  }
});
it('does not take sliding across in an arc, or creeping up, for a jump', () => {
  const { go } = thumb(120);
  let n = 0;
  for (let i = 0; i < 6; i++) n += go(i % 2 ? -140 : 140, i % 2 ? 50 : -50, 130);
  n += go(5, -70, 3000);
  expect(n).toBe(0);
});
it('fades in on the way up', () => {
  const { w, go } = thumb(100);
  expect(w.rise).toBe(0);
  go(0, -RISE / 2, 32); expect(w.rise).toBeGreaterThan(0.3); expect(w.rise).toBeLessThan(1);
  go(0, -RISE, 32); expect(w.rise).toBe(1);
});
it('still jumps after a rest half way up', () => {
  const { at, go } = thumb(100);
  expect(go(0, -14, 60)).toBe(0);
  at.t += 600;
  expect(go(0, -16, 60)).toBe(1);
});
