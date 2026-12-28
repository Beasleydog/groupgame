import { describe, expect, it } from 'vitest';
import { play, run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Gale } from '../../src/game/entities/gale.ts';
import { blowingOver } from '../../src/game/levels/blowing-over.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { skillsOf } from '../../src/game/rooms/skills.ts';
import { boomerang, foxhole, jetstream, windShift, windbreak } from '../../src/game/rooms/wind-rooms.ts';

const SIZES = [2, 3, 4, 5, 6, 7] as const;

const roomLevel = (id: string, make: () => Room) =>
  defineLevel({
    id, name: id, hint: '', theme: THEMES.storm, ability: 'grab',
    rooms: () => [start(), make(), checkpoint(), exit()],
  });

const stepFor = (w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) => {
  for (let t = 0; t < seconds * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
};

describe('blowing-over individual rooms (2-7 players)', () => {
  const rooms: [string, () => Room][] = [
    ['windbreak', windbreak],
    ['boomerang', boomerang],
    ['foxhole', foxhole],
    ['windShift', windShift],
    ['jetstream', jetstream],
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

describe('blowing-over full level & skills', () => {
  it('clears the full level for 2-7 players with 0 resets', () => {
    for (const n of SIZES) {
      const r = play(blowingOver, n, 300);
      expect(r.won, `blowingOver n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `blowingOver n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }
  }, 300_000);

  it('has clean skill progression with 5 multi-skill puzzles, cannon, and flip', () => {
    const rooms = skillsOf(blowingOver, 4).filter((s) => s.size > 0);
    const all = new Set(rooms.flatMap((s) => [...s]));
    expect(all.has('wind')).toBe(true);
    expect(all.has('cannon')).toBe(true);
    expect(all.has('flip')).toBe(true);
    expect(rooms.filter((s) => s.size > 1).length).toBeGreaterThanOrEqual(5);
  });
});

describe('blowing-over anti-cheat checks', () => {
  it('windbreak blocks walking through the storm without the crate and blocks 4p towers from reaching West Balcony', () => {
    const w = new World(roomLevel('windbreak', windbreak), 4);
    const lip = w.level.marks['1/lip'], mid = w.level.marks['1/mid'];
    const floor = w.level.heights['1/crate'];
    // Try stacking 4 players just right of lip (in crate lee on lower floor) to jump onto West Balcony (-5.4t)
    w.players.forEach((p, i) => { p.body.x = lip + 8; p.body.y = floor - 36 * (i + 1); });
    stepFor(w, 0.2, () => ({}));
    stepFor(w, 1.4, (i, t) => (i === 3 ? { left: true, jump: t < 26, jumpPressed: t === 0 } : {}));
    expect(w.players[3].body.bottom).toBeGreaterThan(floor - 5.4 * 40 + 4);
    expect(w.signals.test('1/west')).toBe(false);
    // Mid-Storm Gate stays closed without West Balcony
    expect(w.players.every((p) => p.body.right <= mid + 8)).toBe(true);
  });

  it('boomerang blocks floor kicks without Updraft, and at 4p Fan-only scores East Hoop without West Hoop', () => {
    const w2 = new World(roomLevel('boomerang', boomerang), 2);
    const ballX2 = w2.level.marks['1/ball'];
    w2.players[0].body.x = ballX2 - 42; w2.players[1].body.x = ballX2 - 220;
    stepFor(w2, 0.2, () => ({}));
    stepFor(w2, 2.5, (i, t) => (i === 0 ? { right: t < 16, jump: t >= 4 && t < 18, jumpPressed: t === 4, action: t === 6, actionPressed: t === 6 } : {}));
    expect(w2.signals.test('1/won')).toBe(false);

    const w4 = new World(roomLevel('boomerang', boomerang), 4);
    const s0 = w4.level.marks['1/s0'], ballX4 = w4.level.marks['1/ball'];
    w4.players[0].body.x = s0 - 14;
    w4.players[1].body.x = ballX4 - 42;
    w4.players[2].body.x = s0 - 110;
    w4.players[3].body.x = s0 - 150;
    stepFor(w4, 0.2, () => ({}));
    stepFor(w4, 2.8, (i, t) => (i === 1 ? { action: t === 2, actionPressed: t === 2 } : {}));
    expect(w4.signals.test('1/in1')).toBe(true);
    expect(w4.signals.test('1/in2')).toBe(false);
  });

  it('foxhole shelters ducked players in the trench during gusts and blocks solo self-dash through Blast Gate 2', () => {
    const w = new World(roomLevel('foxhole', foxhole), 2);
    const f0 = w.level.marks['1/f0'], f1 = w.level.marks['1/f1'], g2 = w.level.marks['1/g2'];
    const gale = w.entities.find((e): e is Gale => e instanceof Gale)!;
    // Put P0 inside Foxhole A so it sinks & shelters, P1 on exposed ground right of Foxhole A
    w.players[0].body.x = f0 - 14;
    w.players[1].body.x = f0 + 70;
    // Advance until gust is blowing (calmFor === 0)
    stepFor(w, 3.2, () => ({}));
    expect(gale.calmFor(w)).toBe(0);
    expect(gale.sheltered(w, w.players[0])).toBe(true);

    // Solo player stepping on Foxhole B and immediately sprinting right cannot clear Blast Gate 2 before it slams shut
    const w2 = new World(roomLevel('foxhole', foxhole), 2);
    w2.players[0].body.x = f1 - 14;
    w2.players[1].body.x = f0 - 120;
    stepFor(w2, 0.2, () => ({}));
    stepFor(w2, 1.5, (i) => (i === 0 ? { right: true } : {}));
    expect(w2.players[0].body.right).toBeLessThanOrEqual(g2 + 16);
  });

  it('windShift seals the chasm before flipping and keeps East Gate locked without West Loft', () => {
    const w = new World(roomLevel('windShift', windShift), 2);
    const shaft = w.level.marks['1/shaft'], cliff = w.level.marks['1/cliff'];
    w.players[0].body.x = shaft - 14;
    w.players[1].body.x = shaft - 120;
    // Try floating up Updraft and pushing right without flipping: Pink FlipBlock Wall blocks crossing!
    stepFor(w, 2.5, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.right).toBeLessThan(cliff);
    expect(w.signals.test('1/open')).toBe(false);
  });

  it('jetstream blocks unboosted throws, solo jumps even with jetstream ON, and lone-player latching without Evil Levi', () => {
    // 1) Throw from edge with Jetstream OFF falls short of East Storm Cliff
    const w1 = new World(roomLevel('jetstream', jetstream), 2);
    const edge = w1.level.marks['1/edge'], cliff = w1.level.marks['1/cliff'];
    w1.players[0].body.x = edge - 44;
    w1.players[1].body.x = edge - 18;
    stepFor(w1, 0.15, () => ({}));
    stepFor(w1, 0.05, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    stepFor(w1, 0.08, (i) => (i === 0 ? { right: true } : {}));
    stepFor(w1, 1.5, (i, t) => (i === 0 ? { action: t === 0, actionPressed: t === 0 } : { right: true }));
    expect(w1.players[1].present && w1.players[1].body.bottom <= 0 ? w1.players[1].body.x : 0).toBeLessThan(cliff);

    // 2) Solo jump from edge even with Jetstream ON falls short of East Storm Cliff
    const w2 = new World(roomLevel('jetstream', jetstream), 2);
    const s0 = w2.level.marks['1/s0'];
    w2.players[0].body.x = s0 - 14;
    w2.players[1].body.x = edge - 32;
    stepFor(w2, 0.15, () => ({}));
    expect(w2.signals.test('1/s0')).toBe(true);
    stepFor(w2, 1.4, (i, t) => (i === 1 ? { right: true, jump: t < 28, jumpPressed: t === 0 } : {}));
    expect(w2.players[1].present && w2.players[1].body.bottom <= 0 ? w2.players[1].body.x : 0).toBeLessThan(cliff);

    // 3) Single player standing on East Storm Cliff Latch (need: 3) cannot latch it without booping Evil Levi onto it
    const w3 = new World(roomLevel('jetstream', jetstream), 2);
    const open = w3.level.marks['1/open'];
    w3.players[0].body.x = open - 14;
    w3.players[1].body.x = s0 - 80;
    // Move Evil Levi away so only 1 player is on the latch
    for (const e of w3.entities) if ('daze' in e) (e as any).state.gone = true;
    stepFor(w3, 0.3, () => ({}));
    expect(w3.signals.test('1/open')).toBe(false);
  });
});
