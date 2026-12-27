import { describe, expect, it } from 'vitest';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import type { AbilityId } from '../../src/game/abilities/index.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { ACTS, LEVELS } from '../../src/game/levels/index.ts';
import * as R from '../../src/game/rooms/index.ts';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { SOLVERS } from '../../src/game/bots/solvers.ts';
import { Button } from '../../src/game/entities/button.ts';
import { Escort } from '../../src/game/entities/escort.ts';
import { Flipper } from '../../src/game/entities/flip.ts';
import { CodeLock } from '../../src/game/entities/code-lock.ts';
import { Hoist } from '../../src/game/entities/hoist.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { Ember } from '../../src/game/entities/ember.ts';
import { Box } from '../../src/game/entities/box.ts';
import { DanceFloor } from '../../src/game/entities/dance-floor.ts';
import { Sign } from '../../src/game/entities/sign.ts';
import { ROOMS, tryRoom } from './lab.ts';

const JUMP: Input = { ...NO_INPUT, jump: true, jumpPressed: true }, RIGHT: Input = { ...NO_INPUT, right: true };
const room = (r: R.Room, n: number, ability: AbilityId = 'shove') =>
  new World(R.defineLevel({ id: 't', name: '', hint: '', theme: THEMES.mango, ability, teams: true, rooms: () => [R.start(), r, R.exit()] }), n);
/** Put everybody down on the floor at x, side by side. */
const place = (w: World, x: number) => { w.players.forEach((p, i) => { p.body.x = Math.round(x + (i - (w.n - 1) / 2) * 32 - 14); }); };
const steps = (w: World, ticks: number, ...inputs: Input[]) => { for (let i = 0; i < ticks; i++) w.step(inputs); };

describe('footsteps', () => {
  const heard = (w: World, ticks: number, input: Input) => {
    let n = 0;
    for (let i = 0; i < ticks; i++) { w.step([input]); n += w.drainEvents().filter((e) => e.type === 'step' && e.player === 0).length; }
    return n;
  };
  it('sound while walking, and not while standing, in the air or against a wall', () => {
    const w = room(R.terrain((b) => b.flat(40)), 1);
    steps(w, 30); w.drainEvents();
    expect(heard(w, 60, NO_INPUT)).toBe(0);
    const walked = heard(w, 60, RIGHT);
    expect(walked).toBeGreaterThanOrEqual(3);
    expect(walked).toBeLessThanOrEqual(6);
    w.step([JUMP]);
    expect(heard(w, 15, { ...RIGHT, jump: true })).toBe(0);
    const wall = room(R.terrain((b) => b.flat(3).rise(4).flat(6)), 1);
    heard(wall, 240, RIGHT);
    expect(heard(wall, 60, RIGHT)).toBe(0);
  });
});

