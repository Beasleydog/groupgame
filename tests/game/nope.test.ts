import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Box } from '../../src/game/entities/box.ts';
import { Cracked } from '../../src/game/entities/cracked.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { courtClearance, quietPush, ringAndRun, sinkAndSpring, sitLeviSit } from '../../src/game/rooms/nope-rooms.ts';

const NOPE_ROOMS: Record<string, () => Room> = {
  sinkAndSpring,
  ringAndRun,
  quietPush,
  sitLeviSit,
  courtClearance,
};

function makeFixture(name: string) {
  const make = NOPE_ROOMS[name];
  return defineLevel({
    id: name, name, hint: '', theme: THEMES.blood, ability: 'grab', teams: true,
    rooms: () => [start(), make(), checkpoint(), exit()],
  });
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

const runInputs = (w: World, s: number, of: (i: number, t: number) => Partial<Input>) => {
  for (let t = 0; t < s * 60; t++) w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
};

describe('nope rooms standalone (2-7p, 0 RESET)', () => {
  for (const name of Object.keys(NOPE_ROOMS)) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} clears cleanly at %ip with 0 RESET`, (n) => {
      const def = makeFixture(name);
      const r = run(new World(def, n), solverFor(def, n), 120, 75);
      expect(r.won, `${name} n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('nope rooms coast resistance (two leaders and five passengers)', () => {
  it.each(Object.keys(NOPE_ROOMS))('%s blocks or requires the passengers to contribute', (name) => {
    expect(coast(name)).toBe(false);
  }, 300_000);
});

describe('nope anti-cheat invariants', () => {
  it('sinkAndSpring blocks solo jump and low-ceiling throw across the 4.6t pit without the bridge', () => {
    const w = new World(makeFixture('sinkAndSpring'), 2);
    const bridge = w.level.marks['1/bridge'];
    // Solo jump under 2.6t ceiling
    w.players[0].body.x = bridge - 36; w.players[1].body.x = bridge - 120;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 1.5, (i, t) => (i === 0 ? { right: true, jump: t >= 4 && t < 30, jumpPressed: t === 4 } : {}));
    expect(w.players[0].present && w.players[0].body.bottom <= 0 ? w.players[0].body.right : 0).toBeLessThan(bridge + 4.6 * 40);

    // Throw under 2.6t ceiling
    const w2 = new World(makeFixture('sinkAndSpring'), 2);
    w2.players[0].body.x = bridge - 54; w2.players[1].body.x = bridge - 26;
    runInputs(w2, 0.2, () => ({}));
    runInputs(w2, 0.1, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    runInputs(w2, 1.5, (i, t) => (i === 0 ? { right: true, action: t === 4, actionPressed: t === 4 } : { right: true }));
    expect(w2.players[1].present && w2.players[1].body.bottom <= 0 ? w2.players[1].body.right : 0).toBeLessThan(bridge + 4.6 * 40);
  });

  it('sinkAndSpring keeps the BoxLatch shut without the crate and blocks solo climb of the 5.5t cliff', () => {
    const w = new World(makeFixture('sinkAndSpring'), 2);
    const done = w.level.marks['1/done'], cliff = w.level.marks['1/cliff'];
    w.players[0].body.x = done - 16; w.players[1].body.x = done + 12;
    runInputs(w, 0.4, () => ({}));
    expect(w.signals.test('1/done')).toBe(false);
    // Try stacking 2 players against the 5.5t (220px) cliff without the Trampoline Crate
    w.players[0].body.x = cliff - 32; w.players[1].body.x = cliff - 32; w.players[1].body.y = -72;
    runInputs(w, 1.2, (i, t) => (i === 1 ? { right: true, jump: t < 25, jumpPressed: t === 0 } : {}));
    expect(w.players[1].body.bottom).toBeGreaterThan(-210);
  });

  it('ringAndRun blocks solo jump over the 5.6t spike pit and kills an unguarded 4p landing on spikes', () => {
    const w = new World(makeFixture('ringAndRun'), 2);
    const edge = w.level.marks['1/edge'], gate = w.level.marks['1/gate'];
    w.players[0].body.x = edge - 36; w.players[1].body.x = edge - 120;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 1.6, (i, t) => (i === 0 ? { right: true, jump: t >= 4 && t < 30, jumpPressed: t === 4 } : {}));
    expect(w.players[0].present ? w.players[0].body.right : 0).toBeLessThanOrEqual(gate);

    // At 4p, throwing Flyer 1 across without anyone holding SafePad kills Flyer 1 on the landing spikes!
    const w4 = new World(makeFixture('ringAndRun'), 4);
    w4.players[0].body.x = edge - 56; w4.players[1].body.x = edge - 26;
    w4.players[2].body.x = edge - 220; w4.players[3].body.x = edge - 260;
    runInputs(w4, 0.2, () => ({}));
    runInputs(w4, 0.1, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    runInputs(w4, 0.12, (i) => (i === 0 ? { right: true } : {}));
    runInputs(w4, 1.4, (i, t) => (i === 0 ? { action: t === 0, actionPressed: t === 0 } : i === 1 ? { right: true } : {}));
    expect(w4.lastDeath).not.toBeNull();
  });

  it('quietPush wakes Sleeping Evil Levi #1 if a player jumps in Kennel 1 and keeps ExitGate shut without the crate', () => {
    const w = new World(makeFixture('quietPush'), 2);
    const crate = w.entities.find((e): e is Box => e instanceof Box)!.crate;
    const levis = w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi);
    expect(levis.length).toBe(2);
    expect(levis.every((l) => l.asleep)).toBe(true);
    // Jump right beside Sleeping Evil Levi #1 -> wakes him up!
    w.players[0].body.x = crate.right + 20;
    w.players[1].body.x = w.level.marks['1/hold'] - 14;
    runInputs(w, 0.5, (i, t) => (i === 0 ? { jump: t === 6, jumpPressed: t === 6 } : {}));
    expect(levis[0].asleep).toBe(false);
    // Standing on BoxLatch without the crate cannot latch ExitGate
    const doneX = w.level.marks['1/done'];
    w.players[0].body.x = doneX - 14; w.players[1].body.x = doneX + 14;
    runInputs(w, 0.4, () => ({}));
    expect(w.signals.test('1/done')).toBe(false);
  });

  it('sitLeviSit cannot be triggered by players alone or with awake Evil Levi without booping him', () => {
    const w = new World(makeFixture('sitLeviSit'), 2);
    const sat = w.level.marks['1/sat'];
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    // Put Levi off the pad and both players on the pad -> only weight 2 < 4
    levi.x = sat - 120;
    w.players[0].body.x = sat - 20; w.players[1].body.x = sat + 20;
    runInputs(w, 0.3, () => ({}));
    expect(w.signals.test('1/sat')).toBe(false);
    // Even with awake Levi passing over the pad beside 2 players, weight is 3 < 4
    levi.x = sat;
    w.players[0].body.x = sat - 48; w.players[1].body.x = sat + 48;
    runInputs(w, 0.05, () => ({}));
    expect(w.signals.test('1/sat')).toBe(false);
  });

  it('courtClearance blocks tennis balls while crate is on flat ground and blocks 2p stack from the 5.0t loft', () => {
    const w = new World(makeFixture('courtClearance'), 2);
    const cracked = w.entities.find((e): e is Cracked => e instanceof Cracked)!;
    const pocket = w.level.marks['1/pocket'];
    // Even if Blast Gate were open, leaving the Tall Trampoline Crate on flat ground blocks all tennis balls
    w.signals.emit('1/loft');
    runInputs(w, 6, () => ({}));
    expect(cracked.state.gone).toBe(false);
    // 2p stack cannot reach the 5.0t (200px) Overhead Loft without bouncing on the Trampoline Crate
    w.players[0].body.x = pocket - 40; w.players[1].body.x = pocket - 40; w.players[1].body.y = -72;
    runInputs(w, 1.2, (i, t) => (i === 1 ? { right: true, jump: t < 25, jumpPressed: t === 0 } : {}));
    expect(w.players[1].body.bottom).toBeGreaterThan(-195);
  });
});
