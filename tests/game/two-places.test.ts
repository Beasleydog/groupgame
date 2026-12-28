import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Button } from '../../src/game/entities/button.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { FakeExit } from '../../src/game/entities/fake-exit.ts';
import { LeviLauncher } from '../../src/game/entities/levi-launcher.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { twoPlaces } from '../../src/game/levels/two-places.ts';
import { checkpoint, defineLevel, exit, rift, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { skillsOf } from '../../src/game/rooms/skills.ts';
import { curtainCall, hotlineCode, kennelShift, paradoxVault, phantomSteps } from '../../src/game/rooms/two-places-rooms.ts';

function roomFixture(name: string, make: () => Room) {
  return defineLevel({
    id: name,
    name,
    hint: '',
    theme: THEMES.slate,
    otherSide: THEMES.rift,
    ability: 'grab',
    rooms: () => [start(), make(), checkpoint(), exit()],
  });
}

function coast(name: string, make: () => Room) {
  const def = roomFixture(name, make);
  const w = new World(def, 7);
  const crew = new BotCrew(w, solverFor(def, 7));
  const end = w.level.marks['2/flag'] ?? w.level.marks['3/door'];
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

const NEW_ROOMS: [string, () => Room][] = [
  ['phantomSteps', () => phantomSteps()],
  ['hotlineCode', () => rift([hotlineCode()])],
  ['kennelShift', () => rift([kennelShift()])],
  ['paradoxVault', () => rift([paradoxVault()])],
  ['curtainCall', () => curtainCall()],
];

describe('two-places standalone rooms (2–7p, 0 RESET)', () => {
  for (const [name, make] of NEW_ROOMS) {
    it(`${name} clears cleanly across 2–7 players with 0 RESET`, () => {
      for (const n of [2, 3, 4, 5, 6, 7]) {
        const def = roomFixture(name, make);
        const r = run(new World(def, n), solverFor(def, n), 200, 85);
        expect(r.won, `${name} n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
        expect(r.resets, `${name} n=${n} had RESET: ${r.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('two-places full level (2–7p, 0 RESET)', () => {
  for (const n of [2, 3, 4, 5, 6, 7]) {
    it(`twoPlaces clears cleanly at ${n} players with 0 RESET`, () => {
      const r = run(new World(twoPlaces, n), solverFor(twoPlaces, n), 420, 90);
      expect(r.won, `twoPlaces n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `twoPlaces n=${n} had RESET: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('two-places coast tests (2 leaders + 5 held-right passengers)', () => {
  it.each(NEW_ROOMS)('%s blocks or requires passengers to contribute', (name, make) => {
    expect(coast(name, make)).toBe(false);
  }, 300_000);
});

describe('two-places skills check', () => {
  it('preserves rift, echo, code, >= 3 multi-skill puzzles, and zero Act 7 skills', () => {
    const sets = skillsOf(twoPlaces);
    const all = new Set(sets.flatMap((s) => [...s]));
    expect(all.has('rift')).toBe(true);
    expect(all.has('echo')).toBe(true);
    expect(all.has('code')).toBe(true);
    expect(all.has('stone')).toBe(false);
    expect(all.has('dark')).toBe(false);
    expect(sets.filter((s) => s.size > 1).length).toBeGreaterThanOrEqual(3);
  });
});

describe('two-places anti-cheat & mechanic checks', () => {
  it('phantomSteps: Dim 0 dead-end wall blocks Dim 0 runners and solo jump cannot cross Dim 1 spike pit', () => {
    const w = new World(roomFixture('phantomSteps', phantomSteps), 2);
    const wallX = w.level.marks['1/wall'];
    const chasmX = w.level.marks['1/chasm'];
    const farX = w.level.marks['1/far'];

    // Dim 0 runner pushed hard against Dim 0's solid dead-end wall cannot pass wallX
    w.players[0].body.x = wallX - 40;
    w.players[1].body.x = wallX - 80;
    runInputs(w, 1.0, (i, t) => (i === 0 ? { right: true, jump: t % 30 < 15, jumpPressed: t % 30 === 0 } : {}));
    expect(w.players[0].body.right).toBeLessThanOrEqual(wallX + 2);

    // Dim 1 solo jump from chasm edge cannot clear the 6.2t spike pit
    const w2 = new World(roomFixture('phantomSteps', phantomSteps), 2);
    w2.players[0].body.dim = 1;
    w2.players[1].body.dim = 1;
    w2.players[0].body.x = chasmX - 44;
    w2.players[1].body.x = chasmX - 96;
    runInputs(w2, 1.4, (i, t) => (i === 0 ? { right: true, jump: t >= 5 && t < 32, jumpPressed: t === 5 } : {}));
    expect(w2.players[0].dead || w2.players[0].body.right < farX).toBe(true);
  });

  it('hotlineCode: AFK on SinkPad sinks into spikes and solo jump cannot clear the 7.4t bridge pit', () => {
    const w = new World(roomFixture('hotlineCode', () => rift([hotlineCode()])), 2);
    const padX = w.level.marks['1/0/pad'];
    const pitX = w.level.marks['1/0/pit'];

    // AFK on Dim 0 SinkPad sinks player into the spikes underneath
    w.players[0].body.x = padX - 14;
    w.players[1].body.dim = 1;
    w.players[1].body.x = padX - 14;
    runInputs(w, 3.6, () => ({}));
    expect(w.lastDeath?.cause).toBe('sat on spikes');

    // Solo jump across unpowered 7.4t spike pit dies or falls short
    const w2 = new World(roomFixture('hotlineCode', () => rift([hotlineCode()])), 2);
    w2.players[0].body.x = pitX - 44;
    w2.players[1].body.dim = 1;
    w2.players[1].body.x = pitX - 96;
    runInputs(w2, 1.4, (i, t) => (i === 0 ? { right: true, jump: t >= 5 && t < 32, jumpPressed: t === 5 } : {}));
    expect(w2.players[0].dead || w2.players[0].body.cx < pitX + 7.4 * 40).toBe(true);
  });

  it('kennelShift: jumping wakes Sleeping Levi, SitPad does not leak Sleeping Levi, and 3.8t wall blocks solo jump', () => {
    const w = new World(roomFixture('kennelShift', () => rift([kennelShift()])), 4);
    const hallX = w.level.marks['1/0/hall'];
    const wallX = w.level.marks['1/0/wall'];
    const sleepLevi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.dim === 1)!;
    const sitBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === '1/0/d0sat')!;
    const rcLevi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.dim === 0)!;

    expect(sleepLevi.asleep).toBe(true);
    // Remove RC-Car Levi to verify Sleeping Levi on Dim 1 is NOT counted by Dim 0 SitPad
    rcLevi.state.gone = true;
    runInputs(w, 0.2, () => ({}));
    expect(sitBtn.have).toBe(0);

    // Jumping near Sleeping Levi in Dim 1 wakes him up
    w.players[1].body.dim = 1;
    w.players[1].body.x = hallX - 14;
    runInputs(w, 0.3, (i, t) => (i === 1 ? { jump: t < 10, jumpPressed: t === 0 } : {}));
    expect(sleepLevi.asleep).toBe(false);

    // Solo jump cannot climb the 3.8t solid wall without the powered Updraft
    const w2 = new World(roomFixture('kennelShift', () => rift([kennelShift()])), 2);
    w2.players[1].body.dim = 1;
    w2.players[1].body.x = wallX - 44;
    w2.players[0].body.x = wallX - 90;
    runInputs(w2, 1.0, (i, t) => (i === 1 ? { right: true, jump: t < 24, jumpPressed: t === 0 } : {}));
    expect(w2.players[1].body.bottom).toBeGreaterThan(-3.8 * 40 + 4);
  });

  it('paradoxVault: shared bridge stays retracted without Hold and solo jump cannot cross 7.6t pit', () => {
    const w = new World(roomFixture('paradoxVault', () => rift([paradoxVault()])), 2);
    const pitX = w.level.marks['1/0/pit'];
    const bridge = w.entities.find((e): e is Mover => e instanceof Mover && e.props.dy === -136)!;

    w.players[0].body.x = pitX - 44;
    w.players[1].body.dim = 1;
    w.players[1].body.x = pitX - 96;
    runInputs(w, 0.2, () => ({}));
    expect(bridge.slab.y).toBeGreaterThan(100);

    runInputs(w, 1.4, (i, t) => (i === 0 ? { right: true, jump: t >= 5 && t < 32, jumpPressed: t === 5 } : {}));
    expect(w.players[0].dead || w.players[0].body.cx < pitX + 7.6 * 40).toBe(true);
  });

  it('curtainCall: FakeExit punts & lifts backstage wall, overhead tennis balls clear standing pushers, and 5.6t cliff blocks solo jump', () => {
    const w = new World(roomFixture('curtainCall', curtainCall), 2);
    const prankX = w.level.marks['1/prank'];
    const crateX = w.level.marks['1/crate'];
    const cliffX = w.level.marks['1/cliff'];
    const fake = w.entities.find((e): e is FakeExit => e instanceof FakeExit)!;
    const wall = w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === '1/prank')!;
    const launcher = w.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher)!;
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;

    // Trigger FakeExit prank
    w.players[0].body.x = prankX - 14;
    w.players[1].body.x = prankX - 100;
    runInputs(w, 1.4, () => ({}));
    expect(fake.state.down).toBe(true);
    expect(w.signals.test('1/prank')).toBe(true);
    expect(wall.slab.bottom).toBeLessThan(-100);

    // Standing players in the backstage are NEVER hit by overhead LeviLauncher tennis balls!
    levi.state.gone = true;
    w.players[0].body.x = crateX - 30;
    w.players[0].body.y = -36;
    w.players[1].body.x = crateX + 120;
    w.players[1].body.y = -36;
    runInputs(w, 4.0, () => ({}));
    expect(launcher.balls.length).toBeGreaterThan(0);
    expect(w.lastDeath).toBeNull();

    // Solo jump cannot climb the 5.6t sheer cliff without the Trampoline Crate
    w.players[0].body.x = cliffX - 42;
    w.players[0].body.y = -36;
    runInputs(w, 1.0, (i, t) => (i === 0 ? { right: true, jump: t < 24, jumpPressed: t === 0 } : {}));
    expect(w.players[0].body.bottom).toBeGreaterThan(-5.6 * 40 + 4);
  });
});
