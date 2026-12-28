import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import * as R from '../../src/game/rooms/index.ts';
import { bodyShop, crashTheParty, ejectorSeat, glassHouse, hotAirmail, panicButtons } from '../../src/game/rooms/swap-rooms.ts';

const ROOMS: Record<string, () => R.Room> = {
  glassHouse,
  bodyShop,
  hotAirmail,
  ejectorSeat,
  panicButtons,
  crashTheParty,
};

function fixture(name: keyof typeof ROOMS) {
  return R.defineLevel({
    id: name, name, hint: '', theme: THEMES.dusk, ability: 'grab', teams: true,
    rooms: () => [R.start(), ROOMS[name](), R.checkpoint(), R.exit()],
  });
}

function coast(name: keyof typeof ROOMS) {
  const def = fixture(name);
  const w = new World(def, 7), crew = new BotCrew(w, R.solverFor(def, 7));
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
  let deaths = 0;
  for (let t = 0; t < s * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
    deaths += w.drainEvents().filter((e) => e.type === 'death').length;
  }
  return deaths;
};

describe('identity-crisis standalone rooms (2–7p, 0 RESET)', () => {
  const names = Object.keys(ROOMS) as (keyof typeof ROOMS)[];
  for (const name of names) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} clears cleanly with %ip`, (n) => {
      const def = fixture(name);
      const r = run(new World(def, n), R.solverFor(def, n), 180, 75);
      expect(r.won, `${name} ${n}p log: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} ${n}p resets: ${r.resets}`).toBe(0);
    }, 300_000);
  }
});

describe('identity-crisis coast tests (two leaders and five passengers)', () => {
  const names = Object.keys(ROOMS) as (keyof typeof ROOMS)[];
  it.each(names)('%s blocks or requires the passengers to contribute', (name) => {
    expect(coast(name)).toBe(false);
  }, 300_000);
});

describe('identity-crisis anti-cheat', () => {
  it('glassHouse drops holders onto spikes when a runner steps on a red button', () => {
    const w = new World(fixture('glassHouse'), 2);
    const hold = w.level.marks['1/hold'], red1 = w.level.marks['1/red1'];
    w.players[0].body.x = hold - 14;
    w.players[1].body.x = red1 - 14;
    const deaths = runInputs(w, 1.5, () => ({}));
    expect(deaths).toBeGreaterThan(0);
  });

  it('glassHouse crusher slams shut before a solo holder can sprint under it', () => {
    const w = new World(fixture('glassHouse'), 2);
    const hold = w.level.marks['1/hold'], gate = w.level.marks['1/gate'];
    w.players[0].body.x = hold - 14;
    w.players[1].body.x = hold - 60;
    runInputs(w, 0.6, () => ({}));
    runInputs(w, 2.5, (i, t) => (i === 0 ? { right: true, jump: t % 28 < 14, jumpPressed: t % 28 === 0 } : {}));
    expect(w.players[0].body.right).toBeLessThanOrEqual(gate + 64);
  });

  it('bodyShop blocks a near-side jump or throw across the 4.6t pit under the 2.6t solid roof', () => {
    const w = new World(fixture('bodyShop'), 2);
    const bridge = w.level.marks['1/bridge'];
    w.players[0].body.x = bridge - 58;
    w.players[1].body.x = bridge - 28;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 0.1, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    runInputs(w, 1.5, (i, t) => (i === 0 ? { right: true, action: t === 4, actionPressed: t === 4 } : { right: true }));
    expect(w.players[1].present && w.players[1].body.bottom <= 0 ? w.players[1].body.right : 0).toBeLessThan(bridge + 4.6 * 40);
  });

  it('bodyShop stops a solo jump from reaching the 5.5t Sky Loft without the Trampoline Crate', () => {
    const w = new World(fixture('bodyShop'), 2);
    const vault = w.level.marks['1/vault'];
    w.players[0].body.x = vault + 24;
    w.players[1].body.x = vault + 56;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 1.2, (i, t) => (i === 0 ? { jump: t < 25, jumpPressed: t === 0, right: true } : {}));
    expect(w.players[0].body.bottom).toBeGreaterThan(-210);
  });

  it('hotAirmail blocks a thrown bomb carrier when the near bank stays grounded', () => {
    const w = new World(fixture('hotAirmail'), 2);
    const edge = w.level.marks['1/edge'], shutter = w.level.marks['1/shutter'];
    w.players[0].body.x = edge - 60;
    w.players[1].body.x = edge - 32;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 0.1, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    runInputs(w, 0.1, (i) => (i === 0 ? { right: true } : {}));
    runInputs(w, 1.5, (i, t) => (i === 0 ? { action: t === 0, actionPressed: t === 0 } : { right: true }));
    expect(w.players[1].present ? w.players[1].body.right : 0).toBeLessThanOrEqual(shutter + 16);
    expect(w.signals.test('1/boom')).toBe(false);
  });

  it('ejectorSeat toothed shutter blocks Catapult riders at 4p when nobody holds the shutter button', () => {
    const w = new World(fixture('ejectorSeat'), 4);
    const trap = w.level.marks['1/trap'], pad = w.level.marks['1/pad'], loft = w.level.marks['1/loft'];
    w.players[0].body.x = trap - 50;
    w.players[1].body.x = trap - 90;
    w.players[2].body.x = pad - 16;
    w.players[3].body.x = pad + 16;
    runInputs(w, 0.3, () => ({}));
    // Bait triggers Stomper while nobody holds the shutter button
    runInputs(w, 0.4, (i) => (i === 0 ? { right: true } : {}));
    runInputs(w, 2.0, (i) => (i >= 2 ? { right: true } : i === 0 ? { left: true } : {}));
    expect(w.signals.test('1/open')).toBe(false);
    expect(w.players[2].body.right).toBeLessThanOrEqual(loft + 32);
    expect(w.players[3].body.right).toBeLessThanOrEqual(loft + 32);
  });

  it('ejectorSeat wakes Sleeping Evil Levi if a rider jumps on the Loft', () => {
    const w = new World(fixture('ejectorSeat'), 2);
    const loft = w.level.marks['1/loft'], floor = w.level.heights['1/loft'];
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    expect(levi.asleep).toBe(true);
    w.players[0].body.x = loft + 24;
    w.players[0].body.y = floor - Math.round(7.4 * 40) - 36;
    runInputs(w, 0.2, () => ({}));
    // Walking gently does NOT wake Levi
    runInputs(w, 0.25, (i) => (i === 0 ? { right: true } : {}));
    expect(levi.asleep).toBe(true);
    // Jumping right next to him DOES wake Levi
    runInputs(w, 0.3, (i, t) => (i === 0 ? { jump: t < 10, jumpPressed: t === 0 } : {}));
    expect(levi.asleep).toBe(false);
  });

  it('crashTheParty bites stationary dancers who ignore Evil Levi', () => {
    const w = new World(fixture('crashTheParty'), 2);
    const floor = w.level.marks['1/floor'];
    w.players[0].body.x = floor - 24;
    w.players[1].body.x = floor + 24;
    const deaths = runInputs(w, 3.0, () => ({}));
    expect(deaths).toBeGreaterThan(0);
    expect(w.signals.test('1/done')).toBe(false);
  });
});
