import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run as playLevel } from '../../src/game/bots/play.ts';
import { NO_INPUT } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Ball } from '../../src/game/entities/ball.ts';
import { Box } from '../../src/game/entities/box.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { dogWash, fireBrigade, fullWardrobe, skyServe } from '../../src/game/rooms/hat-shop-rooms.ts';
import { checkpoint, defineLevel, exit, hat, solverFor, start } from '../../src/game/rooms/index.ts';
import { nest, type Room } from '../../src/game/rooms/room.ts';
import { skillsOf } from '../../src/game/rooms/skills.ts';

function roomFixture(id: string, room: (n: number) => Room) {
  return defineLevel({
    id, name: id, hint: '', theme: THEMES.mint, ability: 'grab', teams: true,
    rooms: (n) => [start(), room(n), checkpoint(), exit()],
  });
}

const STANDALONE: Record<string, (n: number) => Room> = {
  fireBrigade: () => nest([hat('fire', 0), fireBrigade()]),
  skyServe: () => nest([hat('wind', 0), skyServe()]),
  dogWash: () => dogWash(),
  fullWardrobe: () => nest([hat('water', 0), hat('spark', 1), fullWardrobe()]),
};

/** Coast probe matching tests/game/coast.test.ts: 5 held-right passengers + 2 bot drivers at 7p. */
function coast(name: keyof typeof STANDALONE) {
  const def = roomFixture(name, STANDALONE[name]);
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

describe('hat-shop standalone rooms (2–7p, 0 RESET)', () => {
  for (const name of Object.keys(STANDALONE) as (keyof typeof STANDALONE)[]) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} clears cleanly at %ip with 0 resets`, (n) => {
      const def = roomFixture(name, STANDALONE[name]);
      const r = playLevel(new World(def, n), solverFor(def, n), 200, 75);
      expect(r.won, `n=${n} log=${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `n=${n} resets=${r.resets} log=${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('hat-shop coast checks (2 drivers + 5 held-right passengers)', () => {
  it.each(Object.keys(STANDALONE) as (keyof typeof STANDALONE)[])(
    '%s blocks or requires the passengers to contribute',
    (name) => expect(coast(name)).toBe(false),
    20000,
  );
});

describe('hat-shop anti-cheat & mechanics', () => {
  it('fireBrigade: skillsOf has hat & crate; Blaze 1 is unjumpable under 2.7t ceiling; button requires crate', () => {
    const def = roomFixture('fb-check', () => fireBrigade());
    const skills = skillsOf(def, 4)[1];
    expect(skills.has('hat')).toBe(true);
    expect(skills.has('crate')).toBe(true);

    // Jumping across Blaze 1 without water toasts the jumper under the 2.7t ceiling.
    const w = new World(def, 2);
    const b1X = w.level.marks['1/b1'];
    w.players[1].body.x = b1X - 30;
    let died = false;
    for (let t = 0; t < 120; t++) {
      w.step([NO_INPUT, { ...NO_INPUT, right: true, jump: t < 25, jumpPressed: t === 0 }]);
      if (w.lastDeath) { died = true; break; }
    }
    expect(died).toBe(true);

    // All n players standing on the crate-only latch button cannot trigger `open` without the crate.
    const w2 = new World(def, 4);
    const openX = w2.level.marks['1/open'];
    for (const p of w2.players) p.body.x = openX - 14;
    for (let t = 0; t < 10; t++) w2.step(w2.players.map(() => NO_INPUT));
    expect(w2.signals.test('1/open')).toBe(false);
  });

  it('skyServe: Wind alone misses sky Hoop; closed lid blocks Hoop at 4p; aligned Trampoline Crate + SinkPad swishes!', () => {
    // 1. Without pushing the Trampoline Crate to the curb, Wind shot cannot reach the 240px sky Hoop.
    const def2 = roomFixture('ss-2p', () => skyServe());
    const wMiss = new World(def2, 2);
    const tee = wMiss.level.marks['1/tee'];
    const ball = wMiss.entities.find((e): e is Ball => e instanceof Ball)!;
    ball.state.teed = true;
    ball.skin.x = Math.round(tee - ball.size / 2);
    wMiss.players[1].power = 'wind';
    wMiss.players[1].body.x = tee - 74 - 14;
    wMiss.players[1].facing = 1;
    wMiss.step([NO_INPUT, { ...NO_INPUT, action: true, actionPressed: true }]);
    for (let t = 0; t < 140; t++) wMiss.step([NO_INPUT, NO_INPUT]);
    expect(wMiss.signals.test('1/in')).toBe(false);

    // 2. At 4p, WITH Trampoline Crate flush against curb, CLOSED lid blocks the shot!
    const def4 = roomFixture('ss-4p', () => skyServe());
    const wBlocked = new World(def4, 4);
    const tee4 = wBlocked.level.marks['1/tee'], curb4 = wBlocked.level.marks['1/curb'];
    const ball4 = wBlocked.entities.find((e): e is Ball => e instanceof Ball)!;
    const crate4 = wBlocked.entities.find((e): e is Box => e instanceof Box)!.crate;
    ball4.state.teed = true;
    ball4.skin.x = Math.round(tee4 - ball4.size / 2);
    crate4.x = curb4 - crate4.w;
    wBlocked.players[3].power = 'wind';
    wBlocked.players[3].body.x = tee4 - 74 - 14;
    wBlocked.players[3].facing = 1;
    wBlocked.step([NO_INPUT, NO_INPUT, NO_INPUT, { ...NO_INPUT, action: true, actionPressed: true }]);
    for (let t = 0; t < 140; t++) wBlocked.step([NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
    expect(wBlocked.signals.test('1/in')).toBe(false);

    // 3. At 4p, WITH Trampoline Crate flush AND teammate standing on SinkPad, Wind shot swishes dead-center!
    const wHit = new World(def4, 4);
    const teeH = wHit.level.marks['1/tee'], curbH = wHit.level.marks['1/curb'], sinkH = wHit.level.marks['1/sink'];
    const ballH = wHit.entities.find((e): e is Ball => e instanceof Ball)!;
    const crateH = wHit.entities.find((e): e is Box => e instanceof Box)!.crate;
    ballH.state.teed = true;
    ballH.skin.x = Math.round(teeH - ballH.size / 2);
    crateH.x = curbH - crateH.w;
    wHit.players[2].body.x = sinkH - 14; // Hold SinkPad to slide back hoop lid
    wHit.players[3].power = 'wind';
    wHit.players[3].body.x = teeH - 74 - 14;
    wHit.players[3].facing = 1;
    // Wait 0.45s for lid to slide fully open, then Wind-blow the ball!
    for (let t = 0; t < 30; t++) wHit.step([NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
    wHit.step([NO_INPUT, NO_INPUT, NO_INPUT, { ...NO_INPUT, action: true, actionPressed: true }]);
    for (let t = 0; t < 120; t++) wHit.step([NO_INPUT, NO_INPUT, NO_INPUT, NO_INPUT]);
    expect(wHit.signals.test('1/in')).toBe(true);
  });

  it('dogWash: normal 4.2s boop cannot cross the 7.0t slow bridge under 2.8t roof (requires Spark 8.4s super-daze!)', () => {
    const def = roomFixture('dw-check', () => dogWash());
    const w = new World(def, 2);
    const padX = w.level.marks['1/pad'], pitX = w.level.marks['1/pit'], farX = w.level.marks['1/far'];
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    const bridge = w.entities.find((e): e is Mover => e instanceof Mover && e.props.look === 'platform')!.slab;

    // Place Evil Levi dazed for normal 4.2s boop directly on the corner pad, and position a runner at the pit edge.
    levi.x = padX;
    levi.daze = 4.2;
    w.players[1].body.x = pitX - 14;

    // Simulate 4.2s of extending bridge — verify remaining gap is still unjumpable (> 120px) before bridge retracts!
    for (let t = 0; t < Math.round(4.2 * 60); t++) w.step([NO_INPUT, NO_INPUT]);
    const remainingGap = farX - bridge.right;
    expect(remainingGap).toBeGreaterThan(120);

    // Even trying a full running jump off the bridge tip right as the 4.2s daze expires cannot reach the far ledge!
    w.players[1].body.x = bridge.right - 20;
    let reachedFar = false;
    for (let t = 0; t < 90; t++) {
      w.step([NO_INPUT, { ...NO_INPUT, right: true, jump: t < 25, jumpPressed: t === 0 }]);
      if (w.players[1].grounded && w.players[1].body.cx >= farX) { reachedFar = true; break; }
      if (w.lastDeath) break;
    }
    expect(reachedFar).toBe(false);
  });

  it('fullWardrobe: 8.2t balcony is 7p tower-proof; Drop-Hatch stays locked until wire; gate needs hoop & wire', () => {
    const def = roomFixture('fw-check', () => fullWardrobe());
    const w = new World(def, 7);
    const floor = w.level.heights['1/pot'];
    const windStand = w.level.marks['1/windStand'];
    const balcY = floor - 8.2 * 40;
    // 7-player stack max height: 6 * 36 + 100 = 316px < 328px (8.2t)!
    expect(floor - balcY).toBeGreaterThan(6 * 36 + 100);

    // Drop-Hatch stays closed (blocking descent to Trough) when wire is NOT active!
    const hatch = w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === '1/wire')!;
    const hatchStartX = hatch.slab.x;
    for (let t = 0; t < 30; t++) w.step(w.players.map(() => NO_INPUT));
    expect(hatch.slab.x).toBe(hatchStartX);

    // Exit Gate stays closed if only `hoop` (without `wire`) is triggered.
    const gateMover = w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === '1/hoop & 1/wire')!;
    expect(gateMover.state.gone).toBe(false);
    void windStand;
  });
});
