import { it, expect } from 'vitest';
import { Input, Pair, Slide, Stick, tipped, zone } from '../../src/controller/input';

it('gives the left half to the stick and the right half to the buttons, either way up', () => {
  for (let x = 0; x < 800; x++) {
    const expected = x < 400 ? 'stick' : 'action';
    expect(zone(x, 100, 800, 390, 60)).toBe(expected);
    expect(zone(290, x, 390, 800, 60)).toBe(expected);
    expect(zone(350, x, 390, 800, 60)).toBe('strip');
  }
});
it('starts the stick wherever the thumb lands, and ignores a wobble', () => {
  const s = new Stick(50, 0.24);
  s.start(300, 200);
  expect(s.bits).toBe(0);
  s.move(306, 206); expect(s.bits).toBe(0);
  s.move(320, 200); expect(s.bits).toBe(2);
  s.move(280, 200); expect(s.bits).toBe(1);
  s.end(); expect(s.bits).toBe(0);
});
it('drags the stick along, so turning round never means crossing the whole pad', () => {
  const s = new Stick(50, 0.24);
  s.start(100, 200);
  s.move(380, 200);
  expect(s.x).toBe(330);
  s.move(310, 200);
  expect(s.bits).toBe(1);
});
it('jumps when pushed up, straight or on the run, and again after a small dip', () => {
  const s = new Stick(60);
  s.start(200, 200);
  s.move(203, 185); expect(s.bits).toBe(0);
  s.move(214, 150); expect(s.bits).toBe(4);
  s.move(245, 155); expect(s.bits).toBe(6);
  s.move(245, 190); expect(s.bits).toBe(2);
  // Far past the rim, the stick follows, so coming down a little is enough to let go.
  s.move(200, 60); expect(s.bits).toBe(4);
  s.move(200, 105); expect(s.bits).toBe(0);
  s.move(200, 85); expect(s.bits).toBe(4);
});
it('does not jump when the thumb is pulled down and comes back', () => {
  const s = new Stick(60);
  s.start(200, 200);
  s.move(200, 260); s.move(200, 200); expect(s.bits & 4).toBe(0);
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
  const s = new Slide();
  s.start(300, 200); expect(s.bits).toBe(0);
  s.move(306, 203); expect(s.bits).toBe(0);
  s.move(315, 203); expect(s.bits).toBe(2);
  s.move(390, 210); expect(s.bits).toBe(2);
  // Still far right of where it landed, and turning round all the same.
  s.move(384, 210); expect(s.bits).toBe(2);
  s.move(374, 210); expect(s.bits).toBe(1);
  s.move(374, 120); expect(s.bits).toBe(1);
  s.end(); expect(s.bits).toBe(0);
});
it('jumps on a quick push up only, without turning round, and again after a dip', () => {
  const s = new Slide(true);
  s.start(100, 200, 0);
  s.move(130, 200, 30); expect(s.bits).toBe(2);
  // Creeping up while running.
  for (let i = 1; i <= 20; i++) s.move(130 + i, 200 - i * 3, 30 + i * 40);
  expect(s.bits).toBe(2);
  s.move(146, 118, 850); s.move(144, 100, 870); expect(s.bits).toBe(6);
  s.move(144, 116, 900); expect(s.bits).toBe(2);
  s.move(146, 88, 940); expect(s.bits).toBe(6);
});
it('moves the border to meet the thumb, and never lets a button go', () => {
  const p = new Pair([0.2, 0.7]);
  const before = p.split;
  for (let i = 0; i < 20; i++) expect(p.press(0.52)).toBe(1);
  expect(p.split).toBeLessThan(before);
  expect(p.press(0.42)).toBe(1);
  for (let i = 0; i < 200; i++) { p.press(0); p.press(p.split + 0.001); }
  expect(p.press(0.2)).toBe(0);
  expect(p.press(0.7)).toBe(1);
});
it('runs towards the side that is tipped down, however the phone is held', () => {
  // Beside each: how the page is turned. Upright and flat, both ways round.
  const cases: [number, (deg: number) => [number, number]][] = [
    // Lying flat, page upright: gamma is the right edge going down.
    [0, (d) => [0, d]],
    // Lying flat, turned left: the right of the page is the foot of the phone, and beta lifts the head.
    [90, (d) => [d, 0]],
    [270, (d) => [-d, 0]],
    // Held up like a steering wheel, turned left: gamma -90 is the screen facing you.
    [90, (d) => [d, -80]],
  ];
  for (const [angle, held] of cases) {
    expect(tipped(...held(0), angle, 0)).toBe(0);
    expect(tipped(...held(5), angle, 0)).toBe(0);
    expect(tipped(...held(15), angle, 0)).toBe(2);
    expect(tipped(...held(-15), angle, 0)).toBe(1);
    expect(tipped(...held(8), angle, 2)).toBe(2);
    expect(tipped(...held(8), angle, 1)).toBe(0);
  }
});
