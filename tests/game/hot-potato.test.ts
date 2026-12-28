import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run as play } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Ember } from '../../src/game/entities/ember.ts';
import { PairDoor } from '../../src/game/entities/pair-door.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { carryOn, chompPass, hotBounce, hotGrate } from '../../src/game/rooms/hot-potato-rooms.ts';
import { checkpoint, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';

const ROOM_BUILDERS: Record<string, () => Room> = {
  hotGrate,
  chompPass,
  hotBounce,
  carryOn,
};

function makeFixture(name: string) {
  const make = ROOM_BUILDERS[name];
  return defineLevel({
    id: name, name, hint: '', theme: THEMES.ember, ability: 'grab', teams: true,
    rooms: () => [start(), make(), checkpoint(), exit()],
  });
}

function stepInputs(w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < seconds * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
}

function coast(name: string) {
  const def = makeFixture(name);
  const w = new World(def, 7), crew = new BotCrew(w, solverFor(def, 7));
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

describe('hot-potato standalone rooms (2–7p, 0 RESET)', () => {
  for (const name of Object.keys(ROOM_BUILDERS)) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} clears cleanly at %ip with 0 resets`, (n) => {
      const def = makeFixture(name);
      const r = play(new World(def, n), solverFor(def, n), 160, 75);
      expect(r.won, `${name} n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} n=${n} resets=${r.resets}: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('hot-potato coast checks (2 leaders, 5 passengers)', () => {
  it.each(Object.keys(ROOM_BUILDERS))('%s blocks or requires passengers to contribute', (name) => {
    expect(coast(name)).toBe(false);
  }, 300_000);
});

describe('hot-potato anti-cheat checks', () => {
  it('hotGrate forces Ember pickup in the 1.6t tunnel and blocks GateT/ExitGateB skips', () => {
    const w = new World(makeFixture('hotGrate'), 2);
    const drop = w.level.marks['1/drop'], topY = w.level.heights['1/drop'];
    const gateT = w.level.marks['1/gateT'], exitB = w.level.marks['1/exitB'], botY = w.level.heights['1/out'];
    const bomb = w.entities.find((e): e is Ember => e instanceof Ember)!;
    // Try jumping over Ember inside the 1.6t tunnel
    w.players[0].body.x = drop + 2.25 * 40; w.players[0].body.y = topY - 36;
    w.players[1].body.x = drop - 40; w.players[1].body.y = topY - 36;
    stepInputs(w, 1.0, (i, t) => (i === 0 ? { right: true, jump: t % 20 < 12, jumpPressed: t % 20 === 0 } : {}));
    expect(bomb.by).not.toBeNull();
    // GateT blocks Top when botBtn is not pressed
    expect(w.players[0].body.right).toBeLessThanOrEqual(gateT + 2);
    // Bottom standing against ExitGateB cannot detonate Goal on Top
    const w2 = new World(makeFixture('hotGrate'), 2);
    const bomb2 = w2.entities.find((e): e is Ember => e instanceof Ember)!;
    bomb2.by = 0;
    w2.players[0].body.x = exitB - 32; w2.players[0].body.y = botY - 36;
    w2.players[1].body.x = exitB - 70; w2.players[1].body.y = botY - 36;
    stepInputs(w2, 1.0, () => ({ right: true }));
    expect(bomb2.state.done).toBe(false);
    expect(w2.players[0].body.right).toBeLessThanOrEqual(exitB + 2);
  });

  it('chompPass forces Ember pickup in the 1.6t tunnel and blocks crushers without SinkPads', () => {
    const w = new World(makeFixture('chompPass'), 2);
    const bombX = w.level.marks['1/bomb'], c1 = w.level.marks['1/c1'];
    const bomb = w.entities.find((e): e is Ember => e instanceof Ember)!;
    w.players[0].body.x = bombX - 40; w.players[1].body.x = bombX - 100;
    stepInputs(w, 0.8, (i, t) => (i === 0 ? { right: true, jump: t % 18 < 10, jumpPressed: t % 18 === 0 } : {}));
    expect(bomb.by).not.toBeNull();
    // Standing past Sink1 without holding Sink1 keeps C1 closed
    const w2 = new World(makeFixture('chompPass'), 2);
    w2.players[0].body.x = c1 - 44; w2.players[1].body.x = c1 - 80;
    stepInputs(w2, 1.5, () => ({ right: true }));
    expect(w2.players[0].body.right).toBeLessThanOrEqual(c1 + 2);
  });

  it('hotBounce blocks a 4-player human tower from reaching Platform 1 without the Trampoline Crate', () => {
    const w = new World(makeFixture('hotBounce'), 4);
    const p1 = w.level.marks['1/p1'];
    w.players.forEach((p, i) => { p.body.x = p1 - 56; p.body.y = -36 * (i + 1); });
    stepInputs(w, 0.2, () => ({}));
    stepInputs(w, 1.4, (i, t) => (i === 3 ? { right: true, jump: t < 25, jumpPressed: t === 0 } : {}));
    expect(w.players[3].body.bottom).toBeGreaterThan(-210);
  });

  it('hotBounce keeps GoalGate shut if only roof is pressed without CratePad', () => {
    const w = new World(makeFixture('hotBounce'), 2);
    const roof = w.level.marks['1/roof'], goalGate = w.level.marks['1/goalGate'];
    w.players[0].body.x = roof - 14; w.players[0].body.y = -220 - 36;
    w.players[1].body.x = goalGate - 44; w.players[1].body.y = -220 - 36;
    stepInputs(w, 0.4, () => ({}));
    expect(w.signals.test('1/roof')).toBe(true);
    expect(w.signals.test('1/pad')).toBe(false);
    stepInputs(w, 1.2, (i) => (i === 1 ? { right: true } : {}));
    expect(w.players[1].body.right).toBeLessThanOrEqual(goalGate + 2);
  });

  it('carryOn blocks solo PairDoor entry, keeps GoalGate shut before Arrival, and blocks solo jumps over the 6.6t pit', () => {
    const w = new World(makeFixture('carryOn'), 3);
    const door = w.entities.find((e): e is PairDoor => e instanceof PairDoor)!;
    // Solo players & stacked heads cannot pass PairDoor
    w.players[0].body.x = door.slab.x - 40;
    w.players[1].body.x = door.slab.x - 40; w.players[1].body.y = -72;
    w.players[2].body.x = door.slab.x - 80;
    stepInputs(w, 3, (i, t) => ({ right: true, jump: (t + i * 11) % 36 < 18, jumpPressed: (t + i * 11) % 36 === 0 }));
    expect(w.players.every((p) => p.body.right <= door.slab.x)).toBe(true);

    // Flyer on far landing cannot pass GoalGate if a teammate is still behind PairDoor
    const w2 = new World(makeFixture('carryOn'), 3);
    const door2 = w2.entities.find((e): e is PairDoor => e instanceof PairDoor)!;
    const far = w2.level.marks['1/far'], goalGate = w2.level.marks['1/goalGate'];
    w2.players[0].body.x = far + 4;
    w2.players[1].body.x = door2.slab.right + 40;
    w2.players[2].body.x = door2.slab.x - 50;
    stepInputs(w2, 1.5, (i) => (i === 0 ? { right: true } : {}));
    expect(w2.signals.test('1/all')).toBe(false);
    expect(w2.players[0].body.right).toBeLessThanOrEqual(goalGate + 2);

    // 2.4t pit is genuinely open (no retracted bridge sticking out) and solo jump cannot cross the 6.6t throw pit
    const w3 = new World(makeFixture('carryOn'), 2);
    const pit1 = w3.level.marks['1/pit1'], edge = w3.level.marks['1/edge'], far3 = w3.level.marks['1/far'];
    expect(w3.physics.isFree({ x: pit1 + 10, y: 0, w: 76, h: 40 })).toBe(true);
    w3.players[0].body.x = edge - 44; w3.players[1].body.x = edge - 80;
    stepInputs(w3, 2.0, (i, t) => (i === 0 ? { right: true, jump: t >= 5 && t < 30, jumpPressed: t === 5 } : {}));
    expect(w3.players[0].present ? w3.players[0].body.right : 0).toBeLessThan(far3);
  });
});
