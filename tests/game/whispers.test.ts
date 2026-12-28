import { describe, expect, it } from 'vitest';
import { run } from '../../src/game/bots/play.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Box } from '../../src/game/entities/box.ts';
import { CodeLock, RUNE_W } from '../../src/game/entities/code-lock.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Flipper } from '../../src/game/entities/flip.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { SecretBridge } from '../../src/game/entities/secret-bridge.ts';
import { SecretDoors } from '../../src/game/entities/secret-doors.ts';
import { whispers } from '../../src/game/levels/whispers.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, skillsOf, solverFor, start, swapped, type Room } from '../../src/game/rooms/index.ts';
import { dontOpenThat, emergencyBroadcast, flipCode, silentDisco, whisperBridge } from '../../src/game/rooms/whispers-rooms.ts';

const roomLevel = (id: string, make: () => Room) =>
  defineLevel({
    id, name: id, hint: '', theme: THEMES.lilac, ability: 'grab',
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

describe('whispers room solvers (2-7p)', () => {
  for (const [name, make] of [
    ['flipCode', flipCode],
    ['whisperBridge', whisperBridge],
    ['silentDisco', () => swapped([silentDisco()], { every: 8 })],
    ['dontOpenThat', dontOpenThat],
    ['emergencyBroadcast', emergencyBroadcast],
  ] as const) {
    it(`${name} clears cleanly for 2-7 players with 0 resets`, () => {
      const def = roomLevel(name, make);
      for (const n of [2, 3, 4, 5, 6, 7]) {
        const res = run(new World(def, n), solverFor(def, n), 180, 75);
        expect(res.won, `${name} n=${n} stuck: ${res.log.join(' | ')}`).toBe(true);
        expect(res.resets, `${name} n=${n} resets: ${res.log.join(' | ')}`).toBe(0);
      }
    });
  }
});

describe('whispers skills and full campaign run', () => {
  it('debuts code with >= 5 multi-skill puzzles and zero future skills', () => {
    const sets = skillsOf(whispers, 4);
    const all = new Set(sets.flatMap((s) => [...s]));
    expect(all.has('code')).toBe(true);
    expect(all.has('flip')).toBe(true);
    expect(all.has('hold')).toBe(true);
    expect(all.has('ride')).toBe(true);
    expect(all.has('dance')).toBe(true);
    expect(all.has('swap')).toBe(true);
    expect(all.has('crate')).toBe(true);
    for (const future of ['rift', 'echo', 'stone', 'dark'] as const) {
      expect(all.has(future)).toBe(false);
    }
    expect(sets.filter((s) => s.size > 1).length).toBeGreaterThanOrEqual(5);

    // Exact skill verification on each of the 5 new rooms (at default n = 4)
    expect([...skillsOf(roomLevel('fc', flipCode), 4)[1]].sort()).toEqual(['code', 'flip', 'ride']);
    expect([...skillsOf(roomLevel('wb', whisperBridge), 4)[1]].sort()).toEqual(['code', 'hold']);
    expect([...skillsOf(roomLevel('sd', () => swapped([silentDisco()])), 4)[1]].sort()).toEqual(['dance', 'hold', 'ride', 'swap']);
    expect([...skillsOf(roomLevel('dot', dontOpenThat), 4)[1]].sort()).toEqual(['code', 'crate']);
    expect([...skillsOf(roomLevel('eb', emergencyBroadcast), 4)[1]].sort()).toEqual(['code', 'hold', 'ride']);
  });

  it('completes full whispers level for 2-7 players with 0 resets', () => {
    for (const n of [2, 3, 4, 5, 6, 7]) {
      const res = run(new World(whispers, n), solverFor(whispers, n), 500, 90);
      expect(res.won, `whispers n=${n} stuck: ${res.log.join(' | ')}`).toBe(true);
      expect(res.resets, `whispers n=${n} resets: ${res.log.join(' | ')}`).toBe(0);
    }
  }, 300_000);
});

describe('whispers anti-cheat and mechanics', () => {
  it('flipCode: jumping on West Shelf does NOT flip, while jumping on a FlipBlock DOES flip', () => {
    const w = new World(roomLevel('fc', flipCode), 2);
    const cy = -Math.round(6.8 * TILE);
    const wsCx = w.level.marks['1/ws'];
    const plat0 = w.level.marks['1/plat0'];
    const flipper = w.entities.find((e): e is Flipper => e instanceof Flipper)!;

    // Jump on West Shelf -> Flipper must NOT fire!
    w.players[0].body.x = wsCx - 14; w.players[0].body.y = cy - 36;
    w.players[1].body.x = wsCx - 44; w.players[1].body.y = cy - 36;
    step(w, 0.5, (i, t) => (i === 0 && t === 5 ? { jump: true, jumpPressed: true } : {}));
    expect(flipper.on).toBe(false);

    // Jump on Pink FlipBlock 0 -> Flipper fires!
    w.players[0].body.x = plat0 - 14; w.players[0].body.y = cy - 36;
    step(w, 0.4, (i, t) => (i === 0 && t === 5 ? { jump: true, jumpPressed: true } : {}));
    expect(flipper.on).toBe(true);
  });

  it('whisperBridge: fake stepping stone breaks into spikes and lookouts receive live clues while runners are blind', () => {
    const w = new World(roomLevel('wb', whisperBridge), 2);
    const bridge = w.entities.find((e): e is SecretBridge => e instanceof SecretBridge)!;
    const p0X = w.level.marks['1/p0'];
    const col0Cx = bridge.props.xs[0] + bridge.props.w / 2;
    const fakeY = bridge.real[0] ? bridge.props.lowY : bridge.props.highY;

    // Place P0 on Lookout SinkPad and P1 directly above col 0's FAKE stone
    w.players[0].body.x = p0X - 14; w.players[0].body.y = -36;
    w.players[1].body.x = col0Cx - 14; w.players[1].body.y = fakeY - 40;
    step(w, 0.05);
    expect(w.secrets.get(0)).toContain('Step 1:');
    expect(w.secrets.get(1)).toContain('BLIND');

    const deaths = step(w, 1.5);
    expect(deaths).toBeGreaterThan(0);
  });

  it('silentDisco: riding Updraft does not wake Sleeping Evil Levi, while jumping upstairs wakes him', () => {
    const w = new World(roomLevel('sd', silentDisco), 2);
    const stageY = -Math.round(4.2 * TILE);
    const floorCx = w.level.marks['1/floor'];
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    expect(levi.asleep).toBe(true);

    // Walking on Penthouse Stage keeps Levi asleep
    w.players[0].body.x = floorCx - 70; w.players[0].body.y = stageY - 36;
    w.players[1].body.x = floorCx - 100; w.players[1].body.y = stageY - 36;
    step(w, 0.4, (i) => (i === 0 ? { right: true } : {}));
    expect(levi.asleep).toBe(true);

    // Jumping near Levi wakes him furious!
    step(w, 0.25, (i, t) => (i === 0 && t === 2 ? { jump: true, jumpPressed: true } : {}));
    expect(levi.asleep).toBe(false);
  });

  it('dontOpenThat: low bay ceiling blocks bouncing to Upper Loft until crate is pushed out; wrong door kills', () => {
    const w = new World(roomLevel('dot', dontOpenThat), 2);
    const loftY = -Math.round(5.4 * TILE);
    const crate = w.entities.find((e): e is Box => e instanceof Box)!.crate;
    const doors = w.entities.find((e): e is SecretDoors => e instanceof SecretDoors)!;

    // Standing on Trampoline Crate inside the low-ceiling bay cannot reach Upper Loft
    w.players[0].body.x = crate.cx - 14; w.players[0].body.y = crate.y - 36;
    w.players[1].body.x = crate.x - 40; w.players[1].body.y = -36;
    step(w, 1.0, (i) => (i === 0 ? { right: true } : {}));
    expect(w.players[0].body.bottom).toBeGreaterThan(loftY + 20);

    // Headbutting a wrong SecretDoors door kills the player!
    const wrongGround = doors.safe === 0 ? 1 : 0;
    const wrongDoor = doors.props.doors[wrongGround];
    doors.armed = true;
    w.players[0].body.x = wrongDoor.x + RUNE_W / 2 - 14;
    w.players[0].body.y = -36;
    w.players[0].body.vx = 0; w.players[0].body.vy = 0;
    const deaths = step(w, 0.5, (i, t) => (i === 0 && t === 3 ? { jump: true, jumpPressed: true } : i === 0 && t > 3 && t < 15 ? { jump: true } : {}));
    expect(deaths).toBeGreaterThan(0);
  });

  it('emergencyBroadcast: Updraft requires p0 and Upstairs Crusher (4p) requires p1; Drop-Hatch stays closed until solved', () => {
    const w = new World(roomLevel('eb', emergencyBroadcast), 4);
    const loftY = -Math.round(5.4 * TILE);
    const updraftCx = w.level.marks['1/updraft'];
    const studioX = w.level.marks['1/studio'];
    const lock = w.entities.find((e): e is CodeLock => e instanceof CodeLock)!;
    const crusher = w.entities.find((e): e is Mover => e instanceof Mover && e.crush)!;
    const hatch = w.entities.find((e): e is Mover => e instanceof Mover && e.props.look === 'floor' && e.props.when === '1/open')!;

    // Without p0, player inside Central Updraft stays on the ground
    w.players[0].body.x = updraftCx - 14; w.players[0].body.y = -36;
    step(w, 0.8);
    expect(w.players[0].body.bottom).toBeGreaterThan(loftY + 80);

    // Without p1, Upstairs Crusher stays closed blocking the entrance to Upper Broadcast Booth
    expect(crusher.slab.bottom).toBeGreaterThan(loftY - 12);
    expect(hatch.state.gone).toBe(false);
    expect(lock.state.done).toBe(false);
    expect(studioX).toBeGreaterThan(updraftCx);
  });
});
