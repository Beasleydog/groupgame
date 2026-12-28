import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Box } from '../../src/game/entities/box.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { Tether } from '../../src/game/modifiers/tether.ts';
import { bungeeBounce, hookLineLevi, pitShot, winchVault, wreckingBall } from '../../src/game/rooms/chain-rooms.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, solverFor, start, tied, type Room } from '../../src/game/rooms/index.ts';

const NEW_ROOMS: Record<string, () => Room> = {
  bungeeBounce,
  wreckingBall,
  hookLineLevi,
  pitShot,
  winchVault,
};

function ropedFixture(name: string, make: () => Room) {
  return defineLevel({
    id: name, name, hint: '', theme: THEMES.sand, ability: 'grab',
    modifiers: () => [new Tether()],
    rooms: () => [start({ room: 2 }), make(), checkpoint(), exit()],
  });
}

function tiedFixture(name: string, make: () => Room) {
  return defineLevel({
    id: `tied-${name}`, name, hint: '', theme: THEMES.sand, ability: 'grab',
    rooms: () => [start({ room: 2 }), tied([make()]), checkpoint(), exit()],
  });
}

function stepFor(w: World, secs: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < secs * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
}

describe('chain-gang standalone roped rooms (2–7p, 0 RESET)', () => {
  for (const [name, make] of Object.entries(NEW_ROOMS)) {
    it(`${name} clears cleanly across 2–7 players with 0 RESET`, () => {
      const def = ropedFixture(name, make);
      for (let n = 2; n <= 7; n++) {
        const res = run(new World(def, n), solverFor(def, n), 140, 75);
        expect(res.won, `${name} n=${n}: ${res.log.join(' | ')}`).toBe(true);
        expect(res.resets, `${name} n=${n} resets: ${res.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('chain-gang coast tests (tied wrapper, 2 leaders + 5 passengers)', () => {
  function coastTied(name: string, make: () => Room) {
    const def = tiedFixture(name, make);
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

  for (const [name, make] of Object.entries(NEW_ROOMS)) {
    it(`${name} blocks two leaders and five held-right passengers`, () => {
      expect(coastTied(name, make)).toBe(false);
    }, 300_000);
  }
});

describe('chain-gang anti-cheat checks', () => {
  it('bungeeBounce: solo bounce on sunken Trampoline Crate is yanked down below the 4.2t Loft by a grounded neighbor', () => {
    const w = new World(ropedFixture('bungeeBounce', bungeeBounce), 2);
    const edge = w.level.marks['1/edge'];
    const crate = w.entities.find((e): e is Box => e instanceof Box)!.crate;
    // Drop crate flush into the pit
    crate.x = edge + 6; crate.y = 0;
    // Player 0 stays grounded on the left bank; Player 1 steps right onto the sunken Trampoline Crate alone!
    w.players[0].body.x = edge - 36; w.players[0].body.y = -36;
    w.players[1].body.x = edge - 6; w.players[1].body.y = -36;
    let highestBottom = 0;
    for (let t = 0; t < 180; t++) {
      w.step([NO_INPUT, { ...NO_INPUT, right: w.players[1].body.cx < edge + 56 }]);
      highestBottom = Math.min(highestBottom, w.players[1].body.bottom);
    }
    expect(highestBottom).toBeGreaterThan(-4.2 * TILE + 8);
    expect(w.signals.test('1/open')).toBe(false);
  });

  it('bungeeBounce: Low Ceiling stops players from bouncing onto the Loft before pushing the crate into the pit', () => {
    const w = new World(ropedFixture('bungeeBounce', bungeeBounce), 2);
    const crate = w.entities.find((e): e is Box => e instanceof Box)!.crate;
    w.players[0].body.x = crate.x - 42; w.players[0].body.y = -36;
    w.players[1].body.x = crate.x + 12; w.players[1].body.y = -96;
    stepFor(w, 2, (i) => (i === 1 ? { right: true, jump: true } : { jump: true }));
    expect(w.signals.test('1/open')).toBe(false);
  });

  it('wreckingBall: skipping under the bridge leaves the Exit Gate shut and players cannot drop through the one-way Exit Hatch', () => {
    const w = new World(ropedFixture('wreckingBall', wreckingBall), 2);
    const hatch = w.level.marks['1/hatch'], gate = w.level.marks['1/gate'];
    w.players[0].body.x = hatch + 20; w.players[0].body.y = -36;
    w.players[1].body.x = hatch + 60; w.players[1].body.y = -36;
    stepFor(w, 2.5, () => ({ right: true }));
    expect(w.players.every((p) => p.body.bottom <= 2)).toBe(true);
    expect(w.players.every((p) => p.body.right <= gate + 4)).toBe(true);
    expect(w.signals.test('1/b0 & 1/b1')).toBe(false);
  });

  it('wreckingBall: stepping on a Red Button triggers the trapdoor catwalk', () => {
    const w = new World(ropedFixture('wreckingBall', wreckingBall), 2);
    const rb0 = w.level.marks['1/rb0'];
    w.players[0].body.x = rb0 - 14; w.players[0].body.y = -36;
    w.players[1].body.x = rb0 - 60; w.players[1].body.y = -36;
    stepFor(w, 0.4, () => ({}));
    expect(w.signals.test('1/oops')).toBe(true);
  });

  it('hookLineLevi: danglers alone cannot trigger the need: 2 Dog Den pad while anchored above', () => {
    const w = new World(ropedFixture('hookLineLevi', hookLineLevi), 4);
    const btn = w.level.marks['1/btn'], hatch = w.level.marks['1/hatch'];
    w.players[0].body.x = btn - 24; w.players[0].body.y = -36;
    w.players[1].body.x = btn + 10; w.players[1].body.y = -36;
    w.players[2].body.x = hatch + 40; w.players[2].body.y = 40;
    w.players[3].body.x = hatch + 40; w.players[3].body.y = 140;
    // Let them hang straight down without steering onto Evil Levi's head
    stepFor(w, 1.0, () => ({}));
    expect(w.players[3].body.bottom).toBeLessThan(304);
  });

  it('pitShot: canyon cannot be jumped across without scoring, and Lid blocks shots when LidBtn or mid-shaft bell is missing', () => {
    const w2 = new World(ropedFixture('pitShot', pitShot), 2);
    const edge = w2.level.marks['1/edge'], far = w2.level.marks['1/far'];
    w2.players[0].body.x = edge - 60; w2.players[0].body.y = -36;
    w2.players[1].body.x = edge - 24; w2.players[1].body.y = -36;
    stepFor(w2, 2.5, (_, t) => ({ right: true, jump: t >= 5 && t < 30, jumpPressed: t === 5 }));
    expect(w2.players.every((p) => !p.present || p.body.right < far)).toBe(true);

    // At 4p, holding LidBtn without ringing the mid-shaft Cord keeps the Lid closed!
    const w4 = new World(ropedFixture('pitShot', pitShot), 4);
    const lid = w4.level.marks['1/lid'];
    w4.players[0].body.x = lid - 24; w4.players[0].body.y = -36;
    w4.players[1].body.x = lid + 10; w4.players[1].body.y = -36;
    w4.players[2].body.x = lid - 60; w4.players[2].body.y = -36;
    w4.players[3].body.x = lid - 96; w4.players[3].body.y = -36;
    stepFor(w4, 0.4, () => ({}));
    expect(w4.signals.test('1/lid')).toBe(true);
    expect(w4.signals.test('1/lid & 1/bell | 1/in')).toBe(false);
  });

  it('winchVault: dangling from y = 0 falls 26px short of the deep Cord bell until anchors ride SinkPad down', () => {
    for (const n of [2, 4]) {
      const w = new World(ropedFixture('winchVault', winchVault), n);
      const edge = w.level.marks['1/edge'];
      const k = n < 4 ? 1 : 2;
      // Open the hatch manually so we test pure rope reach from y = 0!
      const hatch = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - edge) < 4)!;
      hatch.slab.x = Math.round(hatch.props.x + (hatch.props.dx ?? 0));
      // Put anchors flush on the solid lip at y = 0 (NOT sinking on SinkPad), danglers straight down the shaft.
      for (let i = 0; i < n - k; i++) {
        w.players[i].body.x = edge - 18 - (n - k - 1 - i) * 32;
        w.players[i].body.y = -36;
      }
      for (let i = 0; i < k; i++) {
        w.players[n - k + i].body.x = edge + 40;
        w.players[n - k + i].body.y = 40 + i * 120;
      }
      stepFor(w, 2.0, () => ({}));
      expect(w.signals.test('1/bell'), `n=${n} should NOT reach bell from y=0`).toBe(false);
    }
  });
});
