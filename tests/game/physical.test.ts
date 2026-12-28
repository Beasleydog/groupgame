import { describe, expect, it } from 'vitest';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import type { Player } from '../../src/game/core/player.ts';
import { World } from '../../src/game/core/world.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { Swap } from '../../src/game/modifiers/swap.ts';
import type { LevelBuilder } from '../../src/game/level/builder.ts';
import { solverFor } from '../../src/game/rooms/index.ts';
import { run as playRun } from '../../src/game/bots/play.ts';
import { fixture } from './lab.ts';

const H = 36, SIZES = [2, 3, 4, 5, 6, 7];
type Pad = Partial<Input>;
const JUMP: Pad = { jump: true, jumpPressed: true }, HOLD: Pad = { jump: true }, ACT: Pad = { action: true, actionPressed: true }, RIGHT: Pad = { right: true };
const step = (w: World, of: Record<number, Pad> = {}) => w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of[i] })));
const steps = (w: World, k: number, of: Record<number, Pad> = {}) => { for (let i = 0; i < k; i++) step(w, of); };
const hold = (a: Player, b: Player) => { a.holding = b.body; b.heldBy = a; };
/** Everybody in `who` on top of each other, the first at the bottom, left edges at x. */
const pile = (w: World, who: number[], x: number, y = 0) => who.forEach((i, k) => { w.players[i].body.x = x; w.players[i].body.y = y - H * (k + 1); });
const flat = (n: number, lay: (b: LevelBuilder) => unknown = (b) => b.flat(60), swap = 0) =>
  new World({ id: 't', name: '', hint: '', theme: THEMES.mango, ability: 'grab', modifiers: swap ? () => [new Swap(swap)] : undefined, build: (b) => { b.start(); lay(b); } }, n);
const loose = (w: World) => w.players.every((p) => p.holding === null && p.heldBy === null);

describe('stacked carrying and throwing', () => {
  /** 0 holds 1 holds 2, by hand. */
  const three = (w: World) => {
    w.players.forEach((p, i) => { p.body.x = 200 + i * 30; }); steps(w, 3);
    step(w, { 1: ACT }); steps(w, 3); step(w, { 0: ACT }); steps(w, 3);
  };
  it('picks up somebody who is holding somebody', () => {
    const w = flat(3); three(w);
    expect(w.players[1].heldBy).toBe(w.players[0]); expect(w.players[2].heldBy).toBe(w.players[1]);
    expect(w.players.map((p) => p.body.bottom)).toEqual([0, -H, -2 * H]);
    steps(w, 40, { 0: RIGHT });
    expect(new Set(w.players.map((p) => p.body.x)).size).toBe(1);
    expect(w.players[2].heldBy).toBe(w.players[1]);
  });
  it('needs room above for all of them', () => {
    const under = (up: number) => { const w = flat(3, (b) => b.block(0, up / 40, 20, 1).flat(60)); three(w); return w.players[1].heldBy; };
    expect(under(3 * H + 45)).not.toBe(null); expect(under(3 * H + 36)).toBe(null);
  });
  it('leaves somebody alone who has a passenger that nobody holds', () => {
    const w = flat(3); w.players[0].body.x = 200; pile(w, [1, 2], 230); steps(w, 3); step(w, { 0: ACT });
    expect(w.players[0].holding).not.toBe(w.players[1].body);
  });
  it('throws the lot, and they can throw theirs in the air, higher than one throw goes', () => {
    const top = (again: boolean) => {
      const w = flat(3); three(w); step(w, { 0: ACT });
      expect(w.players[1].heldBy).toBe(null); expect(w.players[2].heldBy).toBe(w.players[1]);
      let best = 0;
      for (let t = 0; t < 90; t++) { step(w, again && t === 16 ? { 1: ACT } : {}); best = Math.max(best, -w.players[2].body.bottom); }
      if (!again) expect(w.players[2].heldBy).toBe(w.players[1]);
      return best;
    };
    expect(top(true)).toBeGreaterThan(top(false) + 70);
  });
  it('lets somebody who is held throw their passenger, the way they look', () => {
    const w = flat(3); three(w); step(w, { 1: { left: true } }); step(w, { 1: ACT }); steps(w, 10);
    expect(w.players[2].body.cx).toBeLessThan(w.players[1].body.cx - 30); expect(w.players[1].heldBy).toBe(w.players[0]);
  });
  it('lets the one in the middle wriggle free without losing hold of the one above', () => {
    const w = flat(3); three(w);
    for (let i = 0; i < 4; i++) step(w, { 1: JUMP });
    expect(w.players[0].holding).toBe(null); expect(w.players[1].heldBy).toBe(null); expect(w.players[2].heldBy).toBe(w.players[1]);
    steps(w, 60, { 1: RIGHT }); expect(w.players.map((p) => p.body.bottom)).toEqual([0, 0, -H]);
  });
  it('lets go of everybody around somebody who dies or leaves', () => {
    for (const go of [(w: World) => w.kill(w.players[1], 'test'), (w: World) => w.enterExit(w.players[1])]) {
      const w = flat(3); three(w); go(w); expect(loose(w)).toBe(true);
      steps(w, 40); expect(w.players[2].body.bottom).toBe(-H);
      step(w, { 0: ACT }); expect(w.players[0].holding).toBe(w.players[2].body);
    }
  });
  it('lets go of everybody when bodies swap, and after going back to a checkpoint', () => {
    const w = flat(3, undefined, 0.6); three(w); expect(loose(w)).toBe(false); steps(w, 40); expect(loose(w)).toBe(true);
    const v = flat(3); three(v); v.saveCheckpoint(200, 0); v.respawn(); expect(loose(v)).toBe(true);
  });
  it('never leaves anybody inside anybody, or held by somebody who does not hold them, after a brawl of throws', () => {
    const w = flat(7);
    for (let i = 0; i < 2500; i++) {
      w.step(w.players.map(() => ({ left: w.rng.next() < 0.4, right: w.rng.next() < 0.5, jump: true, jumpPressed: w.rng.next() < 0.04, action: false, actionPressed: w.rng.next() < 0.1 })));
      for (const p of w.players) {
        if (p.heldBy) expect(p.heldBy.holding).toBe(p.body);
        if (p.holding) expect((p.holding.owner as Player).heldBy).toBe(p);
        for (const q of w.players) if (p.slot < q.slot) expect(p.body.x < q.body.right && p.body.right > q.body.x && p.body.y < q.body.bottom && p.body.bottom > q.body.y).toBe(false);
      }
    }
  });
});

