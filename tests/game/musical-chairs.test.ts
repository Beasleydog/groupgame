import { describe, expect, it } from 'vitest';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { run } from '../../src/game/bots/play.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Hoist } from '../../src/game/entities/hoist.ts';
import { lerpN } from '../../src/game/level/scale.ts';
import { musicalChairs } from '../../src/game/levels/musical-chairs.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { Swap } from '../../src/game/modifiers/swap.ts';
import { chase, checkpoint, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { hotSeats, lastCall, lunarLounge, musicalThinIce, seatStealer } from '../../src/game/rooms/musical-chairs-rooms.ts';
import { skillsOf } from '../../src/game/rooms/skills.ts';

function roomLevel(id: string, room: () => Room, withSwap = true) {
  return defineLevel({
    id,
    name: id,
    hint: '',
    theme: THEMES.bile,
    ability: 'grab',
    teams: true,
    modifiers: withSwap ? (n) => [new Swap(lerpN(n, 11, 13))] : undefined,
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

describe('musical-chairs standalone rooms (2-7 players)', () => {
  const rooms: [string, () => Room][] = [
    ['musicalThinIce', musicalThinIce],
    ['hotSeats', hotSeats],
    ['seatStealer', seatStealer],
    ['lunarLounge', lunarLounge],
    ['lastCall (chased)', () => chase([lastCall()], { speed: (n) => lerpN(n, 44, 34) })],
  ];

  for (const [name, make] of rooms) {
    it(`${name} clears for all 2-7 players with 0 resets`, () => {
      const def = roomLevel(name, make, true);
      for (const n of [2, 3, 4, 5, 6, 7]) {
        const res = run(new World(def, n), solverFor(def, n), 200, 75);
        expect(res.won, `${name} n=${n} log=${res.log.join(' | ')}`).toBe(true);
        expect(res.resets, `${name} n=${n} resets=${res.resets} log=${res.log.join(' | ')}`).toBe(0);
      }
    });
  }
});

describe('musical-chairs full level & skills', () => {
  for (const n of [2, 3, 4, 5, 6, 7]) {
    it(`clears the full musicalChairs level for n=${n} with 0 resets`, () => {
      const res = run(new World(musicalChairs, n), solverFor(musicalChairs, n), 300, 90);
      expect(res.won, `musicalChairs n=${n} log=${res.log.join(' | ')}`).toBe(true);
      expect(res.resets, `musicalChairs n=${n} resets=${res.resets} log=${res.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }

  it('has the expected multi-skill profile covering swap, teams, count, dance, chase, hold, ride', () => {
    const sets = skillsOf(musicalChairs, 4).filter((s) => s.size > 0);
    expect(sets.map((s) => [...s].sort())).toEqual([
      ['count', 'swap'],
      ['hold', 'ride', 'swap', 'teams'],
      ['count', 'swap'],
      ['count', 'ride', 'swap', 'teams'],
      ['chase', 'dance', 'ride', 'swap'],
    ]);
    expect(sets.filter((s) => s.size > 1).length).toBeGreaterThanOrEqual(3);
    const all = new Set(sets.flatMap((s) => [...s]));
    for (const skill of ['swap', 'teams', 'count', 'dance', 'chase', 'hold', 'ride'] as const) {
      expect(all.has(skill), `missing skill ${skill}`).toBe(true);
    }
  });
});

describe('musical-chairs anti-cheat & hazard invariants', () => {
  it('musicalThinIce slams the overhead toothed crusher when scale 0 is overloaded', () => {
    const def = roomLevel('musicalThinIce', musicalThinIce, false);
    const w = new World(def, 2);
    const s0 = w.level.marks['1/s0'];
    // Scale 0 needs exact 1 at 2p; put both players on scale 0 to overload it!
    w.players[0].body.x = s0 - 18; w.players[0].body.y = -36;
    w.players[1].body.x = s0 + 4; w.players[1].body.y = -36;
    const deaths = stepInputs(w, 1.5, () => ({}));
    expect(deaths).toBeGreaterThan(0);
  });

  it('hotSeats enforces Updraft 0, Sun Wall TeamBlock(0), and Moon Wall TeamBlock(1)', () => {
    const def = roomLevel('hotSeats', hotSeats, false);

    // 1. Without Bay 1 SinkPad power, Moon cannot solo-jump or be thrown over 5.2t Wall 1.
    const w1 = new World(def, 2);
    const entry = w1.level.marks['1/entry'];
    const wall1 = w1.level.marks['1/wall1'];
    const bay2 = w1.level.marks['1/bay2'];
    w1.players[0].body.x = entry - 60; w1.players[0].body.y = -36;
    w1.players[1].body.x = wall1 - 44; w1.players[1].body.y = -36;
    stepInputs(w1, 1.2, (i, t) => (i === 1 ? { right: true, jump: t < 25, jumpPressed: t === 0 } : {}));
    expect(w1.players[1].body.cx).toBeLessThan(bay2);

    // 2. Even when Bay 1 SinkPad powers Updraft 0, Sun is blocked by TeamBlock(0) atop Wall 1!
    const w2 = new World(def, 2);
    const u0 = w2.level.marks['1/u0'];
    const fan = w2.level.marks['1/fan'];
    w2.players[1].body.x = u0 - 14; w2.players[1].body.y = -36; // Moon powers Bay 1 SinkPad
    w2.players[0].body.x = fan - 14; w2.players[0].body.y = -36; // Sun rides Updraft 0 toward Wall 1
    stepInputs(w2, 1.6, (i) => (i === 0 ? { right: true } : {}));
    expect(w2.players[0].body.cx).toBeLessThan(bay2);

    // 3. Moon inside Bay 2 is blocked by TeamBlock(1) and cannot enter Bay 3 or latch `done` solo.
    const w3 = new World(def, 2);
    const door = w3.level.marks['1/door'];
    w3.players[0].body.x = u0 - 80; w3.players[0].body.y = -36;
    w3.players[1].body.x = door - 44; w3.players[1].body.y = -36;
    stepInputs(w3, 1.2, (i) => (i === 1 ? { right: true } : {}));
    expect(w3.players[1].body.right).toBeLessThanOrEqual(door + 2);
    expect(w3.signals.test('1/done')).toBe(false);
  });

  it('seatStealer requires booping Evil Levi (+2) and toasts riders if Hoist is overloaded into the Laser', () => {
    const def = roomLevel('seatStealer', seatStealer, false);

    // 1. At 2p, 1 helper + awake Levi (weight 2) stops at floor 2 (216px) — rider cannot jump up to ledge (324px)!
    const w1 = new World(def, 2);
    const plate = w1.level.marks['1/plate'];
    const deck = w1.level.marks['1/deck'];
    const ledge = w1.level.marks['1/ledge'];
    const ledgeY = w1.level.heights['1/ledge'];
    const hoist1 = w1.entities.find((e): e is Hoist => e instanceof Hoist)!;
    const levi1 = w1.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    levi1.x = plate + 60;
    // Helper stands on far left of balcony (awake Levi = 1, helper = 1 -> weight 2)
    w1.players[0].body.x = plate - 80; w1.players[0].body.y = -80 - 36;
    w1.players[1].body.x = deck - 14; w1.players[1].body.y = hoist1.deck.y - 36;
    let reached = false;
    for (let t = 0; t < 160; t++) {
      w1.step([NO_INPUT, { ...NO_INPUT, right: t > 90, jump: t >= 100 && t < 125, jumpPressed: t === 100 }]);
      if (w1.players[1].present && w1.players[1].body.cx >= ledge && w1.players[1].body.bottom <= ledgeY + 4) reached = true;
    }
    expect(reached).toBe(false);

    // 2. Overloading to floor 4 (2 players + dizzy Levi = 4 at 3p) fries the rider in the y_ledge - 56 Laser!
    const w2 = new World(def, 3);
    const plate2 = w2.level.marks['1/plate'];
    const deck2 = w2.level.marks['1/deck'];
    const hoist2 = w2.entities.find((e): e is Hoist => e instanceof Hoist)!;
    const levi2 = w2.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    levi2.daze = 4.2; levi2.x = plate2;
    w2.players[0].body.x = plate2 - 56; w2.players[0].body.y = -80 - 36;
    w2.players[1].body.x = plate2 + 28; w2.players[1].body.y = -80 - 36;
    w2.players[2].body.x = deck2 - 14; w2.players[2].body.y = hoist2.deck.y - 36;
    const deaths = stepInputs(w2, 3.0, () => ({}));
    expect(deaths).toBeGreaterThan(0);
  });

  it('lunarLounge blocks unassisted Earth jumps, pinballs overloaded chairs, and enforces team floating chairs', () => {
    const def = roomLevel('lunarLounge', lunarLounge, false);

    // 1. With Ground Chair 0 empty (MoonZone OFF), a player cannot reach Sun Floating Chair 1 (+4.8t).
    const w1 = new World(def, 3);
    const entry = w1.level.marks['1/entry'];
    const c1 = w1.level.marks['1/c1'];
    w1.players[0].body.x = c1 - 60; w1.players[0].body.y = -36;
    w1.players[1].body.x = entry - 40; w1.players[1].body.y = -36;
    w1.players[2].body.x = entry - 80; w1.players[2].body.y = -36;
    let peakY = 0;
    for (let t = 0; t < 60; t++) {
      w1.step([{ ...NO_INPUT, jump: t < 26, jumpPressed: t === 0 }, NO_INPUT, NO_INPUT]);
      peakY = Math.min(peakY, w1.players[0].body.bottom);
    }
    expect(peakY).toBeGreaterThan(-4.8 * 40 + 40);

    // 2. Overloading Ground Chair 0 (need 1 at 3p) snaps its Neon Bumper ON and launches players away!
    const w2 = new World(def, 3);
    const c0 = w2.level.marks['1/c0'];
    w2.players[0].body.x = c0 - 18; w2.players[0].body.y = -36;
    w2.players[1].body.x = c0 + 2; w2.players[1].body.y = -36;
    w2.players[2].body.x = entry - 80; w2.players[2].body.y = -36;
    stepInputs(w2, 0.25, () => ({}));
    const launched = Math.hypot(w2.players[0].body.vx, w2.players[0].body.vy) > 200
      || Math.hypot(w2.players[1].body.vx, w2.players[1].body.vy) > 200;
    expect(launched).toBe(true);
    // 3. Sun falls through Moon Floating Chair 2 (TeamBlock(1)) and Moon falls through Sun Floating Chair 1 (TeamBlock(0))!
    const w3 = new World(def, 3);
    const c1x = w3.level.marks['1/c1'];
    const c2x = w3.level.marks['1/c2'];
    w3.players[0].body.x = c2x - 14; w3.players[0].body.y = -5.4 * 40 - 36; // Sun over Moon chair
    w3.players[1].body.x = c1x - 14; w3.players[1].body.y = -4.8 * 40 - 36; // Moon over Sun chair
    w3.players[2].body.x = entry - 80; w3.players[2].body.y = -36;
    stepInputs(w3, 0.8, () => ({}));
    expect(w3.players[0].body.bottom).toBeGreaterThan(-40);
    expect(w3.players[1].body.bottom).toBeGreaterThan(-40);
  });

  it('lastCall bounces careless runners on both Alley Bumpers, wakes Sleeping Levi on jump, and bounces off Gate-wall Bumper', () => {
    const def = roomLevel('lastCall', lastCall, false);

    // 1. Running straight into Low Bumper 1 without jumping bounces player backward (vx < -150).
    const w1 = new World(def, 2);
    const bump1 = w1.level.marks['1/bump1'];
    w1.players[0].body.x = bump1 - 60; w1.players[0].body.y = -36;
    w1.players[1].body.x = bump1 - 100; w1.players[1].body.y = -36;
    let bouncedLow = false;
    for (let t = 0; t < 45; t++) {
      w1.step([{ ...NO_INPUT, right: true }, NO_INPUT]);
      if (w1.players[0].body.vx < -150) bouncedLow = true;
    }
    expect(bouncedLow).toBe(true);

    // 2. Jumping right into High Bumper 2 (y - 90) bounces player backward instead of gliding under!
    const w1b = new World(def, 2);
    const bump2 = w1b.level.marks['1/bump2'];
    w1b.players[0].body.x = bump2 - 48; w1b.players[0].body.y = -36;
    w1b.players[1].body.x = bump2 - 120; w1b.players[1].body.y = -36;
    let bouncedHigh = false;
    for (let t = 0; t < 40; t++) {
      w1b.step([{ ...NO_INPUT, right: true, jump: t < 18, jumpPressed: t === 0 }, NO_INPUT]);
      if (w1b.players[0].body.vx < -150) bouncedHigh = true;
    }
    expect(bouncedHigh).toBe(true);

    // 3. Jumping on the Silent Ice DanceFloor wakes Sleeping Evil Levi!
    const w2 = new World(def, 2);
    const dance = w2.level.marks['1/dance'];
    const levi = w2.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    expect(levi.asleep).toBe(true);
    w2.players[0].body.x = dance - 40; w2.players[0].body.y = -36;
    w2.players[1].body.x = dance - 80; w2.players[1].body.y = -36;
    stepInputs(w2, 0.25, (i, t) => (i === 0 ? { jump: t < 8, jumpPressed: t === 0 } : {}));
    expect(levi.asleep).toBe(false);

    // 3. Sliding into the closed Exit Gate hits the Gate-wall Bumper (`when: !done`) and kicks player back!
    const w3 = new World(def, 2);
    const gateX = w3.level.marks['1/gate'];
    w3.players[0].body.x = gateX - 66; w3.players[0].body.y = -36;
    w3.players[1].body.x = gateX - 110; w3.players[1].body.y = -36;
    let bouncedGate = false;
    for (let t = 0; t < 45; t++) {
      w3.step([{ ...NO_INPUT, right: true }, NO_INPUT]);
      if (w3.players[0].body.vx < -150) bouncedGate = true;
    }
    expect(bouncedGate).toBe(true);
  });
});
