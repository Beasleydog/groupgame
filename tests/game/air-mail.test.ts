import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { play, run } from '../../src/game/bots/play.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { airMail } from '../../src/game/levels/air-mail.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { airSort, expressPost, ghostMail, returnToSender, safetyNet } from '../../src/game/rooms/air-mail-rooms.ts';
import { checkpoint, defineLevel, exit, hatsOff, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { skillsOf } from '../../src/game/rooms/skills.ts';

const SIZES = [2, 3, 4, 5, 6, 7] as const;

const ROOMS: Record<string, { make: () => Room; post?: Room[] }> = {
  ghostMail: { make: ghostMail },
  airSort: { make: airSort, post: [hatsOff()] },
  returnToSender: { make: returnToSender },
  safetyNet: { make: safetyNet },
  expressPost: { make: expressPost },
};

const roomLevel = (id: string) => {
  const { make, post = [] } = ROOMS[id];
  return defineLevel({
    id, name: id, hint: '', theme: THEMES.candy, ability: 'grab', teams: true,
    rooms: () => [start(), make(), ...post, checkpoint(), exit()],
  });
};

const stepFor = (w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) => {
  for (let t = 0; t < Math.round(seconds * 60); t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
};

function coast(name: string) {
  const def = roomLevel(name);
  const w = new World(def, 7), crew = new BotCrew(w, solverFor(def, 7));
  const end = w.level.marks['2/flag'] ?? w.level.marks['3/flag'] ?? w.level.marks['2/door'] ?? w.level.marks['3/door'];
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

describe('air-mail standalone rooms (2-7p, 0 RESET)', () => {
  for (const name of Object.keys(ROOMS)) {
    it.each([...SIZES])(`${name} clears cleanly at %ip with 0 RESET`, (n) => {
      const def = roomLevel(name);
      const r = run(new World(def, n), solverFor(def, n), 180, 75);
      expect(r.won, `${name} n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('air-mail coast checks (two leaders and five passengers)', () => {
  it.each(Object.keys(ROOMS))('%s blocks or requires passengers to contribute', (name) => {
    expect(coast(name)).toBe(false);
  }, 300_000);
});

describe('air-mail full level & skills', () => {
  it.each([...SIZES])('clears full air-mail at %ip with 0 RESET', (n) => {
    const r = play(airMail, n, 360);
    expect(r.won, `airMail n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
    expect(r.resets, `airMail n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
  }, 300_000);

  it('preserves all required skills and has 5 multi-skill puzzles', () => {
    const rooms = skillsOf(airMail, 4).filter((s) => s.size > 0);
    const all = new Set(rooms.flatMap((s) => [...s]));
    for (const req of ['bomb', 'cannon', 'teams', 'hat', 'ball', 'throw', 'hold', 'wind', 'ride', 'crate', 'dark'] as const) {
      expect(all.has(req), `missing required skill: ${req}`).toBe(true);
    }
    expect(rooms.filter((s) => s.size > 1).length).toBeGreaterThanOrEqual(5);
  });
});

describe('air-mail anti-cheat checks', () => {
  it('ghostMail: unboosted throw and solo Tailwind Moon jump both fall short, and Suns cannot pass Sun Wall', () => {
    // 1) Throw with Tailwind OFF falls short of Far Bank
    const w1 = new World(roomLevel('ghostMail'), 2);
    const edge = w1.level.marks['1/edge'], far = w1.level.marks['1/far'];
    w1.players[0].body.x = edge - 50;
    w1.players[1].body.x = edge - 24;
    stepFor(w1, 0.12, () => ({}));
    expect(w1.signals.test('1/jet')).toBe(false);
    stepFor(w1, 0.05, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    stepFor(w1, 0.08, (i) => (i === 0 ? { right: true } : {}));
    stepFor(w1, 1.5, (i, t) => (i === 0 ? { action: t === 0, actionPressed: t === 0 } : { right: true }));
    expect(w1.signals.test('1/open')).toBe(false);
    expect(w1.players[1].present && w1.players[1].body.cx >= far).toBe(false);

    // 2) Solo Moon jump from edge even with Tailwind ON falls short of Far Bank
    const w2 = new World(roomLevel('ghostMail'), 2);
    const jet = w2.level.marks['1/jet'];
    w2.players[0].body.x = jet - 14;
    w2.players[1].body.x = edge - 28;
    stepFor(w2, 0.15, () => ({}));
    expect(w2.signals.test('1/jet')).toBe(true);
    stepFor(w2, 1.5, (i, t) => (i === 1 ? { right: true, jump: t < 28, jumpPressed: t === 0 } : {}));
    expect(w2.signals.test('1/open')).toBe(false);
    expect(w2.players[1].present && w2.players[1].body.cx >= far).toBe(false);

    // 3) Sun cannot pass the Sun Wall (TeamBlock(0))
    const w3 = new World(roomLevel('ghostMail'), 2);
    w3.players[0].body.x = edge - 44;
    w3.players[1].body.x = edge - 120;
    stepFor(w3, 1.2, (i, t) => (i === 0 ? { right: true, jump: t % 30 < 20, jumpPressed: t % 30 === 0 } : {}));
    expect(w3.players[0].body.right).toBeLessThanOrEqual(edge + 2);
  });

  it('airSort: Sun Grate blocks Suns, Moon Grate blocks Moons, and Suns alone cannot open Lid without booped Evil Levi', () => {
    const w = new World(roomLevel('airSort'), 4);
    const westShaft = w.level.marks['1/westShaft'], eastShaft = w.level.marks['1/eastShaft'];
    const deckY = w.level.heights['1/westShaft'] - 5.6 * TILE;
    // Put Sun (slot 0) in West Updraft and Moon (slot 1) in East Updraft
    w.players[0].body.x = westShaft - 14;
    w.players[1].body.x = eastShaft - 14;
    w.players[2].body.x = westShaft - 120;
    w.players[3].body.x = westShaft - 160;
    stepFor(w, 2.0, () => ({}));
    expect(w.players[0].body.bottom).toBeGreaterThan(deckY + 40);
    expect(w.players[1].body.bottom).toBeGreaterThan(deckY + 40);

    // All Suns on East Lid Button with Evil Levi gone cannot trigger `lid`
    const w2 = new World(roomLevel('airSort'), 4);
    const lidX = w2.level.marks['1/lid'];
    for (const e of w2.entities) if (e instanceof EvilLevi) e.state.gone = true;
    w2.players[0].body.x = lidX - 24; w2.players[0].body.y = deckY - 36;
    w2.players[2].body.x = lidX + 4; w2.players[2].body.y = deckY - 36;
    stepFor(w2, 0.3, () => ({}));
    expect(w2.signals.test('1/lid')).toBe(false);
  });

  it('returnToSender: Evil Levi alone never latches fetch, and pressing head + tail cancels sky wind', () => {
    const w = new World(roomLevel('returnToSender'), 3);
    const headX = w.level.marks['1/head'], tailX = w.level.marks['1/tail'], ballX = w.level.marks['1/ball'];
    w.players[0].body.x = headX - 14;
    w.players[1].body.x = tailX - 14;
    w.players[2].body.x = ballX - 90;
    stepFor(w, 3.0, () => ({}));
    // RC-Car Evil Levi patrolling alone must never trigger `fetch`
    expect(w.signals.test('1/fetch')).toBe(false);
    // Both wind buttons pressed => `head & !tail` and `tail & !head` are both false!
    expect(w.signals.test('1/head & !1/tail')).toBe(false);
    expect(w.signals.test('1/tail & !1/head')).toBe(false);
  });

  it('safetyNet: Moon falls through Sun-Only Bridge and Moon piggybacking on Sun is blocked by Moon Hurdle', () => {
    const w1 = new World(roomLevel('safetyNet'), 2);
    const edge = w1.level.marks['1/edge'];
    w1.players[0].body.x = edge - 90;
    w1.players[1].body.x = edge - 10;
    stepFor(w1, 1.5, (i) => (i === 1 ? { right: true } : {}));
    expect(w1.players[1].dead || w1.players[1].body.y > 40).toBe(true);

    // Moon riding on Sun's head across Sun-Only Bridge gets stopped by Hurdle 1 (-1.65t TeamBlock(1))
    const w2 = new World(roomLevel('safetyNet'), 2);
    const h0 = w2.level.marks['1/h0'];
    w2.players[0].body.x = edge + 16; w2.players[0].body.y = -36;
    w2.players[1].body.x = edge + 16; w2.players[1].body.y = -72;
    stepFor(w2, 1.4, (i) => (i === 0 ? { right: true } : {}));
    expect(w2.players[1].present && w2.players[1].body.cx > h0 + 16).toBe(false);
  });

  it('expressPost: solo jump fails at 2p & 4p, and unboosted Pit 2 throw fails without SinkPad', () => {
    // 1) 2p solo jump from edge1 cannot reach +2.4t Sky Mailbox
    const w2 = new World(roomLevel('expressPost'), 2);
    const edge1 = w2.level.marks['1/edge1'], far = w2.level.marks['1/far'];
    w2.players[0].body.x = edge1 - 36;
    w2.players[1].body.x = edge1 - 120;
    stepFor(w2, 0.1, () => ({}));
    stepFor(w2, 1.8, (i, t) => (i === 0 ? { right: true, jump: t >= 4 && t < 32, jumpPressed: t === 4 } : {}));
    expect(w2.players[0].present && w2.players[0].body.cx >= far).toBe(false);

    // 2) 4p solo jump from edge1 cannot clear 5.0t Pit 1
    const w4a = new World(roomLevel('expressPost'), 4);
    const e1 = w4a.level.marks['1/edge1'], island = w4a.level.marks['1/island'];
    w4a.players[0].body.x = e1 - 36;
    for (let i = 1; i < 4; i++) w4a.players[i].body.x = e1 - 120 - i * 32;
    stepFor(w4a, 0.1, () => ({}));
    stepFor(w4a, 1.5, (i, t) => (i === 0 ? { right: true, jump: t >= 4 && t < 32, jumpPressed: t === 4 } : {}));
    expect(w4a.players[0].present && w4a.players[0].body.cx >= island).toBe(false);

    // 3) 4p unboosted throw from Relay Island (SinkPad OFF) falls short of +2.4t Sky Mailbox
    const w4b = new World(roomLevel('expressPost'), 4);
    const edge2 = w4b.level.marks['1/edge2'], far4 = w4b.level.marks['1/far'];
    w4b.players[0].body.x = edge2 - 56;
    w4b.players[1].body.x = edge2 - 28;
    w4b.players[2].body.x = e1 - 120;
    w4b.players[3].body.x = e1 - 160;
    stepFor(w4b, 0.1, () => ({}));
    stepFor(w4b, 0.05, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    stepFor(w4b, 0.08, (i) => (i === 0 ? { right: true } : {}));
    stepFor(w4b, 1.5, (i, t) => (i === 0 ? { action: t === 0, actionPressed: t === 0 } : i === 1 ? { right: true } : {}));
    expect(w4b.players[1].present && w4b.players[1].body.cx >= far4 && w4b.players[1].body.bottom <= -80).toBe(false);
  });
});
