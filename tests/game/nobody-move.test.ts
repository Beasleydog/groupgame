import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Box } from '../../src/game/entities/box.ts';
import { Button } from '../../src/game/entities/button.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { SinkPad } from '../../src/game/entities/sink-pad.ts';
import { Watcher } from '../../src/game/entities/watcher.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import { sinkingFeeling, sitStay, skyFreeze, tiptoeFreeze } from '../../src/game/rooms/watcher-rooms.ts';

const WATCHER_ROOMS: Record<string, () => Room> = {
  tiptoeFreeze,
  sitStay,
  sinkingFeeling,
  skyFreeze,
};

function makeFixture(name: string) {
  const make = WATCHER_ROOMS[name];
  return defineLevel({
    id: name, name, hint: '', theme: THEMES.night, ability: 'grab',
    rooms: () => [start(), make(), checkpoint(), exit()],
  });
}

function coast(name: string) {
  const def = makeFixture(name);
  const w = new World(def, 7), crew = new BotCrew(w, solverFor(def, 7));
  const end = w.level.marks['2/flag'] ?? w.level.marks['2/door'];
  const walk = { ...NO_INPUT, right: true };
  for (const p of w.players.slice(0, 5)) p.react = () => {};
  const eye = w.entities.find((e) => e instanceof Watcher);
  let froze = false;
  for (let i = 0; i < 60 * 40; i++) {
    const inputs = crew.inputs();
    inputs.fill(walk, 0, 5);
    w.step(inputs);
    froze ||= !!eye?.active;
    if (w.lastDeath) return false;
    if (w.players.every((p) => p.exited || p.body.cx >= end - 36)) {
      if (name === 'tiptoeFreeze') return !froze;
      return true;
    }
  }
  return false;
}

const runInputs = (w: World, s: number, of: (i: number, t: number) => Partial<Input>) => {
  for (let t = 0; t < s * 60; t++) w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
};

