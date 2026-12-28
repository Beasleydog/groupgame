import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Box } from '../../src/game/entities/box.ts';
import { Cracked } from '../../src/game/entities/cracked.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { doubleCross, dropTheBass, shieldSpring, tiptoeTrap, wrongLever } from '../../src/game/rooms/trust-rooms.ts';

function roomFixture(name: string, make: () => Room, locked = false) {
  return defineLevel({
    id: name,
    name,
    hint: '',
    theme: THEMES.bile,
    ability: 'grab',
    rooms: () => [start(), make(), ...(locked ? [] : [checkpoint()]), exit({ locked })],
  });
}

function coast(name: string, make: () => Room, locked = false) {
  const def = roomFixture(name, make, locked);
  const w = new World(def, 7);
  const crew = new BotCrew(w, solverFor(def, 7));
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

const NEW_ROOMS: [string, () => Room, boolean][] = [
  ['tiptoeTrap', tiptoeTrap, false],
  ['shieldSpring', shieldSpring, false],
  ['dropTheBass', dropTheBass, false],
  ['wrongLever', wrongLever, false],
  ['doubleCross', doubleCross, true],
];

describe('trust-issues standalone rooms (2–7p, 0 RESET)', () => {
  for (const [name, make, locked] of NEW_ROOMS) {
    it(`${name} clears cleanly across 2–7 players with 0 RESET`, () => {
      for (const n of [2, 3, 4, 5, 6, 7]) {
        const def = roomFixture(name, make, locked);
        const r = run(new World(def, n), solverFor(def, n), 180, 75);
        expect(r.won, `${name} n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
        expect(r.resets, `${name} n=${n} had RESET: ${r.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('trust-issues coast tests (2 leaders + 5 held-right passengers)', () => {
  it.each(NEW_ROOMS)('%s blocks or requires passengers to contribute', (name, make, locked) => {
    expect(coast(name, make, locked)).toBe(false);
  }, 300_000);
});

describe('trust-issues anti-cheat & mechanic checks', () => {
  it('tiptoeTrap: approaching/holding left button never wakes Sleeping Levi, while jumping in the hallway wakes him', () => {
    const w = new World(roomFixture('tiptoeTrap', tiptoeTrap), 4);
    const holdX = w.level.marks['1/hold'];
    const hallX = w.level.marks['1/hall'];
    const levis = w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi);
    expect(levis.length).toBe(2);
    expect(levis.every((l) => l.asleep)).toBe(true);

    // Jump right on top of the left Hold Button: must stay > 50px left of Levi's wake zone!
    w.players[0].body.x = holdX - 14;
    w.players[1].body.x = holdX + 14;
    runInputs(w, 0.8, (i, t) => (i < 2 ? { jump: t < 15, jumpPressed: t === 0 } : {}));
    expect(levis.every((l) => l.asleep)).toBe(true);

    // Jumping in the hallway underneath the Glass Loft wakes Sleeping Levi(s)!
    w.players[2].body.x = hallX + 70;
    runInputs(w, 0.3, (i, t) => (i === 2 ? { jump: t < 12, jumpPressed: t === 0 } : {}));
    expect(levis.some((l) => !l.asleep)).toBe(true);
  });

  it('shieldSpring: low ceiling prevents climbing the crate early, and touching the 24px red strip slams the balcony crusher', () => {
    const w = new World(roomFixture('shieldSpring', shieldSpring), 2);
    const crateX = w.level.marks['1/crate'];
    const stripX = w.level.marks['1/strip'];
    const crushX = w.level.marks['1/crush'];
    const balcY = w.level.heights['1/balc'];
    const crusher = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - crushX) < 4)!.slab;

    // Try jumping onto the 76px Trampoline Crate while still under the 2.6t (104px) low ceiling -> blocked!
    w.players[0].body.x = crateX - 30;
    w.players[1].body.x = crateX - 70;
    runInputs(w, 1.0, (i, t) => (i === 0 ? { right: true, jump: t < 20, jumpPressed: t === 0 } : {}));
    expect(w.players[0].body.bottom).toBeGreaterThan(-70);

    // Stepping on the 24px Red Strip slams the downward Crusher Gate shut on the 3.0t Balcony!
    w.players[0].body.x = stripX + 4;
    w.players[0].body.y = -36;
    runInputs(w, 0.3, () => ({}));
    expect(w.signals.test('1/red')).toBe(true);
    expect(crusher.bottom).toBeGreaterThanOrEqual(balcY - 6);
  });

  it('dropTheBass: crate is clamped by bumpers and shields DanceFloor until DJ Red Button drops it flush into the recess', () => {
    const w = new World(roomFixture('dropTheBass', dropTheBass), 2);
    const recX = w.level.marks['1/recess'];
    const djX = w.level.marks['1/dj'];
    const wallX = w.level.marks['1/wall'];
    const crate = w.entities.find((e): e is Box => e instanceof Box)!.crate;
    const cracked = w.entities.find((e): e is Cracked => e instanceof Cracked && e.props.x === wallX)!;

    // Pushing against the clamped crate cannot budge it sideways out of the bumpers!
    const startCx = crate.cx;
    w.players[0].body.x = crate.x - 30;
    w.players[1].body.x = crate.x - 60;
    runInputs(w, 1.0, () => ({ right: true }));
    expect(Math.abs(crate.cx - startCx)).toBeLessThan(2);

    // Stepping on DJ Booth Red Button drops the crate flush into the 60px recess (crate.y === 0)
    w.players[0].body.x = djX - 14;
    w.players[0].body.y = -80 - 36;
    runInputs(w, 0.4, () => ({}));
    expect(crate.y).toBe(0);
    expect(w.signals.test('1/drop')).toBe(true);
    // Cracked wall is still intact while BlastGate hasn't been opened by dancing
    expect(cracked.state.gone).toBe(false);
    expect(recX).toBeGreaterThan(0);
  });

  it('wrongLever: ground Red Button opens the 3.0t Loft Trapdoor and drops flyers standing on it', () => {
    const w = new World(roomFixture('wrongLever', wrongLever), 2);
    const loftX = w.level.marks['1/loft'];
    const redX = w.level.marks['1/red'];
    const loftY = w.level.heights['1/loft'] - 6.8 * 40;

    // Place flyer on the 3.0t Loft Trapdoor and ground player on the Red Button
    w.players[0].body.x = loftX + 40;
    w.players[0].body.y = loftY - 36;
    w.players[1].body.x = redX + 10;
    w.players[1].body.y = -36;
    runInputs(w, 0.8, () => ({}));
    expect(w.signals.test('1/oops')).toBe(true);
    expect(w.players[0].body.bottom).toBeGreaterThan(loftY + 40);
  });

  it('doubleCross: Red Button drops Far Bank Landing Trapdoor, and solo jump cannot clear the 5.8t pit', () => {
    const w = new World(roomFixture('doubleCross', doubleCross, true), 2);
    const edge = w.level.marks['1/edge'];
    const farX = w.level.marks['1/far'];
    const redX = w.level.marks['1/red'];

    // Solo jump from the edge cannot clear the 5.8t (232px) pit!
    w.players[0].body.x = edge - 52;
    w.players[1].body.x = edge - 120;
    runInputs(w, 1.4, (i, t) => (i === 0 ? { right: true, jump: t >= 6 && t < 32, jumpPressed: t === 6 } : {}));
    expect(w.players[0].dead || w.players[0].body.bottom > 10 || w.players[0].body.right < farX).toBe(true);

    // Pressing Left Bank Red Button drops a Runner left standing on the Far Bank Landing Trapdoor!
    const w2 = new World(roomFixture('doubleCross', doubleCross, true), 2);
    w2.players[0].body.x = farX + 30;
    w2.players[0].body.y = -36;
    w2.players[1].body.x = redX - 10;
    w2.players[1].body.y = -36;
    runInputs(w2, 0.8, () => ({}));
    expect(w2.signals.test('1/fire')).toBe(true);
    expect(w2.players[0].body.bottom).toBeGreaterThan(30);
  });
});
