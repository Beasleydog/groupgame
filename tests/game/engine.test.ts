import { describe, expect, it } from 'vitest';
import { PACK, PLAYER } from '../../src/game/core/constants.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { Signals } from '../../src/game/core/signals.ts';
import { World, type DeathMode } from '../../src/game/core/world.ts';
import { Box } from '../../src/game/entities/box.ts';
import { Button } from '../../src/game/entities/button.ts';
import { Checkpoint } from '../../src/game/entities/checkpoint.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { Spikes } from '../../src/game/entities/spikes.ts';
import type { LevelBuilder } from '../../src/game/level/builder.ts';
import { share, towerFor, towerWall } from '../../src/game/level/scale.ts';
import type { AbilityId } from '../../src/game/abilities/index.ts';
import { THEMES } from '../../src/game/levels/themes.ts';

const R: Input = { ...NO_INPUT, right: true }, L: Input = { ...NO_INPUT, left: true };
const JUMP: Input = { ...NO_INPUT, jump: true, jumpPressed: true }, HOLD: Input = { ...NO_INPUT, jump: true };
const ACT: Input = { ...NO_INPUT, action: true, actionPressed: true };
const make = (n: number, build: (b: LevelBuilder) => unknown, ability: AbilityId = 'grab', mode: DeathMode = 'together') =>
  new World({ id: 't', name: '', hint: '', theme: THEMES.mango, ability, build: (b) => { build(b); } }, n, mode);
const run = (w: World, ticks: number, ...inputs: Input[]) => { for (let i = 0; i < ticks; i++) w.step(inputs); };
const flat = (b: LevelBuilder) => b.start().flat(30);

describe('movement', () => {
  it('jumps about 100px: over 2 tiles, not over 3', () => {
    const w = make(1, flat), b = w.players[0].body;
    run(w, 5); w.step([JUMP]);
    let top = 0;
    for (let i = 0; i < 60; i++) { w.step([HOLD]); top = Math.max(top, -b.bottom); }
    expect(top).toBeGreaterThan(92); expect(top).toBeLessThan(108);
  });
  it('makes a tap lower than a hold', () => {
    const w = make(1, flat), b = w.players[0].body;
    run(w, 5); w.step([JUMP]);
    let top = 0;
    for (let i = 0; i < 60; i++) { w.step([NO_INPUT]); top = Math.max(top, -b.bottom); }
    expect(top).toBeLessThan(50);
  });
});