/**
 * The easy ways. Each tries many moments and says whether anybody ever got to where the button is, with nobody
 * dead a moment later: that sends everybody back.
 */
const mark = (w: World, name: string) => w.level.marks[`1/${name}`];
function tries(room: string, n: number, set: (w: World) => void, pads: (t: number, k: number, w: World) => Record<number, Pad>, count: number, there: (w: World, p: Player) => boolean) {
  for (let k = 0; k < count; k++) {
    const w = new World(fixture(room), n); step(w); set(w); steps(w, 2);
    for (let t = 0; t < 110 && w.phase === 'play'; t++) { step(w, pads(t, k, w)); if (w.players.some((p) => p.grounded && there(w, p))) { steps(w, 130); if (!w.lastDeath) return true; break; } }
  }
  return false;
}
/** Everybody not in it stands well back. */
const aside = (w: World, except: number[]) => w.players.forEach((p, i) => { if (!except.includes(i)) p.body.x = mark(w, 'edge') - 420 - i * 30; });
const upThere = (name: string) => (w: World, p: Player) => p.body.right > mark(w, name) && p.body.bottom < -90;
const beyond = (w: World, p: Player) => p.body.right > mark(w, 'far');

/** Run and jump from the ground, over every take-off point. */
const plainJump = (room: string, n: number, there: (w: World, p: Player) => boolean) => tries(room, n,
  (w) => { aside(w, [0]); w.players[0].body.x = mark(w, 'edge') - 130; }, (t, k) => ({ 0: { right: true, jump: t >= 8 + k, jumpPressed: t === 8 + k } }), 34, there);
/** Straight tower with toes over the edge. Whoever is on top jumps, at every moment of a run along the head they stand on. */
const towerJump = (room: string, n: number, high: number, there: (w: World, p: Player) => boolean, lean = 1) => tries(room, n,
  (w) => { const who = Array.from({ length: high }, (_, i) => i); aside(w, who); pile(w, who, mark(w, 'edge') - lean); }, (t, k) => ({ [high - 1]: { right: true, jump: t >= k, jumpPressed: t === k } }), 9, there);
/** Thrown from the ground, by somebody who stands with their toes over the edge or walks off it. */
const groundThrow = (room: string, n: number, there: (w: World, p: Player) => boolean) => tries(room, n,
  (w) => { aside(w, [0, 1]); pile(w, [0, 1], mark(w, 'edge') - 60); hold(w.players[0], w.players[1]); },
  (t, k) => ({ 0: { right: t < k + 1, ...(t === k ? ACT : {}) }, 1: { right: true } }), 26, there);

