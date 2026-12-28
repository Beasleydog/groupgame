import { describe, expect, it } from 'vitest';
import { play, run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Gale } from '../../src/game/entities/gale.ts';
import { lerpN } from '../../src/game/level/scale.ts';
import { stoneCold } from '../../src/game/levels/stone-cold.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { chase, checkpoint, defineLevel, exit, solverFor, start, terrain, type Room } from '../../src/game/rooms/index.ts';
import { skillsOf } from '../../src/game/rooms/skills.ts';
import { divingBell, goingUnder, lastStand, totemKennel, turretCart } from '../../src/game/rooms/stone-cold-rooms.ts';

const SIZES = [2, 3, 4, 5, 6, 7] as const;

const roomLevel = (id: string, make: (n: number) => Room) =>
  defineLevel({
    id, name: id, hint: '', theme: THEMES.slate, ability: 'stone',
    rooms: (n) => [start(), make(n), checkpoint(), exit()],
  });

const stepFor = (w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) => {
  for (let t = 0; t < seconds * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
};

describe('stone-cold individual rooms (2-7 players)', () => {
  const rooms: [string, (n: number) => Room][] = [
    ['divingBell', () => divingBell()],
    ['turretCart', () => turretCart()],
    ['totemKennel', () => totemKennel()],
    ['goingUnder', () => goingUnder()],
    ['lastStand (under chase)', () => chase([terrain((b) => b.flat(6)), lastStand()], { speed: (n) => lerpN(n, 52, 46) })],
  ];

  for (const [name, make] of rooms) {
    it(`${name} clears cleanly for 2-7 players with 0 resets`, () => {
      const def = roomLevel(name, make);
      for (const n of SIZES) {
        const r = run(new World(def, n), solverFor(def, n), 180, 75);
        expect(r.won, `${name} n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
        expect(r.resets, `${name} n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('stone-cold full level & skills', () => {
  it('clears the full level for 2-7 players with 0 resets', () => {
    for (const n of SIZES) {
      const r = play(stoneCold, n, 300);
      expect(r.won, `stoneCold n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `stoneCold n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }
  }, 300_000);

  it('teaches stone cleanly without stealing dark and has 5 multi-skill puzzles', () => {
    const rooms = skillsOf(stoneCold, 4).filter((s) => s.size > 0);
    const all = new Set(rooms.flatMap((s) => [...s]));
    expect(all.has('stone')).toBe(true);
    expect(all.has('dark')).toBe(false);
    expect(all.has('ride')).toBe(true);
    expect(all.has('hold')).toBe(true);
    expect(all.has('crate')).toBe(true);
    expect(all.has('stack')).toBe(true);
    expect(all.has('wind')).toBe(true);
    expect(all.has('chase')).toBe(true);
    expect(rooms.filter((s) => s.size > 1).length).toBeGreaterThanOrEqual(5);
  });
});

describe('stone-cold anti-cheat checks', () => {
  it('divingBell floats non-stone players out of the Updraft well, seals Gate 1 without d1, and seals Gate 2 at 4p with only d1', () => {
    // 1) Non-stone player over Well 1 cannot sink to press d1
    const w2 = new World(roomLevel('divingBell', () => divingBell()), 2);
    const d1X = w2.level.marks['1/d1'], loftX = w2.level.marks['1/loft'];
    w2.players[0].body.x = d1X - 14;
    w2.players[1].body.x = d1X - 120;
    stepFor(w2, 1.5, () => ({}));
    expect(w2.signals.test('1/d1')).toBe(false);
    // Floating right into closed Gate 1 cannot enter the Sky Loft
    stepFor(w2, 1.2, (i) => (i === 0 ? { right: true } : {}));
    expect(w2.players[0].body.right).toBeLessThanOrEqual(loftX + 6);

    // 2) At 4p, holding ONLY d1 opens Gate 1 but Gate 2 (`d1 & d2 | done`) stays sealed!
    const w4 = new World(roomLevel('divingBell', () => divingBell()), 4);
    const d1X4 = w4.level.marks['1/d1'], d2X4 = w4.level.marks['1/d2'], loftX4 = w4.level.marks['1/loft'];
    const floor4 = w4.level.heights['1/stage'];
    w4.players[0].body.x = d1X4 - 14;
    w4.players[1].body.x = d2X4 - 14;
    w4.players[2].body.x = d1X4 - 90;
    w4.players[3].body.x = d1X4 - 130;
    // P0 holds Stone in Well 1 -> presses d1; P1 floats up Well 2 and tries to walk past Gate 2
    stepFor(w4, 1.0, (i) => (i === 0 ? { action: true } : {}));
    expect(w4.signals.test('1/d1')).toBe(true);
    expect(w4.signals.test('1/d2')).toBe(false);
    stepFor(w4, 1.8, (i) => (i === 0 ? { action: true } : i === 1 ? { right: true } : {}));
    expect(w4.players[1].body.bottom).toBeLessThanOrEqual(floor4 - 4.2 * 40 + 4);
    expect(w4.players[1].body.right).toBeLessThanOrEqual(loftX4 + 2.0 * 40 + 6);
  });

  it('turretCart toasts pushers when no Stone rider shields the floor - 31 laser and blocks solo floor jumps onto the 4.6t Sky Loft', () => {
    const w = new World(roomLevel('turretCart', () => turretCart()), 2);
    const crateX = w.level.marks['1/crate'], wallX = w.level.marks['1/wall'];
    const floor = w.level.heights['1/crate'];
    w.players[0].body.x = crateX - 32;
    w.players[1].body.x = crateX - 70;
    // Push the cart right WITHOUT a Stone Rider on top -> laser at floor - 31 fries P0!
    stepFor(w, 2.2, (i) => (i === 0 ? { right: true } : {}));
    expect(w.stats[0].deaths).toBeGreaterThan(0);

    // Solo jump from chimney floor cannot reach 4.6t (184px) Sky Loft
    const w2 = new World(roomLevel('turretCart', () => turretCart()), 2);
    w2.signals.emit('1/done');
    w2.players[0].body.x = wallX - 42;
    w2.players[1].body.x = crateX - 40;
    stepFor(w2, 0.2, () => ({}));
    let minBottom = floor;
    for (let t = 0; t < 45; t++) {
      w2.step(w2.players.map((_, i) => ({ ...NO_INPUT, ...(i === 0 ? { jump: t < 24, jumpPressed: t === 0, right: true } : {}) })));
      minBottom = Math.min(minBottom, w2.players[0].body.bottom);
    }
    expect(minBottom).toBeGreaterThan(floor - 4.6 * 40 + 20);
  });

  it('totemKennel requires a 2-high Stone Totem at 4p to block the upper laser and requires booping Evil Levi dizzy for need: n + 2', () => {
    // 1) At 4p, with ONLY Shield 1 (bottom laser blocked), jumping in the kennel hits upper Laser 2 (kennelY - 54)!
    const w4 = new World(roomLevel('totemKennel', () => totemKennel()), 4);
    const cliffX = w4.level.marks['1/cliff'], kennelY = w4.level.heights['1/done'];
    w4.players[0].body.x = cliffX + 2; w4.players[0].body.y = kennelY - 36;
    w4.players[1].body.x = cliffX + 90; w4.players[1].body.y = kennelY - 36;
    w4.players[2].body.x = cliffX - 50;
    w4.players[3].body.x = cliffX - 90;
    // Remove Evil Levi so death can ONLY come from Laser 2
    for (const e of w4.entities) if (e instanceof EvilLevi) e.state.gone = true;
    stepFor(w4, 0.15, (i) => (i === 0 ? { action: true } : {}));
    stepFor(w4, 0.6, (i, t) => (i === 0 ? { action: true } : i === 1 ? { jump: t < 16, jumpPressed: t === 0 } : {}));
    expect(w4.stats[1].deaths).toBeGreaterThan(0);

    // 2) All n players standing as Stone on the button while AWAKE Evil Levi (weight 1) drives over it cannot latch need: n + 2!
    const w2 = new World(roomLevel('totemKennel', () => totemKennel()), 2);
    const cliff2 = w2.level.marks['1/cliff'], kennelY2 = w2.level.heights['1/done'];
    w2.players[0].body.x = cliff2 + 2; w2.players[0].body.y = kennelY2 - 36;
    w2.players[1].body.x = cliff2 + 50; w2.players[1].body.y = kennelY2 - 36;
    const levi = w2.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    levi.x = cliff2 + 110;
    stepFor(w2, 0.4, () => ({ action: true }));
    expect(w2.signals.test('1/done')).toBe(false);
  });

  it('goingUnder impales non-stone divers on SinkPad spikes, keeps the Gale blowing after hoist, and shelters all 240px from mouth', () => {
    // 1) Non-stone Diver standing on SinkPad sinks into spikes and dies within 2 seconds
    const w = new World(roomLevel('goingUnder', () => goingUnder()), 2);
    const s1X = w.level.marks['1/s1'];
    w.players[0].body.x = s1X - 14;
    w.players[1].body.x = s1X - 80;
    stepFor(w, 2.0, () => ({}));
    expect(w.stats[0].deaths).toBeGreaterThan(0);

    // 2) After `hoist` latches, Gale is STILL blowing if nobody is on SinkPad, and Stone Runner at `mouth` shelters the entire 240px Gale!
    const w2 = new World(roomLevel('goingUnder', () => goingUnder()), 2);
    const galeStart = w2.level.marks['1/galeStart'], mouthX = w2.level.marks['1/mouth'];
    const gale = w2.entities.find((e): e is Gale => e instanceof Gale)!;
    w2.players[0].body.x = galeStart + 2;
    w2.players[1].body.x = mouthX - 14;
    // Without Stone at mouth, P0 gets blown backward out of the Gale even while walking right!
    stepFor(w2, 0.8, (i) => (i === 0 ? { right: true } : {}));
    expect(w2.players[0].body.x).toBeLessThanOrEqual(galeStart + 6);
    // With Stone Runner holding Stone at `mouth`, P0 at galeStart + 2 is sheltered!
    w2.players[0].body.x = galeStart + 2;
    w2.players[1].body.x = mouthX - 14;
    stepFor(w2, 0.2, (i) => (i === 1 ? { action: true } : {}));
    expect(gale.sheltered(w2, w2.players[0])).toBe(true);
  });

  it('lastStand blocks solo jumping Stage 1 6.4t spikes and toasts anyone dropping into Stage 2 without a Stone laser plug', () => {
    const w = new World(roomLevel('lastStand', () => lastStand()), 2);
    const s1Edge = w.level.marks['1/s1Edge'];
    w.players[0].body.x = s1Edge - 28;
    w.players[1].body.x = s1Edge - 80;
    stepFor(w, 1.0, (i, t) => (i === 0 ? { right: true, jump: t < 26, jumpPressed: t === 0 } : {}));
    expect(w.stats[0].deaths).toBeGreaterThan(0);

    // Stage 2: dropping off cliff without Stone plug toasts player with horizontal laser
    const w2 = new World(roomLevel('lastStand', () => lastStand()), 2);
    const s2Lip = w2.level.marks['1/s2Lip'], s1Y = w2.level.heights['1/s1'];
    w2.players[0].body.x = s2Lip - 20; w2.players[0].body.y = s1Y - 36;
    w2.players[1].body.x = s2Lip - 70; w2.players[1].body.y = s1Y - 36;
    stepFor(w2, 1.2, (i) => (i === 0 ? { right: true } : {}));
    expect(w2.stats[0].deaths).toBeGreaterThan(0);
  });
});