describe('people as physics', () => {
  const stack = (w: World) => {
    w.players.forEach((p, i) => { p.body.x = 200; p.body.y = -PLAYER.h * (i + 1); });
    run(w, 5);
  };
  it('carries a tower of seven without anyone sliding off', () => {
    const w = make(7, flat); stack(w);
    run(w, 60, R);
    const xs = w.players.map((p) => p.body.x);
    expect(xs[0]).toBeGreaterThan(400);
    expect(new Set(xs).size).toBe(1);
    expect(w.players[6].body.bottom).toBe(-6 * PLAYER.h);
  });
  it('barely lets you jump with somebody on your head', () => {
    const w = make(2, flat); stack(w);
    w.step([JUMP]);
    let top = 0;
    for (let i = 0; i < 30; i++) { w.step([HOLD]); top = Math.max(top, -w.players[0].body.bottom); }
    expect(top).toBeGreaterThan(10); expect(top).toBeLessThan(40);
  });
  it('shoves a whole row, and two beat one who leans back', () => {
    const w = make(3, flat), [a, b, c] = w.players.map((p) => p.body);
    run(w, 5); a.x = 400; b.x = 428; c.x = 456;
    run(w, 60, R); expect(c.x).toBeGreaterThan(600);
    const at = c.x; run(w, 60, R, R, L); expect(c.x).toBeGreaterThan(at + 40);
  });
  it('takes the screen along, whose other edge pushes whoever stays behind, over a drop too', () => {
    const w = make(2, (b) => b.start().flat(9).gap(4).flat(60)), [a, b] = w.players.map((p) => p.body);
    run(w, 5); a.x = 300; b.x = 300 + PACK - 20;
    run(w, 30, NO_INPUT, R); expect(b.x - a.x).toBeLessThanOrEqual(PACK + 1); expect(a.x).toBeGreaterThan(350);
    run(w, 90, NO_INPUT, R); expect(w.lastDeath?.player).toBe(0); expect(w.lastDeath?.blame).toBe(1);
  });
  it('works to the left as well, and somebody who walks the other way holds the screen', () => {
    const w = make(2, (b) => b.start().flat(90)), [a, b] = w.players.map((p) => p.body);
    run(w, 5); a.x = 1200; b.x = 1200 + PACK - 5;
    run(w, 60, L); expect(b.x).toBeLessThan(1200 + PACK - 100);
    const at = b.x; run(w, 60, L, R); expect(Math.abs(b.x - at)).toBeLessThan(30); expect(b.x - a.x).toBeLessThanOrEqual(PACK + 1);
  });
  it('shoves people who stand still, not people who push back', () => {
    const w = make(2, flat), [a, b] = w.players;
    a.body.x = 200; b.body.x = 230;
    run(w, 60, R); expect(b.body.x).toBeGreaterThan(300);
    const x = b.body.x; run(w, 60, R, L);
    expect(Math.abs(b.body.x - x)).toBeLessThan(4);
  });
  it('never leaves players inside each other after a brawl', () => {
    const w = make(7, flat);
    for (let i = 0; i < 1500; i++) {
      w.step(w.players.map(() => ({ left: w.rng.next() < 0.4, right: w.rng.next() < 0.5, jump: true, jumpPressed: w.rng.next() < 0.1, action: false, actionPressed: w.rng.next() < 0.05 })));
      for (const p of w.players) for (const q of w.players) if (p.slot < q.slot && p.present && q.present) {
        const hit = p.body.x < q.body.right && p.body.right > q.body.x && p.body.y < q.body.bottom && p.body.bottom > q.body.y;
        expect(hit).toBe(false);
      }
    }
  });
});

describe('boxes, buttons and doors', () => {
  it('moves a crate only with enough people, counting people behind people', () => {
    const w = make(3, (b) => b.start().add(Box, { x: 400, y: 0, need: 3 }).flat(20));
    const box = (w.entities[0] as Box).crate;
    w.players.forEach((p, i) => { p.body.x = 400 - 30 * (3 - i); });
    run(w, 40, NO_INPUT, R, R); expect(box.x).toBe(400);
    const scrapes = () => w.events.filter(e => e.type === 'sound' && e.name === 'slide').length;
    expect(scrapes()).toBe(0);
    run(w, 60, R, R, R); expect(box.x).toBeGreaterThan(460);
    expect(scrapes()).toBeGreaterThanOrEqual(3);
    expect(scrapes()).toBeLessThanOrEqual(4);
    const count = scrapes();
    run(w, 30);
    expect(scrapes()).toBe(count);
  });
  it('counts everyone in a tower standing on a button', () => {
    const w = make(3, (b) => b.start().add(Button, { x: 400, y: 0, emits: 'a', need: 3 }).flat(20));
    w.players.forEach((p, i) => { p.body.x = 410; p.body.y = -PLAYER.h * (i + 1); });
    run(w, 5); expect(w.signals.test('a')).toBe(true);
  });
  it('crushes only where it says so', () => {
    for (const crush of [true, false]) {
      const w = make(1, (b) => b.start().add(Mover, { x: 80, y: -120, w: 60, h: 60, dy: 60, crush }).flat(20));
      w.players[0].body.x = 90; run(w, 40);
      expect(w.players[0].dead).toBe(crush);
    }
  });
});

