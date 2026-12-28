import { it, expect } from 'vitest';
import { Flick, Input, zone } from '../../src/controller/input';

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
it('runs whichever way the thumb was last nudged, wherever it is', () => {
  const s = new Flick();
  s.start(300, 200); expect(s.bits).toBe(0);
  s.move(306, 203, 100); expect(s.bits).toBe(0);
  s.move(315, 203, 200); expect(s.bits).toBe(2);
  s.move(390, 210, 400); expect(s.bits).toBe(2);
  // Still far right of where it landed, and turning round all the same.
  s.move(384, 210, 500); expect(s.bits).toBe(2);
  s.move(364, 210, 600); expect(s.bits).toBe(1);
  s.move(364, 190, 900); expect(s.bits).toBe(1);
  s.end(); expect(s.bits).toBe(0);
});
/** Moves a thumb like a thumb: slow, fast, slow, seen 60 times a second. Says how many flicks it was. */
function sweep(f: Flick, at: { x: number; y: number; t: number }, dx: number, dy: number, ms: number) {
  const { x, y, t } = at;
  let flicks = 0;
  for (let gone = 16; gone < ms + 16; gone += 16) {
    const k = Math.min(1, gone / ms), e = k * k * (3 - 2 * k);
    Object.assign(at, { x: x + dx * e, y: y + dy * e, t: t + gone });
    if (f.move(at.x, at.y, at.t)) flicks++;
  }
  return flicks;
}
it('takes a small quick push up for one jump, at any slant, without turning round', () => {
  for (const [size, ms] of [[18, 60], [18, 110], [25, 120], [40, 200], [60, 90], [90, 160]])
    for (const slant of [-0.5, 0, 0.5]) {
      const f = new Flick(), at = { x: 100, y: 200, t: 0 };
      f.start(100, 200, 0);
      expect(sweep(f, at, 40, 0, 80)).toBe(0);
      // Resting on the glass, which sends nothing at all.
      at.t += 400;
      expect(sweep(f, at, slant * size, -size, ms), `${size}px in ${ms}ms, slant ${slant}`).toBe(1);
      expect(f.bits).toBe(2);
    }
});
it('jumps once for each of several flicks, however little the thumb comes back', () => {
  for (const back of [0.3, 0.6, 1]) {
    const f = new Flick(), at = { x: 100, y: 250, t: 0 };
    f.start(100, 250, 0);
    let n = 0;
    for (let i = 0; i < 5; i++) { n += sweep(f, at, 0, -35, 90); n += sweep(f, at, 0, 35 * back, 110); }
    expect(n, `back ${back}`).toBe(5);
  }
});
it('does not take running, turning round or creeping up for a flick', () => {
  const f = new Flick(), at = { x: 200, y: 200, t: 0 };
  f.start(200, 200, 0);
  let n = sweep(f, at, 60, -10, 120);
  for (let i = 0; i < 6; i++) n += sweep(f, at, i % 2 ? 60 : -60, i % 2 ? 20 : -20, 130);
  n += sweep(f, at, 5, -70, 1200);
  expect(n).toBe(0);
});
it('does not turn round when the thumb comes back from a flick, or only eases back', () => {
  for (const [out, up] of [[25, -30], [40, -50], [60, -60]] as const) {
    const f = new Flick(), at = { x: 100, y: 200, t: 0 };
    f.start(100, 200, 0);
    sweep(f, at, 40, 0, 80);
    at.t += 300;
    expect(sweep(f, at, out, up, 110)).toBe(1);
    sweep(f, at, -out, -up, 140);
    expect(f.bits, `back from ${out},${up}`).toBe(2);
    // Meaning it is another matter.
    at.t += 100;
    sweep(f, at, -40, 0, 110);
    expect(f.bits).toBe(1);
  }
  const f = new Flick(), at = { x: 100, y: 200, t: 0 };
  f.start(100, 200, 0);
  sweep(f, at, 60, 0, 120);
  sweep(f, at, -30, 5, 900);
  expect(f.bits).toBe(2);
});
it('still turns round at once for a quick nudge back', () => {
  const f = new Flick(), at = { x: 200, y: 200, t: 0 };
  f.start(200, 200, 0);
  sweep(f, at, 50, 0, 120);
  for (let i = 0; i < 6; i++) { sweep(f, at, i % 2 ? 32 : -32, 0, 90); expect(f.bits).toBe(i % 2 ? 2 : 1); }
});
