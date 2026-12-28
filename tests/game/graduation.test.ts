import { describe, expect, it } from 'vitest';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { run } from '../../src/game/bots/play.ts';
import { graduation } from '../../src/game/levels/graduation.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, skillsOf, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { blackIceEye, gradCeremony, gradFakeout, leviBoss, lunarExpress, zeroGPinball } from '../../src/game/rooms/graduation-rooms.ts';
import { BigGuy } from '../../src/game/entities/big-guy.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Mover } from '../../src/game/entities/mover.ts';

function roomFixture(id: string, make: () => Room) {
  return defineLevel({
    id, name: id, hint: '', theme: THEMES.mango, ability: 'grab', teams: true,
    rooms: () => [start({ room: 4 }), make(), checkpoint(), exit()],
  });
}

function stepInputs(w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < seconds * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
}

describe('Level 41 (graduation) rooms at 2–7 players', () => {
  const specs: [string, () => Room][] = [
    ['zeroGPinball', () => zeroGPinball()],
    ['blackIceEye', () => blackIceEye()],
    ['lunarExpress', () => lunarExpress()],
    ['leviBoss', () => leviBoss()],
    ['gradFakeout', () => gradFakeout()],
    ['gradCeremony', () => gradCeremony()],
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

describe('Level 41 (graduation) full run & skills', () => {
  it('completes the entire graduation Grand Finale with 0 resets for 2–7 players', () => {
    for (const n of [2, 3, 4, 5, 6, 7]) {
      const r = run(new World(graduation, n), solverFor(graduation, n), 450, 90);
      expect(r.won, `graduation n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `graduation n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }
  }, 300_000);

  it('satisfies skill composition: >= 3 multi-skill puzzles covering grand-finale skills', () => {
    const puzzles = skillsOf(graduation, 4).filter((s) => s.size > 0);
    const multi = puzzles.filter((s) => s.size > 1);
    const all = new Set(puzzles.flatMap((s) => [...s]));
    expect(multi.length).toBeGreaterThanOrEqual(5);
    for (const s of ['ride', 'hold', 'eye', 'wind', 'teams', 'giant', 'together', 'crate', 'ball', 'dance'] as const) {
      expect(all.has(s), `missing skill ${s}`).toBe(true);
    }
  });
});

describe('Level 41 (graduation) anti-cheat checks', () => {
  it('zeroGPinball: solo jump without Bumper cannot reach the +8.5t Sky Vault even with MoonZone active', () => {
    const w = new World(roomFixture('zeroGPinball', () => zeroGPinball()), 4);
    const edge = w.level.marks['1/edge'];
    const p0x = w.level.marks['1/p0'];
    // P1 holds p0 (MoonZone ON), P2 stays off p1 (Bumper OFF); P0 tries to solo-jump from edge to +8.5t Sky Vault!
    w.players[1].body.x = p0x - 14; w.players[1].body.y = -36;
    w.players[0].body.x = edge - 28; w.players[0].body.y = -36;
    let highest = 0;
    for (let t = 0; t < 120; t++) {
      w.step(w.players.map((_, i) => ({
        ...NO_INPUT,
        ...(i === 0 ? { right: true, jump: t >= 3 && t < 55, jumpPressed: t === 3 } : {}),
      })));
      highest = Math.min(highest, w.players[0].body.bottom);
    }
    expect(w.signals.test('1/open')).toBe(false);
    expect(highest).toBeGreaterThan(-8.5 * 40 + 20);
  });

  it('blackIceEye: Gale blasts a solo Sun back off East Ice when Moon does not hold calm', () => {
    const w = new World(roomFixture('blackIceEye', () => blackIceEye()), 2);
    const eastX = w.level.marks['1/east'];
    w.players[0].body.x = eastX + 6; w.players[0].body.y = -36; // Sun trying to push right into Gale
    w.players[1].body.x = eastX - 180; w.players[1].body.y = -36; // Moon off calm
    stepInputs(w, 0.9, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.cx).toBeLessThan(eastX + 12);
    expect(w.signals.test('1/s0')).toBe(false);
  });

  it('lunarExpress: solo jump from BigGuy in MoonZone 2 without Bumper cannot reach +7.1t Rafter 2', () => {
    const w = new World(roomFixture('lunarExpress', () => lunarExpress()), 2);
    const gate2X = w.level.marks['1/gate2'];
    const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy)!;
    guy.back.x = gate2X - guy.back.w - 4;
    w.players[0].body.x = guy.back.x + 20; w.players[0].body.y = guy.back.y - 36;
    w.players[1].body.x = guy.back.x + 56; w.players[1].body.y = guy.back.y - 36;
    let highest = 0;
    for (let t = 0; t < 110; t++) {
      w.step(w.players.map((_, i) => ({
        ...NO_INPUT,
        ...(i === 0 ? { jump: t >= 2 && t < 60, jumpPressed: t === 2 } : {}),
      })));
      highest = Math.min(highest, w.players[0].body.bottom);
    }
    expect(w.signals.test('1/g2')).toBe(false);
    expect(highest).toBeGreaterThan(guy.back.y - 7.1 * 40 + 6);
  });

  it('leviBoss: ground team alone on dogPad without booping Guard Evil Levi cannot open the Blast Shield', () => {
    const w = new World(roomFixture('leviBoss', () => leviBoss()), 4);
    const dogPadX = w.level.marks['1/dogPad'];
    const topPadX = w.level.marks['1/topPad'];
    const upperY = -5.5 * 40;
    const guardLevi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y) < 4 && !e.props.sleep)!;
    const shield = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - w.level.marks['1/shield']) < 8)!;
    // Move Guard Evil Levi away from dogPad, put 2 players on topPad and 2 players on dogPad!
    guardLevi.x = guardLevi.props.x + 10;
    w.players[0].body.x = dogPadX - 18; w.players[0].body.y = -36;
    w.players[1].body.x = dogPadX + 6; w.players[1].body.y = -36;
    w.players[2].body.x = topPadX - 18; w.players[2].body.y = upperY - 36;
    w.players[3].body.x = topPadX + 6; w.players[3].body.y = upperY - 36;
    stepInputs(w, 0.5, () => ({}));
    expect(w.signals.test('1/win')).toBe(false);
    expect(w.signals.test('1/topPad')).toBe(true);
    expect(w.signals.test('1/dogPad')).toBe(false);
    expect(shield.slab.bottom).toBeGreaterThanOrEqual(upperY - 2);
  });

  it('gradCeremony: jumping alone on the Giant Drum cannot reach the +14.0t Cloud Graduation Podium', () => {
    const w = new World(roomFixture('gradCeremony', () => gradCeremony()), 3);
    const drumX = w.level.marks['1/drum'];
    w.players[0].body.x = drumX - 14; w.players[0].body.y = -36;
    w.players[1].body.x = drumX - 240; w.players[1].body.y = -36;
    w.players[2].body.x = drumX - 280; w.players[2].body.y = -36;
    let highest = 0;
    for (let t = 0; t < 150; t++) {
      w.step(w.players.map((_, i) => ({
        ...NO_INPUT,
        ...(i === 0 ? { jump: t < 14, jumpPressed: t === 0 } : {}),
      })));
      highest = Math.min(highest, w.players[0].body.bottom);
    }
    expect(highest).toBeGreaterThan(-14.0 * 40 + 100);
  });
});
