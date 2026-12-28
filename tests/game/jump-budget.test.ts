import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Watcher } from '../../src/game/entities/watcher.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { flipTheBill, freeBounce, pennyPincher, redLightFan } from '../../src/game/rooms/ration-rooms.ts';

const ROOMS: Record<string, () => Room> = {
  pennyPincher,
  freeBounce,
  flipTheBill,
  redLightFan,
};

function makeFixture(name: keyof typeof ROOMS) {
  return defineLevel({
    id: name,
    name,
    hint: '',
    theme: THEMES.bile,
    ability: 'grab',
    teams: true,
    rooms: () => [start(), ROOMS[name](), checkpoint(), exit()],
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

describe('jump-budget standalone rooms (2–7p, 0 RESET)', () => {
  for (const name of Object.keys(ROOMS) as (keyof typeof ROOMS)[]) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} clears cleanly at %ip with 0 resets`, (n) => {
      const def = makeFixture(name);
      const r = run(new World(def, n), solverFor(def, n), 180, 75);
      expect(r.won, `${name} ${n}p stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} ${n}p resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('jump-budget coast checks (2 leaders + 5 passengers)', () => {
  it.each(Object.keys(ROOMS) as (keyof typeof ROOMS)[])(
    '%s blocks or requires the passengers to contribute',
    (name) => expect(coast(name)).toBe(false),
    15000,
  );
});

describe('jump-budget anti-cheat checks', () => {
  it('pennyPincher kills the group if a second jump is spent inside the Ration zone', () => {
    const w = new World(makeFixture('pennyPincher'), 2);
    const line = w.level.marks['1/line'];
    w.players[0].body.x = line + 40;
    w.players[1].body.x = line + 90;
    stepInputs(w, 0.2, () => ({}));
    // Jump #1: uses the 1 shared jump (survives)
    stepInputs(w, 0.6, (i, t) => (i === 0 ? { jump: t < 10, jumpPressed: t === 0 } : {}));
    expect(w.lastDeath).toBeNull();
    // Jump #2: exceeds budget -> kills team!
    stepInputs(w, 0.2, (i, t) => (i === 1 ? { jump: t < 10, jumpPressed: t === 0 } : {}));
    expect(w.lastDeath?.cause).toBe('used a jump we did not have');
  });

  it('pennyPincher at 4p requires 2 players (crew) to latch Hurdle 1', () => {
    const w = new World(makeFixture('pennyPincher'), 4);
    const open0 = w.level.marks['1/open0'];
    const line = w.level.marks['1/line'];
    w.players[0].body.x = open0 - 14;
    w.players[1].body.x = line + 40;
    w.players[2].body.x = line + 80;
    w.players[3].body.x = line + 120;
    stepInputs(w, 0.4, () => ({}));
    expect(w.signals.test('1/open0')).toBe(false);
  });

  it('freeBounce kills on the very first jump inside the 0-jump zone', () => {
    const w = new World(makeFixture('freeBounce'), 2);
    const line = w.level.marks['1/line'];
    w.players[0].body.x = line + 40;
    w.players[1].body.x = line + 80;
    stepInputs(w, 0.2, () => ({}));
    stepInputs(w, 0.2, (i, t) => (i === 0 ? { jump: t < 10, jumpPressed: t === 0 } : {}));
    expect(w.lastDeath?.cause).toBe('used a jump we did not have');
  });

  it('freeBounce blocks throwing from the floor across the 2.8t Spike Pit onto the 3.5t Exit Deck without the recessed crate', () => {
    const w = new World(makeFixture('freeBounce'), 2);
    const pit = w.level.marks['1/pit'];
    const deck = w.level.marks['1/deck'];
    w.players[0].body.x = pit - 56;
    w.players[1].body.x = pit - 28;
    stepInputs(w, 0.2, () => ({}));
    // Grab and throw from edge of pit
    stepInputs(w, 0.05, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    stepInputs(w, 0.1, (i) => (i === 0 ? { right: true } : {}));
    stepInputs(w, 1.5, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : { right: true }));
    expect(w.players[1].present && w.players[1].body.bottom <= -136 && w.players[1].body.cx >= deck).toBe(false);
  });

  it('flipTheBill ghosts the Pink Balcony after Jump #1 and blocks East Exit Wall until Jump #2', () => {
    const w = new World(makeFixture('flipTheBill'), 2);
    const unlock = w.level.marks['1/unlock'];
    const wall = w.level.marks['1/wall'];
    const line = w.level.marks['1/line'];
    // Put player 0 on Pink Balcony, player 1 on West Bank -> spend Jump #1
    w.players[0].body.x = unlock - 14;
    w.players[0].body.y = -2.6 * 40 - 36;
    w.players[1].body.x = line + 60;
    stepInputs(w, 0.1, () => ({}));
    expect(w.signals.test('1/flip')).toBe(false);
    // Jump #1 toggles Flipper -> Pink Balcony vanishes, player 0 drops to floor!
    stepInputs(w, 0.8, (i, t) => (i === 1 ? { jump: t < 10, jumpPressed: t === 0 } : {}));
    expect(w.signals.test('1/flip')).toBe(true);
    expect(w.players[0].body.bottom).toBeGreaterThan(-20);
    // While flip is ON, Teal Exit Wall blocks walking right to Arrival(done)!
    w.players[0].body.x = wall - 40;
    w.players[0].body.y = -36;
    w.players[1].body.x = wall - 80;
    w.players[1].body.y = -36;
    stepInputs(w, 1.0, () => ({ right: true }));
    expect(w.players[0].body.right).toBeLessThanOrEqual(wall + 2);
    expect(w.signals.test('1/done')).toBe(false);
  });

  it('flipTheBill kills the team on a 3rd jump inside the 2-jump Ration zone', () => {
    const w = new World(makeFixture('flipTheBill'), 2);
    const line = w.level.marks['1/line'];
    w.players[0].body.x = line + 40;
    w.players[1].body.x = line + 90;
    stepInputs(w, 0.15, () => ({}));
    stepInputs(w, 0.65, (i, t) => (i === 0 ? { jump: t < 8, jumpPressed: t === 0 } : {}));
    stepInputs(w, 0.65, (i, t) => (i === 0 ? { jump: t < 8, jumpPressed: t === 0 } : {}));
    expect(w.lastDeath).toBeNull();
    stepInputs(w, 0.2, (i, t) => (i === 0 ? { jump: t < 8, jumpPressed: t === 0 } : {}));
    expect(w.lastDeath?.cause).toBe('used a jump we did not have');
  });

  it('redLightFan kills on a jump, wakes Sleeping Evil Levi on a throw, and blocks unpowered chasm throws', () => {
    // 1) Any jump inside the 0-jump zone kills
    const w1 = new World(makeFixture('redLightFan'), 2);
    const line1 = w1.level.marks['1/line'];
    w1.players[0].body.x = line1 + 40;
    w1.players[1].body.x = line1 + 80;
    stepInputs(w1, 0.2, () => ({}));
    stepInputs(w1, 0.2, (i, t) => (i === 0 ? { jump: t < 10, jumpPressed: t === 0 } : {}));
    expect(w1.lastDeath?.cause).toBe('used a jump we did not have');

    // 2) Throwing near Sleeping Evil Levi wakes him and cannot reach 3.4t East Cliff without Updraft
    const w2 = new World(makeFixture('redLightFan'), 2);
    const chasm = w2.level.marks['1/chasm'];
    const cliff = w2.level.marks['1/cliff'];
    const levi = w2.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    expect(levi.asleep).toBe(true);
    w2.players[0].body.x = chasm - 56;
    w2.players[1].body.x = chasm - 28;
    stepInputs(w2, 0.15, () => ({}));
    stepInputs(w2, 0.05, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    stepInputs(w2, 0.08, (i) => (i === 0 ? { right: true } : {}));
    stepInputs(w2, 1.4, (i, t) => (i === 0 ? { action: t === 0, actionPressed: t === 0 } : { right: true }));
    expect(levi.asleep).toBe(false);
    expect(w2.players[1].present && w2.players[1].body.bottom <= -3.4 * 40 + 4 && w2.players[1].body.cx >= cliff).toBe(false);

    // 3) Moving while Watcher is open kills the mover
    const w3 = new World(makeFixture('redLightFan'), 2);
    const line3 = w3.level.marks['1/line'];
    const eye = w3.entities.find((e): e is Watcher => e instanceof Watcher)!;
    w3.players[0].body.x = line3 + 40;
    w3.players[1].body.x = line3 + 80;
    stepInputs(w3, 4.1, () => ({}));
    expect(eye.active).toBe(true);
    stepInputs(w3, 0.4, (i) => (i === 0 ? { right: true } : {}));
    expect(w3.lastDeath?.cause).toBe('moved');
  });
});