describe('mechanics that need everybody', () => {
  it('wants half the group thrown before the airlift bridge comes', () => {
    for (const [n, half] of [[2, 1], [4, 2], [7, 3]]) {
      const w = room(R.airlift(), n, 'grab');
      const pad = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === '1/over')!;
      expect(pad.props.need).toBe(half);
      const flyTo = (k: number) => { w.players.slice(0, k).forEach((p, i) => { p.body.x = pad.props.x + i * 32; p.body.y = pad.props.y - 40; }); steps(w, 40); };
      flyTo(half - 1);
      expect(w.signals.test('1/over')).toBe(false);
      flyTo(half);
      expect(w.signals.test('1/over')).toBe(true);
    }
  });
  it('keeps active clues through later locks and dance floors, then clears them on departure', () => {
    for (const id of ['whispers', 'two-places']) for (const n of [2, 7]) {
      const w = new World(LEVELS.find(l => l.id === id)!, n);
      const lock = w.entities.find(e => e instanceof CodeLock)!;
      const home = w.players.map(p => p.body.x);
      place(w, lock.props.xs[1]);
      w.step([]);
      expect([...w.secrets.values()].filter(Boolean), id).toHaveLength(n);
      w.players.forEach((p, i) => { p.body.x = home[i]; });
      w.step([]);
      expect(w.secrets.size).toBe(0);
    }
    const w = new World(LEVELS.find(l => l.id === 'whispers')!, 4);
    const club = w.entities.find(e => e instanceof DanceFloor)!;
    place(w, club.props.x + club.props.w / 2);
    w.players.forEach(p => { p.body.y = club.props.y - p.body.h; });
    w.step([]);
    expect(w.secrets.get(club.dancer)).toContain('copy you');
  });

  it('keeps the gate open if a full crew pushes the crate past its plate', () => {
    const w = room(R.crateButton({ fraction: 1 }), 7);
    const box = w.entities.find(e => e instanceof Box)!.crate;
    box.x = w.level.marks['1/open'] - 30;
    steps(w, 30);
    box.x += 100;
    steps(w, 40);
    expect(w.signals.test('1/open')).toBe(true);
  });

  it('keeps the fuse running when only two of a larger crew trade it', () => {
    for (const n of [4, 7]) {
      const w = room(R.hotPotato([R.terrain(b => b.flat(31))]), n);
      const bomb = w.entities.find(e => e instanceof Ember)!;
      const x = bomb.props.x;
      w.players[0].body.x = x - 14;
      w.players[1].body.x = x + 17;
      steps(w, 30);
      expect(bomb.passes).toBe(0);
      steps(w, 1);
      expect(bomb.passes).toBe(1);
      steps(w, 140);
      expect(w.lastDeath?.cause).toBe('was still holding it');
      expect(bomb.state.done).toBe(false);
    }
  });

  it('alternates with two present and forgets the turn order after death', () => {
    const w = room(R.hotPotato([R.terrain(b => b.flat(31))]), 4);
    const bomb = w.entities.find(e => e instanceof Ember)!;
    w.enterExit(w.players[2]); w.enterExit(w.players[3]);
    w.players[0].body.x = bomb.props.x - 14;
    w.players[1].body.x = bomb.props.x + 17;
    steps(w, 181);
    expect(bomb.passes).toBe(6);
    expect(bomb.by).toBe(0);
    w.respawn();
    expect(w.entities.find(e => e instanceof Ember)!.passes).toBe(0);
  });

  it('requires handoffs on the route, with no delivery quota', () => {
    for (const n of [2, 4, 7]) {
      const w = new World(LEVELS.find(l => l.id === 'hot-potato')!, n);
      const bombs = w.entities.filter(e => e instanceof Ember);
      // Even a running start and maximum forward reach on each pass cannot skip these turns.
      for (const [i, bomb] of bombs.entries()) {
        const { x, goalX, fuse } = bomb.props;
        const minimum = [2, 3, 4][i];
        expect(goalX - x - 76).toBeGreaterThan(minimum * fuse * 265 + (minimum - 1) * 50);
      }
      const first = bombs[0];
      w.players[n - 1].body.x = first.props.x - 14;
      // The others stay at home: there are other things to die of on the way here.
      steps(w, 145, ...w.players.map((_, i) => (i === n - 1 ? RIGHT : NO_INPUT)));
      expect(first.state.done).toBe(false);
      expect(w.lastDeath?.cause).toBe('was still holding it');
    }
  });

  it('lets the first person through an echo gate release late arrivals permanently', () => {
    const w = room(R.standIn(), 7);
    const gate = w.entities.find(e => e instanceof Mover)!;
    const start = gate.slab.y;
    steps(w, 20);
    expect(gate.slab.y).toBe(start);
    const p = w.players[0];
    p.body.x = w.level.marks['1/release'] - 14;
    steps(w, 30);
    p.body.x += 100;
    steps(w, 120);
    expect(gate.slab.y).toBe(start - 114);
  });

  it('passes on the actual routes including the eye and the other dimension', () => {
    for (const [id, minima] of Object.entries({ 'hot-potato': [2, 3, 4], 'bomb-squad': [4, 4], 'parallel-lives': [4] })) {
      // Dying of something else later on rebuilds the room, so keep the most passes ever seen.
      const w = new World(LEVELS.find(l => l.id === id)!, 7), crew = new BotCrew(w, SOLVERS[id](7)), most = minima.map(() => 0);
      while (w.phase !== 'won' && w.time < 300) {
        w.step(crew.inputs());
        const bombs = w.entities.filter(e => e instanceof Ember);
        expect(bombs).toHaveLength(minima.length);
        bombs.forEach((bomb, i) => { most[i] = Math.max(most[i], bomb.passes); });
        for (const e of w.drainEvents()) { crew.event(e); if (e.type === 'death') expect(e.cause, id).not.toBe('was still holding it'); }
      }
      expect(w.phase, id).toBe('won');
      most.forEach((passes, i) => expect(passes, id).toBeGreaterThanOrEqual(minima[i]));
    }
  }, 60_000);

  it('can recover the bomb when the current carrier leaves', () => {
    const w = room(R.hotPotato([R.terrain(b => b.flat(31))]), 4);
    const bomb = w.entities.find(e => e instanceof Ember)!;
    w.players[0].body.x = bomb.props.x - 14;
    w.step([]);
    expect(bomb.by).toBe(0);
    w.enterExit(w.players[0]);
    w.step([]);
    expect(bomb.by).toBe(1);
  });

  it('only the owner can arm a step, even if one person does all the jumping', () => {
    const w = room(R.codeLock({ length: 4 }), 7);
    const lock = w.entities.find(e => e instanceof CodeLock)!;
    place(w, lock.props.xs[1]);
    const tap = { ...NO_INPUT, action: true, actionPressed: true };
    w.step([]);
    expect(lock.code).toHaveLength(7);
    w.step([NO_INPUT, tap]);
    expect(lock.armed).toBe(false);
    w.step([tap]);
    expect(lock.armed).toBe(true);
    const p = w.players[6];
    p.body.x = lock.props.xs[lock.code[0]] + 6;
    p.body.y = lock.props.y;
    p.jumpedAt = w.time;
    p.grounded = false;
    lock.update(w);
    expect(lock.at).toBe(1);
    w.step([tap]);
    expect(w.caller).toBe(1);
    expect(lock.armed).toBe(false);
  });

  it('collects a distinct jump from each player and lets early arrivals help from below', () => {
    for (const r of [R.flipBridge(), R.flipDrop()]) {
      const w = room(r, 7);
      const flip = w.entities.find(e => e instanceof Flipper)!;
      place(w, flip.props.x + 150);
      for (const p of w.players) p.jumpedAt = -1;
      for (const i of [0, 0, 1, 2, 3, 4, 5]) {
        w.players[i].jumpedAt = w.time;
        flip.update(w);
        expect(flip.due).toBe(false);
      }
      const last = w.players[6];
      if (flip.props.h > 300) last.body.y = 4 * 4 * 40 - last.body.h;
      last.jumpedAt = w.time;
      flip.update(w);
      expect(flip.due).toBe(true);
    }
  });

  it('rejects a second moon trying to use the same sun in all three formations', () => {
    for (const r of [R.piggyback(), R.umbrella(), R.bodyguard()]) {
      const w = room(r, 4);
      const line = w.entities.find(e => e instanceof Escort)!;
      const sun = w.players[0].body;
      sun.x = line.props.x + 1;
      for (const i of [1, 3]) {
        const moon = w.players[i].body;
        moon.x = line.props.x;
        moon.y = sun.y + (line.props.mode === 'ride' ? -moon.h : sun.h);
        line.update(w);
        if (i === 1) expect(w.lastDeath).toBeNull();
      }
      expect(w.lastDeath?.player).toBe(3);
    }
  });

  it('counts only stone on the shelter switch and actually locks the passage', () => {
    const w = room(R.statues(), 7, 'stone');
    const plate = w.entities.find(e => e instanceof Button)!;
    const gate = w.entities.find(e => e instanceof Mover)!;
    place(w, w.level.marks['1/off']);
    const hold = { ...NO_INPUT, action: true };
    steps(w, 4, hold);
    expect(plate.state.down).toBe(false);
    expect(gate.state.gone).toBe(false);
    steps(w, 4, ...w.players.map(() => hold));
    expect(gate.state.gone).toBe(true);
  });

  it('needs the supporting crew and credits a second successful crossing', () => {
    for (const r of [R.throwGap(), R.throwForKey(), R.towerWallRoom({ max: 1 }), R.keyShelf(), R.ration()]) {
      const w = room(r, 7);
      const pad = w.entities.find(e => e instanceof Button && e.props.across !== undefined) as Button;
      const far = pad.props.across!;
      w.players.forEach((p, i) => {
        p.body.x = i < 5 ? pad.props.x + i * 32 : i === 5 ? far + 40 : pad.props.x - 55;
        p.body.y = pad.props.y - p.body.h;
      });
      pad.update(w);
      expect(pad.state.down).toBe(false);
      w.players[6].body.x = far + 80;
      pad.update(w);
      expect(pad.state.down).toBe(true);
    }
  });

  it('sends a returned platform back for a straggler after the whole crew boards', () => {
    for (const r of [R.lift(), R.ferry()]) {
      const w = room(r, 7);
      const mover = w.entities.find(e => e instanceof Mover)!;
      const { slab, props } = mover;
      const start = [slab.x, slab.y];
      const board = (i: number) => {
        const b = w.players[i].body;
        b.x = slab.x + 8 + i * 32;
        b.y = slab.y - b.h;
      };
      board(0);
      mover.move(w);
      expect([slab.x, slab.y]).toEqual(start);
      w.players.forEach(p => board(p.slot));
      for (let i = 0; i < 250; i++) mover.move(w);
      expect(slab.x).toBe(props.x + (props.dx ?? 0));
      expect(slab.y).toBe(props.y + (props.dy ?? 0));
      w.players.forEach(p => { p.body.x = slab.right + 50 + p.slot * 32; });
      for (let i = 0; i < 360; i++) mover.move(w);
      expect([slab.x, slab.y]).toEqual(start);
      board(0);
      mover.move(w);
      expect([slab.x, slab.y]).not.toEqual(start);
    }
  });

  it('brings the last rider up after the balcony team has already climbed', () => {
    const w = room(R.hoist(), 7);
    const h = w.entities.find(e => e instanceof Hoist)!;
    const y = h.deck.y;
    w.players.forEach((p, i) => {
      p.body.x = i ? h.deck.right + i * 32 : h.deck.x + 20;
      p.body.y = y - p.body.h - (i ? 321 : 0);
    });
    w.signals.emit(h.props.auto!);
    w.signals.flip();
    h.move(w);
    expect(h.deck.y).toBeLessThan(y);
  });

  it('rings the gong only when all of them jump together', () => {
    const w = room(R.gong(), 3); place(w, w.level.marks['1/gong']); steps(w, 5);
    w.step([JUMP, JUMP]); steps(w, 70); expect(w.signals.test('1/rung')).toBe(false);
    w.step([JUMP, JUMP, JUMP]); steps(w, 25); expect(w.signals.test('1/rung')).toBe(true);
  });
  it('throws a full drum far higher than a lone jumper, who does not bounce for ever', () => {
    const top = (...who: Input[]) => {
      const w = room(R.drumLedge({ up: 9 }), 3); place(w, w.level.marks['1/drum']); steps(w, 5);
      w.step(who); let y = 0;
      for (let i = 0; i < 150; i++) { w.step([]); y = Math.min(y, w.players[0].body.bottom); }
      return { y, still: w.players[0].grounded };
    };
    expect(top(JUMP, JUMP, JUMP).y).toBeLessThan(-360);
    const alone = top(JUMP);
    expect(alone.y).toBeGreaterThan(-140); expect(alone.still).toBe(true);
  });
  it('keeps every sign clear of the screen over a dance floor', () => {
    for (const def of LEVELS) for (const n of [2, 7]) {
      const w = new World(def, n);
      for (const club of w.entities.filter((e) => e instanceof DanceFloor)) for (const sign of w.entities.filter((e) => e instanceof Sign)) {
        const screen = club.props.x + club.props.w / 2 - 58;
        if (sign.props.x > screen || sign.props.x < screen - 700) continue;
        // A letter is about 12 pixels wide; 13 leaves some air.
        const longest = Math.max(...sign.props.text.split('\n').map((l) => l.length));
        expect(sign.props.x + longest * 13, `${def.id} for ${n}: ${sign.props.text}`).toBeLessThan(screen);
      }
    }
  });
  it('opens the club only for a full floor doing the right move', () => {
    const w = room(R.danceFloor({ rounds: 1 }), 3), club = w.entities.find((e): e is DanceFloor => e instanceof DanceFloor)!;
    place(w, w.level.marks['1/floor']); steps(w, 5);
    for (const p of w.players) p.react(w, (club.wants + 1) % 4);
    steps(w, 2); expect(club.state.done).toBe(false);
    w.players[0].react(w, club.wants); w.players[1].react(w, club.wants);
    steps(w, 2); expect(club.state.done).toBe(false);
    w.players[2].react(w, club.wants);
    steps(w, 2); expect(club.state.done).toBe(true);
  });
  it('tells a secret move to exactly one person', () => {
    const w = room(R.danceFloor({ secret: true }), 4); place(w, w.level.marks['1/floor']); steps(w, 5);
    expect(w.secrets.size).toBe(1);
  });
  it('gives every step of a code to somebody, and never the whole code to one person', () => {
    const w = room(R.codeLock({ length: 5 }), 3); place(w, w.level.marks['1/rune0'] ?? 600); steps(w, 5);
    const told = [...w.secrets.values()].map((s) => s.split('   ').length);
    expect(told.reduce((a, b) => a + b, 0)).toBe(5); expect(Math.max(...told)).toBeLessThan(5);
  });
  it('kills whoever moves under the eye, and nobody who stands still', () => {
    const flat = () => room(R.watched([R.terrain((b) => b.flat(30))]), 2);
    const still = flat(); place(still, 700); steps(still, 420); expect(still.stats[0].deaths + still.stats[1].deaths).toBe(0);
    const w = flat(); place(w, 700); steps(w, 420, NO_INPUT, RIGHT);
    expect(w.stats[1].deaths).toBeGreaterThan(0); expect(w.lastDeath?.cause).toBe('moved');
  });
  it('ends a reaction when its owner walks off', () => {
    const w = room(R.gong(), 2); steps(w, 20); w.players[0].react(w, 2);
    steps(w, 3); expect(w.players[0].emote).not.toBeNull();
    w.step([RIGHT]); expect(w.players[0].emote).toBeNull();
  });
  it('never lets two dimensions touch', () => {
    const w = room(R.gong(), 2); w.players[1].body.dim = 1; w.players[1].body.x = w.players[0].body.x + 60;
    steps(w, 60, RIGHT); expect(w.players[0].body.x).toBeGreaterThan(w.players[1].body.x + 100);
  });
});

