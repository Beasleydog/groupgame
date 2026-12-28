import { describe, expect, it } from 'vitest';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { World } from '../../src/game/core/world.ts';
import { run } from '../../src/game/bots/play.ts';
import { longWayDown } from '../../src/game/levels/long-way-down.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, skillsOf, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { bankShot, pinballAlley, pinballDrop, terminalVelocity, twinChutes } from '../../src/game/rooms/pinball-rooms.ts';
import { Ball } from '../../src/game/entities/ball.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';

function roomFixture(id: string, make: () => Room) {
  return defineLevel({
    id, name: id, hint: '', theme: THEMES.slate, ability: 'grab', teams: true,
    rooms: () => [start({ room: 4 }), make(), checkpoint(), exit()],
  });
}

function stepInputs(w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < seconds * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
}

describe('Level 22 (long-way-down) rooms at 2–7 players', () => {
  const specs: [string, () => Room][] = [
    ['pinballDrop', () => pinballDrop()],
    ['bankShot', () => bankShot()],
    ['twinChutes', () => twinChutes()],
    ['pinballAlley', () => pinballAlley()],
    ['terminalVelocity', () => terminalVelocity()],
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

describe('Level 22 (long-way-down) full run & skills', () => {
  it('completes the entire longWayDown level with 0 resets for 2–7 players', () => {
    for (const n of [2, 3, 4, 5, 6, 7]) {
      const r = run(new World(longWayDown, n), solverFor(longWayDown, n), 420, 90);
      expect(r.won, `long-way-down n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `long-way-down n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }
  }, 300_000);

  it('satisfies skill composition: >= 3 multi-skill puzzles, brings back count, teams, ball, throw, ride, hold, rope, flip', () => {
    const puzzles = skillsOf(longWayDown, 4).filter((s) => s.size > 0);
    const multi = puzzles.filter((s) => s.size > 1);
    const all = new Set(puzzles.flatMap((s) => [...s]));
    expect(multi.length).toBeGreaterThanOrEqual(6);
    expect(all.has('teams')).toBe(true);
    expect(all.has('ride')).toBe(true);
    expect(all.has('hold')).toBe(true);
    expect(all.has('throw')).toBe(true);
    expect(all.has('rope')).toBe(true);
    expect(all.has('flip')).toBe(true);
    expect(all.has('ball')).toBe(true);
    expect(all.has('count')).toBe(true);
  });
});

describe('Level 22 (long-way-down) anti-cheat checks', () => {
  it('pinballDrop: Moon falls through Left Sun Alcove TeamBlock(0) and cannot hold L', () => {
    const w = new World(roomFixture('pinballDrop', () => pinballDrop()), 2);
    const xL = w.level.marks['1/L'];
    const y0 = w.level.heights['1/entry'];
    const yAlcove = y0 + 8 * TILE - 3.8 * TILE;
    // Place Moon (slot 1, team 1) directly on top of Left Sun Alcove
    w.players[1].body.x = xL - 14;
    w.players[1].body.y = yAlcove - 36;
    stepInputs(w, 0.5, () => ({}));
    expect(w.signals.test('1/L')).toBe(false);
    expect(w.players[1].body.bottom).toBeGreaterThan(yAlcove + 40);
  });

  it('bankShot: solo jump from launch lip cannot reach 4.0t Balcony without throw + bumper', () => {
    const w = new World(roomFixture('bankShot', () => bankShot()), 2);
    const xLip = w.level.marks['1/lip'];
    const y0 = w.level.heights['1/drop'];
    w.players[0].body.x = xLip - 34;
    w.players[0].body.y = y0 - 36;
    stepInputs(w, 0.2, () => ({}));
    stepInputs(w, 1.0, (i, t) => (i === 0 ? { right: t < 10, left: t >= 10, jump: t < 26, jumpPressed: t === 0 } : {}));
    expect(w.signals.test('1/open')).toBe(false);
    expect(w.players[0].body.bottom).toBeGreaterThan(y0 - 4.0 * TILE + 8);
  });

  it('twinChutes: jumping next to Sleeping Evil Levi on Tier 2 Right wakes him up', () => {
    const w = new World(roomFixture('twinChutes', () => twinChutes()), 2);
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    expect(levi.asleep).toBe(true);
    w.players[1].body.x = levi.x - 14;
    w.players[1].body.y = levi.props.y - 36;
    stepInputs(w, 0.15, () => ({}));
    stepInputs(w, 0.2, (i, t) => (i === 1 ? { jump: true, jumpPressed: t === 0 } : {}));
    expect(levi.asleep).toBe(false);
  });

  it('pinballAlley: kicking the Ball directly without Moon holding b2 (Bumper 2 OFF) cannot score Hoop', () => {
    const w = new World(roomFixture('pinballAlley', () => pinballAlley()), 2);
    const ballX = w.level.marks['1/ball'];
    const y0 = w.level.heights['1/entry'];
    const ball = w.entities.find((e): e is Ball => e instanceof Ball)!;
    // Place Sun right behind the ball and kick it while Moon stays away from b2
    w.players[0].body.x = ballX - 42;
    w.players[0].body.y = y0 - 36;
    w.players[0].facing = 1;
    stepInputs(w, 0.2, () => ({}));
    expect(ball.resting).toBe(true);
    stepInputs(w, 3.0, (i, t) => (i === 0 && t === 0 ? { action: true, actionPressed: true } : {}));
    expect(w.signals.test('1/scored')).toBe(false);
  });

  it('terminalVelocity at 4p: 2 Moons standing together on exact:1 Button(bump) turns bump OFF', () => {
    const w = new World(roomFixture('terminalVelocity', () => terminalVelocity()), 4);
    const x0 = w.level.marks['1/entry'];
    const yBot = w.level.heights['1/entry'] + 11 * TILE;
    const bumpCx = x0 + 6.35 * TILE;
    // Place 1 Moon on bump -> ON
    w.players[1].body.x = bumpCx - 14;
    w.players[1].body.y = yBot - 36;
    w.players[3].body.x = x0 + 1.5 * TILE;
    w.players[3].body.y = yBot - 36;
    stepInputs(w, 0.25, () => ({}));
    expect(w.signals.test('1/bump')).toBe(true);
    // Add second Moon onto bump -> exact:1 exceeded -> OFF after linger!
    w.players[3].body.x = bumpCx + 2;
    w.players[3].body.y = yBot - 36;
    stepInputs(w, 1.0, () => ({}));
    expect(w.signals.test('1/bump')).toBe(false);
  });
});
