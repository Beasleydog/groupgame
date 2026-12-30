import { expect, it } from 'vitest';
import { World } from '../../src/game/core/world';
import { LEVELS } from '../../src/game/levels';
import { place, Tags, type Taken } from '../../src/host/tags';

const area = { left: 0, right: 900, top: 0, bottom: 500, scale: 1.5 };
const tag = (slot: number, x: number, y = 400, w = 80) => ({ slot, x, y, w, h: 24, text: 'x', color: '' });
type T = ReturnType<typeof tag>;
const boxes = (tags: T[], at: { x: number; y: number }[]) => tags.map((t, i) => ({ l: t.x + at[i].x - t.w / 2, r: t.x + at[i].x + t.w / 2, t: t.y + at[i].y - 12, b: t.y + at[i].y + 12 }));
function clear(tags: T[], taken: Taken[] = []) {
  const all = boxes(tags, place(tags, taken, area)), hit = (a: (typeof all)[0], b: (typeof all)[0]) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  all.forEach((a, i) => {
    expect(a.l).toBeGreaterThanOrEqual(0); expect(a.r).toBeLessThanOrEqual(900); expect(a.t).toBeGreaterThanOrEqual(0); expect(a.b).toBeLessThanOrEqual(500);
    all.slice(0, i).forEach((b) => expect(hit(a, b)).toBe(false));
    for (const t of tags) expect(hit(a, { l: t.x - 14, r: t.x + 14, t: t.y - 36, b: t.y })).toBe(false);
    for (const r of taken) expect(hit(a, { l: r.x, r: r.x + r.w, t: r.y, b: r.y + r.h })).toBe(false);
  });
}
it('puts a name right over somebody with room to spare', () => expect(place([tag(0, 400)], [], area)[0].x).toBe(0));
it('covers nobody and nothing in a crowd, a stack, or a corner', () => {
  clear([100, 134, 168, 202, 236, 270, 304].map((x, i) => tag(i, x)));
  clear([400, 364, 328].map((y, i) => tag(i, 300, y)));
  clear([tag(0, 20), tag(1, 54), tag(2, 880, 60)]);
  clear([tag(0, 300), tag(1, 340)], [{ x: 200, y: 250, w: 240, h: 90, cost: 400 }]);
});
it('stays where it is while that is good enough', () => {
  const t = [tag(0, 400)], here = { x: 25, y: -68 };
  expect(place(t, [], area, new Map([[0, here]]))[0]).toEqual(here);
});
it('finds a new place for somebody who takes a step and stops again', () => {
  const w = new World(LEVELS[0], 1), tags = new Tags(), p = w.players[0];
  const c = new Proxy({}, { get: (_, k) => (k === 'measureText' ? () => ({ width: 40 }) : () => {}), set: () => true }) as CanvasRenderingContext2D;
  const frame = () => { tags.update(w, 0.1); tags.draw(c, w, 0, tags.shown(0) ? [tag(0, p.body.cx, p.body.bottom)] : [], [], area, 0.01); };
  p.grounded = true;
  for (let i = 0; i < 8; i++) frame();
  p.grounded = false; frame(); p.grounded = true;
  for (let i = 0; i < 8; i++) expect(frame).not.toThrow();
});
