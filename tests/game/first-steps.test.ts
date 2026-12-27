import { describe, expect, it } from 'vitest';
import { World } from '../../src/game/core/world.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { PairDoor } from '../../src/game/entities/pair-door.ts';
import { fixture } from './lab.ts';

describe('the door for two', () => {
  const at = (n: number) => {
    const w = new World(fixture('lastPassenger'), n), door = w.entities.find((e): e is PairDoor => e instanceof PairDoor)!;
    const put = (i: number, x: number, up = 0) => { const b = w.players[i].body; b.x = x; b.y = door.props.y - b.h - up; };
    const step = (s: number, of: (t: number) => Partial<Input>[]) => { for (let t = 0; t < s * 60; t++) w.step(of(t).map((i) => ({ ...NO_INPUT, ...i }))); };
    return { w, door, put, step, right: door.slab.right };
  };
  const hop = (t: number) => ({ right: true, jump: t % 40 < 20, jumpPressed: t % 40 === 0 });
  it('stops people on their own, and people standing on heads', () => {
    const { w, door, put, step } = at(3);
    put(0, door.slab.x - 40); put(1, door.slab.x - 40, 36); put(2, door.slab.x - 80);
    step(6, (t) => [hop(t), hop(t + 13), hop(t + 27)]);
    expect(w.players.every((p) => p.body.right <= door.slab.x)).toBe(true);
  });
  it('stops somebody thrown at it', () => {
    const { w, door, put, step } = at(2);
    put(0, door.slab.x - 120); put(1, door.slab.x - 88);
    step(0.2, () => [{ right: true }, {}]);
    step(2, (t) => [{ action: t % 30 < 2, actionPressed: t % 30 === 0 }, { right: true }]);
    expect(w.players[1].body.right).toBeLessThanOrEqual(door.slab.x);
  });
  it('lets anybody back, and shuts behind them', () => {
    const { w, door, put, step, right } = at(3);
    put(0, right + 60); put(1, 200); put(2, 260);
    step(2, () => [{ left: true }, {}, {}]);
    expect(w.players[0].body.right).toBeLessThan(door.slab.x);
    step(2, () => [{ right: true }, {}, {}]);
    expect(w.players[0].body.right).toBeLessThanOrEqual(door.slab.x);
  });
  it('keeps the way on shut until the last one is through', () => {
    const { w, put, step, right } = at(3);
    put(0, 300); put(1, right + 60); put(2, right + 100);
    step(5, () => [{}, { right: true }, { right: true }]);
    expect(Math.max(...w.players.map((p) => p.body.right))).toBeLessThanOrEqual(w.level.marks['1/gate']);
  });
});

describe('the soft pit', () => {
  const at = (n: number) => { const w = new World(fixture('softGap'), n), edge = w.level.marks['1/edge']; return { w, edge, far: edge + 6.6 * 40 }; };
  const go = (w: World, s: number, of: (i: number, t: number) => Partial<Input>) => {
    let best = -Infinity, deaths = 0;
    for (let t = 0; t < s * 60; t++) { w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) }))); deaths += w.drainEvents().filter((e) => e.type === 'death').length; best = Math.max(best, ...w.players.map((p) => p.body.bottom <= 0 ? p.body.right : -Infinity)); }
    return { best, deaths };
  };
  it('hurts nobody, and nobody can jump out of the far side', () => {
    for (const beat of [7, 12, 17, 22, 29, 36]) {
      const { w, far } = at(2), r = go(w, 12, (i, t) => ({ right: true, jump: (t + i * beat) % 44 < 24, jumpPressed: (t + i * beat) % 44 === 0 }));
      expect(r.deaths).toBe(0); expect(r.best, `beat ${beat}`).toBeLessThan(far);
    }
  });
  it('lets everybody climb back out', () => {
    const { w, edge } = at(3);
    w.players.forEach((p, i) => { p.body.x = edge + 110 + i * 40; p.body.y = 240 - 36; });
    go(w, 8, (i, t) => ({ left: true, jump: (t + i * 9) % 44 < 24, jumpPressed: (t + i * 9) % 44 === 0 }));
    expect(w.players.every((p) => p.body.bottom <= 0 && p.body.right < edge)).toBe(true);
  });
  it('brings up whoever is still down there', () => {
    const { w, edge, far } = at(3);
    [edge + 10, edge + 150].forEach((x, i) => { w.players[i].body.x = x; w.players[i].body.y = 0; });
    w.players[2].body.x = w.level.marks['1/over'] - 14; w.players[2].body.y = -36;
    const r = go(w, 4, () => ({}));
    expect(r.deaths).toBe(0); expect(w.players.map((p) => p.body.bottom)).toEqual([0, 0, 0]); expect(far).toBeGreaterThan(edge);
  });
});

