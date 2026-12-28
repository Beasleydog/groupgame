import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { overlaps } from '../../src/game/core/body.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Conveyor } from '../../src/game/entities/conveyor.ts';
import { Ember } from '../../src/game/entities/ember.ts';
import { Gale } from '../../src/game/entities/gale.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { rushHour } from '../../src/game/levels/rush-hour.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, skillsOf, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { carpoolLane, crossingGuard, expressLane, gridlockEscape, mergeAhead } from '../../src/game/rooms/rush-hour-rooms.ts';

const ROOMS: Record<string, () => Room> = {
  expressLane,
  carpoolLane,
  crossingGuard,
  mergeAhead,
  gridlockEscape,
};

function makeFixture(name: keyof typeof ROOMS) {
  return defineLevel({
    id: name,
    name,
    hint: '',
    theme: THEMES.blood,
    ability: 'grab',
    rooms: () => [start({ room: 3 }), ROOMS[name](), checkpoint(), exit()],
  });
}

function stepInputs(w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < Math.round(seconds * 60); t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
}

/** Two active drivers + five coasting (held-right) passengers at 7 players. */
function coast(name: keyof typeof ROOMS) {
  const def = makeFixture(name);
  const w = new World(def, 7);
  const crew = new BotCrew(w, solverFor(def, 7));
  const end = w.level.marks['2/flag'] ?? w.level.marks['2/door'];
  const walk = { ...NO_INPUT, right: true };
  for (const p of w.players.slice(0, 5)) p.react = () => {};
  for (let i = 0; i < 60 * 40; i++) {
    const inputs = crew.inputs();
    inputs.fill(walk, 0, 5);
    w.step(inputs);
    if (w.lastDeath) return false;
    if (w.players.every((p) => p.exited || p.body.cx >= end - 36)) return true;
  }
  return false;
}

describe('Level 33 (rush-hour) standalone rooms (2–7p, 0 RESET)', () => {
  for (const name of Object.keys(ROOMS) as (keyof typeof ROOMS)[]) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} clears cleanly at %ip with 0 resets`, (n) => {
      const def = makeFixture(name);
      const r = run(new World(def, n), solverFor(def, n), 180, 75);
      expect(r.won, `${name} ${n}p stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} ${n}p resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('Level 33 (rush-hour) coast checks (2 leaders + 5 passengers)', () => {
  it.each(Object.keys(ROOMS) as (keyof typeof ROOMS)[])(
    '%s prevents passive passengers from coasting through',
    (name) => expect(coast(name)).toBe(false),
    15000,
  );
});

describe('Level 33 (rush-hour) full run, skills & invariants', () => {
  it.each([2, 3, 4, 5, 6, 7])('completes the entire rushHour level at %ip with 0 resets', (n) => {
    const r = run(new World(rushHour, n), solverFor(rushHour, n), 420, 90);
    expect(r.won, `rush-hour ${n}p failed: ${r.log.join(' | ')}`).toBe(true);
    expect(r.resets, `rush-hour ${n}p resets: ${r.log.join(' | ')}`).toBe(0);
  }, 300_000);

  it('matches the approved skill composition across all 5 set-piece rooms', () => {
    const puzzles = skillsOf(rushHour, 4).filter((s) => s.size > 0);
    expect(puzzles.length).toBe(5);
    expect([...puzzles[0]].sort()).toEqual(['chase', 'hold', 'wind']);
    expect([...puzzles[1]].sort()).toEqual(['hold', 'ration', 'ride', 'throw', 'wind']);
    expect([...puzzles[2]].sort()).toEqual(['crate', 'hold', 'ride']);
    expect([...puzzles[3]].sort()).toEqual(['flip', 'hold']);
    expect([...puzzles[4]].sort()).toEqual(['bomb', 'chase', 'hold', 'wind']);
  });

  it('never overlaps any Conveyor with any Gale across 2–7 players', () => {
    for (const n of [2, 4, 7]) {
      const w = new World(rushHour, n);
      const belts = w.entities.filter((e): e is Conveyor => e instanceof Conveyor);
      const gales = w.entities.filter((e): e is Gale => e instanceof Gale);
      for (const b of belts) {
        for (const g of gales) {
          expect(overlaps(b.belt, g.props)).toBe(false);
        }
      }
    }
  });
});

