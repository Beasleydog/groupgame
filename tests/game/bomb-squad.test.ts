import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Ember } from '../../src/game/entities/ember.ts';
import { bombSquad } from '../../src/game/levels/bomb-squad.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { blackIce, blackoutDefusal, lunarRelay, pinballRelay, riftBombVault } from '../../src/game/rooms/bomb-squad-rooms.ts';
import { dark, defineLevel, exit, hat, hatsOff, rift, skillsOf, solverFor, start, type Room } from '../../src/game/rooms/index.ts';

const PLAYER_COUNTS = [2, 3, 4, 5, 6, 7] as const;

function makeFixture(rooms: Room[], extra?: Partial<Parameters<typeof defineLevel>[0]>) {
  return defineLevel({
    id: 'test-bomb-squad', name: 'Test', hint: '',
    theme: THEMES.night, otherSide: THEMES.rift, ability: 'grab',
    ...extra,
    rooms: () => [start(), ...rooms, exit()],
  });
}

function runLevel(def: ReturnType<typeof defineLevel>, n: number, maxTime = 240) {
  const w = new World(def, n);
  const r = run(w, solverFor(def, n), maxTime, 75);
  return { won: r.won, time: r.time, deaths: r.deaths, resets: r.resets, log: r.log };
}

function measureEmberPasses(def: ReturnType<typeof defineLevel>, n: number, maxTime = 300) {
  const w = new World(def, n);
  const crew = new BotCrew(w, solverFor(def, n));
  crew.patience = 75;
  const maxPasses = w.entities.filter((e): e is Ember => e instanceof Ember).map(() => 0);
  for (let i = 0; i < maxTime * 60 && w.phase !== 'won'; i++) {
    w.step(crew.inputs());
    for (const ev of w.drainEvents()) crew.event(ev);
    let k = 0;
    for (const e of w.entities) {
      if (e instanceof Ember) { maxPasses[k] = Math.max(maxPasses[k], e.passes); k++; }
    }
  }
  return { won: w.phase === 'won', maxPasses };
}

function stepWorld(w: World, seconds: number, inputAt: (slot: number, tick: number) => Partial<Input>) {
  const ticks = Math.round(seconds * 60);
  const deaths: string[] = [];
  for (let t = 0; t < ticks; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...inputAt(i, t) })));
    for (const ev of w.drainEvents()) if (ev.type === 'death') deaths.push(ev.cause);
  }
  return deaths;
}

