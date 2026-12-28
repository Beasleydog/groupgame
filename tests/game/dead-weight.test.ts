import { describe, expect, it } from 'vitest';
import { run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Button } from '../../src/game/entities/button.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Hoist } from '../../src/game/entities/hoist.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { deadWeight } from '../../src/game/levels/dead-weight.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, skillsOf, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { dogHoist, dogScales, exactFare, thinIce } from '../../src/game/rooms/weight-rooms.ts';

const roomLevel = (id: string, make: () => Room) =>
  defineLevel({
    id, name: id, hint: '', theme: THEMES.moss, ability: 'grab',
    rooms: () => [start(), make(), checkpoint(), exit()],
  });

const step = (w: World, secs: number, of: (i: number, t: number) => Partial<Input> = () => ({})) => {
  let deaths = 0;
  for (let t = 0; t < secs * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
    deaths += w.drainEvents().filter((e) => e.type === 'death').length;
  }
  return deaths;
};

describe('dead-weight room solvers (2-7p)', () => {
  for (const [name, make] of [
    ['thinIce', thinIce],
    ['exactFare', exactFare],
    ['dogScales', dogScales],
    ['dogHoist', dogHoist],
  ] as const) {
    it(`${name} clears cleanly for 2-7 players with 0 resets`, () => {
      const def = roomLevel(name, make);
      for (const n of [2, 3, 4, 5, 6, 7]) {
        const res = run(new World(def, n), solverFor(def, n), 180, 75);
        expect(res.won, `${name} n=${n} stuck: ${res.log.join(' | ')}`).toBe(true);
        expect(res.resets, `${name} n=${n} resets: ${res.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('dead-weight skills and full campaign run', () => {
  it('preserves ration, debuts count, and has 5 multi-skill puzzles', () => {
    const sets = skillsOf(deadWeight, 4);
    const all = new Set(sets.flatMap((s) => [...s]));
    expect(all.has('count')).toBe(true);
    expect(all.has('ration')).toBe(true);
    expect(all.has('throw')).toBe(true);
    expect(all.has('ball')).toBe(true);
    expect(all.has('snack')).toBe(true);
    expect(all.has('eye')).toBe(true);
    expect(sets.filter((s) => s.size > 1).length).toBeGreaterThanOrEqual(5);

    // Exact skill check on each of the 4 new rooms.
    expect([...skillsOf(roomLevel('ti', thinIce), 4)[1]].sort()).toEqual(['count']);
    expect([...skillsOf(roomLevel('ef', exactFare), 4)[1]].sort()).toEqual(['count', 'ration', 'throw']);
    expect([...skillsOf(roomLevel('ds', dogScales), 4)[1]].sort()).toEqual(['ball', 'count']);
    expect([...skillsOf(roomLevel('dh', dogHoist), 4)[1]].sort()).toEqual(['ball', 'count']);
  });

  it('completes full dead-weight level for 2-7 players with 0 resets', () => {
    for (const n of [2, 3, 4, 5, 6, 7]) {
      const res = run(new World(deadWeight, n), solverFor(deadWeight, n), 500, 90);
      expect(res.won, `dead-weight n=${n} stuck: ${res.log.join(' | ')}`).toBe(true);
      expect(res.resets, `dead-weight n=${n} resets: ${res.log.join(' | ')}`).toBe(0);
    }
  }, 300_000);
});

describe('dead-weight anti-cheat and mechanics', () => {
  it('thinIce: overloading a scale drops the Toothed Overweight Slammer and crushes', () => {
    const w = new World(roomLevel('thinIce', thinIce), 2);
    const pad0 = w.level.marks['1/scale0'];
    // Put both players stationary on scale0 (need: 1) -> overload!
    w.players[0].body.x = pad0 - 20; w.players[0].body.y = -36;
    w.players[1].body.x = pad0 + 12; w.players[1].body.y = -36;
    const deaths = step(w, 1.5);
    expect(deaths).toBeGreaterThan(0);
  });

  it('thinIce: moving players are ignored by stop:true scales', () => {
    const w = new World(roomLevel('thinIce', thinIce), 2);
    const pad0 = w.level.marks['1/scale0'];
    const btn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === '1/scale0')!;
    w.players[0].body.x = pad0 - 14; w.players[0].body.y = -36;
    w.players[1].body.x = 80; w.players[1].body.y = -36;
    step(w, 0.1, (i) => (i === 0 ? { right: true } : {}));
    expect(btn.have).toBe(0);
    expect(btn.state.down).toBe(false);
  });

  it('exactFare: spending a second jump inside the Ration zone kills the jumper', () => {
    const w = new World(roomLevel('exactFare', exactFare), 2);
    const center = w.level.marks['1/center'];
    w.players[0].body.x = center - 24; w.players[0].body.y = -36;
    w.players[1].body.x = center + 16; w.players[1].body.y = -36;
    const deaths = step(w, 2.0, (i, t) =>
      i === 0 && t === 10 ? { jump: true, jumpPressed: true } :
      i === 1 && t === 30 ? { jump: true, jumpPressed: true } : {},
    );
    expect(deaths).toBeGreaterThan(0);
  });

  it('exactFare: jumping from outside the Ration zone cannot land on S0', () => {
    const w = new World(roomLevel('exactFare', exactFare), 2);
    const rationX = w.level.marks['1/ration'];
    const s0Y = -Math.round(2.1 * 40);
    w.players[0].body.x = rationX - 40; w.players[0].body.y = -36;
    w.players[1].body.x = rationX - 80; w.players[1].body.y = -36;
    step(w, 2.5, (i, t) => (i === 0 ? { right: true, jump: t < 24, jumpPressed: t === 0 } : {}));
    expect(w.players[0].body.bottom).toBeGreaterThan(s0Y);
  });

  it('dogScales: overloading a scale drops the Toothed Overweight Slammer and crushes', () => {
    const w = new World(roomLevel('dogScales', dogScales), 3);
    const s1 = w.level.marks['1/s1']; // need: 2 at 3p
    w.players.forEach((p, i) => { p.body.x = s1 - 36 + i * 32; p.body.y = -36; });
    const deaths = step(w, 1.5);
    expect(deaths).toBeGreaterThan(0);
  });

  it('dogScales: awake Evil Levi (weight 1) is not enough to open the gate without booping him dizzy', () => {
    const w = new World(roomLevel('dogScales', dogScales), 2);
    const s0 = w.level.marks['1/s0'], s1 = w.level.marks['1/s1'], gateX = w.level.marks['1/gate'];
    const dog = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    const gate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 12)!;
    dog.x = s0; dog.daze = 0;
    w.players[0].body.x = s1 - 22; w.players[0].body.y = -36;
    w.players[1].body.x = s1 + 10; w.players[1].body.y = -36;
    step(w, 0.3);
    expect(gate.state.gone).toBe(false);
  });

  it('dogHoist: overloading the plate lifts riders into the Overload Ceiling Laser', () => {
    const w = new World(roomLevel('dogHoist', dogHoist), 3);
    const plate = w.level.marks['1/plate'], deck = w.level.marks['1/deck'];
    const dog = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    // At 3p: riders=1, crew=2, target=4. Put 2 crew + booped dog (2) + wait -> no, put 3 players?
    // Use 4p: riders=2, crew=2, target=4. Put 3 players + booped dog (=5 > 4) while 1 rider is on deck!
    const w4 = new World(roomLevel('dogHoist', dogHoist), 4);
    const plate4 = w4.level.marks['1/plate'], deck4 = w4.level.marks['1/deck'];
    const dog4 = w4.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    dog4.x = plate4; dog4.daze = 10;
    w4.players[0].body.x = plate4 - 50; w4.players[0].body.y = -36;
    w4.players[1].body.x = plate4 - 18; w4.players[1].body.y = -36;
    w4.players[2].body.x = plate4 + 28; w4.players[2].body.y = -36;
    w4.players[3].body.x = deck4 - 14; w4.players[3].body.y = -36;
    expect(plate).toBeDefined(); expect(deck).toBeDefined(); expect(dog).toBeDefined();
    const deaths = step(w4, 3.0);
    expect(deaths).toBeGreaterThan(0);
  });

  it('dogHoist: crew alone without booped Evil Levi cannot reach the upper ledge', () => {
    const w = new World(roomLevel('dogHoist', dogHoist), 2);
    const plate = w.level.marks['1/plate'], deck = w.level.marks['1/deck'];
    const dog = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    const hoist = w.entities.find((e): e is Hoist => e instanceof Hoist)!;
    // Move dog off the plate; put 1 crew on plate and 1 rider on deck.
    dog.x = plate - 80; dog.daze = 10;
    w.players[0].body.x = plate - 14; w.players[0].body.y = -36;
    w.players[1].body.x = deck - 14; w.players[1].body.y = -36;
    step(w, 2.5);
    // At 2p, target=3 (y = -168), crew alone only reaches floor 1 (y = -57).
    expect(hoist.deck.y).toBeGreaterThan(-120);
    expect(w.signals.test('1/exact')).toBe(false);
  });
});