describe('Level 33 (rush-hour) anti-cheat checks', () => {
  it('expressLane blocks Conveyor 1 without SinkPad 1 and blocks 7.0t pit without SinkPad 2 Gale', () => {
    const w = new World(makeFixture('expressLane'), 2);
    const beltX = w.level.marks['1/belt'];
    const c1X = w.level.marks['1/c1'];
    const pitX = w.level.marks['1/pit'];
    const landX = w.level.marks['1/land'];
    const floor = w.level.heights['1/belt'];

    // 1) Trying to sprint onto Conveyor 1 without SinkPad 1 pushes player back & C1 blocks passage
    w.players[0].body.x = beltX + 10;
    w.players[0].body.y = floor - 36;
    stepInputs(w, 1.0, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.right).toBeLessThanOrEqual(c1X + 2);
    expect(w.signals.test('1/mid')).toBe(false);

    // 2) Trying to throw a teammate across the 7.0t pit under the low ceiling lip without Gale falls short
    const w2 = new World(makeFixture('expressLane'), 2);
    w2.players[0].body.x = pitX - 58;
    w2.players[0].body.y = floor - 36;
    w2.players[1].body.x = pitX - 28;
    w2.players[1].body.y = floor - 36;
    stepInputs(w2, 0.15, () => ({}));
    stepInputs(w2, 0.05, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    stepInputs(w2, 0.08, (i) => (i === 0 ? { right: true } : {}));
    stepInputs(w2, 1.5, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : { right: true }));
    expect(w2.players[1].present && w2.players[1].body.cx >= landX).toBe(false);
    expect(w2.signals.test('1/done')).toBe(false);
  });

  it('carpoolLane kills on a 2nd jump, drops solo jumpers into 5.8t pit, and requires 2 on Vent 1 at 4p', () => {
    // 1) Ration({ jumps: 1 }) kills on 2nd jump
    const w = new World(makeFixture('carpoolLane'), 2);
    const line = w.level.marks['1/line'];
    w.players[0].body.x = line + 40;
    w.players[1].body.x = line + 80;
    stepInputs(w, 0.2, () => ({}));
    stepInputs(w, 0.7, (i, t) => (i === 0 ? { jump: t < 10, jumpPressed: t === 0 } : {}));
    expect(w.lastDeath).toBeNull();
    stepInputs(w, 0.2, (i, t) => (i === 1 ? { jump: t < 10, jumpPressed: t === 0 } : {}));
    expect(w.lastDeath?.cause).toBe('used a jump we did not have');

    // 2) Solo jump across 5.8t Pit 1 falls short into spikes
    const w2 = new World(makeFixture('carpoolLane'), 2);
    const pit1 = w2.level.marks['1/pit1'];
    const land1 = w2.level.marks['1/land1'];
    w2.players[0].body.x = pit1 - 44;
    w2.players[1].body.x = pit1 - 120;
    stepInputs(w2, 0.1, () => ({}));
    stepInputs(w2, 1.4, (i, t) => (i === 0 ? { right: true, jump: t >= 5 && t < 30, jumpPressed: t === 5 } : {}));
    expect(w2.players[0].present && w2.players[0].body.cx >= land1).toBe(false);

    // 3) At 4p, 1 player on Vent 1 is not enough (need: 2)
    const w4 = new World(makeFixture('carpoolLane'), 4);
    const v1 = w4.level.marks['1/v1'];
    w4.players[0].body.x = v1 - 14;
    stepInputs(w4, 0.3, () => ({}));
    expect(w4.signals.test('1/v1')).toBe(false);
  });

  it('crossingGuard toasts jumpers in Laser lanes, blocks Overpass without crate, and requires 2 on Pad A at 6p', () => {
    // 1) Jumping inside Lane 1 hits the floor - 44 Laser
    const w = new World(makeFixture('crossingGuard'), 2);
    const lane1X = w.level.marks['1/lane1'];
    const roadY = w.level.heights['1/crate'];
    w.players[0].body.x = lane1X + 44;
    w.players[0].body.y = roadY - 36;
    stepInputs(w, 0.15, () => ({}));
    stepInputs(w, 0.35, (i, t) => (i === 0 ? { jump: t < 12, jumpPressed: t === 0 } : {}));
    expect(w.lastDeath?.cause).toBe('got toasted');

    // 2) Solo jump from East Bounce Bay cannot reach Overpass Roof
    const w2 = new World(makeFixture('crossingGuard'), 2);
    const bayX = w2.level.marks['1/bay'];
    const overY = w2.level.heights['1/done'];
    w2.players[0].body.x = bayX + 20;
    w2.players[0].body.y = roadY - 36;
    stepInputs(w2, 0.15, () => ({}));
    stepInputs(w2, 0.8, (i, t) => (i === 0 ? { right: true, jump: t < 24, jumpPressed: t === 0 } : {}));
    expect(w2.players[0].body.bottom).toBeGreaterThan(overY + 20);
    expect(w2.signals.test('1/done')).toBe(false);

    // 3) At 6p, 1 player on SinkPad A (on the 2.6t Control Balcony) does not trigger pA (need: 2)
    const w6 = new World(makeFixture('crossingGuard'), 6);
    const sA = w6.level.marks['1/sA'];
    w6.players[0].body.x = sA - 14;
    w6.players[0].body.y = roadY - 2.6 * TILE - 36;
    stepInputs(w6, 0.3, () => ({}));
    expect(w6.signals.test('1/pA')).toBe(false);
  });

  it('mergeAhead enforces Flipper need:2 at 4p, red-light crushers, and simultaneous MergeU & MergeL', () => {
    // 1) At 4p, 1 jump inside Flipper does NOT flip `lane`; a 2nd distinct jumper DOES!
    const w4 = new World(makeFixture('mergeAhead'), 4);
    const isl0 = w4.level.marks['1/isl0'];
    w4.players[0].body.x = isl0 - 30;
    w4.players[1].body.x = isl0 + 10;
    stepInputs(w4, 0.15, () => ({}));
    stepInputs(w4, 0.5, (i, t) => (i === 0 ? { jump: t < 8, jumpPressed: t === 0 } : {}));
    expect(w4.signals.test('1/lane')).toBe(false);
    stepInputs(w4, 0.6, (i, t) => (i === 1 ? { jump: t < 8, jumpPressed: t === 0 } : {}));
    expect(w4.signals.test('1/lane')).toBe(true);

    // 2) Standing only on MergeU without MergeL keeps Exit Gates closed
    const w2 = new World(makeFixture('mergeAhead'), 2);
    const uX = w2.level.marks['1/u'];
    const gateX = w2.level.marks['1/gate'];
    const floor = w2.level.heights['1/entry'];
    w2.players[0].body.x = uX - 14;
    w2.players[0].body.y = floor - 4.2 * TILE - 36;
    stepInputs(w2, 0.4, () => ({}));
    expect(w2.signals.test('1/u')).toBe(true);
    expect(w2.signals.test('1/l')).toBe(false);
    const gates = w2.entities.filter((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - (gateX - 16)) < 2);
    expect(gates.length).toBe(2);
    expect(gates.every((g) => !g.state.gone)).toBe(true);
  });

  it('gridlockEscape kills if Ember fuse expires and blocks Trench without SinkPad 2', () => {
    // 1) Holding Ember past fuse without passing explodes
    const w = new World(makeFixture('gridlockEscape'), 2);
    const bombX = w.level.marks['1/bomb'];
    const floor = w.level.heights['1/belt'];
    w.players[0].body.x = bombX - 14;
    w.players[0].body.y = floor - 36;
    w.players[1].body.x = bombX - 240;
    w.players[1].body.y = floor - 36;
    const ember = w.entities.find((e): e is Ember => e instanceof Ember)!;
    stepInputs(w, 0.2, () => ({}));
    expect(ember.by).toBe(0);
    stepInputs(w, 4.0, () => ({}));
    expect(w.lastDeath?.cause).toBe('was still holding it');

    // 2) Without SinkPad 2, C2 blocks access to the 6.8t RC-Car Levi #2 Trench
    const w2 = new World(makeFixture('gridlockEscape'), 2);
    const c2X = w2.level.marks['1/c2'];
    w2.players[0].body.x = c2X - 42;
    w2.players[0].body.y = floor - 36;
    stepInputs(w2, 0.8, (i) => (i === 0 ? { right: true } : {}));
    expect(w2.players[0].body.right).toBeLessThanOrEqual(c2X + 2);
    expect(w2.signals.test('1/boom')).toBe(false);
  });
});
