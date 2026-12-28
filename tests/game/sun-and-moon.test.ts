import { describe, expect, it } from 'vitest';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { run } from '../../src/game/bots/play.ts';
import { sunAndMoon } from '../../src/game/levels/sun-and-moon.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { headSwap, lunarLaunch, solarFlare, splitDecision, totalEclipse } from '../../src/game/rooms/lunar-rooms.ts';
import { skillsOf } from '../../src/game/rooms/skills.ts';

function roomLevel(id: string, room: () => Room) {
  return defineLevel({
    id,
    name: id,
    hint: '',
    theme: THEMES.noon,
    ability: 'grab',
    teams: true,
    rooms: () => [start(), room(), checkpoint(), exit()],
  });
}

function stepInputs(w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) {
  let deaths = 0;
  for (let t = 0; t < seconds * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
    deaths += w.drainEvents().filter((e) => e.type === 'death').length;
  }
  return deaths;
}

describe('sun-and-moon standalone rooms (2-7 players)', () => {
  const rooms: [string, () => Room][] = [
    ['splitDecision', splitDecision],
    ['lunarLaunch', lunarLaunch],
    ['solarFlare', solarFlare],
    ['headSwap', headSwap],
    ['totalEclipse', totalEclipse],
  ];

  for (const [name, make] of rooms) {
    it(`${name} clears for all 2-7 players with 0 resets`, () => {
      const def = roomLevel(name, make);
      for (const n of [2, 3, 4, 5, 6, 7]) {
        const res = run(new World(def, n), solverFor(def, n), 200, 75);
        expect(res.won, `${name} n=${n} log=${res.log.join(' | ')}`).toBe(true);
        expect(res.resets, `${name} n=${n} resets=${res.resets} log=${res.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('sun-and-moon full level & skills', () => {
  for (const n of [2, 3, 4, 5, 6, 7]) {
    it(`clears the full sunAndMoon level at n=${n} with 0 resets`, () => {
      const res = run(new World(sunAndMoon, n), solverFor(sunAndMoon, n), 450, 90);
      expect(res.won, `sunAndMoon n=${n} log=${res.log.join(' | ')}`).toBe(true);
      expect(res.resets, `sunAndMoon n=${n} resets=${res.resets} log=${res.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }

  it('has the expected multi-skill profile (preserving snack, debuting teams)', () => {
    const sets = skillsOf(sunAndMoon, 4).filter((s) => s.size > 0);
    expect(sets.map((s) => [...s].sort())).toEqual([
      ['hold', 'teams'],
      ['hold', 'ride', 'teams'],
      ['hold', 'ride', 'snack', 'teams'],
      ['ride', 'stack', 'teams'],
      ['hold', 'ride', 'teams'],
    ]);
    expect(sets.filter((s) => s.size > 1).length).toBeGreaterThanOrEqual(3);
    expect(sets.some((s) => s.has('snack'))).toBe(true);
  });
});

describe('sun-and-moon anti-cheat invariants', () => {
  it('splitDecision forces Moons into the lower hall (blocks solo jump and throw under 1.6t ceiling)', () => {
    // 1. Running jump by Moon (slot 1) under the 1.6t ceiling falls into lower hall.
    const def = roomLevel('splitDecision', splitDecision);
    const w1 = new World(def, 2);
    const startX = w1.level.marks['1/start'];
    w1.players[0].body.x = startX - 90;
    w1.players[1].body.x = startX - 44;
    stepInputs(w1, 1.5, (i, t) => (i === 1 ? { right: true, jump: t >= 6 && t < 30, jumpPressed: t === 6 } : {}));
    expect(w1.players[1].body.bottom).toBeGreaterThanOrEqual(136);

    // 2. Throwing Moon from before the 1.6t ceiling bonks the ceiling and still drops Moon into lower hall.
    const w2 = new World(def, 2);
    w2.players[0].body.x = startX - 74;
    w2.players[1].body.x = startX - 46;
    stepInputs(w2, 0.15, () => ({}));
    stepInputs(w2, 0.05, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    stepInputs(w2, 0.1, (i) => (i === 0 ? { right: true } : {}));
    stepInputs(w2, 1.5, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : { right: true }));
    expect(w2.players[1].body.bottom).toBeGreaterThanOrEqual(136);
  });

  it('lunarLaunch blocks Earth-gravity chasm skips (stack + throw) and blocks Earth booth escape', () => {
    const def = roomLevel('lunarLaunch', lunarLaunch);
    const w = new World(def, 4);
    const edge = w.level.marks['1/edge'], far = w.level.marks['1/far'], booth = w.level.marks['1/booth'];
    // Put a 3-Sun stack on the launch ledge with MoonZone OFF (Moon stands on safe curb).
    w.players[1].body.x = booth + 2; w.players[1].body.y = 2.8 * 40 - 36;
    w.players[3].body.x = booth + 184; w.players[3].body.y = 2.8 * 40 - 36;
    w.players[0].body.x = edge - 36; w.players[0].body.y = -36;
    w.players[2].body.x = edge - 36; w.players[2].body.y = -72;
    stepInputs(w, 0.2, () => ({}));
    expect(w.signals.test('1/powA1 | 1/powA2 | 1/powB')).toBe(false);
    // Top Sun jumps right toward the 4.6t cliff across the 7.0t spike chasm with MoonZone OFF.
    let reached = false;
    for (let t = 0; t < 120; t++) {
      w.step(w.players.map((_, i) => ({
        ...NO_INPUT,
        ...(i === 2 ? { right: true, jump: t < 28, jumpPressed: t === 0 } : {}),
      })));
      if (w.players[2].present && w.players[2].body.cx >= far && w.players[2].body.bottom <= -4.6 * 40 + 4) reached = true;
    }
    expect(reached).toBe(false);

    // Moon cannot solo-jump out of the 2.8t Moon Booth on Earth gravity.
    const w2 = new World(def, 2);
    w2.players[0].body.x = booth - 80;
    w2.players[1].body.x = booth + 160; w2.players[1].body.y = 2.8 * 40 - 36;
    stepInputs(w2, 1.5, (i, t) => (i === 1 ? { right: true, jump: t % 35 < 22, jumpPressed: t % 35 === 0 } : {}));
    expect(w2.players[1].body.bottom).toBeGreaterThan(20);
  });

  it('solarFlare blocks unassisted Catwalk reach, toasts unblocked Sun on Blue Laser, and blocks non-Chili smash', () => {
    const def = roomLevel('solarFlare', solarFlare);
    const w = new World(def, 2);
    const pit = w.level.marks['1/pit'], wall = w.level.marks['1/wall'];
    // 1. Moon cannot reach 4.2t Moon Catwalk without MoonZone (`pow` OFF).
    w.players[0].body.x = pit - 120;
    w.players[1].body.x = pit - 32;
    stepInputs(w, 1.5, (i, t) => (i === 1 ? { right: true, jump: t < 28, jumpPressed: t === 0 } : {}));
    expect(w.players[1].body.bottom).toBeGreaterThan(-4.2 * 40 + 16);

    // 2. Sun running across Sun Bridge without Moon blocking Blue Laser gets toasted!
    const w2 = new World(def, 2);
    w2.players[0].body.x = pit + 10;
    w2.players[1].body.x = pit - 80;
    const deaths = stepInputs(w2, 2.0, (i) => (i === 0 ? { right: true } : {}));
    expect(deaths).toBeGreaterThan(0);

    // 3. Sun without Chili cannot smash Cracked wall.
    const w3 = new World(def, 2);
    w3.players[0].body.x = wall - 60;
    w3.players[1].body.x = pit - 80;
    stepInputs(w3, 1.2, (i) => (i === 0 ? { right: true } : {}));
    expect(w3.players[0].body.right).toBeLessThanOrEqual(wall + 2);
  });

  it('headSwap blocks solo Moon jumps and edge throws across Leg 1 under the 3.8t ceiling', () => {
    const def = roomLevel('headSwap', headSwap);
    // 1. Solo Moon running jump from Near Bank cannot reach Swap Rock (7.6t away).
    const w1 = new World(def, 2);
    const edge = w1.level.marks['1/edge'], rock = w1.level.marks['1/rock'];
    w1.players[0].body.x = edge - 90;
    w1.players[1].body.x = edge - 48;
    let reached = false;
    for (let t = 0; t < 120; t++) {
      const jumpNow = w1.players[1].body.cx >= edge - 14 && w1.players[1].grounded;
      w1.step([
        NO_INPUT,
        { ...NO_INPUT, right: true, jump: jumpNow || w1.players[1].body.vy < 0, jumpPressed: jumpNow },
      ]);
      if (w1.players[1].present && w1.players[1].body.cx >= rock && w1.players[1].body.bottom <= 4) reached = true;
    }
    expect(reached).toBe(false);

    // 2. Sun throwing Moon from Near Bank edge under the 3.8t ceiling cannot reach Swap Rock!
    const w2 = new World(def, 2);
    w2.players[0].body.x = edge - 60;
    w2.players[1].body.x = edge - 32;
    stepInputs(w2, 0.15, () => ({}));
    stepInputs(w2, 0.05, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    let thrownReached = false;
    for (let t = 0; t < 150; t++) {
      const atEdge = w2.players[0].body.cx >= edge - 10 && !!w2.players[0].holding;
      w2.step([
        { ...NO_INPUT, right: w2.players[0].body.cx < edge - 10, action: atEdge, actionPressed: atEdge },
        { ...NO_INPUT, right: true },
      ]);
      if (w2.players[1].present && w2.players[1].body.cx >= rock && w2.players[1].body.bottom <= 4) thrownReached = true;
    }
    expect(thrownReached).toBe(false);
  });

  it('totalEclipse Phase 2 enforces both awnings and the TeamBlock(0) sun wall before done', () => {
    const def = roomLevel('totalEclipse', totalEclipse);
    const w1 = new World(def, 2);
    const vaultY = w1.level.heights['1/vault'];
    const lx1 = w1.level.marks['1/lx1'], lx2 = w1.level.marks['1/lx2'], sunWall = w1.level.marks['1/sunWall'];

    // 1. Sun cannot walk past Blue Laser 1 without Moon blocking it.
    w1.players[0].body.x = lx1 - 56; w1.players[0].body.y = vaultY - 36;
    w1.players[1].body.x = lx1 - 120; w1.players[1].body.y = vaultY - 36;
    const d1 = stepInputs(w1, 1.2, (i) => (i === 0 ? { right: true } : {}));
    expect(d1).toBeGreaterThan(0);

    // 2. Sun past Blue Laser 1 is stopped by TeamBlock(0) sunWall and cannot hit `done` solo.
    const w2 = new World(def, 2);
    w2.players[0].body.x = lx2 + 12; w2.players[0].body.y = vaultY - 36;
    w2.players[1].body.x = lx1 - 60; w2.players[1].body.y = vaultY - 36;
    stepInputs(w2, 1.5, (i) => (i === 0 ? { right: true } : {}));
    expect(w2.players[0].body.right).toBeLessThanOrEqual(sunWall + 2);
    expect(w2.signals.test('1/done')).toBe(false);

    // 3. Moon cannot walk past Orange Laser 2 without Sun blocking it.
    const w3 = new World(def, 2);
    w3.players[0].body.x = lx1 - 60; w3.players[0].body.y = vaultY - 36;
    w3.players[1].body.x = lx2 - 56; w3.players[1].body.y = vaultY - 36;
    const d3 = stepInputs(w3, 1.2, (i) => (i === 1 ? { right: true } : {}));
    expect(d3).toBeGreaterThan(0);
  });
});
