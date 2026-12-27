import { describe, expect, it } from 'vitest';
import { DRAFTS, LEVELS } from '../../src/game/levels/index.ts';
import { run } from '../../src/game/bots/play.ts';
import { World } from '../../src/game/core/world.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { PairDoor } from '../../src/game/entities/pair-door.ts';
import { solverFor } from '../../src/game/rooms/index.ts';
import { fixture } from './lab.ts';

describe.each(DRAFTS.map((d) => [d.name, d] as const))('%s', (_, d) => {
  it.each([2, 3, 4, 5, 6, 7])('can be finished by %i', (n) => {
    const r = run(new World(d, n), solverFor(d, n), 300);
    expect(r.won, r.log.join(' | ')).toBe(true);
    expect([r.deaths, r.resets], r.log.join(' | ')).toEqual([0, 0]);
  }, 60_000);
});

it('every draft belongs to a level', () => { for (const d of DRAFTS) expect(LEVELS.map((l) => l.id + '-v2')).toContain(d.id); });

describe('the door for two', () => {
  const at = (n: number) => {
    const w = new World(fixture('lastPassenger'), n), door = w.entities.find((e): e is PairDoor => e instanceof PairDoor)!;
    const put = (i: number, x: number, up = 0) => { const b = w.players[i].body; b.x = x; b.y = door.props.y - b.h - up; };
    const step = (s: number, of: (t: number) => Partial<Input>[]) => { for (let t = 0; t < s * 60; t++) w.step(of(t).map((i) => ({ ...NO_INPUT, ...i }))); };
    return { w, door, put, step, right: door.slab.right };
  };
  const hop = (t: number) => ({ right: true, jump: t % 40 < 20, jumpPressed: t % 40 === 0 });
  it('stops people on their own, and people standing on heads', () => {
    const { w, door, put, step } = at(3);
    put(0, door.slab.x - 40); put(1, door.slab.x - 40, 36); put(2, door.slab.x - 80);
    step(6, (t) => [hop(t), hop(t + 13), hop(t + 27)]);
    expect(w.players.every((p) => p.body.right <= door.slab.x)).toBe(true);
  });
  it('stops somebody thrown at it', () => {
    const { w, door, put, step } = at(2);
    put(0, door.slab.x - 120); put(1, door.slab.x - 88);
    step(0.2, () => [{ right: true }, {}]);
    step(2, (t) => [{ action: t % 30 < 2, actionPressed: t % 30 === 0 }, { right: true }]);
    expect(w.players[1].body.right).toBeLessThanOrEqual(door.slab.x);
  });
  it('lets anybody back, and shuts behind them', () => {
    const { w, door, put, step, right } = at(3);
    put(0, right + 60); put(1, 200); put(2, 260);
    step(2, () => [{ left: true }, {}, {}]);
    expect(w.players[0].body.right).toBeLessThan(door.slab.x);
    step(2, () => [{ right: true }, {}, {}]);
    expect(w.players[0].body.right).toBeLessThanOrEqual(door.slab.x);
  });
  it('keeps the way on shut until the last one is through', () => {
    const { w, put, step, right } = at(3);
    put(0, 300); put(1, right + 60); put(2, right + 100);
    step(5, () => [{}, { right: true }, { right: true }]);
    expect(Math.max(...w.players.map((p) => p.body.right))).toBeLessThanOrEqual(w.level.marks['1/gate']);
  });
});

describe('the soft pit', () => {
  const at = (n: number) => { const w = new World(fixture('softGap'), n), edge = w.level.marks['1/edge']; return { w, edge, far: edge + 6.6 * 40 }; };
  const go = (w: World, s: number, of: (i: number, t: number) => Partial<Input>) => {
    let best = -Infinity, deaths = 0;
    for (let t = 0; t < s * 60; t++) { w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) }))); deaths += w.drainEvents().filter((e) => e.type === 'death').length; best = Math.max(best, ...w.players.map((p) => p.body.bottom <= 0 ? p.body.right : -Infinity)); }
    return { best, deaths };
  };
  it('hurts nobody, and nobody can jump out of the far side', () => {
    for (const beat of [7, 12, 17, 22, 29, 36]) {
      const { w, far } = at(2), r = go(w, 12, (i, t) => ({ right: true, jump: (t + i * beat) % 44 < 24, jumpPressed: (t + i * beat) % 44 === 0 }));
      expect(r.deaths).toBe(0); expect(r.best, `beat ${beat}`).toBeLessThan(far);
    }
  });
  it('lets everybody climb back out', () => {
    const { w, edge } = at(3);
    w.players.forEach((p, i) => { p.body.x = edge + 110 + i * 40; p.body.y = 240 - 36; });
    go(w, 8, (i, t) => ({ left: true, jump: (t + i * 9) % 44 < 24, jumpPressed: (t + i * 9) % 44 === 0 }));
    expect(w.players.every((p) => p.body.bottom <= 0 && p.body.right < edge)).toBe(true);
  });
  it('brings up whoever is still down there', () => {
    const { w, edge, far } = at(3);
    [edge + 10, edge + 150].forEach((x, i) => { w.players[i].body.x = x; w.players[i].body.y = 0; });
    w.players[2].body.x = w.level.marks['1/over'] - 14; w.players[2].body.y = -36;
    const r = go(w, 4, () => ({}));
    expect(r.deaths).toBe(0); expect(w.players.map((p) => p.body.bottom)).toEqual([0, 0, 0]); expect(far).toBeGreaterThan(edge);
  });
});
