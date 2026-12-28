import { describe, expect, it } from 'vitest';
import { run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Magpie } from '../../src/game/entities/magpie.ts';
import { lightsOut } from '../../src/game/levels/lights-out.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { Dark } from '../../src/game/modifiers/dark.ts';
import { checkpoint, defineLevel, exit, hat, nest, rift, skillsOf, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { dontWakeTheDog, magpieBlackout, phantomLanterns, redEyeGallery, spotlightPatrol, stormLantern } from '../../src/game/rooms/lights-out-rooms.ts';

function roomFixture(id: string, room: () => Room) {
  return defineLevel({
    id,
    name: id,
    hint: '',
    theme: THEMES.night,
    otherSide: THEMES.rift,
    ability: 'grab',
    modifiers: () => [new Dark()],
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

describe('lights-out rooms (2–7 players, 0 RESET)', () => {
  const rooms: [string, () => Room][] = [
    ['dontWakeTheDog', () => dontWakeTheDog()],
    ['spotlightPatrol', () => nest([hat('fire', 0), spotlightPatrol()])],
    ['magpieBlackout', () => nest([hat('fire', 0), magpieBlackout()])],
    ['phantomLanterns', () => rift([phantomLanterns()])],
    ['stormLantern', () => stormLantern()],
    ['redEyeGallery', () => redEyeGallery()],
  ];

  for (const [name, make] of rooms) {
    it(`${name} clears cleanly for 2–7 players with 0 RESET`, () => {
      for (const n of [2, 3, 4, 5, 6, 7]) {
        const def = roomFixture(name, make);
        const r = run(new World(def, n), solverFor(def, n), 180, 75);
        expect(r.won, `${name} n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
        expect(r.resets, `${name} n=${n} resets: ${r.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('lights-out full level (2–7 players, 0 RESET)', () => {
  for (const n of [2, 3, 4, 5, 6, 7]) {
    it(`completes lights-out at ${n} players with 0 RESET`, () => {
      const r = run(new World(lightsOut, n), solverFor(lightsOut, n), 420, 75);
      expect(r.won, `lights-out n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `lights-out n=${n} resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }

  it('has rich multi-skill dark puzzles across the level', () => {
    const puzzles = skillsOf(lightsOut, 4).filter((s) => s.size > 0);
    expect(puzzles.length).toBeGreaterThanOrEqual(6);
    expect(puzzles.filter((s) => s.size > 1).length).toBeGreaterThanOrEqual(6);
    const all = new Set(puzzles.flatMap((s) => [...s]));
    for (const skill of ['dark', 'hold', 'ride', 'crate', 'hat', 'rift', 'wind', 'eye', 'code'] as const) {
      expect(all.has(skill), `missing skill ${skill}`).toBe(true);
    }
  });
});

describe('lights-out anti-cheat & mechanic checks', () => {
  it('dontWakeTheDog: hopping on SinkPads never wakes Sleeping Evil Levi, but jumping in the shaft does and cannot solo-jump to 5.0t Attic', () => {
    const w = new World(roomFixture('dontWakeTheDog', () => dontWakeTheDog()), 4);
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    const pad0 = w.level.marks['1/pad0'];
    const pad2 = w.level.marks['1/pad2'];
    const shaft = w.level.marks['1/shaft'];
    w.players[0].body.x = pad2 - 14;
    w.players[1].body.x = pad0 - 60;
    w.players[2].body.x = pad0 - 95;
    w.players[3].body.x = pad0 - 130;
    stepInputs(w, 1.0, (i, t) => (i === 0 ? { jump: t % 30 < 15, jumpPressed: t % 30 === 0 } : {}));
    expect(levi.asleep).toBe(true);

    // Jumping in the shaft wakes Sleeping Evil Levi and cannot reach the 5.0t (-200px) Attic
    w.players[0].body.x = shaft + 20;
    w.players[0].body.y = -36;
    stepInputs(w, 0.25, () => ({}));
    stepInputs(w, 1.0, (i, t) => (i === 0 ? { right: true, jump: t < 25, jumpPressed: t === 0 } : {}));
    expect(levi.asleep).toBe(false);
    expect(w.players[0].body.bottom).toBeGreaterThan(-180);
  });

  it('spotlightPatrol: Lower crew cannot solo-jump to the 4.2t catwalk and Upper Divider Gate stays locked without mid', () => {
    const w = new World(roomFixture('spotlightPatrol', () => nest([hat('fire', 0), spotlightPatrol()])), 2);
    const z0 = w.level.marks['1/1/z0'];
    const div = w.level.marks['1/1/div'];
    w.players[0].body.x = z0 + 40;
    w.players[1].body.x = z0 + 80;
    stepInputs(w, 1.2, (i, t) => (i === 0 ? { right: true, jump: t < 25, jumpPressed: t === 0 } : {}));
    expect(w.players[0].body.bottom).toBeGreaterThan(-140);
    // Upper player right of Bramble 1 without `mid` cannot walk past Upper Divider Gate
    w.players[0].body.x = div - 60;
    w.players[0].body.y = -4.2 * 40 - 36;
    stepInputs(w, 1.5, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.right).toBeLessThanOrEqual(div);
  });

  it('magpieBlackout: Magpie steals Fire Hat into blackout, h: 64 Trampoline Crate blocks 100% of tennis balls, and Cage Gate locks until crate latches cage', () => {
    const w = new World(roomFixture('magpieBlackout', () => nest([hat('fire', 0), magpieBlackout()])), 2);
    const crateX = w.level.marks['1/1/crate'];
    const bird = w.entities.find((e): e is Magpie => e instanceof Magpie)!;
    w.players[0].power = 'fire';
    w.players[0].body.x = crateX - 36;
    w.players[1].body.x = crateX - 70;
    const deaths = stepInputs(w, 4.5, () => ({}));
    expect(deaths).toBe(0);
    expect(w.players[0].power).toBeNull();
    expect(bird.state.full).toBe(true);
    expect(w.signals.test('1/1/cage')).toBe(false);
  });

  it('phantomLanterns: aligned players across the rift brighten each other to 330px and Exit Gate requires both d0 & d1', () => {
    const w = new World(roomFixture('phantomLanterns', () => rift([phantomLanterns()])), 2);
    const dark = w.modifiers.find((m): m is Dark => m instanceof Dark)!;
    const c1 = w.level.marks['1/0/c1'];
    w.players[0].body.dim = 0;
    w.players[1].body.dim = 1;
    w.players[0].body.x = c1;
    w.players[1].body.x = c1;
    expect(dark.radius(w, 0)).toBe(330);
    expect(dark.radius(w, 1)).toBe(330);
    // Moving Dim 1 far away drops Dim 0 back to solo 95px
    w.players[1].body.x = c1 + 200;
    expect(dark.radius(w, 0)).toBe(95);
    expect(w.signals.test('1/0/d0 & 1/0/d1')).toBe(false);
  });

  it('stormLantern: cannot walk through the need: Infinity Headwind without crate shelter and cannot clear 6.5t abyss without Tailwind', () => {
    const w = new World(roomFixture('stormLantern', () => stormLantern()), 2);
    const windX = w.level.marks['1/wind'];
    const abyss = w.level.marks['1/abyss'];
    const far = w.level.marks['1/far'];
    w.players[0].body.x = windX + 18;
    w.players[1].body.x = windX - 24;
    stepInputs(w, 2.0, () => ({ right: true }));
    expect(w.players[0].body.cx).toBeLessThan(windX + 40);

    // Jumping from abyss edge without `done` (Tailwind OFF, Headwind ON) cannot reach far bank
    w.players[0].body.x = abyss - 20;
    w.players[0].body.y = -36;
    w.players[1].body.x = abyss - 50;
    w.players[1].body.y = -36;
    stepInputs(w, 1.5, (i, t) => (i === 0 ? { right: true, jump: t < 25, jumpPressed: t === 0 } : {}));
    expect(w.players[0].present && w.players[0].body.bottom <= 0 ? w.players[0].body.right : 0).toBeLessThan(far);
  });

  it('redEyeGallery: Left Hold Plate linger keeps Right Bridge active during a rune-headbutt hop and Exit Gate stays shut until CodeLock opens', () => {
    const w = new World(roomFixture('redEyeGallery', () => redEyeGallery()), 2);
    const hold = w.level.marks['1/hold'];
    const gateX = w.level.marks['1/gate'];
    w.players[0].body.x = hold - 14;
    w.players[1].body.x = hold - 140;
    stepInputs(w, 0.25, () => ({}));
    expect(w.signals.test('1/hold')).toBe(true);
    // Hop on the Left Hold Plate: linger: 1.0 keeps `1/hold` continuously ON throughout the jump!
    let dropped = false;
    for (let t = 0; t < 35; t++) {
      w.step([
        { ...NO_INPUT, jump: t < 18, jumpPressed: t === 0 },
        { ...NO_INPUT },
      ]);
      if (!w.signals.test('1/hold')) dropped = true;
    }
    expect(dropped).toBe(false);
    // Walking right up to the Exit Gate without solving CodeLock is blocked
    w.players[0].body.x = gateX - 60;
    stepInputs(w, 1.0, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.right).toBeLessThanOrEqual(gateX);
  });
});
