import { it, expect } from 'vitest';
import { Input, Stick, zone } from '../../src/controller/input';

it('gives the left half to the stick and the right half to the buttons, either way up', () => {
  for (let x = 0; x < 800; x++) {
    const expected = x < 400 ? 'stick' : x < 568 ? 'action' : 'jump';
    expect(zone(x, 100, 800, 390, 60)).toBe(expected);
    expect(zone(290, x, 390, 800, 60)).toBe(expected);
    expect(zone(350, x, 390, 800, 60)).toBe('strip');
  }
});
it('starts the stick wherever the thumb lands, and ignores a wobble', () => {
  const s = new Stick(50, 0.24);
  s.start(300);
  expect(s.bits).toBe(0);
  s.move(306); expect(s.bits).toBe(0);
  s.move(320); expect(s.bits).toBe(2);
  s.move(280); expect(s.bits).toBe(1);
  s.end(); expect(s.bits).toBe(0);
});
it('drags the stick along, so turning round never means crossing the whole pad', () => {
  const s = new Stick(50, 0.24);
  s.start(100);
  s.move(380);
  expect(s.x).toBe(330);
  s.move(310);
  expect(s.bits).toBe(1);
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
