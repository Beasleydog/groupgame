import { describe, expect, it } from 'vitest';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { run } from '../../src/game/bots/play.ts';
import { bigGuyLevel } from '../../src/game/levels/big-guy.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { chase, checkpoint, defineLevel, exit, skillsOf, solverFor, start, terrain, type Room } from '../../src/game/rooms/index.ts';
import { flipEscalator, galeConvoy, giantDoorstop, safariBus, shieldConvoy } from '../../src/game/rooms/big-guy-rooms.ts';
import { BigGuy } from '../../src/game/entities/big-guy.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { SinkPad } from '../../src/game/entities/sink-pad.ts';

function roomFixture(id: string, make: () => Room) {
  return defineLevel({
    id, name: id, hint: '', theme: THEMES.mint, ability: 'grab',
    rooms: () => [start({ room: 4 }), make(), checkpoint(), exit()],
  });
}

function stepInputs(w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < seconds * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
}

describe('Level 17 (big-guy) rooms at 2–7 players', () => {
  const specs: [string, () => Room][] = [
    ['safariBus', () => safariBus()],
    ['flipEscalator', () => flipEscalator()],
    ['giantDoorstop', () => giantDoorstop()],
    ['shieldConvoy', () => shieldConvoy()],
    ['galeConvoy', () => chase([terrain((b) => b.flat(4)), galeConvoy()], { speed: () => 38 })],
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

describe('Level 17 (big-guy) full run & skills', () => {
  for (const n of [2, 3, 4, 5, 6, 7]) {
    it(`completes the entire bigGuyLevel with 0 resets at ${n} players`, () => {
      const r = run(new World(bigGuyLevel, n), solverFor(bigGuyLevel, n), 400, 90);
      expect(r.won, `big-guy n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `big-guy n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }

  it('satisfies skill composition: >= 3 multi-skill puzzles, keeps wind, teaches giant', () => {
    const puzzles = skillsOf(bigGuyLevel, 4).filter((s) => s.size > 0);
    const multi = puzzles.filter((s) => s.size > 1);
    const all = new Set(puzzles.flatMap((s) => [...s]));
    expect(multi.length).toBeGreaterThanOrEqual(4);
    expect(all.has('giant')).toBe(true);
    expect(all.has('wind')).toBe(true);
    expect(all.has('flip')).toBe(true);
    expect(all.has('chase')).toBe(true);
    expect(all.has('hold')).toBe(true);
    expect(all.has('ride')).toBe(true);
    expect(all.has('stack')).toBe(true);
  });
});

describe('Level 17 (big-guy) anti-cheat checks', () => {
  it('safariBus: BigGuy parked inside Dog Pen without Evil Levi does NOT open Exit Gate', () => {
    const w = new World(roomFixture('safariBus', () => safariBus()), 2);
    const penGate = w.level.marks['1/penGate'];
    const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy)!;
    guy.back.x = penGate + 44;
    w.players[0].body.x = guy.back.x + 20; w.players[0].body.y = guy.back.y - 36;
    w.players[1].body.x = guy.back.x + 60; w.players[1].body.y = guy.back.y - 36;
    stepInputs(w, 0.8, () => ({}));
    expect(w.signals.test('1/caged')).toBe(false);
  });

  it('safariBus at 4p: 1 Evil Levi alone is NOT enough to trigger caged (needs both dogs)', () => {
    const w = new World(roomFixture('safariBus', () => safariBus()), 4);
    const penGate = w.level.marks['1/penGate'];
    const levis = w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi);
    expect(levis.length).toBe(2);
    levis[0].x = penGate + 80;
    levis[0].asleep = false;
    stepInputs(w, 0.2, () => ({}));
    expect(w.signals.test('1/caged')).toBe(false);
  });

  it('flipEscalator: all players on Step 3 Giant Scale WITHOUT BigGuy cannot open Exit Gate', () => {
    const w = new World(roomFixture('flipEscalator', () => flipEscalator()), 3);
    const openX = w.level.marks['1/open'];
    const openY = w.level.heights['1/open'];
    w.players.forEach((p, i) => {
      p.body.x = openX - 28 + i * 24;
      p.body.y = openY - 36;
    });
    stepInputs(w, 0.5, () => ({}));
    expect(w.signals.test('1/open')).toBe(false);
  });

  it('giantDoorstop: tripping lift without wedging BigGuy blocks sprinting underneath Lower Gate B', () => {
    const w = new World(roomFixture('giantDoorstop', () => giantDoorstop()), 2);
    const grate = w.level.marks['1/grate'];
    const gateB = w.level.marks['1/gateB'];
    const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy)!;
    // Place BigGuy on Giant Switch (NOT inside Crusher A's jaws!), players try to sprint underneath!
    guy.back.x = grate + 10;
    guy.back.y = -68 - 84;
    w.players[0].body.x = grate + 20; w.players[0].body.y = -36;
    w.players[1].body.x = grate - 10; w.players[1].body.y = -36;
    stepInputs(w, 1.5, () => ({ right: true }));
    expect(w.players.every((p) => p.body.right <= gateB + 4)).toBe(true);
  });

  it('shieldConvoy: stepping onto s0 without driving BigGuy into Parking Bay gets toasted by horizontal lasers', () => {
    const w = new World(roomFixture('shieldConvoy', () => shieldConvoy()), 2);
    const s0 = w.entities.find((e): e is SinkPad => e instanceof SinkPad)!;
    w.players[0].body.x = s0.props.x + 12; w.players[0].body.y = -36;
    stepInputs(w, 0.4, () => ({}));
    expect(w.lastDeath?.cause).toBe('got toasted');
  });

  it('shieldConvoy at 4p: a solo flyer on the 5.2t Penthouse cannot solo-jump onto the 8.2t Crown Shelf', () => {
    const w = new World(roomFixture('shieldConvoy', () => shieldConvoy()), 4);
    const openX = w.level.marks['1/open'];
    w.players[0].body.x = openX - 14; w.players[0].body.y = -5.2 * 40 - 36;
    stepInputs(w, 0.2, () => ({}));
    stepInputs(w, 1.4, (i, t) => (i === 0 ? { jump: t < 28, jumpPressed: t === 0 } : {}));
    expect(w.signals.test('1/open')).toBe(false);
    expect(w.players[0].body.bottom).toBeGreaterThan(-8.2 * 40 + 8);
  });

  it('galeConvoy: spread-out riders on BigGuy inside the Gale get blown backwards instead of advancing', () => {
    const w = new World(roomFixture('galeConvoy', () => galeConvoy()), 3);
    const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy)!;
    const galeStart = w.level.marks['1/board'] + (guy.back.w / 40 + 2) * 40;
    guy.back.x = galeStart + 40;
    // Spread riders > 12px apart on BigGuy's back inside the Gale so they are not huddled!
    w.players[0].body.x = guy.back.x + 20; w.players[0].body.y = guy.back.y - 36;
    w.players[1].body.x = guy.back.x + 90; w.players[1].body.y = guy.back.y - 36;
    w.players[2].body.x = guy.back.x + 160; w.players[2].body.y = guy.back.y - 36;
    const startX = w.players[1].body.x;
    stepInputs(w, 0.6, () => ({ right: true }));
    expect(w.players[1].body.x).toBeLessThan(startX);
  });
});
