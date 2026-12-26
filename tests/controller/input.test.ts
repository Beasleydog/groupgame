import { it, expect } from 'vitest';
import { Input, Stick, zone } from '../../src/controller/input';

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
