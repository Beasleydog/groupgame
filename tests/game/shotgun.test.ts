import { describe, expect, it } from 'vitest';
import { play, run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { shotgun } from '../../src/game/levels/shotgun.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { defineLevel, exit, skillsOf, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { doubleDecker, fireDrill, shotgunCrossfire, shotgunFinale, tollPlaza } from '../../src/game/rooms/shotgun-rooms.ts';

function roomFixture(id: string, make: () => Room) {
  return defineLevel({
    id,
    name: id,
    hint: '',
    theme: THEMES.peach,
    ability: 'grab',
    teams: true,
    rooms: () => [start(), make(), exit()],
  });
}

function stepInputs(w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < Math.round(seconds * 60); t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
}

describe('shotgun rooms (2-7 players)', () => {
  const rooms: [string, () => Room][] = [
    ['shotgunCrossfire', shotgunCrossfire],
    ['fireDrill', fireDrill],
    ['doubleDecker', doubleDecker],
    ['tollPlaza', tollPlaza],
    ['shotgunFinale', shotgunFinale],
  ];

  for (const [name, make] of rooms) {
    it(`${name} clears cleanly at 2-7 players with 0 resets`, () => {
      const def = roomFixture(name, make);
      for (const n of [2, 3, 4, 5, 6, 7]) {
        const res = run(new World(def, n), solverFor(def, n), 120);
        expect(res.won, `${name} @ ${n}p failed: ${res.log.join(' | ')}`).toBe(true);
        expect(res.resets, `${name} @ ${n}p resets: ${res.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('shotgun full level (2-7 players)', () => {
  for (const n of [2, 3, 4, 5, 6, 7]) {
    it(`clears the full level cleanly at ${n} players with 0 resets`, () => {
      const res = play(shotgun, n, 240);
      expect(res.won, `shotgun @ ${n}p failed: ${res.log.join(' | ')}`).toBe(true);
      expect(res.resets, `shotgun @ ${n}p resets: ${res.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }

  it('preserves all required Act 7 skills and >= 3 multi-skill puzzles', () => {
    const puzzles = skillsOf(shotgun, 4).filter((s) => s.size > 0);
    const all = new Set(puzzles.flatMap((s) => [...s]));
    for (const required of ['giant', 'teams', 'chase', 'wind', 'ride', 'hold', 'stack'] as const) {
      expect(all.has(required), `missing skill ${required}`).toBe(true);
    }
    expect(puzzles.filter((s) => s.size > 1).length).toBeGreaterThanOrEqual(3);
  });
});

describe('shotgun anti-cheat checks', () => {
  it('shotgunCrossfire toasts a solo Sun who arms the rear Moon laser without a Moon behind them', () => {
    const w = new World(roomFixture('crossfire', shotgunCrossfire), 2);
    const rear = w.level.marks['1/rear'], latch = w.level.marks['1/latch'];
    // Keep Moon behind rearX, send Sun alone onto entry latch
    w.players[0].body.x = latch - 36;
    w.players[1].body.x = rear - 90;
    stepInputs(w, 1.2, (i) => (i === 0 ? { right: true } : {}));
    expect(w.lastDeath?.player).toBe(0);
    expect(w.lastDeath?.cause).toBe('got toasted');
  });

  it('shotgunCrossfire toasts a solo Moon entering the tunnel without a Sun in front', () => {
    const w = new World(roomFixture('crossfire', shotgunCrossfire), 2);
    const rear = w.level.marks['1/rear'], latch = w.level.marks['1/latch'];
    w.players[0].body.x = rear - 90;
    w.players[1].body.x = latch - 36;
    stepInputs(w, 1.0, (i) => (i === 1 ? { right: true } : {}));
    expect(w.lastDeath?.player).toBe(1);
    expect(w.lastDeath?.cause).toBe('got toasted');
  });

  it('shotgunCrossfire wakes Sleeping Evil Levi if anyone jumps inside the tunnel', () => {
    const w = new World(roomFixture('crossfire', shotgunCrossfire), 2);
    const latch = w.level.marks['1/latch'];
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    expect(levi.asleep).toBe(true);
    w.players[0].body.x = latch + 180;
    w.players[1].body.x = latch + 140;
    stepInputs(w, 0.25, (i, t) => (i === 0 ? { jump: t < 8, jumpPressed: t === 0 } : {}));
    expect(levi.asleep).toBe(false);
  });

  it('doubleDecker drops Moon through Leg 1 Sun bridge and toasts solo Sun under Leg 1 Moon laser', () => {
    // Solo Moon falls through TeamBlock(0)
    const w1 = new World(roomFixture('dd1', doubleDecker), 2);
    const edge1 = w1.level.marks['1/edge1'];
    w1.players[0].body.x = edge1 - 120;
    w1.players[1].body.x = edge1 - 20;
    stepInputs(w1, 1.5, (i) => (i === 1 ? { right: true } : {}));
    expect(w1.lastDeath?.player).toBe(1);

    // Solo Sun gets toasted by Leg 1 downward Moon laser
    const w2 = new World(roomFixture('dd2', doubleDecker), 2);
    w2.players[0].body.x = edge1 - 20;
    w2.players[1].body.x = edge1 - 120;
    stepInputs(w2, 2.0, (i) => (i === 0 ? { right: true } : {}));
    expect(w2.lastDeath?.player).toBe(0);
    expect(w2.lastDeath?.cause).toBe('got toasted');
  });

  it('tollPlaza blocks Moon from Left Wing, Sun from Right Wing, and solo Moon from 3.0t Moon balcony at 4p', () => {
    const w = new World(roomFixture('tp', tollPlaza), 4);
    const gateX = w.level.marks['1/gate'];
    const hubY = -3.2 * 40;
    const tollX = w.level.marks['1/toll'];
    // Put Moon (slot 1) on Center Hub trying to go left through TeamBlock(1)
    w.players[1].body.x = gateX - 90;
    w.players[1].body.y = hubY - 36;
    // Put Sun (slot 0) on Center Hub trying to go right through TeamBlock(0)
    w.players[0].body.x = gateX + 2;
    w.players[0].body.y = hubY - 36;
    // Put Moon (slot 3) inside Right Wing trying to solo-jump onto 3.0t Moon balcony
    w.players[3].body.x = tollX - 30;
    w.players[3].body.y = hubY - 36;
    // Park slot 2 on Center Hub Left Pad so PACK stays relaxed
    w.players[2].body.x = gateX - 96;
    w.players[2].body.y = hubY - 36;

    stepInputs(w, 1.2, (i, t) => {
      if (i === 1) return { left: true, jump: t % 30 < 15, jumpPressed: t % 30 === 0 };
      if (i === 0) return { right: true };
      if (i === 3) return { right: true, jump: t < 28, jumpPressed: t === 0 };
      return {};
    });

    expect(w.players[1].body.x).toBeGreaterThanOrEqual(gateX - 2.6 * 40 - 4);
    expect(w.players[0].body.right).toBeLessThanOrEqual(gateX + 0.8 * 40 + 4);
    expect(w.signals.test('1/toll')).toBe(false);
    expect(w.players[3].body.bottom).toBeGreaterThan(hubY - 3.0 * 40 + 4);
  });

  it('fireDrill toasts Moon when riding shotgun into the active Sun laser', () => {
    const w = new World(roomFixture('fd', fireDrill), 2);
    const board = w.level.marks['1/board'];
    // Put Moon (slot 1) in front and Sun (slot 0) behind inside the active Sun laser window (t = 0..4.5s)
    w.players[0].body.x = board + 280;
    w.players[0].body.y = -44 - 36;
    w.players[1].body.x = board + 320;
    w.players[1].body.y = -44 - 36;
    stepInputs(w, 0.25, () => ({}));
    expect(w.lastDeath?.player).toBe(1);
    expect(w.lastDeath?.cause).toBe('got toasted');
  });

  it('shotgunFinale pushes an unhuddled lone player backward inside Beat 2 headwind', () => {
    const w = new World(roomFixture('sf', shotgunFinale), 2);
    const headStart = w.level.marks['1/headStart'];
    // Put Sun at headStart + 100 holding full right, Moon far behind (not huddled!)
    w.players[0].body.x = headStart + 100;
    w.players[0].body.y = -44 - 36;
    w.players[1].body.x = headStart - 160;
    w.players[1].body.y = -44 - 36;
    const startX = w.players[0].body.x;
    stepInputs(w, 0.35, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.x).toBeLessThan(startX - 10);
  });
});
