import { describe, expect, it, vi } from 'vitest';
import { World } from '../../src/game/core/world.ts';
import { resume } from '../../src/game/core/resume.ts';
import { LEVELS } from '../../src/game/levels/index.ts';
import { run } from '../../src/game/bots/play.ts';
import { SOLVERS } from '../../src/game/bots/solvers.ts';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { Checkpoint } from '../../src/game/entities/checkpoint.ts';

const level = (id: string) => LEVELS.find((l) => l.id === id)!;
/** Play until that many flags are up. */
function toFlag(id: string, n: number, flags: number) {
  const w = new World(level(id), n), crew = new BotCrew(w, SOLVERS[id](n));
  for (let seen = 0; seen < flags && w.time < 120;) { w.step(crew.inputs()); for (const e of w.drainEvents()) { crew.event(e); seen += +(e.type === 'checkpoint'); } }
  return w;
}
const finish = (w: World) => {
  const crew = new BotCrew(w, SOLVERS[w.def.id](w.players.length)); crew.event({ type: 'respawn' });
  return run(w, [], 300, undefined, crew);
};

// These play whole rooms and levels, which takes a while on a busy computer.
vi.setConfig({ testTimeout: 60_000 });

describe('people coming and going halfway through', () => {
  it.each([[2, [0, 1, null]], [4, [0, 1, 2, 3, null, null, null]], [3, [0, 2]], [7, [1, 2, 3, 4, 5, 6]]])('%i people turn into %j and still finish', (n, was) => {
    const old = toFlag('hat-shop', n, 3), w = resume(old, was);
    expect(w.players).toHaveLength(was.length);
    expect(w.time).toBe(old.time);
    const flag = w.entities.filter((e) => e instanceof Checkpoint)[2];
    expect(flag.state).toMatchObject({ done: true });
    for (const p of w.players) expect(p.body.cx).toBeGreaterThan(flag.props.x - 200);
    // The fire and the water are both still wanted.
    expect(w.players.map((p) => p.power).filter(Boolean).sort()).toEqual(['fire', 'water']);
    expect(finish(w).won).toBe(true);
  });
  it('starts over when nobody has reached a flag', () => {
    const w = resume(new World(level('baby-steps'), 2), [0, 1, null]);
    expect(w.players).toHaveLength(3);
    expect(finish(w).won).toBe(true);
  });
});
