import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run as playRun } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Box } from '../../src/game/entities/box.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { alleyOop, bucketBrigade, doggyBounce, skipThePond, slingshotSquad, vipBooth } from '../../src/game/rooms/yeet-rooms.ts';

const ROOMS: Record<string, { room: () => Room; locked?: boolean }> = {
  skipThePond: { room: skipThePond },
  doggyBounce: { room: doggyBounce },
  alleyOop: { room: alleyOop },
  vipBooth: { room: vipBooth },
  slingshotSquad: { room: slingshotSquad },
  bucketBrigade: { room: bucketBrigade, locked: true },
};

function makeFixture(name: string) {
  const { room, locked = false } = ROOMS[name];
  return defineLevel({
    id: name,
    name,
    hint: '',
    theme: THEMES.candy,
    ability: 'grab',
    teams: true,
    rooms: () => [start(), room(), ...(locked ? [] : [checkpoint()]), exit({ locked })],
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

function stepFor(w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < Math.round(seconds * 60); t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
}

describe('yeet standalone rooms (2–7p, 0 RESET)', () => {
  for (const name of Object.keys(ROOMS)) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} clears cleanly at %ip with 0 RESET`, (n) => {
      const def = makeFixture(name);
      const r = playRun(new World(def, n), solverFor(def, n), 200, 75);
      expect(r.won, `${name} n=${n} STUCK: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} n=${n} had RESET: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('yeet coast checks (two leaders and five passengers)', () => {
  it.each(Object.keys(ROOMS))('%s blocks or requires the passengers to contribute', (name) => {
    expect(coast(name)).toBe(false);
  }, 300_000);
});

describe('yeet anti-cheat tests', () => {
  it('skipThePond: walk-bounce off the Trampoline Crate falls short of the 4.6t Far Loft', () => {
    const w = new World(makeFixture('skipThePond'), 2);
    const edge = w.level.marks['1/edge'], loft = w.level.marks['1/loft'];
    const box = w.entities.find((e): e is Box => e instanceof Box)!;
    // Place Trampoline Crate flush against the cliff-edge stop-curb
    box.crate.x = edge - 12 - box.crate.w;
    box.crate.y = -box.crate.h;
    w.players[0].body.x = box.crate.x - 42;
    w.players[1].body.x = box.crate.x - 90;
    stepFor(w, 0.2, () => ({}));
    // Run full speed right, hop onto Trampoline Crate, and hold right through the bounce
    stepFor(w, 2.2, (i, t) => (i === 0 ? { right: true, jump: t >= 2 && t < 18, jumpPressed: t === 2 } : {}));
    expect(w.signals.test('1/over')).toBe(false);
    expect(w.players[0].present && w.players[0].body.bottom <= -180 && w.players[0].body.cx >= loft).toBe(false);
  });

  it('skipThePond: 4-player human tower under the 4.4t ceiling cannot reach the 4.6t Far Loft', () => {
    const w = new World(makeFixture('skipThePond'), 4);
    const edge = w.level.marks['1/edge'], loft = w.level.marks['1/loft'];
    w.players.forEach((p, i) => { p.body.x = edge - 150; p.body.y = -36 * (i + 1); });
    stepFor(w, 0.2, () => ({}));
    stepFor(w, 1.8, (i, t) => (i === 3 ? { right: true, jump: t < 28, jumpPressed: t === 0 } : {}));
    expect(w.players[3].present && w.players[3].body.cx >= loft && w.players[3].body.bottom <= -180).toBe(false);
  });

  it('doggyBounce: solo jump across Pit 1 falls short of Dog Island', () => {
    for (const lead of [0, 8, 16, 24]) {
      const w = new World(makeFixture('doggyBounce'), 2);
      const edge = w.level.marks['1/edge'], island = w.level.marks['1/island'];
      w.players[0].body.x = edge - 44 - lead;
      w.players[1].body.x = edge - 140;
      stepFor(w, 0.1, () => ({}));
      stepFor(w, 1.6, (i, t) => (i === 0 ? { right: true, jump: t >= 8 && t < 36, jumpPressed: t === 8 } : {}));
      const p0 = w.players[0];
      expect(p0.present && p0.grounded && Math.abs(p0.body.cx - island) < 60, `lead ${lead}`).toBe(false);
    }
  });

  it('alleyOop: solo jump from near edge cannot reach Sunken Header Island, and running jump-kick cannot bypass Header', () => {
    // 1. Running jump-kick from near bank cannot score without Header
    const wKick = new World(makeFixture('alleyOop'), 2);
    const ballX = wKick.level.marks['1/ball'];
    wKick.players[0].body.x = ballX - 80;
    wKick.players[1].body.x = ballX - 130;
    stepFor(wKick, 0.2, () => ({}));
    stepFor(wKick, 2.5, (i, t) => (i === 0
      ? { right: t < 18, jump: t >= 6 && t < 24, jumpPressed: t === 6, action: t === 11, actionPressed: t === 11 }
      : { jump: t >= 20 && t < 44, jumpPressed: t === 20 }));
    expect(wKick.signals.test('1/in')).toBe(false);

    // 2. Solo jump from near bank cannot reach Sunken Header Island
    for (const lead of [0, 6, 12, 18, 24]) {
      const w = new World(makeFixture('alleyOop'), 2);
      const edge = w.level.marks['1/edge'], island = w.level.marks['1/island'];
      w.players[0].body.x = edge - 36 - lead;
      w.players[1].body.x = edge - 150;
      stepFor(w, 0.1, () => ({}));
      stepFor(w, 1.8, (i, t) => (i === 0 ? { right: true, jump: t >= 6 && t < 34, jumpPressed: t === 6 } : {}));
      const p0 = w.players[0];
      expect(p0.present && p0.grounded && Math.abs(p0.body.cx - island) < 44, `lead ${lead}`).toBe(false);
    }
  });

  it('vipBooth: solo jump cannot reach the 3.0t DJ Booth', () => {
    const w = new World(makeFixture('vipBooth'), 2);
    const dj = w.level.marks['1/dj'];
    w.players[0].body.x = dj - 14;
    w.players[1].body.x = dj - 70;
    stepFor(w, 0.1, () => ({}));
    stepFor(w, 1.2, (i, t) => (i === 0 ? { jump: t < 28, jumpPressed: t === 0 } : {}));
    expect(w.signals.test('1/dj')).toBe(false);
    expect(w.players[0].body.bottom).toBeGreaterThan(-116);
  });

  it('slingshotSquad: solo jump across the 5.6t Sky Gap from Sky Ledge A falls short of Sky Ledge B', () => {
    const w = new World(makeFixture('slingshotSquad'), 2);
    const ledgeA = w.level.marks['1/ledgeA'], ledgeB = w.level.marks['1/ledgeB'];
    const skyY = -Math.round(8.2 * 40);
    w.players[0].body.x = ledgeA + 40;
    w.players[0].body.y = skyY - 36;
    w.players[1].body.x = ledgeA + 10;
    w.players[1].body.y = skyY - 36;
    stepFor(w, 0.1, () => ({}));
    stepFor(w, 2.0, (i, t) => (i === 0 ? { right: true, jump: t >= 18 && t < 46, jumpPressed: t === 18 } : {}));
    const p0 = w.players[0];
    expect(p0.present && p0.body.bottom <= skyY + 6 && p0.body.cx >= ledgeB).toBe(false);
  });

  it('bucketBrigade: solo jump across Pit 1 falls short of the Middle Island', () => {
    for (const lead of [0, 8, 16, 24]) {
      const w = new World(makeFixture('bucketBrigade'), 2);
      const edge1 = w.level.marks['1/edge1'], mid = w.level.marks['1/mid'];
      w.players[0].body.x = edge1 - 44 - lead;
      w.players[1].body.x = edge1 - 140;
      stepFor(w, 0.1, () => ({}));
      stepFor(w, 1.6, (i, t) => (i === 0 ? { right: true, jump: t >= 8 && t < 36, jumpPressed: t === 8 } : {}));
      const p0 = w.players[0];
      expect(p0.present && p0.grounded && Math.abs(p0.body.cx - mid) < 50, `lead ${lead}`).toBe(false);
    }
  });
});
