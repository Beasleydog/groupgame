import { describe, expect, it } from 'vitest';
import { play, run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { theClimb } from '../../src/game/levels/the-climb.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { bounceAndSink, doghouseScales, eclipseChimney, falseSummit, moonbrellaSkywalk } from '../../src/game/rooms/climb-rooms.ts';
import { defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { skillsOf } from '../../src/game/rooms/skills.ts';

const SIZES = [2, 3, 4, 5, 6, 7];

function roomFixture(name: string, make: () => Room) {
  return defineLevel({
    id: `test-${name}`, name, hint: '', theme: THEMES.sky, ability: 'grab', teams: true,
    rooms: () => [start(), make(), exit()],
  });
}

function stepInputs(w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < seconds * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
}

describe('the-climb individual rooms (2-7p, 0 resets)', () => {
  const rooms: [string, () => Room][] = [
    ['eclipseChimney', eclipseChimney],
    ['bounceAndSink', bounceAndSink],
    ['moonbrellaSkywalk', moonbrellaSkywalk],
    ['doghouseScales', doghouseScales],
    ['falseSummit', falseSummit],
  ];

  for (const [name, make] of rooms) {
    it(`${name} clears cleanly for 2-7 players with 0 resets`, () => {
      const lvl = roomFixture(name, make);
      for (const n of SIZES) {
        const r = run(new World(lvl, n), solverFor(lvl, n), 120);
        expect(r.won, `${name} n=${n} stuck: ${r.log.slice(-3).join(' | ')}`).toBe(true);
        expect(r.resets, `${name} n=${n} had resets`).toBe(0);
      }
    });
  }
});

describe('the-climb full level (2-7p, 0 resets)', () => {
  for (const n of SIZES) {
    it(`clears full the-climb at n=${n} with 0 resets`, () => {
      const r = play(theClimb, n, 240);
      expect(r.won, `the-climb n=${n} stuck: ${r.log.slice(-5).join(' | ')}`).toBe(true);
      expect(r.resets, `the-climb n=${n} had ${r.resets} resets`).toBe(0);
    }, 300_000);
  }
});

describe('the-climb anti-cheat invariants', () => {
  it('eclipseChimney: blocks Sun at split TeamBlock(0) wall and toasts Moon in Shaft 1 if Sun is not shielding', () => {
    const w = new World(roomFixture('eclipseChimney', eclipseChimney), 2);
    const shaft1 = w.level.marks['1/shaft1'];
    // Place Sun (slot 0) on ground left of split TeamBlock(0) wall, Moon (slot 1) inside Shaft 1
    w.players[0].body.x = shaft1 - 160; w.players[0].body.y = -36;
    w.players[1].body.x = shaft1 - 14; w.players[1].body.y = -36;
    stepInputs(w, 0.2, () => ({}));
    // Sun pushes right trying to get through split TeamBlock(0) wall; Moon jumps into unshielded Orange Laser
    stepInputs(w, 1.5, (i, t) => (i === 0 ? { right: true } : { jump: t < 25, jumpPressed: t === 0 }));
    expect(w.players[0].body.right).toBeLessThan(shaft1 - 40);
    expect(w.lastDeath?.cause).toBe('got toasted');
  });

  it('bounceAndSink: blocks Sun from dropping into Moon Booth and blocks bounce through closed Hatch S', () => {
    const w = new World(roomFixture('bounceAndSink', bounceAndSink), 2);
    const padM = w.level.marks['1/m'];
    const crate = w.level.marks['1/crate'];
    // Sun (slot 0) walks over flush TeamBlock(0) above Moon Booth -> stays at y=0, never drops into pit
    w.players[0].body.x = padM - 14; w.players[0].body.y = -36;
    w.players[1].body.x = padM - 140; w.players[1].body.y = -36;
    stepInputs(w, 0.4, () => ({}));
    expect(w.players[0].body.bottom).toBe(0);
    expect(w.signals.test('1/m')).toBe(false);

    // Sun jumps onto Trampoline Crate while Hatch S is closed -> cannot reach +5.5t (-220px) West Loft
    w.players[0].body.x = crate - 24; w.players[0].body.y = -36;
    stepInputs(w, 1.6, (i, t) => (i === 0 ? { right: t < 18, left: t >= 18, jump: t < 12, jumpPressed: t === 0 } : {}));
    expect(w.players[0].body.bottom).toBeGreaterThan(-210);
    expect(w.signals.test('1/sunDone')).toBe(false);
  });

  it('moonbrellaSkywalk: solo Sun gets toasted by Blue Moon Laser and solo Moon falls into Canyon & recovers via Escape Updraft', () => {
    // Test 1: Solo Sun walks across Sun Skywalk without Moon umbrella -> gets toasted!
    const w1 = new World(roomFixture('moonbrellaSkywalk', moonbrellaSkywalk), 2);
    const edge1 = w1.level.marks['1/edge'];
    w1.players[0].body.x = edge1 - 20; w1.players[0].body.y = -36;
    w1.players[1].body.x = edge1 - 80; w1.players[1].body.y = -36;
    stepInputs(w1, 1.5, (i) => (i === 0 ? { right: true } : {}));
    expect(w1.lastDeath?.cause).toBe('got toasted');

    // Test 2: Solo Moon steps onto Sun Skywalk past the Escape Updraft -> falls into 5.5t Canyon, then rides Escape Updraft back up!
    const w2 = new World(roomFixture('moonbrellaSkywalk', moonbrellaSkywalk), 2);
    const edge2 = w2.level.marks['1/edge'];
    w2.players[0].body.x = edge2 - 80; w2.players[0].body.y = -36;
    w2.players[1].body.x = edge2 + 92; w2.players[1].body.y = -36;
    let lowestY = 0;
    for (let t = 0; t < 24; t++) {
      w2.step([{ ...NO_INPUT }, { ...NO_INPUT }]);
      lowestY = Math.max(lowestY, w2.players[1].body.bottom);
    }
    expect(lowestY).toBeGreaterThan(100); // Fell through TeamBlock(0) into the 5.5t Canyon
    // Walk left into Escape Updraft -> lifts Moon right back above floor level onto near bank!
    stepInputs(w2, 2.2, (i) => (i === 1 ? { left: w2.players[1].body.cx > edge2 + 40 || w2.players[1].body.bottom < 0 } : {}));
    expect(w2.lastDeath).toBeNull();
    expect(w2.players[1].body.bottom).toBeLessThanOrEqual(4);
  });

  it('doghouseScales: players alone cannot satisfy Exact Pads without booping Levis, and Sun falls through Moon Deck', () => {
    const w = new World(roomFixture('doghouseScales', doghouseScales), 2);
    const padA = w.level.marks['1/pA'];
    const secY = -Math.round(3.8 * 40);
    // Sun (slot 0) placed on left end of Second Floor TeamBlock(1) deck (away from RC-Car Levi) falls right through!
    w.players[0].body.x = padA - 120; w.players[0].body.y = secY - 36;
    w.players[1].body.x = padA + 80; w.players[1].body.y = secY - 36;
    stepInputs(w, 0.5, () => ({}));
    expect(w.players[0].body.bottom).toBeGreaterThan(secY + 40);
    expect(w.players[1].body.bottom).toBe(secY);
    // Neither Exact Pad is satisfied with just players (need sunCount+2 and moonCount+2)
    expect(w.signals.test('1/pA & 1/pB')).toBe(false);
  });

  it('falseSummit: FakeExit blasts leader safely onto plaza with 0 deaths and Moon falls through West Sun Cloud', () => {
    const w = new World(roomFixture('falseSummit', falseSummit), 2);
    const plaza = w.level.marks['1/plaza'];
    const fake = w.level.marks['1/fake'];
    const plazaY = -Math.round(5.5 * 40);
    w.players[0].body.x = fake - 30; w.players[0].body.y = plazaY - 36;
    w.players[1].body.x = plaza + 40; w.players[1].body.y = plazaY - 36;
    stepInputs(w, 1.8, (i, t) => (i === 0 && t < 30 ? { right: true } : {}));
    expect(w.lastDeath).toBeNull();
    expect(w.players[0].body.cx).toBeLessThan(fake - 100);
    expect(w.players[0].body.bottom).toBe(plazaY);

    // Moon placed on West Sun Cloud (TeamBlock(0)) falls through; Victory stays false!
    const sunTop = w.level.marks['1/sunTop'];
    const cloudY = plazaY - Math.round(8.3 * 40);
    w.players[1].body.x = sunTop - 14; w.players[1].body.y = cloudY - 36;
    stepInputs(w, 0.5, () => ({}));
    expect(w.players[1].body.bottom).toBeGreaterThan(cloudY + 40);
    expect(w.signals.test('1/sunTop & 1/moonTop')).toBe(false);
  });
});

describe('the-climb skills verification', () => {
  it('has 5 multi-skill puzzles, matches expected skill sets, and uses zero Act 6-7 skills', () => {
    const puzzles = skillsOf(theClimb).filter((s) => s.size > 0);
    expect(puzzles.filter((p) => p.size > 1).length).toBeGreaterThanOrEqual(3);
    expect(puzzles.map((p) => [...p].sort())).toEqual([
      ['hold', 'ride', 'teams'],
      ['crate', 'hold', 'teams'],
      ['ride', 'stack', 'teams'],
      ['count', 'teams'],
      ['ride', 'teams', 'together'],
    ]);
    const forbidden = new Set(['code', 'rift', 'echo', 'stone', 'dark']);
    for (const p of puzzles) {
      for (const s of p) expect(forbidden.has(s), `forbidden Act 6-7 skill: ${s}`).toBe(false);
    }
  });
});
