import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { chiliCannon, floorCrack, grandBuffet, heavyBalance, roofRunners } from '../../src/game/rooms/snack-rooms.ts';

const ROOMS: Record<string, () => Room> = {
  heavyBalance,
  floorCrack,
  roofRunners,
  chiliCannon,
  grandBuffet,
};

function makeFixture(name: keyof typeof ROOMS) {
  return defineLevel({
    id: name, name, hint: '', theme: THEMES.candy, ability: 'grab', teams: true,
    rooms: () => [start(), ROOMS[name](), checkpoint(), exit()],
  });
}

function coast(name: keyof typeof ROOMS) {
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

function runInputs(w: World, s: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < s * 60; t++) w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
}

describe('snack-time standalone rooms (2-7 players, 0 RESET)', () => {
  for (const name of Object.keys(ROOMS) as (keyof typeof ROOMS)[]) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} solves cleanly for %ip`, (n) => {
      const def = makeFixture(name);
      const r = run(new World(def, n), solverFor(def, n), 160, 75);
      expect(r.won, `${name} ${n}p stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} ${n}p had resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('snack-time coast resistance (two leaders and five passengers)', () => {
  it.each(Object.keys(ROOMS) as (keyof typeof ROOMS)[])(
    '%s blocks or requires passengers to contribute',
    (name) => expect(coast(name)).toBe(false),
    15000,
  );
});

describe('snack-time anti-cheat invariants', () => {
  it('heavyBalance never wakes without Big Bun and stops a 7-player tower from reaching the 8.2t balcony', () => {
    const w = new World(makeFixture('heavyBalance'), 7);
    const heavyX = w.level.marks['1/heavy'], lightX = w.level.marks['1/light'];
    // Put 4 normal players on Pan A and 3 on Pan B (total weight 7 < wake 9): pans must not move!
    for (let i = 0; i < 4; i++) { w.players[i].body.x = heavyX - 50 + i * 30; w.players[i].body.y = -36; }
    for (let i = 4; i < 7; i++) { w.players[i].body.x = lightX - 40 + (i - 4) * 30; w.players[i].body.y = -36; }
    runInputs(w, 2.0, () => ({}));
    expect(w.signals.test('1/open')).toBe(false);
    expect(w.players[6].body.bottom).toBeGreaterThan(-40);

    // 7-player tower on Pan B jumping right toward the 8.2t (328px) balcony must fall short!
    const w2 = new World(makeFixture('heavyBalance'), 7);
    const gateX = w2.level.marks['1/gate'];
    w2.players.forEach((p, i) => { p.body.x = gateX - 50; p.body.y = -36 * (i + 1); });
    runInputs(w2, 0.2, () => ({}));
    runInputs(w2, 1.5, (i, t) => (i === 6 ? { right: true, jump: t < 26, jumpPressed: t === 0 } : {}));
    expect(w2.players[6].body.bottom).toBeGreaterThan(-328);
    expect(w2.signals.test('1/open')).toBe(false);
  });

  it('floorCrack prevents a normal-sized player from falling through the 25px floor crack', () => {
    const w = new World(makeFixture('floorCrack'), 2);
    const crackCx = w.level.marks['1/crack'];
    w.players[0].body.x = crackCx - 14; w.players[0].body.y = -36;
    w.players[1].body.x = crackCx - 80; w.players[1].body.y = -36;
    runInputs(w, 1.2, (i) => (i === 0 ? { right: false } : {}));
    expect(w.players[0].body.bottom).toBeLessThanOrEqual(2);
    expect(w.signals.test('1/done')).toBe(false);
  });

  it('roofRunners stops a solo jump from climbing the 40px Cake Chimney without Cake', () => {
    const w = new World(makeFixture('roofRunners'), 2);
    const chimCx = w.level.marks['1/chim'];
    w.players[0].body.x = chimCx - 14; w.players[0].body.y = -36;
    w.players[1].body.x = chimCx - 80; w.players[1].body.y = -36;
    runInputs(w, 1.5, (i, t) => (i === 0 ? { jump: t < 26, jumpPressed: t === 0, right: t > 10 } : {}));
    expect(w.players[0].body.bottom).toBeGreaterThan(-180);
    expect(w.signals.test('1/done')).toBe(false);
  });

  it('chiliCannon blocks a solo Chili jump from reaching the 2.75t Upper Bowling Alley', () => {
    const w = new World(makeFixture('chiliCannon'), 2);
    const chiliX = w.level.marks['1/chili'];
    w.players[0].body.x = chiliX - 18; w.players[0].body.y = -36;
    w.players[1].body.x = chiliX - 90; w.players[1].body.y = -36;
    // Eat chili and sprint-jump across the 3.7t pit trying to reach the 110px upper alley
    runInputs(w, 0.1, (i, t) => (i === 0 ? { right: true, action: t === 1, actionPressed: t === 1 } : {}));
    runInputs(w, 1.8, (i) => (i === 0 ? { right: true, jump: w.players[0].body.cx > w.level.marks['1/edge'] - 30, jumpPressed: w.players[0].grounded && w.players[0].body.cx > w.level.marks['1/edge'] - 30 } : {}));
    expect(w.signals.test('1/open')).toBe(false);
  });

  it('grandBuffet locks the Master Exit Gate unless all three branches (bot & mid & top) are latched', () => {
    const w = new World(makeFixture('grandBuffet'), 4);
    const gateX = w.level.marks['1/gate'];
    // Even if players stand right in front of the Cracked wall or gate without solving the vault, Master Gate stays shut!
    w.players.forEach((p, i) => { p.body.x = w.level.marks['1/cracked'] - 40 - i * 30; p.body.y = -36; });
    runInputs(w, 2.0, () => ({ right: true }));
    expect(w.players.every((p) => p.body.right <= gateX)).toBe(true);
    expect(w.signals.test('1/bot & 1/mid & 1/top')).toBe(false);
  });
});
