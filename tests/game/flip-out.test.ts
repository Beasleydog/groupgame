import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Flipper } from '../../src/game/entities/flip.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { doggyDrop, flipFlue, flipGauntlet, tiptoeToggle, trampolineFlip } from '../../src/game/rooms/flip-rooms.ts';
import { checkpoint, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';

const ROOMS: Record<string, () => Room> = {
  tiptoeToggle,
  trampolineFlip,
  flipFlue,
  doggyDrop,
  flipGauntlet,
};

function makeFixture(name: keyof typeof ROOMS) {
  return defineLevel({
    id: name, name, hint: '', theme: THEMES.lagoon, ability: 'grab',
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

describe('flip-out standalone rooms (2-7 players, 0 RESET)', () => {
  for (const name of Object.keys(ROOMS) as (keyof typeof ROOMS)[]) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} solves cleanly for %ip`, (n) => {
      const def = makeFixture(name);
      const r = run(new World(def, n), solverFor(def, n), 160, 75);
      expect(r.won, `${name} ${n}p stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} ${n}p had resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('flip-out coast resistance (two leaders and five passengers)', () => {
  it.each(Object.keys(ROOMS) as (keyof typeof ROOMS)[])(
    '%s blocks or requires passengers to contribute',
    (name) => expect(coast(name)).toBe(false),
    15000,
  );
});

describe('flip-out anti-cheat invariants', () => {
  it('tiptoeToggle wakes Sleeping Evil Levi and blocks jumping over him under the 52px low ceiling', () => {
    const w = new World(makeFixture('tiptoeToggle'), 2);
    const isl0 = w.level.marks['1/isl0'];
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    expect(levi.asleep).toBe(true);
    // Player 0 walks onto Island 0 and jumps near Sleeping Levi under the 52px ceiling -> wakes him!
    w.players[0].body.x = isl0 - 40;
    w.players[0].body.y = -36;
    runInputs(w, 0.2, (i, t) => (i === 0 ? { jump: t < 10, jumpPressed: t === 0, right: true } : {}));
    expect(levi.asleep).toBe(false);
    // Under the 52px ceiling, player's head cannot clear above -52px!
    expect(w.players[0].body.y).toBeGreaterThanOrEqual(-54);
  });

  it('trampolineFlip prevents jumping across the moat onto the Trampoline Crate (jumping flips floor & closes Teal hatch)', () => {
    const w = new World(makeFixture('trampolineFlip'), 2);
    const edge = w.level.marks['1/edge'];
    w.players[0].body.x = edge - 32;
    w.players[0].body.y = -36;
    w.players[1].body.x = edge - 96;
    w.players[1].body.y = -36;
    // Jumping right off `edge` flips Flipper after 0.22s, dropping crate floor and slamming Teal hatch shut!
    runInputs(w, 1.5, (i, t) => (i === 0 ? { right: true, jump: t < 24, jumpPressed: t === 0 } : {}));
    expect(w.signals.test('1/flip')).toBe(true);
    expect(w.signals.test('1/open')).toBe(false);
    expect(w.players[0].body.bottom).toBeGreaterThan(-4.0 * TILE);
  });

  it('flipFlue blocks floating past Baffle 1 (-3.2t Pink) without safety-hopping to flip', () => {
    const w = new World(makeFixture('flipFlue'), 2);
    const padX = w.level.marks['1/pad'];
    const shaftX = w.level.marks['1/shaft'];
    // Player 1 stands on SinkPad without jumping; Player 0 stands in Updraft chimney
    w.players[1].body.x = padX - 14; w.players[1].body.y = -36;
    w.players[0].body.x = shaftX - 14; w.players[0].body.y = -36;
    runInputs(w, 1.4, () => ({}));
    // Player 0 is blocked below the -3.2t (-128px) Pink Baffle 1!
    expect(w.players[0].body.y).toBeGreaterThanOrEqual(-3.2 * TILE);
    expect(w.signals.test('1/top')).toBe(false);
  });

  it('doggyDrop requires all n votes before Tier 0 flips and cages RC-Car Levi left of 4.2t', () => {
    const w = new World(makeFixture('doggyDrop'), 4);
    const safeX = w.level.marks['1/safe'];
    w.players.forEach((p, i) => { p.body.x = safeX - 40 + i * 28; p.body.y = -36; });
    // Only 3 of 4 players jump -> Flipper (need: 4) must NOT flip!
    runInputs(w, 0.8, (i, t) => (i < 3 ? { jump: t < 16, jumpPressed: t === 0 } : {}));
    const flipper = w.entities.find((e): e is Flipper => e instanceof Flipper)!;
    expect(flipper.voted.size).toBe(3);
    expect(w.signals.test('1/flip')).toBe(false);
    expect(w.players.every((p) => p.body.bottom <= 4)).toBe(true);
  });

  it('flipGauntlet blocks walking past the Pink Sky-Gate on Island 1 without flipping', () => {
    const w = new World(makeFixture('flipGauntlet'), 2);
    const isl1 = w.level.marks['1/isl1'];
    const climb = w.level.marks['1/climb'];
    w.players.forEach((p, i) => { p.body.x = isl1 - 20 + i * 28; p.body.y = -36; });
    runInputs(w, 1.5, () => ({ right: true }));
    expect(w.signals.test('1/flip')).toBe(false);
    expect(w.players.every((p) => p.body.right < climb - 4 * TILE)).toBe(true);
  });
});
