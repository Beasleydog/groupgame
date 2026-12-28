import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Button } from '../../src/game/entities/button.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { SinkPad } from '../../src/game/entities/sink-pad.ts';
import { eclipse } from '../../src/game/levels/eclipse.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { Dark } from '../../src/game/modifiers/dark.ts';
import { eclipseFinale, eclipsePhalanx, midnightKennels, starlightRicochet, umbraLeap } from '../../src/game/rooms/eclipse-rooms.ts';
import { checkpoint, defineLevel, exit, hatsOff, skillsOf, solverFor, start, type Room } from '../../src/game/rooms/index.ts';

const ECLIPSE_ROOMS: Record<string, () => Room> = {
  umbraLeap,
  starlightRicochet,
  eclipsePhalanx,
  midnightKennels,
  eclipseFinale,
};

function makeFixture(name: string) {
  const make = ECLIPSE_ROOMS[name];
  return defineLevel({
    id: name,
    name,
    hint: '',
    theme: THEMES.night,
    ability: 'grab',
    teams: true,
    modifiers: () => [new Dark()],
    rooms: () => (name === 'starlightRicochet' ? [start(), make(), hatsOff(), checkpoint(), exit()] : [start(), make(), checkpoint(), exit()]),
  });
}

function coast(name: string) {
  const def = makeFixture(name);
  const w = new World(def, 7), crew = new BotCrew(w, solverFor(def, 7));
  const end = w.level.marks['3/flag'] ?? w.level.marks['2/flag'] ?? w.level.marks['2/door'];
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

describe('eclipse rooms standalone (2-7p, 0 RESET)', () => {
  for (const name of Object.keys(ECLIPSE_ROOMS)) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} clears cleanly at %ip with 0 RESET`, (n) => {
      const def = makeFixture(name);
      const r = run(new World(def, n), solverFor(def, n), 160, 85);
      expect(r.won, `${name} n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('eclipse rooms coast resistance (two leaders and five passengers)', () => {
  it.each(Object.keys(ECLIPSE_ROOMS))('%s blocks or requires the passengers to contribute', (name) => {
    expect(coast(name)).toBe(false);
  }, 300_000);
});

describe('eclipse anti-cheat invariants', () => {
  it('umbraLeap toasts Moon on uncapped upward Orange Laser, requires SinkPad at 3p, and toasts unshielded Sun in Blue Laser', () => {
    // Uncapped upward Orange Laser toasts Moon crossing its column!
    const w = new World(makeFixture('umbraLeap'), 2);
    const capX = w.level.marks['1/cap'];
    w.players[0].body.x = capX - 160; // Sun NOT capping!
    w.players[1].body.x = capX - 36;
    runInputs(w, 0.4, (i) => (i === 1 ? { right: true } : {}));
    expect(w.lastDeath?.cause).toBe('got toasted');

    // Standing Sun on upward Orange Laser snuffs it out completely so Moon crosses overhead safely!
    const wc = new World(makeFixture('umbraLeap'), 2);
    const cCapX = wc.level.marks['1/cap'];
    wc.players[0].body.x = cCapX - 14;
    wc.players[1].body.x = cCapX - 42;
    runInputs(wc, 0.5, (i, t) => (i === 1 ? { right: true, jump: t < 20, jumpPressed: t === 0 } : {}));
    expect(wc.lastDeath).toBeNull();

    // At 3p, without SinkPad (`lunar`), MoonZone stays OFF
    const w3 = new World(makeFixture('umbraLeap'), 3);
    expect(w3.signals.test('1/lunar | 1/arch')).toBe(false);
    const pad = w3.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === '1/lunar')!;
    w3.players[0].body.x = pad.pad.cx - 14;
    runInputs(w3, 0.2, () => ({}));
    expect(w3.signals.test('1/lunar | 1/arch')).toBe(true);

    // Unshielded Sun walking into the 2.2t tunnel gets toasted by Horizontal Blue Moon Laser!
    const wt = new World(makeFixture('umbraLeap'), 2);
    const divX = wt.level.marks['1/div'];
    wt.players[1].body.x = divX - 100; // Moon NOT shielding!
    wt.players[0].body.x = divX + 60; // Sun inside tunnel
    runInputs(wt, 0.2, () => ({}));
    expect(wt.lastDeath?.cause).toBe('got toasted');
  });

  it('starlightRicochet requires Bumper 1 (Pad 1), Fire Hat for Bramble, and Bumper 2 (Pad 2)', () => {
    // Moon jumping into spike abyss with Pad 1 unpressed hits spikes!
    const w = new World(makeFixture('starlightRicochet'), 2);
    const pitX = w.level.marks['1/pit'];
    w.players[0].body.x = pitX - 120;
    w.players[1].body.x = pitX - 24;
    runInputs(w, 1.4, (i, t) => (i === 1 ? { right: true, jump: t < 18, jumpPressed: t === 0 } : {}));
    expect(w.lastDeath?.cause).toBe('sat on spikes');

    // Sun on Skywalk without Fire Hat cannot pass Bramble!
    const wb = new World(makeFixture('starlightRicochet'), 2);
    const bushX = wb.level.marks['1/bush'];
    const skyY = -5.4 * TILE;
    wb.players[0].body.x = bushX - 50;
    wb.players[0].body.y = skyY - 36;
    runInputs(wb, 0.8, (i) => (i === 0 ? { right: true } : {}));
    expect(wb.players[0].body.right).toBeLessThanOrEqual(bushX + 4);

    // Moon on Mid Moon Island with Pad 2 unpressed cannot reach Far Platform!
    const w2 = new World(makeFixture('starlightRicochet'), 2);
    const p2X = w2.level.marks['1/pit'];
    const midY = -2.4 * TILE;
    w2.players[0].body.x = p2X + 1.5 * TILE;
    w2.players[0].body.y = -5.4 * TILE - 36;
    w2.players[1].body.x = p2X + 8.0 * TILE;
    w2.players[1].body.y = midY - 36;
    runInputs(w2, 1.4, (i, t) => (i === 1 ? { right: true, jump: t < 18, jumpPressed: t === 0 } : {}));
    expect(w2.lastDeath?.cause).toBe('sat on spikes');
  });

  it('eclipsePhalanx toasts reversed order (Moon-front / Sun-back) on Rear Blue Laser and wakes Sleeping EvilLevi on jump', () => {
    // Reversed order: Moon in front, Sun in back crossing Arrival(in) -> Rear Blue Laser toasts Sun!
    const w = new World(makeFixture('eclipsePhalanx'), 2);
    const entryX = w.level.marks['1/entry'];
    w.players[0].body.x = entryX + 48; // Sun in BACK
    w.players[1].body.x = entryX + 110; // Moon in FRONT
    runInputs(w, 0.35, () => ({ right: true }));
    expect(w.lastDeath?.cause).toBe('got toasted');

    // Jumping beside Sleeping EvilLevi wakes him up!
    const wl = new World(makeFixture('eclipsePhalanx'), 2);
    const levi = wl.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    expect(levi.asleep).toBe(true);
    wl.players[0].body.x = levi.x - 16;
    wl.players[1].body.x = levi.x - 60;
    runInputs(wl, 0.25, (i, t) => (i === 0 ? { jump: t === 4, jumpPressed: t === 4 } : {}));
    expect(levi.asleep).toBe(false);
  });

  it('midnightKennels separates teams by lasers and requires simultaneous bot & top boops', () => {
    // Moon walking into Ground Arena gets toasted by Orange Sun Laser!
    const wm = new World(makeFixture('midnightKennels'), 2);
    const arenaX = wm.level.marks['1/arena'];
    wm.players[0].body.x = arenaX - 80;
    wm.players[1].body.x = arenaX + 10;
    runInputs(wm, 0.6, (i) => (i === 1 ? { right: true } : {}));
    expect(wm.lastDeath?.cause).toBe('got toasted');

    // Sun placed on Mezzanine gets toasted by Blue Moon Laser!
    const ws = new World(makeFixture('midnightKennels'), 2);
    const mezY = -5.4 * TILE;
    const sArenaX = ws.level.marks['1/arena'];
    ws.players[0].body.x = sArenaX + 10;
    ws.players[0].body.y = mezY - 36;
    ws.players[1].body.x = sArenaX - 80;
    runInputs(ws, 0.6, (i) => (i === 0 ? { right: true } : {}));
    expect(ws.lastDeath?.cause).toBe('got toasted');

    // GroundPad alone (`bot`) without SkyPad (`top`) does NOT open the gate!
    const wg = new World(makeFixture('midnightKennels'), 2);
    const botPad = wg.entities.find((e): e is Button => e instanceof Button && e.props.emits === '1/bot')!;
    const botDog = wg.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y) < 4)!;
    const gateX = wg.level.marks['1/gate'];
    const botGate = wg.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 8 && Math.abs(e.props.y + e.props.h) < 8)!;
    const startY = botGate.slab.y;
    botDog.x = botPad.props.x + botPad.width / 2;
    botDog.daze = 3.0;
    wg.players[0].body.x = botPad.props.x + 24;
    runInputs(wg, 0.3, () => ({}));
    expect(wg.signals.test('1/bot')).toBe(true);
    expect(wg.signals.test('1/top')).toBe(false);
    expect(botGate.slab.y).toBe(startY);
  });

  it('eclipseFinale enforces upward laser cap at 3p, Sun Laser Fence, and booped RC-Levi on SolarAltar', () => {
    // At 3p, uncapped upward Orange Laser toasts vaulting Moon!
    const w3 = new World(makeFixture('eclipseFinale'), 3);
    const capX = w3.level.marks['1/cap'];
    w3.players[0].body.x = capX - 180;
    w3.players[2].body.x = capX - 140;
    w3.players[1].body.x = capX - 30;
    runInputs(w3, 0.4, (i) => (i === 1 ? { right: true } : {}));
    expect(w3.lastDeath?.cause).toBe('got toasted');

    // Vertical Sun Laser Fence toasts Moon crossing left from Moon Shield Alcove into Solar Courtyard!
    const wf = new World(makeFixture('eclipseFinale'), 2);
    const fenceX = wf.level.marks['1/fence'];
    wf.players[0].body.x = fenceX - 120;
    wf.players[1].body.x = fenceX + 24;
    runInputs(wf, 0.5, (i) => (i === 1 ? { left: true } : {}));
    expect(wf.lastDeath?.cause).toBe('got toasted');

    // All Suns alone on SolarAltar (`need: sunCount + 2`) cannot latch `clear` without booped RC-Levi!
    const wa = new World(makeFixture('eclipseFinale'), 4);
    const altar = wa.entities.find((e): e is Button => e instanceof Button && e.props.emits === '1/clear')!;
    const dog = wa.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    dog.x = altar.props.x - 20;
    wa.players[0].body.x = altar.props.x + 20;
    wa.players[2].body.x = altar.props.x + 60;
    wa.players[1].body.x = wa.level.marks['1/moonShield'] - 14;
    wa.players[3].body.x = wa.level.marks['1/moonShield'] + 14;
    runInputs(wa, 0.3, () => ({}));
    expect(wa.signals.test('1/clear')).toBe(false);
  });
});

describe('eclipse full level (2-7p, 0 RESET) & skills curve', () => {
  it.each([2, 3, 4, 5, 6, 7])('eclipse clears cleanly at %ip with 0 RESET', (n) => {
    const r = run(new World(eclipse, n), solverFor(eclipse, n), 380, 90);
    expect(r.won, `eclipse n=${n} failed: ${r.log.join(' | ')}`).toBe(true);
    expect(r.resets, `eclipse n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
  }, 300_000);

  it('matches approved skills across all 5 puzzle rooms', () => {
    const all = skillsOf(eclipse);
    const puzzles = [all[3], all[5], all[11], all[14], all[18]];
    expect([...puzzles[0]].sort()).toEqual(['dark', 'hold', 'ride', 'teams']);
    expect([...puzzles[1]].sort()).toEqual(['dark', 'hat', 'hold', 'ride', 'teams']);
    expect([...puzzles[2]].sort()).toEqual(['dark', 'eye', 'teams']);
    expect([...puzzles[3]].sort()).toEqual(['dark', 'ride', 'teams']);
    expect([...puzzles[4]].sort()).toEqual(['dark', 'eye', 'hold', 'ride', 'teams']);
  });
});
