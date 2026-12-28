import { describe, expect, it } from 'vitest';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { World } from '../../src/game/core/world.ts';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { parallelLives } from '../../src/game/levels/parallel-lives.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, rift, skillsOf, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { ghostShift, hotRift, lunarPinball, riftCodeVault, stoneAnvil } from '../../src/game/rooms/parallel-lives-rooms.ts';
import { Ember } from '../../src/game/entities/ember.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';

function roomFixture(id: string, make: () => Room) {
  return defineLevel({
    id,
    name: id,
    hint: '',
    theme: THEMES.lagoon,
    ability: 'stone',
    otherSide: THEMES.rift,
    rooms: () => [start({ room: 4 }), make(), checkpoint(), exit()],
  });
}

function stepInputs(w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < seconds * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
}

describe('Level 40 (parallel-lives) rooms at 2–7 players', () => {
  const specs: [string, () => Room][] = [
    ['stoneAnvil', () => stoneAnvil()],
    ['hotRift', () => rift([hotRift()])],
    ['riftCodeVault', () => rift([riftCodeVault()])],
    ['lunarPinball', () => rift([lunarPinball()])],
    ['ghostShift', () => rift([ghostShift()])],
  ];

  for (const [name, make] of specs) {
    it(`${name} clears cleanly with 0 resets for 2–7 players`, () => {
      for (const n of [2, 3, 4, 5, 6, 7]) {
        const def = roomFixture(name, make);
        const r = run(new World(def, n), solverFor(def, n), 180, 75);
        expect(r.won, `${name} n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
        expect(r.resets, `${name} n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('Level 40 (parallel-lives) full run, Ember passes & skills', () => {
  it('completes the entire parallelLives level with 0 resets for 2–7 players', () => {
    for (const n of [2, 3, 4, 5, 6, 7]) {
      const r = run(new World(parallelLives, n), solverFor(parallelLives, n), 420, 90);
      expect(r.won, `parallel-lives n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `parallel-lives n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }
  }, 300_000);

  it('records >= 4 Ember passes in hotRift at n = 7 (matching mechanics.test.ts)', () => {
    const w = new World(parallelLives, 7);
    const crew = new BotCrew(w, solverFor(parallelLives, 7));
    let most = 0;
    while (w.phase !== 'won' && w.time < 300) {
      w.step(crew.inputs());
      for (const bomb of w.entities.filter((e): e is Ember => e instanceof Ember)) {
        most = Math.max(most, bomb.passes);
      }
      for (const e of w.drainEvents()) crew.event(e);
    }
    expect(w.phase).toBe('won');
    expect(most).toBeGreaterThanOrEqual(4);
  }, 300_000);

  it('satisfies skill composition: keeps stone, rift, bomb, code, flip, echo, ride, hold and >= 5 multi-skill puzzles', () => {
    const puzzles = skillsOf(parallelLives, 4).filter((s) => s.size > 0);
    const multi = puzzles.filter((s) => s.size > 1);
    const all = new Set(puzzles.flatMap((s) => [...s]));
    expect(multi.length).toBeGreaterThanOrEqual(5);
    expect(all.has('stone')).toBe(true);
    expect(all.has('rift')).toBe(true);
    expect(all.has('bomb')).toBe(true);
    expect(all.has('code')).toBe(true);
    expect(all.has('flip')).toBe(true);
    expect(all.has('echo')).toBe(true);
    expect(all.has('ride')).toBe(true);
    expect(all.has('hold')).toBe(true);
  });
});

describe('Level 40 (parallel-lives) anti-cheat checks', () => {
  it('stoneAnvil: non-stone player floating in Updraft(!safe) cannot press Button(safe)', () => {
    const w = new World(roomFixture('stoneAnvil', () => stoneAnvil()), 2);
    const safeX = w.level.marks['1/safe'];
    const y0 = w.level.heights['1/edge'];
    w.players[0].body.x = safeX - 14;
    w.players[0].body.y = y0 - 80;
    stepInputs(w, 1.5, () => ({}));
    expect(w.signals.test('1/safe')).toBe(false);
    expect(w.players[0].body.bottom).toBeLessThan(y0 - 60);
  });

  it('stoneAnvil: solo running jump cannot clear 6.4t spike chasm without a Stone stepping stone', () => {
    const w = new World(roomFixture('stoneAnvil', () => stoneAnvil()), 2);
    const edge = w.level.marks['1/edge'];
    const y0 = w.level.heights['1/edge'];
    w.players[0].body.x = edge - 40;
    w.players[0].body.y = y0 - 36;
    stepInputs(w, 0.2, () => ({}));
    stepInputs(w, 1.2, (i, t) => (i === 0 ? { right: true, jump: t >= 5 && t < 30, jumpPressed: t === 5 } : {}));
    expect(w.stats[0].deaths).toBeGreaterThan(0);
  });

  it('hotRift: single player running without passing blows up before GOAL', () => {
    const w = new World(roomFixture('hotRift', () => rift([hotRift()])), 2);
    const bombX = w.level.marks['1/0/bomb'];
    const y0 = w.level.heights['1/0/start'];
    w.players[0].body.x = bombX - 14;
    w.players[0].body.y = y0 - 36;
    w.players[1].body.dim = 1;
    w.players[1].body.x = w.level.marks['1/0/start'] - 20;
    stepInputs(w, 3.8, (i) => (i === 0 ? { right: true } : {}));
    expect(w.lastDeath?.cause).toBe('was still holding it');
  });

  it('riftCodeVault: Dim 0 downward Laser toasts player when Dim 1 is not holding SinkPad D1', () => {
    const w = new World(roomFixture('riftCodeVault', () => rift([riftCodeVault()])), 2);
    const startX = w.level.marks['1/0/start'];
    const y0 = w.level.heights['1/0/start'];
    w.players[0].body.x = startX + Math.round(3.6 * TILE);
    w.players[0].body.y = y0 - 36;
    w.players[1].body.dim = 1;
    w.players[1].body.x = startX + 10;
    stepInputs(w, 1.0, (i) => (i === 0 ? { right: true } : {}));
    expect(w.lastDeath?.cause).toBe('got toasted');
  });

  it('lunarPinball: jumping on Dim 1 ground floor wakes Sleeping EvilLevi', () => {
    const w = new World(roomFixture('lunarPinball', () => rift([lunarPinball()])), 2);
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.dim === 1)!;
    expect(levi.asleep).toBe(true);
    w.players[1].body.dim = 1;
    w.players[1].body.x = levi.x - 14;
    w.players[1].body.y = levi.props.y - 36;
    stepInputs(w, 0.15, () => ({}));
    stepInputs(w, 0.2, (i, t) => (i === 1 ? { jump: true, jumpPressed: t === 0 } : {}));
    expect(levi.asleep).toBe(false);
  });

  it('ghostShift: live Dim 0 player standing on 5.2t Sky Perch does NOT press Dim 1 Sealed Vault button', () => {
    const w = new World(roomFixture('ghostShift', () => rift([ghostShift()])), 2);
    const perchX = w.level.marks['1/0/perch'];
    const y0 = w.level.heights['1/0/start'];
    w.players[0].body.dim = 0;
    w.players[0].body.x = perchX - 14;
    w.players[0].body.y = y0 - 5.2 * TILE - 36;
    stepInputs(w, 0.5, () => ({}));
    expect(w.signals.test('1/0/vault')).toBe(false);
  });
});
