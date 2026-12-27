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
  s.move(374, 210, 600); expect(s.bits).toBe(1);
  s.move(374, 190, 900); expect(s.bits).toBe(1);
  s.end(); expect(s.bits).toBe(0);
});
it('jumps on a quick push up only, without turning round, and again after a dip', () => {
  const s = new Flick();
  s.start(100, 200, 0);
  s.move(130, 200, 30); expect(s.bits).toBe(2);
  // Creeping up while running.
  for (let i = 1; i <= 20; i++) s.move(130 + i, 200 - i * 3, 30 + i * 40);
  expect(s.bits).toBe(2);
  s.move(146, 118, 850); s.move(144, 100, 870); expect(s.bits).toBe(6);
  s.move(144, 116, 900); expect(s.bits).toBe(2);
  s.move(146, 88, 940); expect(s.bits).toBe(6);
});