describe('nobody-move rooms standalone (2-7p, 0 RESET)', () => {
  for (const name of Object.keys(WATCHER_ROOMS)) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} clears cleanly at %ip with 0 RESET`, (n) => {
      const def = makeFixture(name);
      const r = run(new World(def, n), solverFor(def, n), 140, 85);
      expect(r.won, `${name} n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('nobody-move rooms coast resistance (two leaders and five passengers)', () => {
  it.each(Object.keys(WATCHER_ROOMS))('%s blocks or requires the passengers to contribute', (name) => {
    expect(coast(name)).toBe(false);
  }, 300_000);
});

describe('nobody-move anti-cheat invariants', () => {
  it('tiptoeFreeze wakes Sleeping Evil Levi on jump and zaps players who move during red light', () => {
    const w = new World(makeFixture('tiptoeFreeze'), 2);
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    const eye = w.entities.find((e): e is Watcher => e instanceof Watcher)!;
    expect(levi.asleep).toBe(true);
    // Jump right beside Sleeping Evil Levi -> wakes him furious!
    w.players[0].body.x = levi.x - 40;
    w.players[1].body.x = eye.props.x - 80;
    runInputs(w, 0.3, (i, t) => (i === 0 ? { jump: t === 6, jumpPressed: t === 6 } : {}));
    expect(levi.asleep).toBe(false);

    // Moving continuously past red light inside the Watcher zone kills the player!
    const w2 = new World(makeFixture('tiptoeFreeze'), 2);
    const eye2 = w2.entities.find((e): e is Watcher => e instanceof Watcher)!;
    w2.players[0].body.x = eye2.props.x + 20;
    w2.players[1].body.x = eye2.props.x + 60;
    runInputs(w2, 2.5, (i) => (i === 0 ? { right: true } : {}));
    expect(w2.lastDeath?.cause).toBe('moved');
  });

  it('sitStay requires booped Evil Levi(s) on the pad(s) at both 2p and 4p', () => {
    // 2p: 2 players alone (2 < 4) or with awake Levi (3 < 4) cannot trigger p0
    const w2 = new World(makeFixture('sitStay'), 2);
    const p0 = w2.level.marks['1/p0'];
    const levi2 = w2.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    levi2.x = p0 - 100;
    w2.players[0].body.x = p0 - 20;
    w2.players[1].body.x = p0 + 10;
    runInputs(w2, 0.3, () => ({}));
    expect(w2.signals.test('1/p0')).toBe(false);

    // 4p: even piling all 4 players onto p0 cannot satisfy p0 & p1
    const w4 = new World(makeFixture('sitStay'), 4);
    const pad0 = w4.entities.find((e): e is Button => e instanceof Button && e.props.emits === '1/p0')!;
    const gateX = w4.level.marks['1/gate'];
    const gateSlab = w4.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 6)!.slab;
    const startGateY = gateSlab.y;
    for (let i = 0; i < 4; i++) w4.players[i].body.x = pad0.props.x + 12 + i * 28;
    runInputs(w4, 0.3, () => ({}));
    expect(w4.signals.test('1/p0 & 1/p1')).toBe(false);
    expect(gateSlab.y).toBe(startGateY);
  });

  it('sinkingFeeling blocks solo jump/throw across 6.2t pit, needs 2 SinkPads at 4p, and needs crate for done latch', () => {
    // Solo jump under 2.8t ceiling across 6.2t pit
    const w = new World(makeFixture('sinkingFeeling'), 2);
    const bridge = w.level.marks['1/bridge'];
    w.players[0].body.x = bridge - 36;
    w.players[1].body.x = bridge - 120;
    runInputs(w, 0.15, () => ({}));
    runInputs(w, 1.4, (i, t) => (i === 0 ? { right: true, jump: t >= 3 && t < 30, jumpPressed: t === 3 } : {}));
    expect(w.players[0].present && w.players[0].body.bottom <= 0 ? w.players[0].body.right : 0).toBeLessThan(bridge + 6.2 * TILE);

    // Throw under 2.8t ceiling across 6.2t pit
    const wt = new World(makeFixture('sinkingFeeling'), 2);
    wt.players[0].body.x = bridge - 54;
    wt.players[1].body.x = bridge - 26;
    runInputs(wt, 0.15, () => ({}));
    runInputs(wt, 0.1, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    runInputs(wt, 1.4, (i, t) => (i === 0 ? { right: true, action: t === 3, actionPressed: t === 3 } : { right: true }));
    expect(wt.players[1].present && wt.players[1].body.bottom <= 0 ? wt.players[1].body.right : 0).toBeLessThan(bridge + 6.2 * TILE);

    // Players alone on Crate Latch (`done`, need: n + 1, boxes: true) cannot latch it
    const wl = new World(makeFixture('sinkingFeeling'), 2);
    const doneX = wl.level.marks['1/done'];
    wl.players[0].body.x = doneX - 16;
    wl.players[1].body.x = doneX + 12;
    runInputs(wl, 0.3, () => ({}));
    expect(wl.signals.test('1/done')).toBe(false);

    // At 4p, standing on only 1 SinkPad does NOT satisfy `p0 & p1 | p1 & p2 | p0 & p2 | done`
    const w4 = new World(makeFixture('sinkingFeeling'), 4);
    const pad0 = w4.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === '1/p0')!;
    const bridge4 = w4.entities.find((e): e is Mover => e instanceof Mover && e.props.x === w4.level.marks['1/bridge'])!.slab;
    const bridgeStartY = bridge4.y;
    w4.players[0].body.x = pad0.pad.cx - 14;
    for (let i = 1; i < 4; i++) w4.players[i].body.x = pad0.props.x - 80 - i * 32;
    runInputs(w4, 0.35, () => ({}));
    expect(w4.signals.test('1/p0')).toBe(true);
    expect(w4.signals.test('1/p0 & 1/p1 | 1/p1 & 1/p2 | 1/p0 & 1/p2 | 1/done')).toBe(false);
    expect(bridge4.y).toBe(bridgeStartY);
  });

  it('skyFreeze blocks unpushed crate bounce, blocks jump/throw across Updraft gap without fan, and blocks solo climb to 10.2t Crown Shelf', () => {
    // Unpushed Trampoline Crate cannot reach 5.5t Freeze Island 1
    const w1 = new World(makeFixture('skyFreeze'), 2);
    const crate = w1.entities.find((e): e is Box => e instanceof Box)!.crate;
    const islandL = w1.level.marks['1/islandL'];
    const islandY = -5.5 * TILE;
    w1.players[0].body.x = crate.right - 16;
    w1.players[0].body.y = crate.y - 36;
    w1.players[1].body.x = crate.x - 80;
    runInputs(w1, 1.0, (i) => (i === 0 ? { right: true } : {}));
    const landedOnIsland = w1.players[0].present && w1.players[0].body.bottom <= islandY + 4 && w1.players[0].body.right >= islandL;
    expect(landedOnIsland).toBe(false);

    // Without `fan` pressed, solo jump AND throw from Freeze Island 1 cannot reach 7.2t Far Cliff
    const w2 = new World(makeFixture('skyFreeze'), 2);
    const islandR = w2.level.marks['1/islandR'];
    const cliffX = w2.level.marks['1/cliff'];
    const cliffY = -7.2 * TILE;
    w2.players[0].body.x = islandR - 30; w2.players[0].body.y = islandY - 36;
    w2.players[1].body.x = w2.level.marks['1/zone'] - 80;
    runInputs(w2, 0.1, () => ({}));
    runInputs(w2, 1.2, (i, t) => (i === 0 ? { right: true, jump: t >= 2 && t < 30, jumpPressed: t === 2 } : {}));
    const reachedCliffSolo = w2.players[0].present && w2.players[0].body.bottom <= cliffY + 4 && w2.players[0].body.right >= cliffX;
    expect(reachedCliffSolo).toBe(false);

    // Throw under 7.8t ceiling from Freeze Island 1 without fan
    const w3 = new World(makeFixture('skyFreeze'), 2);
    w3.players[0].body.x = islandR - 56; w3.players[0].body.y = islandY - 36;
    w3.players[1].body.x = islandR - 28; w3.players[1].body.y = islandY - 36;
    runInputs(w3, 0.1, () => ({}));
    runInputs(w3, 0.1, (i, t) => (i === 0 ? { right: true, action: t === 0, actionPressed: t === 0 } : {}));
    runInputs(w3, 1.2, (i, t) => (i === 0 ? { right: true, action: t === 3, actionPressed: t === 3 } : { right: true }));
    const reachedCliffThrow = w3.players[1].present && w3.players[1].body.bottom <= cliffY + 4 && w3.players[1].body.right >= cliffX;
    expect(reachedCliffThrow).toBe(false);

    // At 4p, solo player on 7.2t Far Cliff cannot climb +3.0t (120px) to 10.2t Crown Shelf without stacking!
    const w4 = new World(makeFixture('skyFreeze'), 4);
    const stackX = w4.level.marks['1/stack'];
    const crownY = -10.2 * TILE;
    w4.players[0].body.x = stackX; w4.players[0].body.y = cliffY - 36;
    for (let i = 1; i < 4; i++) w4.players[i].body.x = w4.level.marks['1/zone'] - 80 - i * 32;
    runInputs(w4, 0.1, () => ({}));
    runInputs(w4, 1.0, (i, t) => (i === 0 ? { right: true, jump: t < 25, jumpPressed: t === 0 } : {}));
    expect(w4.players[0].body.bottom).toBeGreaterThan(crownY + 8);
  });
});