describe('no easy way round', () => {
  it.each(SIZES)('overhang stairs, %i people: not by jumping, not by a straight tower, not by being thrown', (n) => {
    for (const room of ['overhangStairs', 'overhangToss']) {
      expect(plainJump(room, n, upThere('loft')), 'jump').toBe(false);
      // With two, whoever throws is all the stairs there are: leaning out from under the roof is the puzzle.
      if (n > 2 || room === 'overhangStairs') expect(groundThrow(room, n, upThere('loft')), 'throw').toBe(false);
      // With two, one head is all the stairs there are.
      if (n > 2) for (let high = 2; high <= n; high++) expect(towerJump(room, n, high, upThere('loft'), 16), `tower of ${high}`).toBe(false);
    }
  });
  it.each(SIZES)('leap and launch, %i people: not by jumping, not by a throw from the ground', (n) => {
    for (const room of ['leapLaunch', 'leapLaunchUp']) {
      expect(plainJump(room, n, beyond), 'jump').toBe(false);
      expect(groundThrow(room, n, beyond), 'throw').toBe(false);
      for (let high = 2; high <= n; high++) expect(towerJump(room, n, high, beyond), `tower of ${high}`).toBe(false);
    }
  });
  it.each(SIZES)('rocket stages, %i people: not by a tower of everybody, not with a throw or a jump and a throw on top of it', (n) => {
    for (const room of ['rocketStages', 'rocketStagesTall', 'rocketPit']) {
      const top = (w: World, p: Player) => upThere('loft')(w, p);
      for (const back of [40, 90, 140]) for (let high = 2; high <= n; high++) {
        const at = (w: World) => { const who = Array.from({ length: high }, (_, i) => i); aside(w, who); pile(w, who, mark(w, 'loft') - (room === 'rocketPit' ? (mark(w, 'loft') - mark(w, 'edge')) + 1 : back)); };
        expect(tries(room, n, at, (t, k) => ({ [high - 1]: { right: true, jump: t >= k, jumpPressed: t === k } }), 6, top), `tower of ${high}`).toBe(false);
        const loaded = (w: World) => { at(w); hold(w.players[high - 2], w.players[high - 1]); };
        expect(tries(room, n, loaded, (t) => ({ [high - 2]: t === 1 ? ACT : {}, [high - 1]: { right: true } }), 1, top), `throw from a tower of ${high}`).toBe(false);
        // Two people alone are the rocket.
        if (n > 2) expect(tries(room, n, loaded, (t, k) => ({ [high - 2]: t === 0 ? JUMP : t === 4 + k * 3 ? ACT : HOLD, [high - 1]: { right: true } }), 4, top), `jump and throw from a tower of ${high}`).toBe(false);
      }
    }
  });
  it.each(SIZES)('stairs into a leap, %i people: not by jumping or a throw from the ground, nor a throw from the top without the jump', (n) => {
    expect(plainJump('stairLeap', n, upThere('loft')), 'jump').toBe(false);
    expect(groundThrow('stairLeap', n, upThere('loft')), 'throw').toBe(false);
    const high = [0, 0, 0, 1, 1, 2, 2, 3][n], who = Array.from({ length: high + 2 }, (_, i) => i);
    const set = (w: World) => { aside(w, who); pile(w, who, mark(w, 'edge') - 29); hold(w.players[high], w.players[high + 1]); };
    const from = (jump: boolean) => tries('stairLeap', n, set, (t, k) => {
      const go = 2 + (k % 6), thrown = go + (jump ? 5 + Math.floor(k / 6) * 2 : 0);
      return { [high]: { right: true, ...(jump && t >= go ? HOLD : {}), ...(jump && t === go ? JUMP : {}), ...(t === thrown ? ACT : {}) }, [high + 1]: { right: true } };
    }, jump ? 30 : 6, upThere('loft'));
    expect(from(false), 'standing throw').toBe(false);
    expect(from(true), 'and this is how it does work').toBe(true);
  });
  it.each([3, 4, 5, 6, 7])('stairs of either kind, %i people: not by a throw on top of a throw', (n) => {
    for (const room of ['humanStairs', 'stairsToss', 'overhangStairs', 'overhangToss']) for (const back of [1, 15, ...Array.from({ length: 16 }, (_, i) => 30 + i * 30)]) {
      const set = (w: World) => { aside(w, [0, 1, 2]); pile(w, [0, 1, 2], mark(w, 'edge') - back); hold(w.players[0], w.players[1]); hold(w.players[1], w.players[2]); };
      const w = new World(fixture(room), n); step(w); set(w);
      // No room to stand like that there: that is the point.
      if (w.players.slice(0, 3).some((p) => !w.physics.isFree(p.body, w.players.map((q) => q.body)))) continue;
      const go = (late: number) => {
        const v = new World(fixture(room), n); step(v); set(v); steps(v, 2);
        for (let t = 0; t < 260; t++) {
          step(v, { 0: t === 0 ? JUMP : t === 7 ? ACT : t < 7 ? HOLD : {}, 1: t === 8 + late ? ACT : t > 8 + late ? { left: true } : {}, 2: { right: true } });
          if (v.lastDeath) return false;
        }
        return v.players[2].grounded && upThere('loft')(v, v.players[2]);
      };
      for (const late of [8, 14, 18, 24]) expect(go(late), `from ${back} back, ${late} ticks later`).toBe(false);
    }
  });
});