describe('the red carpet', () => {
  const at = (n: number) => {
    const w = new World(fixture('redCarpet'), n);
    const edge = w.level.marks['1/edge'], gate = w.level.marks['1/gate'];
    const step = (s: number, of: (i: number, t: number) => Partial<Input>) => {
      for (let t = 0; t < s * 60; t++) w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
    };
    return { w, edge, gate, step };
  };
  it('slams shut if somebody walks across it and waits at the gate', () => {
    const { w, edge, gate, step } = at(2);
    w.players[0].body.x = edge - 40; w.players[1].body.x = edge - 80;
    step(2, (i) => (i === 0 ? { right: true } : {}));
    step(2, () => ({}));
    step(2, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.right).toBeLessThanOrEqual(gate);
  });
  it('stops a solo jump and a jump-and-dash from the edge', () => {
    for (const lead of [0, 6, 12, 18, 24]) {
      const { w, edge, gate, step } = at(2);
      w.players[0].body.x = edge - 60 - lead; w.players[1].body.x = edge - 140;
      step(4, (i, t) => (i === 0 ? { right: true, jump: t >= 8 && t < 34, jumpPressed: t === 8 } : {}));
      expect(w.players[0].body.right, `lead ${lead}`).toBeLessThanOrEqual(gate);
    }
  });
  it('stops a stacked jump under the roof from clearing the red floor', () => {
    const { w, edge, gate, step } = at(4);
    w.players.forEach((p, i) => { p.body.x = edge - 30; p.body.y = -36 * (i + 1); });
    step(0.2, () => ({}));
    step(3, (i, t) => (i === 3 ? { right: true, jump: t < 30, jumpPressed: t === 0 } : {}));
    expect(w.players[3].body.right).toBeLessThanOrEqual(gate);
  });
  it('stops a 7-player tower outside the roof from clearing the red floor', () => {
    const { w, edge, gate, step } = at(7);
    w.players.forEach((p, i) => { p.body.x = edge - 135; p.body.y = -36 * (i + 1); });
    step(0.2, () => ({}));
    step(3, (i, t) => (i === 6 ? { right: true, jump: t < 30, jumpPressed: t === 0 } : {}));
    expect(w.players[6].body.right).toBeLessThanOrEqual(gate);
  });
});

