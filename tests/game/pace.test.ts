import { expect, it } from 'vitest';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { PLAYER } from '../../src/game/core/constants.ts';
import { World } from '../../src/game/core/world.ts';
import { THEMES } from '../../src/game/levels/themes.ts';

const flat = () => new World({ id: 't', name: '', hint: '', theme: THEMES.mango, ability: 'grab', build: (b) => { b.start(); b.flat(60); } }, 1);
const steps = (w: World, k: number, i: Partial<Input>) => { for (let t = 0; t < k; t++) w.step([{ ...NO_INPUT, ...i }]); return w.players[0].body.vx; };

it('runs as fast as the stick is pushed, and flat out when nothing is said', () => {
  expect(steps(flat(), 30, { right: true })).toBe(PLAYER.speed);
  expect(steps(flat(), 30, { right: true, pace: 1 })).toBe(PLAYER.speed);
  expect(steps(flat(), 30, { right: true, pace: 0.4 })).toBeCloseTo(PLAYER.speed * 0.4);
});
it('slows down when the stick is eased off, in the air too', () => {
  const w = flat();
  steps(w, 30, { right: true });
  expect(steps(w, 15, { right: true, pace: 0.5 })).toBeCloseTo(PLAYER.speed * 0.5);
  steps(w, 30, { right: true });
  steps(w, 1, { right: true, jump: true, jumpPressed: true });
  expect(steps(w, 15, { right: true, jump: true, pace: 0.5 })).toBeCloseTo(PLAYER.speed * 0.5);
  expect(w.players[0].grounded).toBe(false);
});