describe('abilities', () => {
  it('throws a friend further than anyone can jump, and lets them wriggle free', () => {
    const w = make(2, flat, 'grab'), [a, b] = w.players;
    a.body.x = 200; b.body.x = 232; run(w, 3);
    w.step([ACT]); expect(b.heldBy).toBe(a); run(w, 3);
    w.step([ACT]); const from = b.body.x;
    do w.step([NO_INPUT]); while (!b.grounded);
    expect(b.body.x - from).toBeGreaterThan(230);
    a.body.x = b.body.x - 32; run(w, 60); w.step([ACT]); expect(b.heldBy).toBe(a);
    for (let i = 0; i < 5; i++) w.step([NO_INPUT, JUMP]);
    expect(b.heldBy).toBe(null);
  });
  it('blames whoever threw you', () => {
    const w = make(2, (b) => b.start().add(Spikes, { x: 420, y: -22, w: 300 }).flat(20)), [a, b] = w.players;
    a.body.x = 240; b.body.x = 270; run(w, 2); w.step([ACT]); run(w, 3); w.step([ACT]); run(w, 90);
    expect(w.lastDeath).toMatchObject({ player: 1, blame: 0 });
    expect(w.stats[0].kills).toBe(1);
  });
});

describe('dying together', () => {
  const level = (b: LevelBuilder) => b.start().checkpoint().flat(4).add(Spikes, { x: b.x, y: -22, w: 200 }).flat(9);
  it('waits for everybody before a checkpoint counts, then brings all of them back to it', () => {
    const w = make(2, level), cp = w.entities.find((e) => e instanceof Checkpoint)!, at = cp.props.x;
    w.players[0].body.x = at; run(w, 2); expect(cp.state.done).toBe(false);
    w.players[1].body.x = at + 40; run(w, 2); expect(cp.state.done).toBe(true);
    w.drainEvents();
    for (let i = 0; i < 600 && !w.drainEvents().some((e) => e.type === 'respawn'); i++) w.step([NO_INPUT, R]);
    expect(w.stats[1].deaths).toBe(1);
    expect(Math.abs(w.players[0].body.cx - at)).toBeLessThan(40);
    expect(Math.abs(w.players[1].body.cx - at)).toBeLessThan(40);
  });
  it('goes all the way back in brutal mode, and only one person goes back in gentle mode', () => {
    for (const mode of ['brutal', 'gentle'] as const) {
      const w = make(2, level, 'grab', mode), at = w.entities.find((e) => e instanceof Checkpoint)!.props.x;
      w.players[0].body.x = at; w.players[1].body.x = at + 40; run(w, 2);
      w.players[1].body.x = at + 10; w.kill(w.players[0], 'test'); run(w, 110);
      expect(w.players[1].body.x < 200).toBe(mode === 'brutal');
      expect(w.players[0].present).toBe(true);
    }
  });
  it('is deterministic', () => {
    const go = () => { const w = make(4, level); for (let i = 0; i < 900; i++) w.step(w.players.map((_, s) => (((i >> 4) + s) % 5 ? R : { ...JUMP, jumpPressed: i % 16 === 0 }))); return w.players.map((p) => [p.body.x, p.body.y]); };
    expect(go()).toEqual(go());
  });
});

describe('scaling', () => {
  it('never asks for more people than there are', () => {
    for (let n = 1; n <= 12; n++) for (const f of [0.1, 0.34, 0.5, 0.8, 1]) { expect(share(n, f)).toBeGreaterThanOrEqual(1); expect(share(n, f)).toBeLessThanOrEqual(n); }
  });
  it('makes tower walls possible with the tower and impossible with one person fewer', () => {
    for (let n = 2; n <= 7; n++) { const k = towerFor(n); expect(towerWall(k)).toBeLessThan(k * PLAYER.h + 92); expect(towerWall(k)).toBeGreaterThan((k - 1) * PLAYER.h + 106); }
  });
});

describe('signals', () => {
  it('reads not, and, or', () => {
    const s = new Signals(); s.emit('a'); s.flip();
    expect([s.test('a'), s.test('!a'), s.test('a & b'), s.test('a & !b'), s.test('b | a')]).toEqual([true, false, false, true, true]);
  });
});