describe('the airlock', () => {
  const at = (n: number) => {
    const w = new World(fixture('airlock'), n), door = w.entities.find((e): e is PairDoor => e instanceof PairDoor)!;
    const mid = w.level.marks['1/mid'];
    const step = (s: number, of: (i: number, t: number) => Partial<Input>) => {
      for (let t = 0; t < s * 60; t++) w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
    };
    return { w, door, mid, step };
  };
  it('shuts the airlock gate before a carrier can dash or throw straight through from the button', () => {
    const { w, door, mid, step } = at(2);
    const hold = w.level.marks['1/hold'];
    w.players[0].body.x = hold - 14; w.players[1].body.x = hold + 12;
    step(0.5, () => ({}));
    // Pick up passenger on the button and sprint through PairDoor, then throw inside the chamber.
    step(0.05, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    step(2, (i) => (i === 0 ? { right: true, action: w.players[0].body.x > door.slab.right + 4, actionPressed: w.players[0].body.x > door.slab.right + 4 && !!w.players[0].holding } : { right: true }));
    expect(Math.max(...w.players.map((p) => p.body.right))).toBeLessThanOrEqual(mid);
  });
  it('keeps the exit gate shut if an even group leaves the last holder behind the PairDoor', () => {
    const { w, door, mid, step } = at(4);
    w.players[0].body.x = door.slab.x - 50;
    for (let i = 1; i < 4; i++) w.players[i].body.x = mid + 60 + i * 36;
    step(3, (i) => (i > 0 ? { right: true } : {}));
    expect(Math.max(...w.players.map((p) => p.body.right))).toBeLessThanOrEqual(w.level.marks['1/gate']);
  });
});

describe('stand on me puzzles', () => {
  const runInputs = (w: World, s: number, of: (i: number, t: number) => Partial<Input>) => {
    for (let t = 0; t < s * 60; t++) w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  };
  it('skylight stops a solo jump and a floor throw from reaching the attic', () => {
    const w = new World(fixture('skylight'), 2);
    const hole = w.level.marks['1/hole0'];
    w.players[0].body.x = hole - 26; w.players[1].body.x = hole - 2;
    runInputs(w, 0.2, () => ({}));
    // Solo jump under chimney
    runInputs(w, 1.5, (i, t) => (i === 1 ? { jump: t < 25, jumpPressed: t === 0, right: t > 10 } : {}));
    expect(w.players[1].body.bottom).toBeGreaterThan(-120);
    // Floor grab + throw inside chimney
    w.players[0].body.x = hole - 26; w.players[1].body.x = hole - 4;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 0.1, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    runInputs(w, 1.5, (i, t) => (i === 0 ? { right: true, action: t === 5, actionPressed: t === 5 } : { right: true }));
    expect(w.players[1].body.bottom).toBeGreaterThan(-120);
  });
  it('standingRoom blocks side-by-side overcrowding without stacking at 4 players', () => {
    const w = new World(fixture('standingRoom'), 4);
    const pad = w.level.marks['1/pad'];
    // Try squeezing 3 players side-by-side on the 72px white pad: at least one must spill onto red.
    w.players[0].body.x = pad - 42; w.players[1].body.x = pad - 14; w.players[2].body.x = pad + 14; w.players[3].body.x = pad - 140;
    runInputs(w, 0.5, () => ({}));
    expect(w.signals.test('1/pad & !1/red')).toBe(false);
  });
  it('curbService prevents a carrier from jumping up the 50px curb while carrying', () => {
    const w = new World(fixture('curbService'), 2);
    const curb = w.level.marks['1/curb'];
    w.players[0].body.x = curb - 60; w.players[1].body.x = curb - 32;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 0.1, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    runInputs(w, 1.5, (i, t) => (i === 0 ? { right: true, jump: t % 30 < 20, jumpPressed: t % 30 === 0 } : {}));
    expect(w.players[0].body.right).toBeLessThanOrEqual(curb + 2);
  });
});

describe('on three puzzles', () => {
  const runInputs = (w: World, s: number, of: (i: number, t: number) => Partial<Input>) => {
    for (let t = 0; t < s * 60; t++) w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  };
  it('airTraffic blocks a throw if the near bank stays grounded', () => {
    const w = new World(fixture('airTraffic'), 2);
    const edge = w.level.marks['1/edge'], gate = w.level.marks['1/gate'];
    w.players[0].body.x = edge - 60; w.players[1].body.x = edge - 32;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 0.1, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    runInputs(w, 0.1, (i) => (i === 0 ? { right: true } : {}));
    runInputs(w, 1.2, (i, t) => (i === 0 ? { action: t === 0, actionPressed: t === 0 } : { right: true }));
    expect(w.players[1].body.right).toBeLessThanOrEqual(gate);
  });
  it('popTheLid stays shut if the base stays grounded while the climber jumps', () => {
    const w = new World(fixture('popTheLid'), 2);
    const hole = w.level.marks['1/hole'];
    w.players[0].body.x = hole - 14; w.players[1].body.x = hole - 14; w.players[1].body.y = -72;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 1.2, (i, t) => (i === 1 ? { jump: t < 25, jumpPressed: t === 0, right: t > 8 } : {}));
    expect(w.players[1].body.bottom).toBeGreaterThan(-120);
  });
  it('goodBoy cannot be opened by the players alone without Evil Levi', () => {
    const w = new World(fixture('goodBoy'), 2);
    const p0 = w.level.marks['1/p0'];
    w.players[0].body.x = p0 - 20; w.players[1].body.x = p0 + 10;
    runInputs(w, 0.4, () => ({}));
    expect(w.signals.test('1/p0')).toBe(false);
  });
});