describe('physical rooms', () => {
  it.each(['overhangStairs', 'overhangToss', 'leapLaunch', 'leapLaunchUp', 'rocketStages', 'rocketStagesTall', 'rocketPit', 'stairLeap'])('%s for 2 to 7, without going back once', (name) => {
    for (const n of SIZES) {
      const def = fixture(name), r = playRun(new World(def, n), solverFor(def, n), 200, 75);
      expect({ n, won: r.won, resets: r.resets, log: r.log }).toEqual({ n, won: true, resets: 0, log: [] });
    }
  });
});


/** Older rooms that came back into levels: nobody gets to skip the part that makes them good. */
describe('rooms brought back', () => {
  const at = (w: World, k: string) => w.level.marks['1/' + k];
  const place = (w: World, x: number, y = 0) => w.players.forEach((p, i) => { p.body.x = x - i * 30; p.body.y = y - H; });

  it.each(SIZES)('headers: one kick, with any run-up or jump, does not score with nobody on the stones (%i)', (n) => {
    for (let run = 0; run <= 90; run += 15) for (const air of [0, 2, 5, 9]) {
      const w = new World(fixture('headers'), n), x = at(w, 'ball');
      place(w, x - 50 - run); steps(w, 2);
      for (let t = 0; t < 90 && w.players[0].body.right < x - 26; t++) step(w, { 0: RIGHT });
      if (air) { step(w, { 0: { ...RIGHT, ...JUMP } }); steps(w, air - 1, { 0: { ...RIGHT, ...HOLD } }); }
      step(w, { 0: { ...RIGHT, ...ACT } });
      for (let t = 0; t < 240; t++) { step(w); expect(w.signals.test('1/in'), `run ${run} air ${air}`).toBe(false); }
    }
  });
  it.each(SIZES)('own shoulders: the wall is too high for a jump, so the last one up needs the film (%i)', (n) => {
    for (const run of [30, 60, 100, 140]) {
      const w = new World(fixture('shoulders'), n), wall = at(w, 'wall');
      w.players.forEach((p, i) => { p.body.x = i ? wall + 20 + i * 30 : wall - run; p.body.y = (i ? -3.2 * 40 : 0) - H; }); steps(w, 2);
      for (let t = 0; t < 200; t++) { step(w, { 0: { ...RIGHT, jump: true, jumpPressed: t % 40 === 0 } }); expect(w.players[0].body.bottom).toBeGreaterThan(-3.2 * 40); }
    }
  });
  it.each(SIZES)('two lanes: all on one floor gets nobody anywhere (%i)', (n) => {
    // Below: the door is shut, and only somebody above can open it.
    const below = new World(fixture('twoLanesBeams'), n), door = at(below, 'door0');
    place(below, at(below, 'safe0') + 40, 4.2 * 40); steps(below, 200, Object.fromEntries(below.players.map((_, i) => [i, RIGHT])));
    expect(below.players.every((p) => p.body.cx < door)).toBe(true); expect(below.lastDeath).toBeFalsy();
    // Above: the beam never goes out by itself.
    const above = new World(fixture('twoLanesBeams'), n);
    place(above, at(above, 'spikes0') - 60); let died = false;
    for (let t = 0; t < 400 && !died; t++) { step(above, t > 200 ? { 0: { ...RIGHT, jump: true, jumpPressed: t % 40 === 0 } } : {}); died = above.drainEvents().some((e) => e.type === 'death'); expect(above.signals.test('1/open0')).toBe(false); }
    expect(died).toBe(true);
  });
});
