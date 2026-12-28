import { describe, expect, it } from 'vitest';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { World } from '../../src/game/core/world.ts';
import { run } from '../../src/game/bots/play.ts';
import { togetherApart } from '../../src/game/levels/together-apart.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, rift, skillsOf, solverFor, start, type Stretch } from '../../src/game/rooms/index.ts';
import { ghostBounce, ghostRelay, heistConvoy, silentDraft, vaultCode } from '../../src/game/rooms/together-apart-rooms.ts';
import { Box } from '../../src/game/entities/box.ts';
import { Ember } from '../../src/game/entities/ember.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';

function stretchFixture(id: string, make: () => Stretch) {
  return defineLevel({
    id, name: id, hint: '', theme: THEMES.lagoon, ability: 'grab', otherSide: THEMES.rift,
    rooms: () => [start(), rift([make()]), checkpoint(), exit()],
  });
}

function stepInputs(w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < seconds * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
}

describe('Level 28 (together-apart) rift stretches at 2–7 players', () => {
  const specs: [string, () => Stretch][] = [
    ['silentDraft', () => silentDraft()],
    ['ghostBounce', () => ghostBounce()],
    ['vaultCode', () => vaultCode()],
    ['ghostRelay', () => ghostRelay()],
    ['heistConvoy', () => heistConvoy()],
  ];

  for (const [name, make] of specs) {
    it(`${name} clears cleanly with 0 resets for 2–7 players`, () => {
      for (const n of [2, 3, 4, 5, 6, 7]) {
        const def = stretchFixture(name, make);
        const r = run(new World(def, n), solverFor(def, n), 180, 75);
        expect(r.won, `${name} n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
        expect(r.resets, `${name} n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('Level 28 (together-apart) full run & skills', () => {
  it('completes the entire togetherApart level with 0 resets for 2–7 players', () => {
    for (const n of [2, 3, 4, 5, 6, 7]) {
      const r = run(new World(togetherApart, n), solverFor(togetherApart, n), 420, 90);
      expect(r.won, `together-apart n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `together-apart n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }
  }, 300_000);

  it('satisfies skill composition: >= 3 multi-skill puzzles, preserves rift/giant/code/bomb, zero stone/dark', () => {
    const puzzles = skillsOf(togetherApart, 4).filter((s) => s.size > 0);
    const multi = puzzles.filter((s) => s.size > 1);
    const all = new Set(puzzles.flatMap((s) => [...s]));
    expect(multi.length).toBeGreaterThanOrEqual(5);
    expect(all.has('rift')).toBe(true);
    expect(all.has('giant')).toBe(true);
    expect(all.has('code')).toBe(true);
    expect(all.has('bomb')).toBe(true);
    expect(all.has('crate')).toBe(true);
    expect(all.has('wind')).toBe(true);
    expect(all.has('ride')).toBe(true);
    expect(all.has('hold')).toBe(true);
    expect(all.has('stone')).toBe(false);
    expect(all.has('dark')).toBe(false);
  });
});

describe('Level 28 (together-apart) anti-cheat checks', () => {
  it('silentDraft: Dim 1 cannot jump the 7.2t pit without Dim 0 powering wind', () => {
    const w = new World(stretchFixture('silentDraft', () => silentDraft()), 2);
    const edgeX = w.level.marks['1/0/edge'];
    const farX = w.level.marks['1/0/far'];
    const floor = w.level.heights['1/0/edge'];
    w.players[1].body.dim = 1;
    w.players[1].body.x = edgeX - 60;
    w.players[1].body.y = floor - 36;
    w.players[0].body.x = edgeX - 120;
    w.players[0].body.y = floor - 36;
    stepInputs(w, 1.2, (i, t) => (i === 1 ? { right: true, jump: t >= 10 && t < 38, jumpPressed: t === 10 } : {}));
    expect(w.players[1].dead || w.players[1].body.cx < farX).toBe(true);
  });

  it('ghostBounce: Dim 0 cannot reach the shared crate from safe floor before Dim 1 pushes it left', () => {
    const w = new World(stretchFixture('ghostBounce', () => ghostBounce()), 2);
    const x0 = w.level.marks['1/0/start'];
    const floor = w.level.heights['1/0/start'];
    const crate = w.entities.find((e): e is Box => e instanceof Box)!.crate;
    w.players[1].body.dim = 1;
    w.players[1].body.x = x0 + 20;
    w.players[1].body.y = floor - 36;
    w.players[0].body.x = x0 + 1.8 * TILE;
    w.players[0].body.y = floor - 36;
    stepInputs(w, 1.2, (i, t) => (i === 0 ? { right: true, jump: t >= 3 && t < 32, jumpPressed: t === 3 } : {}));
    expect(w.signals.test('1/0/openA')).toBe(false);
    expect(w.players[0].dead || w.players[0].body.right < crate.x).toBe(true);
  });

  it('vaultCode: Dim 0 cannot reach ▲ without Dim 1 calming the Headwind', () => {
    const w = new World(stretchFixture('vaultCode', () => vaultCode()), 2);
    const x0 = w.level.marks['1/0/start'];
    const rune0 = w.level.marks['1/0/rune0'];
    const floor = w.level.heights['1/0/start'];
    w.players[1].body.dim = 1;
    w.players[1].body.x = x0 + 20;
    w.players[1].body.y = floor - 36;
    w.players[0].body.x = x0 + 4.8 * TILE;
    w.players[0].body.y = floor - 36;
    stepInputs(w, 2.0, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.cx).toBeLessThan(rune0 - 20);
  });

  it('ghostRelay: Dim 1 cannot directly light Ember through the 1.8t stone block', () => {
    const w = new World(stretchFixture('ghostRelay', () => ghostRelay()), 2);
    const x0 = w.level.marks['1/0/start'];
    const floor = w.level.heights['1/0/start'];
    const ember = w.entities.find((e): e is Ember => e instanceof Ember)!;
    w.players[1].body.dim = 1;
    w.players[1].body.x = x0 + 0.5 * TILE;
    w.players[1].body.y = floor - 36;
    w.players[0].body.x = x0 + 0.3 * TILE;
    w.players[0].body.y = floor - 36;
    // Dim 1 runs and hops over the 1.8t stone block encapsulating Ember spawn
    stepInputs(w, 1.4, (i, t) => (i === 1 ? { right: true, jump: t >= 6 && t < 34, jumpPressed: t === 6 } : {}));
    expect(ember.by).toBe(null);
  });

  it('heistConvoy: Dim 0 players on foot cannot trigger recessed Giant Plate 1 (need: n + 1, boxes: true)', () => {
    const w = new World(stretchFixture('heistConvoy', () => heistConvoy()), 4);
    const p1X = w.level.marks['1/0/p1'];
    const floor = w.level.heights['1/0/board'];
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.asleep)!;
    expect(levi.asleep).toBe(true);
    // Standing directly at p1X on trench floor kills players on spikes and never triggers fan1
    w.players[0].body.x = p1X - 14;
    w.players[0].body.y = floor + TILE - 36;
    w.players[2].body.x = p1X + 10;
    w.players[2].body.y = floor + TILE - 36;
    stepInputs(w, 0.3, () => ({}));
    expect(w.signals.test('1/0/fan1')).toBe(false);
  });
});