describe('heave ho puzzles', () => {
  const runInputs = (w: World, s: number, of: (i: number, t: number) => Partial<Input>) => {
    for (let t = 0; t < s * 60; t++) w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  };
  it('movingDay stops a 4-player human tower from reaching Loft A without the Trampoline Crate', () => {
    const w = new World(fixture('movingDay'), 4);
    const padA = w.level.marks['1/a'];
    w.players.forEach((p, i) => { p.body.x = padA - 120; p.body.y = -36 * (i + 1); });
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 1.5, (i, t) => (i === 3 ? { right: true, jump: t < 25, jumpPressed: t === 0 } : {}));
    expect(w.players[3].body.bottom).toBeGreaterThan(-210);
  });
  it('skyHook blocks a floor jump-kick from reaching the 6.5t hoop without the Trampoline Crate', () => {
    const w = new World(fixture('skyHook'), 2);
    const ballX = w.level.marks['1/ball'];
    w.players[0].body.x = ballX - 42; w.players[1].body.x = ballX - 90;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 2.5, (i, t) => (i === 0 ? { right: t < 20, jump: t >= 6 && t < 20, jumpPressed: t === 6, action: t === 8, actionPressed: t === 8 } : {}));
    expect(w.signals.test('1/in1')).toBe(false);
  });
});

describe('hold the door puzzles', () => {
  const runInputs = (w: World, s: number, of: (i: number, t: number) => Partial<Input>) => {
    for (let t = 0; t < s * 60; t++) w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  };
  it('doorstop slams shut before the holder can sprint from the button under the crusher', () => {
    const w = new World(fixture('doorstop'), 2);
    const hold = w.level.marks['1/hold'], gate = w.level.marks['1/gate'];
    w.players[0].body.x = hold - 14; w.players[1].body.x = hold - 60;
    runInputs(w, 0.6, () => ({}));
    runInputs(w, 2, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.right).toBeLessThanOrEqual(gate + 88);
  });
  it('doorstop stops a solo jump from reaching the 3.2t crate grate', () => {
    const w = new World(fixture('doorstop'), 2);
    const grate = w.level.marks['1/grate'];
    w.players[0].body.x = grate - 28; w.players[1].body.x = grate - 80;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 1.4, (i, t) => (i === 0 ? { right: true, jump: t < 25, jumpPressed: t === 0 } : {}));
    expect(w.players[0].body.bottom).toBeGreaterThan(-120);
  });
  it('hotSeat blocks a solo jump and low-ceiling throw from crossing the 6.2t pit without the bridge', () => {
    const w = new World(fixture('hotSeat'), 2);
    const bridge = w.level.marks['1/bridge'];
    w.players[0].body.x = bridge - 56; w.players[1].body.x = bridge - 28;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 0.1, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    runInputs(w, 1.5, (i, t) => (i === 0 ? { right: true, action: t === 4, actionPressed: t === 4 } : { right: true }));
    expect(w.players[1].present && w.players[1].body.bottom <= 0 ? w.players[1].body.right : 0).toBeLessThan(bridge + 6.2 * 40);
  });
  it('badDog keeps Gate B locked even if players ignore the Trap Pen and walk straight to the crawlspace', () => {
    const w = new World(fixture('badDog'), 2);
    const crawl = w.level.marks['1/crawl'], gateB = w.level.marks['1/gateB'];
    w.players[0].body.x = crawl - 20; w.players[0].body.y = 96 - 36;
    w.players[1].body.x = crawl - 54; w.players[1].body.y = 96 - 36;
    runInputs(w, 2.5, () => ({ right: true }));
    expect(w.players.every((p) => p.body.right <= gateB + 4)).toBe(true);
  });
});