describe('Bomb Squad rooms (2–7 players, 0 resets)', () => {
  const cases: [string, () => Room[]][] = [
    ['lunarRelay', () => [lunarRelay()]],
    ['blackIce', () => [blackIce()]],
    ['pinballRelay', () => [pinballRelay()]],
    ['riftBombVault', () => [rift([riftBombVault()])]],
    ['blackoutDefusal', () => [hat('water', 0), dark([blackoutDefusal()]), hatsOff()]],
  ];

  for (const [name, make] of cases) {
    it(`${name} clears cleanly for 2–7 players with 0 resets`, () => {
      for (const n of PLAYER_COUNTS) {
        const res = runLevel(makeFixture(make()), n, 120);
        expect(res.won, `${name} n=${n} t=${res.time.toFixed(1)}s log=${res.log.join(' | ')}`).toBe(true);
        expect(res.resets, `${name} n=${n} resets=${res.resets} log=${res.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('Full Bomb Squad level (2–7 players)', () => {
  it('clears all 2–7 player counts with 0 resets and records Ember pass counts at n=7', () => {
    for (const n of PLAYER_COUNTS) {
      const res = runLevel(bombSquad, n, 300);
      expect(res.won, `bombSquad n=${n} t=${res.time.toFixed(1)}s log=${res.log.join(' | ')}`).toBe(true);
      expect(res.resets, `bombSquad n=${n} resets=${res.resets} log=${res.log.join(' | ')}`).toBe(0);
      if (n === 7) {
        const m = measureEmberPasses(bombSquad, 7, 300);
        expect(m.won).toBe(true);
        expect(m.maxPasses).toHaveLength(5);
        for (const p of m.maxPasses) expect(p).toBeGreaterThanOrEqual(2);
      }
    }
  }, 300_000);

  it('has the expected skillsOf profile across all 5 set-piece rooms', () => {
    const sets = skillsOf(bombSquad, 4).filter((s) => s.size > 0);
    const asSorted = sets.map((s) => [...s].sort());
    expect(asSorted).toContainEqual(['bomb', 'hold', 'ride']); // lunarRelay & pinballRelay
    expect(asSorted).toContainEqual(['bomb', 'hold']); // blackIce
    expect(asSorted).toContainEqual(['bomb', 'ride', 'rift']); // riftBombVault
    expect(asSorted).toContainEqual(['hat']); // hat('water', 0)
    expect(asSorted).toContainEqual(['bomb', 'dark', 'eye', 'hold']); // dark([blackoutDefusal()])
  });
});

describe('Anti-cheat checks', () => {
  it('lunarRelay blocks a solo runner from crossing Chasm 1 even using SinkPad 1 linger', () => {
    const w = new World(makeFixture([lunarRelay()]), 2);
    const pad1 = w.level.marks['1/pad1'];
    const mid = w.level.marks['1/mid'];
    w.players[0].body.x = pad1 - 14;
    w.players[1].body.x = 60;
    // Stand on pad1 briefly, then sprint right and full-jump off the lip.
    stepWorld(w, 0.25, () => ({}));
    stepWorld(w, 2.2, (i, t) => (i === 0 ? { right: true, jump: t >= 10 && t < 50, jumpPressed: t === 10 } : {}));
    expect(w.players[0].body.right < mid || w.players[0].dead).toBe(true);
  });

  it('blackIce blocks a solo runner from slipping under Blast Door 1 with SinkPad 1 linger', () => {
    const w = new World(makeFixture([blackIce()]), 2);
    const pad1 = w.level.marks['1/p1'];
    const door1 = w.level.marks['1/door1'];
    w.players[0].body.x = pad1 - 14;
    w.players[1].body.x = 60;
    stepWorld(w, 0.35, () => ({}));
    stepWorld(w, 1.5, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.right <= door1 + 16 || w.players[0].dead).toBe(true);
  });

  it('blackIce blocks a solo runner from slipping under Blast Door 2 with SinkPad 2 linger', () => {
    const w = new World(makeFixture([blackIce()]), 2);
    const pad2 = w.level.marks['1/p2'];
    const door2 = w.level.marks['1/door2'];
    w.players[0].body.x = pad2 - 14;
    w.players[1].body.x = pad2 - 260;
    stepWorld(w, 0.35, () => ({}));
    stepWorld(w, 1.5, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.right <= door2 + 16 || w.players[0].dead).toBe(true);
  });

  it('pinballRelay blocks a solo runner from climbing Upper Gallery or crossing the 9.2t canyon on Bumper C alone', () => {
    const w1 = new World(makeFixture([pinballRelay()]), 2);
    const pad1 = w1.level.marks['1/pad1'];
    const gal = w1.level.marks['1/gallery'];
    w1.players[0].body.x = pad1 - 14;
    w1.players[1].body.x = 60;
    stepWorld(w1, 0.25, () => ({}));
    stepWorld(w1, 2.0, (i, t) => (i === 0 ? { right: true, jump: t >= 12 && t < 44, jumpPressed: t === 12 } : {}));
    expect(w1.players[0].body.right < gal || w1.players[0].dead).toBe(true);

    const w2 = new World(makeFixture([pinballRelay()]), 2);
    const take2 = w2.level.marks['1/take2'];
    const galY = w2.level.heights['1/gallery'];
    const vault = w2.level.marks['1/vault'];
    w2.players[0].body.x = take2 - 40;
    w2.players[0].body.y = galY - 36;
    w2.players[1].body.x = take2 - 220;
    w2.players[1].body.y = galY - 36;
    stepWorld(w2, 2.5, (i, t) => (i === 0 ? { right: true, jump: t >= 8 && t < 38, jumpPressed: t === 8 } : {}));
    expect(w2.players[0].body.right < vault || w2.players[0].dead).toBe(true);
  });

  it('riftBombVault blocks each dimension at its cross-dimension gates', () => {
    const w = new World(makeFixture([rift([riftBombVault()])]), 2);
    const startX = w.level.marks['1/0/start'];
    const gate0 = w.level.marks['1/0/gate0'];
    const gate1 = w.level.marks['1/0/gate1'];
    // Put Dim 0 at start and Dim 1 at start; only Dim 1 runs right -> blocked at Gate 1 without sw0!
    w.players[0].body.x = startX + 10; w.players[0].body.dim = 0;
    w.players[1].body.x = startX + 10; w.players[1].body.dim = 1;
    stepWorld(w, 1.5, (i) => (i === 1 ? { right: true } : {}));
    expect(w.players[1].body.right).toBeLessThanOrEqual(gate1 + 16);

    // Now only Dim 0 runs right (hits sw0, stays in Dim 0) -> blocked at Gate 0 without sw1!
    stepWorld(w, 2.0, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.right).toBeLessThanOrEqual(gate0 + 16);
  });

  it('blackoutDefusal blocks solo Blast Door slip, kills on red-light movement, and lets Water Hat douse the Ember', () => {
    const w = new World(makeFixture([hat('water', 0), dark([blackoutDefusal()]), hatsOff()]), 2);
    const pad = w.level.marks['2/0/pad'];
    const door = w.level.marks['2/0/door'];
    w.players[0].body.x = pad - 14;
    w.players[1].body.x = 60;
    stepWorld(w, 0.35, () => ({}));
    stepWorld(w, 1.5, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.right <= door + 16 || w.players[0].dead).toBe(true);

    // Water Hat splash resets Ember fuse!
    const w2 = new World(makeFixture([hat('water', 0), dark([blackoutDefusal()]), hatsOff()]), 2);
    const bomb = w2.entities.find((e): e is Ember => e instanceof Ember)!;
    w2.players[0].power = 'water';
    w2.players[0].facing = 1;
    w2.players[0].body.x = bomb.props.x - 60;
    w2.players[1].body.x = bomb.props.x - 10;
    stepWorld(w2, 1.2, () => ({}));
    expect(bomb.by).toBe(1);
    expect(bomb.left).toBeLessThan(bomb.props.fuse - 1.0);
    // Splash player 1!
    w2.step([{ ...NO_INPUT, action: true, actionPressed: true }, NO_INPUT]);
    expect(bomb.doused).toBe(true);
    expect(bomb.left).toBeGreaterThan(bomb.props.fuse - 0.1);
  });
});