/** One person can run and jump all they like: past the first stretch, no level lets them. */
describe('nobody can finish alone', () => {
  it.each(LEVELS.map((l) => [l.id, l] as const))('%s', (_, level) => {
    const w = new World(level, 4);
    for (let i = 0; i < 60 * 40 && w.phase !== 'won'; i++) w.step([NO_INPUT, NO_INPUT, NO_INPUT, { ...RIGHT, jump: i % 40 < 20, jumpPressed: i % 40 === 0 }]);
    expect(w.phase).not.toBe('won');
    expect(w.players[3].exited).toBe(false);
  });
});

describe('no passengers left behind', () => {
  for (const active of [2, 6]) it(`cannot win with only ${active} of seven inside any exit`, () => {
    for (const level of LEVELS) {
      const w = new World(level, 7);
      for (const p of w.players.slice(0, active)) w.enterExit(p);
      w.step([]);
      expect(w.phase, level.id).toBe('play');
      expect(w.players.filter(p => p.exited)).toHaveLength(active);
    }
  });
});

describe('every room on its own', () => {
  it.each(Object.keys(ROOMS))('%s works for 2, 4 and 7', (name) => {
    for (const n of [2, 4, 7]) { const r = tryRoom(name, n); expect(r.won, `${n} players: ${r.log.join(' | ')}`).toBe(true); }
  }, 60_000);
});

it('has unique level ids, each in one act', () => {
  const ids = ACTS.flatMap((a) => a.levels.map((l) => l.id));
  expect(new Set(ids).size).toBe(ids.length);
});
