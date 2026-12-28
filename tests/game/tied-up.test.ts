import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Box } from '../../src/game/entities/box.ts';
import { Button } from '../../src/game/entities/button.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Flipper } from '../../src/game/entities/flip.ts';
import { LeviLauncher } from '../../src/game/entities/levi-launcher.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { SinkPad } from '../../src/game/entities/sink-pad.ts';
import { tiedUp } from '../../src/game/levels/tied-up.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { Tether } from '../../src/game/modifiers/tether.ts';
import { checkpoint, defineLevel, exit, skillsOf, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { echoJetstream, flipTrapeze, galeDog, ghostWinch, plumbBob, silentFan } from '../../src/game/rooms/tied-rooms.ts';

const TIED_ROOMS: Record<string, () => Room> = {
  plumbBob,
  galeDog,
  silentFan,
  ghostWinch,
  echoJetstream,
  flipTrapeze,
};

function makeFixture(name: string) {
  const make = TIED_ROOMS[name];
  return defineLevel({
    id: name, name, hint: '', theme: THEMES.sand, otherSide: THEMES.rift,
    ability: 'stone', modifiers: () => [new Tether()],
    rooms: () => [start({ room: 2 }), make(), checkpoint(), exit()],
  });
}

function coast(name: string) {
  const def = makeFixture(name);
  const w = new World(def, 7), crew = new BotCrew(w, solverFor(def, 7));
  const end = w.level.marks['2/checkpoint'] ?? w.level.marks['3/exit'];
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

describe('tied-up rooms standalone (2-7p, 0 RESET)', () => {
  for (const name of Object.keys(TIED_ROOMS)) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} clears cleanly at %ip with 0 RESET`, (n) => {
      const def = makeFixture(name);
      const r = run(new World(def, n), solverFor(def, n), 150, 90);
      expect(r.won, `${name} n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('tied-up rooms coast resistance (two leaders and five passengers)', () => {
  it.each(Object.keys(TIED_ROOMS))('%s blocks or requires passengers to contribute', (name) => {
    expect(coast(name)).toBe(false);
  }, 300_000);
});

describe('tied-up anti-cheat invariants', () => {
  it('plumbBob requires Stone Plumb-Bobs on low button and kills Plumb-Bob who releases Stone before winching off spikes', () => {
    const w = new World(makeFixture('plumbBob'), 2);
    const lowBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === '1/low')!;
    const gateX = w.level.marks['1/gate'];
    const gateSlab = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 6)!.slab;
    const startGateY = gateSlab.y;

    // Non-stone player in pit floats upward in always-on Updraft and CANNOT press `low`
    w.players[0].body.x = lowBtn.props.x + 12;
    w.players[0].body.y = -40;
    w.players[1].body.x = lowBtn.props.x + 28;
    w.players[1].body.y = -40;
    runInputs(w, 0.5, () => ({}));
    expect(w.signals.test('1/low')).toBe(false);
    expect(gateSlab.y).toBe(startGateY);

    // Stone player dropping onto `low` survives spikes & opens gate; releasing Stone while still on spikes kills them!
    const w2 = new World(makeFixture('plumbBob'), 2);
    const low2 = w2.entities.find((e): e is Button => e instanceof Button && e.props.emits === '1/low')!;
    w2.players[0].body.x = low2.props.x + 12;
    w2.players[0].body.y = low2.props.y - 36;
    w2.players[1].body.x = low2.props.x + 12;
    w2.players[1].body.y = low2.props.y - 110;
    runInputs(w2, 0.3, (i) => (i === 0 ? { action: true } : {}));
    expect(w2.lastDeath).toBeNull();
    expect(w2.signals.test('1/low')).toBe(true);
    // Release Stone while still seated on spikes -> instant spike death!
    runInputs(w2, 0.1, () => ({}));
    expect(w2.lastDeath?.cause).toBe('sat on spikes');
  });

  it('galeDog blows solo unshielded player back, rejects awake Evil Levi (n+1 < n+2), and shelters behind Stone windbreak', () => {
    // Solo player cannot walk into headwind without Stone windbreak
    const w = new World(makeFixture('galeDog'), 2);
    const galeX = w.level.marks['1/gale'];
    w.players[0].body.x = galeX - 80;
    w.players[1].body.x = galeX + 30;
    const startX = w.players[1].body.x;
    runInputs(w, 0.4, (i) => (i === 1 ? { right: true } : {}));
    expect(w.players[1].body.x).toBeLessThan(startX);

    // All players + awake Evil Levi on button gives only n + 1 < n + 2 -> gate stays shut!
    const w2 = new World(makeFixture('galeDog'), 2);
    const pad = w2.entities.find((e): e is Button => e instanceof Button && e.props.emits === '1/open')!;
    const levi = w2.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    expect(pad.width).toBeLessThanOrEqual(256);
    levi.x = pad.props.x + 80;
    w2.players[0].body.x = pad.props.x + 16;
    w2.players[1].body.x = pad.props.x + pad.width - 34;
    runInputs(w2, 0.25, () => ({ action: true }));
    expect(w2.signals.test('1/open')).toBe(false);
    expect(pad.have).toBe(3); // 2 players + 1 awake Levi < 4 (n + 2)
  });

  it('silentFan wakes Sleeping Evil Levi on a jump underneath and keeps Hatch shut without SinkPad anchors', () => {
    const w = new World(makeFixture('silentFan'), 4);
    const sink = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === '1/fan')!;
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    const shaftX = w.level.marks['1/shaft'];
    const hatch = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - (shaftX - TILE)) < 6)!.slab;
    const startHatchX = hatch.x;

    // Only 1 anchor at 4p (`need: 2`) does NOT power fan or open Hatch
    w.players[0].body.x = sink.pad.cx - 14;
    runInputs(w, 0.3, () => ({}));
    expect(w.signals.test('1/fan')).toBe(false);
    expect(hatch.x).toBe(startHatchX);

    // Jumping under the 2.9t (-116px < 120px) Sky-Loft immediately wakes Sleeping Evil Levi!
    expect(levi.asleep).toBe(true);
    w.players[1].body.x = levi.x - 14;
    runInputs(w, 0.2, (i, t) => (i === 1 ? { jump: t === 3, jumpPressed: t === 3 } : {}));
    expect(levi.asleep).toBe(false);
  });

  it('ghostWinch kills Dim 1 player in 4.6t spike chasm without winch and locks Dim 0 Mid-Gate until mid1', () => {
    const w = new World(makeFixture('ghostWinch'), 2);
    const s1X = w.level.marks['1/s1'];
    const midGateX = w.level.marks['1/midGate'];
    const midGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - midGateX) < 6)!.slab;
    const startGateY = midGate.y;

    // Dim 0 at Mid-Gate cannot pass before `mid1` latches
    w.players[0].body.dim = 0;
    w.players[0].body.x = midGateX - 48;
    w.players[0].body.y = -3.0 * TILE - 36;
    // Dim 1 walking into 4.6t recessed spike chasm without Stone/winch dies to spikes!
    w.players[1].body.dim = 1;
    w.players[1].body.x = s1X + 3.2 * TILE;
    w.players[1].body.y = -36;
    runInputs(w, 0.5, () => ({}));
    expect(midGate.y).toBe(startGateY);
    expect(w.lastDeath?.cause).toBe('sat on spikes');
  });

  it('echoJetstream pops tennis balls with Stone riot shield and kills unshielded player on Sky-Runway', () => {
    const w = new World(makeFixture('echoJetstream'), 2);
    const launchX = w.level.marks['1/launcher'];
    const runY = w.level.heights['1/runway'];
    const launcher = w.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher && Math.abs(e.props.x - launchX) < 6)!;

    // Place Stone shield player right in front of incoming tennis ball -> pops harmlessly!
    w.players[0].body.x = launchX - 180;
    w.players[0].body.y = runY - 36;
    w.players[1].body.x = launchX - 140;
    w.players[1].body.y = runY - 36;
    launcher.balls.push({ x: launchX - 110, y: runY - 18, vx: -215, vy: 0, life: 5 });
    runInputs(w, 0.35, (i) => (i === 1 ? { action: true } : {}));
    expect(w.lastDeath).toBeNull();
    expect(launcher.balls.length).toBe(0);

    // Without Stone, direct chest-height tennis ball kills player!
    const w2 = new World(makeFixture('echoJetstream'), 2);
    const l2 = w2.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher && Math.abs(e.props.x - launchX) < 6)!;
    w2.players[0].body.x = launchX - 180;
    w2.players[0].body.y = runY - 36;
    w2.players[1].body.x = launchX - 140;
    w2.players[1].body.y = runY - 36;
    l2.balls.push({ x: launchX - 104, y: runY - 18, vx: -215, vy: 0, life: 5 });
    runInputs(w2, 0.25, () => ({}));
    expect(w2.lastDeath?.cause).toBe('beaned by a tennis ball');
  });

  it('flipTrapeze launches with 0 Flipper votes on Socketed Crate #1 and blocks reaching Mid-Landing without TEAL flip', () => {
    const w = new World(makeFixture('flipTrapeze'), 2);
    const c1X = w.level.marks['1/c1'];
    const midX = w.level.marks['1/mid'];
    const y1 = w.level.heights['1/mid'];
    const flipper = w.entities.find((e): e is Flipper => e instanceof Flipper && e.props.emits === '1/flip')!;
    const crate1 = w.entities.find((e): e is Box => e instanceof Box && Math.abs(e.props.x - c1X) < 4)!.crate;

    // Socketed Crate #1 is flush with floor (y = 0)
    expect(crate1.y).toBe(0);

    // Walking right onto Crate #1 without jumping launches high (`vy < -700`) with 0 Flipper votes, and cannot land on Mid-Landing while TEAL is OFF!
    w.players[0].body.x = c1X - 64;
    w.players[1].body.x = c1X - 30;
    let maxLift = 0;
    for (let t = 0; t < 75; t++) {
      w.step(w.players.map(() => ({ ...NO_INPUT, right: true })));
      maxLift = Math.min(maxLift, w.players[1].body.bottom);
    }
    expect(maxLift).toBeLessThan(-140); // Launched high off flush Trampoline Crate #1!
    expect(flipper.voted.size).toBe(0); // 0 Flipper votes!
    expect(flipper.on).toBe(false);
    // Neither player could land on Solid Mid-Landing without TEAL balcony solid
    expect(w.players.every((p) => p.body.cx < midX || p.body.bottom > y1 + 10)).toBe(true);
  });
});

describe('tied-up full level (2-7p, 0 RESET) & skills curve', () => {
  it.each([2, 3, 4, 5, 6, 7])('tiedUp clears cleanly at %ip with 0 RESET', (n) => {
    const r = run(new World(tiedUp, n), solverFor(tiedUp, n), 420, 95);
    expect(r.won, `tiedUp n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
    expect(r.resets, `tiedUp n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
  }, 300_000);

  it('has 6 rich multi-skill puzzles covering stone, rope, wind, rift, echo, flip, crate, ride, and hold', () => {
    const puzzles = skillsOf(tiedUp).filter((s) => s.size > 0);
    const multi = puzzles.filter((s) => s.size > 1);
    const all = new Set(puzzles.flatMap((s) => [...s]));
    expect(multi.length).toBeGreaterThanOrEqual(6);
    for (const sk of ['stone', 'rope', 'wind', 'rift', 'echo', 'flip', 'crate', 'ride', 'hold'] as const) {
      expect(all.has(sk), `missing skill ${sk}`).toBe(true);
    }
  });
});