describe('going up puzzles', () => {
  const runInputs = (w: World, s: number, of: (i: number, t: number) => Partial<Input>) => {
    for (let t = 0; t < s * 60; t++) w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  };
  it('skyLeapfrog blocks a 4-player tower in Shaft 1 when Ground Pad A is unpressed', () => {
    const w = new World(fixture('skyLeapfrog'), 4);
    const s1 = w.level.marks['1/s1'];
    w.players.forEach((p, i) => { p.body.x = s1 - 14; p.body.y = -36 * (i + 1); });
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 1.5, (i, t) => (i === 3 ? { jump: t < 25, jumpPressed: t === 0, right: t > 6 } : {}));
    expect(w.players[3].body.bottom).toBeGreaterThan(-210);
  });
  it('skyAlleyOop blocks a floor kick and jump-kick from clearing the 5t Barrier Wall without Fan 1', () => {
    const w = new World(fixture('skyAlleyOop'), 2);
    const ballX = w.level.marks['1/ball'];
    w.players[0].body.x = ballX - 42; w.players[1].body.x = ballX - 180;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 2.2, (i, t) => (i === 0 ? { right: t < 16, jump: t >= 4 && t < 18, jumpPressed: t === 4, action: t === 6, actionPressed: t === 6 } : {}));
    expect(w.signals.test('1/in1')).toBe(false);
  });
  it('skyAlleyOop at 4p cannot reach Hoop 2 with Fan 1 alone (Fan 2 OFF)', () => {
    const w = new World(fixture('skyAlleyOop'), 4);
    const s0 = w.level.marks['1/s0'], ballX = w.level.marks['1/ball'];
    w.players[0].body.x = s0 - 14;
    w.players[1].body.x = ballX - 42;
    w.players[2].body.x = s0 - 90;
    w.players[3].body.x = s0 - 130;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 2.5, (i, t) => (i === 1 ? { action: t === 2, actionPressed: t === 2 } : {}));
    expect(w.signals.test('1/in1')).toBe(true);
    expect(w.signals.test('1/in2')).toBe(false);
  });
  it('topDog blocks a 4-player floor tower from reaching the 5.5t Sky Penthouse without the Trampoline Crate', () => {
    const w = new World(fixture('topDog'), 4);
    const p0 = w.level.marks['1/p0'];
    w.players.forEach((p, i) => { p.body.x = p0 - 120; p.body.y = -36 * (i + 1); });
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 1.5, (i, t) => (i === 3 ? { right: true, jump: t < 25, jumpPressed: t === 0 } : {}));
    expect(w.players[3].body.bottom).toBeGreaterThan(-210);
  });
  it('cloudNine blocks a throw from West Deck from reaching East Penthouse when Floating Sky Vent is OFF (and falling is safe)', () => {
    const w = new World(fixture('cloudNine'), 2);
    const edge = w.level.marks['1/edge'], pent = w.level.marks['1/pent'];
    w.players[0].body.x = edge - 44; w.players[0].body.y = -4.2 * 40 - 36;
    w.players[1].body.x = edge - 16; w.players[1].body.y = -4.2 * 40 - 36;
    runInputs(w, 0.2, () => ({}));
    expect(w.signals.test('1/pad')).toBe(false);
    runInputs(w, 0.05, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    runInputs(w, 0.08, (i) => (i === 0 ? { right: true } : {}));
    runInputs(w, 1.8, (i, t) => (i === 0 ? { action: t === 0, actionPressed: t === 0 } : { right: true }));
    expect(w.lastDeath).toBeNull();
    expect(w.players[1].body.bottom).toBeGreaterThan(-220);
    expect(w.players[1].body.x).toBeLessThan(pent);
  });
  it('cloudNine at 4p stops a single flyer on East Penthouse from solo-jumping onto the 9.4t Crown Shelf', () => {
    const w = new World(fixture('cloudNine'), 4);
    const pent = w.level.marks['1/pent'], open = w.level.marks['1/open'];
    w.players[0].body.x = open - 14; w.players[0].body.y = -6.4 * 40 - 36;
    w.players[1].body.x = pent - 160; w.players[2].body.x = pent - 200; w.players[3].body.x = pent - 240;
    runInputs(w, 0.2, () => ({}));
    runInputs(w, 1.5, (i, t) => (i === 0 ? { jump: t < 28, jumpPressed: t === 0 } : {}));
    expect(w.signals.test('1/open')).toBe(false);
    expect(w.players[0].body.bottom).toBeGreaterThan(-9.4 * 40 + 8);
  });
});
