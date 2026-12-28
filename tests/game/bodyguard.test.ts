import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Box } from '../../src/game/entities/box.ts';
import { Button } from '../../src/game/entities/button.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { SinkPad } from '../../src/game/entities/sink-pad.ts';
import { bodyguardLevel } from '../../src/game/levels/bodyguard.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { armoredConvoy, changingOfTheGuard, crossfire, rearguardDetail } from '../../src/game/rooms/bodyguard-rooms.ts';
import { checkpoint, defineLevel, exit, skillsOf, solverFor, start, type Room } from '../../src/game/rooms/index.ts';

const BODYGUARD_ROOMS: Record<string, () => Room> = {
  crossfire,
  armoredConvoy,
  rearguardDetail,
  changingOfTheGuard,
};

function makeFixture(name: string) {
  const make = BODYGUARD_ROOMS[name];
  return defineLevel({
    id: name, name, hint: '', theme: THEMES.noon, ability: 'grab', teams: true,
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

describe('bodyguard rooms standalone (2-7p, 0 RESET)', () => {
  for (const name of Object.keys(BODYGUARD_ROOMS)) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} clears cleanly at %ip with 0 RESET`, (n) => {
      const def = makeFixture(name);
      const r = run(new World(def, n), solverFor(def, n), 140, 85);
      expect(r.won, `${name} n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('bodyguard rooms coast resistance (two leaders and five passengers)', () => {
  it.each(Object.keys(BODYGUARD_ROOMS))('%s blocks or requires the passengers to contribute', (name) => {
    expect(coast(name)).toBe(false);
  }, 300_000);
});

describe('bodyguard anti-cheat invariants', () => {
  it('crossfire toasts unshielded Sun in Blue Moon Laser, requires 2 SinkPads at 4p, and shelters Moon on 2.2t Safe Perch', () => {
    // Unshielded Sun on SinkPad gets toasted by Blue Moon Laser when midGate lifts!
    const w2 = new World(makeFixture('crossfire'), 2);
    const pad0 = w2.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === '1/p0')!;
    w2.players[0].body.x = pad0.pad.cx - 14; // Sun on p0
    w2.players[1].body.x = pad0.props.x - 100; // Moon behind Sun (NOT shielding!)
    runInputs(w2, 0.8, () => ({}));
    expect(w2.lastDeath?.cause).toBe('got toasted');

    // At 4p, standing on only 1 SinkPad does NOT lift midGate (`p0 & p1 | mid`)
    const w4 = new World(makeFixture('crossfire'), 4);
    const p0_4 = w4.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === '1/p0')!;
    const gateX = w4.level.marks['1/midGate'];
    const midGate = w4.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 8)!.slab;
    const startGateY = midGate.y;
    w4.players[1].body.x = w4.level.marks['1/shield'] - 14; // Moon shielding
    w4.players[0].body.x = p0_4.pad.cx - 14; // Only p0 pressed!
    w4.players[2].body.x = p0_4.props.x - 80;
    w4.players[3].body.x = p0_4.props.x - 120;
    runInputs(w4, 0.4, () => ({}));
    expect(w4.signals.test('1/p0')).toBe(true);
    expect(w4.signals.test('1/p0 & 1/p1 | 1/mid')).toBe(false);
    expect(midGate.y).toBe(startGateY);

    // In Chamber 2, Moon on floor gets toasted by Orange Sun Laser, while Moon on 2.2t Safe Perch survives!
    const wc = new World(makeFixture('crossfire'), 2);
    const perchX = wc.level.marks['1/perch'];
    const c2X = wc.level.marks['1/c2'];
    wc.players[0].body.x = c2X + 10; // Sun safely in Chamber 2 (left of Moon, not shielding floor right of Moon)
    wc.players[1].body.x = perchX - 14;
    wc.players[1].body.y = -2.2 * TILE - 36; // Standing on 2.2t Safe Perch
    runInputs(wc, 0.5, () => ({}));
    expect(wc.lastDeath).toBeNull();
    // Drop Moon onto Chamber 2 floor ahead of Sun (unshielded, clear of Evil Levi!) -> toasted!
    const leviC2 = wc.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    leviC2.x = c2X + 320;
    wc.players[1].body.x = c2X + 140;
    wc.players[1].body.y = -36;
    runInputs(wc, 0.2, () => ({}));
    expect(wc.lastDeath?.cause).toBe('got toasted');
  });

  it('armoredConvoy blocks early Moon bounce with High Orange Laser and requires booped Evil Levi on Loft button', () => {
    // Moon bouncing off Trampoline Crate before `off` latches hits High Orange Laser (`y - 152`) -> toasted!
    const w = new World(makeFixture('armoredConvoy'), 2);
    const crate = w.entities.find((e): e is Box => e instanceof Box)!.crate;
    const loftX = w.level.marks['1/loft'];
    crate.x = loftX + 1.2 * TILE;
    w.players[0].body.x = crate.x - 60;
    w.players[1].body.x = crate.cx - 14;
    w.players[1].body.y = crate.y - 36; // Moon lands directly on Trampoline Crate
    runInputs(w, 0.5, () => ({}));
    expect(w.lastDeath?.cause).toBe('got toasted');

    // All Suns alone on Loft Button (`need: ceil(n/2) + 2`) cannot latch `off` without booped Evil Levi!
    const w4 = new World(makeFixture('armoredConvoy'), 4);
    const pad = w4.entities.find((e): e is Button => e instanceof Button && e.props.emits === '1/off')!;
    const levi = w4.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    levi.x = w4.level.marks['1/loft'] + 24; // Move Levi away from pad
    w4.players[0].body.x = pad.props.x + 16;
    w4.players[0].body.y = pad.props.y - 36;
    w4.players[2].body.x = pad.props.x + 56;
    w4.players[2].body.y = pad.props.y - 36;
    runInputs(w4, 0.3, () => ({}));
    expect(w4.signals.test('1/off')).toBe(false);
  });

  it('rearguardDetail keeps Sleeping Levi asleep during SinkPad jumps, wakes him on nearby jump, and catches non-lookers with Shy', () => {
    // Jumping on SinkPad does NOT wake Sleeping Evil Levi; jumping in his 5t zone DOES wake him!
    const w = new World(makeFixture('rearguardDetail'), 4);
    const pad1 = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === '1/p1')!;
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    expect(levi.asleep).toBe(true);
    w.players[0].body.x = pad1.pad.cx - 14;
    runInputs(w, 0.25, (i, t) => (i === 0 ? { jump: t === 4, jumpPressed: t === 4 } : {}));
    expect(levi.asleep).toBe(true);

    // Jumping right beside Sleeping Evil Levi wakes him furious!
    w.players[0].body.x = levi.x - 20;
    runInputs(w, 0.25, (i, t) => (i === 0 ? { jump: t === 4, jumpPressed: t === 4 } : {}));
    expect(levi.asleep).toBe(false);

    // At 4p, holding only 1 SinkPad does NOT open MidGate
    const w4 = new World(makeFixture('rearguardDetail'), 4);
    const p0 = w4.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === '1/p0')!;
    const gateX = w4.level.marks['1/midGate'];
    const midGate = w4.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 8)!.slab;
    const startGateY = midGate.y;
    w4.players[0].body.x = p0.pad.cx - 14;
    runInputs(w4, 0.35, () => ({}));
    expect(w4.signals.test('1/p0')).toBe(true);
    expect(w4.signals.test('1/p0 & 1/p1 | 1/done')).toBe(false);
    expect(midGate.y).toBe(startGateY);

    // Running past wakeX without anyone looking left -> Shy catches and kills!
    const ws = new World(makeFixture('rearguardDetail'), 2);
    const wakeX = ws.level.marks['1/wake'];
    ws.players[0].body.x = wakeX + 90; // Sun ahead (blocks Orange Laser!)
    ws.players[1].body.x = wakeX + 54; // Moon behind (facing right, not looking at Shy!)
    runInputs(ws, 2.8, () => ({ right: true }));
    expect(ws.lastDeath?.cause).toBe('did not look behind them');
  });

  it('changingOfTheGuard enforces opposite-team piggyback+umbrella and synchronized dual-deck gates', () => {
    // 2p: Sun walking alone onto Leg 1 gets toasted by Blue Moon Laser!
    const wSun = new World(makeFixture('changingOfTheGuard'), 2);
    const leg1 = wSun.level.marks['1/leg1'];
    wSun.players[0].body.x = leg1 + 20;
    wSun.players[1].body.x = leg1 - 60;
    runInputs(wSun, 0.6, (i) => (i === 0 ? { right: true } : {}));
    expect(wSun.lastDeath?.cause).toBe('got toasted');

    // 2p: Moon walking alone onto Leg 1 falls straight through Sun Bridge!
    const wMoon = new World(makeFixture('changingOfTheGuard'), 2);
    wMoon.players[0].body.x = leg1 - 60;
    wMoon.players[1].body.x = leg1 + 20;
    runInputs(wMoon, 1.2, (i) => (i === 1 ? { right: true } : {}));
    expect(wMoon.lastDeath?.cause).toBe('needed a sun of their own');

    // 4p: Upper Moon walking onto Upper Sun Bridge hits Upper Pit Spikes (cannot fall onto Lower Deck!)
    const w4 = new World(makeFixture('changingOfTheGuard'), 4);
    const leg1_4 = w4.level.marks['1/leg1'];
    const yU = -280;
    w4.players[1].body.x = leg1_4 + 60;
    w4.players[1].body.y = yU - 36;
    runInputs(w4, 0.6, () => ({}));
    expect(w4.lastDeath?.cause).toBe('sat on spikes');

    // 4p: Latching only uMid without lMid does NOT open Mid-Gate (`uMid & lMid`)
    const wSync = new World(makeFixture('changingOfTheGuard'), 4);
    const uMidX = wSync.level.marks['1/uMid'];
    const midGateX = wSync.level.marks['1/midGate'];
    const uGate = wSync.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - midGateX) < 8 && e.props.y < -150)!.slab;
    const startY = uGate.y;
    wSync.players[0].body.x = uMidX - 18; wSync.players[0].body.y = yU - 36;
    wSync.players[1].body.x = uMidX + 10; wSync.players[1].body.y = yU - 36;
    runInputs(wSync, 0.3, () => ({}));
    expect(wSync.signals.test('1/uMid')).toBe(true);
    expect(wSync.signals.test('1/lMid')).toBe(false);
    expect(wSync.signals.test('1/uMid & 1/lMid')).toBe(false);
    expect(uGate.y).toBe(startY);
  });
});

describe('bodyguard full level (2-7p, 0 RESET) & skills curve', () => {
  it.each([2, 3, 4, 5, 6, 7])('bodyguardLevel clears cleanly at %ip with 0 RESET', (n) => {
    const r = run(new World(bodyguardLevel, n), solverFor(bodyguardLevel, n), 360, 90);
    expect(r.won, `bodyguard n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
    expect(r.resets, `bodyguard n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
  }, 300_000);

  it('has >= 5 multi-skill puzzles and keeps ration + teams', () => {
    const puzzles = skillsOf(bodyguardLevel).filter((s) => s.size > 0);
    const multi = puzzles.filter((s) => s.size > 1);
    const all = new Set(puzzles.flatMap((s) => [...s]));
    expect(multi.length).toBeGreaterThanOrEqual(5);
    expect(all.has('ration')).toBe(true);
    expect(all.has('teams')).toBe(true);
    expect(all.has('hold')).toBe(true);
    expect(all.has('crate')).toBe(true);
    expect(all.has('throw')).toBe(true);
    expect(all.has('ride')).toBe(true);
    expect(all.has('eye')).toBe(true);
  });
});
