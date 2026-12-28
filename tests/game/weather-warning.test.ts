import { describe, expect, it } from 'vitest';
import { play, run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Gale } from '../../src/game/entities/gale.ts';
import { weatherWarning } from '../../src/game/levels/weather-warning.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, dark, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { skillsOf } from '../../src/game/rooms/skills.ts';
import { blackoutGale, dropAnchor, eyeOfTheStorm, stormCellar, windVane } from '../../src/game/rooms/weather-warning-rooms.ts';

const SIZES = [2, 3, 4, 5, 6, 7] as const;

const roomLevel = (id: string, make: () => Room) =>
  defineLevel({
    id, name: id, hint: '', theme: THEMES.storm, ability: 'stone',
    rooms: () => [start(), make(), checkpoint(), exit()],
  });

const stepFor = (w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) => {
  for (let t = 0; t < seconds * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
};

describe('weather-warning individual rooms (2-7 players)', () => {
  const rooms: [string, () => Room][] = [
    ['dropAnchor', dropAnchor],
    ['windVane', windVane],
    ['stormCellar', stormCellar],
    ['eyeOfTheStorm', eyeOfTheStorm],
    ['blackoutGale', () => dark([blackoutGale()])],
  ];

  for (const [name, make] of rooms) {
    it(`${name} clears cleanly for 2-7 players with 0 resets`, () => {
      const def = roomLevel(name, make);
      for (const n of SIZES) {
        const r = run(new World(def, n), solverFor(def, n), 180, 75);
        expect(r.won, `${name} n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
        expect(r.resets, `${name} n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('weather-warning full level & skills', () => {
  it('clears the full level for 2-7 players with 0 resets', () => {
    for (const n of SIZES) {
      const r = play(weatherWarning, n, 300);
      expect(r.won, `weatherWarning n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `weatherWarning n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }
  }, 300_000);

  it('preserves all required skills (stone, wind, dark, eye, flip, ride, hold) across 5 multi-skill puzzles', () => {
    const rooms = skillsOf(weatherWarning, 4).filter((s) => s.size > 0);
    const all = new Set(rooms.flatMap((s) => [...s]));
    for (const skill of ['stone', 'wind', 'dark', 'eye', 'flip', 'ride', 'hold'] as const) {
      expect(all.has(skill), `missing skill "${skill}"`).toBe(true);
    }
    expect(rooms.filter((s) => s.size >= 4).length).toBe(5);
  });
});

describe('weather-warning anti-cheat checks', () => {
  it('dropAnchor blocks crossing Crusher Shutter 1 without a1 Stone anchor and prevents non-Stone press of a1', () => {
    const w = new World(roomLevel('dropAnchor', dropAnchor), 2);
    const a1 = w.level.marks['1/a1'], shut1 = w.level.marks['1/shutter1'];
    // Standing in Updraft Shaft 1 without Stone floats player UP off a1 -> a1 never presses, Shutter 1 blocks entry!
    w.players[0].body.x = a1 - 14;
    w.players[1].body.x = a1 - 90;
    stepFor(w, 2.2, (i) => (i === 0 ? { right: true } : {}));
    expect(w.signals.test('1/a1')).toBe(false);
    expect(w.players[0].body.right).toBeLessThanOrEqual(shut1 + 8);
  });

  it('windVane blocks jumping the 5.2t Chasm without Teal Tailwind and blocks jumping LEFT back without Pink Headwind', () => {
    // 1) Try jumping right across 5.2t Chasm while Pink is active (flip === false): cannot reach Mid Loft!
    const w1 = new World(roomLevel('windVane', windVane), 2);
    const chasmL = w1.level.marks['1/chasmL'], chasmR = w1.level.marks['1/chasmR'];
    w1.players[0].body.x = chasmL - 42;
    w1.players[1].body.x = chasmL - 160;
    stepFor(w1, 1.4, (i, t) => (i === 0 ? { right: true, jump: t >= 4 && t < 32, jumpPressed: t === 4 } : {}));
    expect(w1.players[0].present && w1.players[0].body.x >= chasmR).toBe(false);

    // 2) Try jumping LEFT from Return Perch while Teal is active (flip === true): cannot reach High Penthouse!
    const w2 = new World(roomLevel('windVane', windVane), 2);
    const flipBay = w2.level.marks['1/flipBay'], floor = w2.level.heights['1/start'];
    w2.players[0].body.x = flipBay - 14;
    w2.players[1].body.x = chasmR + 24;
    w2.players[1].body.y = floor - 2.6 * 40 - 36;
    stepFor(w2, 0.4, (i, t) => (i === 0 ? { jump: t < 10, jumpPressed: t === 0 } : { action: true }));
    expect(w2.signals.test('1/flip')).toBe(true);
    stepFor(w2, 1.4, (i, t) => (i === 1 ? { left: true, jump: t < 28, jumpPressed: t === 0 } : {}));
    expect(w2.players[1].present && w2.players[1].body.cx <= chasmL && w2.players[1].body.bottom <= floor - 4.0 * 40 + 4).toBe(false);
  });

  it('stormCellar blocks entering Vaulted Arena without sPad and allows jumping back out of the spike-free Foxhole', () => {
    const w = new World(roomLevel('stormCellar', stormCellar), 2);
    const fox = w.level.marks['1/fox'], crusher = w.level.marks['1/crusher'], floor = w.level.heights['1/start'];
    w.players[0].body.x = fox - 14;
    w.players[1].body.x = fox - 90;
    // Sink down Foxhole without Surface Crew holding sPad: Cellar Crusher blocks entry!
    stepFor(w, 2.2, (i) => (i === 0 ? { right: true } : {}));
    expect(w.signals.test('1/sPad')).toBe(false);
    expect(w.players[0].body.right).toBeLessThanOrEqual(crusher + 8);
    expect(w.players[0].present).toBe(true); // Spike-free Foxhole never kills!

    // Player at bottom of Foxhole (`floor + 92px`) can jump cleanly back up onto `floor`!
    stepFor(w, 0.4, (i) => (i === 0 ? { left: true } : {}));
    stepFor(w, 0.9, (i, t) => (i === 0 ? { left: true, jump: t < 28, jumpPressed: t === 0 } : {}));
    expect(w.players[0].body.bottom).toBeLessThanOrEqual(floor + 2);
  });

  it('eyeOfTheStorm places Pad 1 strictly outside Windbreak 0 shadow at 4p (both teams need a Stone Windbreak)', () => {
    const w = new World(roomLevel('eyeOfTheStorm', eyeOfTheStorm), 4);
    const p0 = w.level.marks['1/p0'], p1 = w.level.marks['1/p1'];
    const gale = w.entities.find((e): e is Gale => e instanceof Gale)!;
    // Windbreak 0 turns to Stone on the left side of Pad 0; Player 1 stands on Pad 0 (sheltered), Player 2 stands on Pad 1 (EXPOSED!)
    w.players[0].body.x = p0 - 66;
    w.players[1].body.x = p0 + 10;
    w.players[2].body.x = p1 - 70; // Left edge of Pad 1!
    w.players[3].body.x = p0 - 10;
    stepFor(w, 0.25, (i) => (i === 0 ? { action: true } : {}));
    expect(w.players[0].stone).toBe(true);
    expect(gale.sheltered(w, w.players[1])).toBe(true);
    expect(gale.sheltered(w, w.players[2])).toBe(false);
  });

  it('blackoutGale blocks jumping the 9.2t Spike Sea at 3p without a Stone Stepping Stone even with Teal Tailwind ON', () => {
    const w = new World(roomLevel('blackoutGale', () => dark([blackoutGale()])), 3);
    const teal = w.level.marks['1/0/teal'], edge = w.level.marks['1/0/edge'], far = w.level.marks['1/0/far'];
    w.players[0].body.x = teal - 14;
    w.players[1].body.x = edge - 36;
    w.players[2].body.x = teal - 80;
    // Anchor P0 in Stone on teal -> Teal Tailwind turns ON
    stepFor(w, 0.3, (i) => (i === 0 ? { action: true } : {}));
    expect(w.signals.test('1/0/teal')).toBe(true);
    // P1 tries to solo-jump the 9.2t Spike Sea without a Stepping Stone -> dies on spikes before reaching far pen!
    stepFor(w, 1.5, (i, t) => (i === 0 ? { action: true } : i === 1 ? { right: true, jump: t >= 3 && t < 34, jumpPressed: t === 3 } : {}));
    expect(w.players[1].present && w.players[1].body.x >= far).toBe(false);
  });
});
