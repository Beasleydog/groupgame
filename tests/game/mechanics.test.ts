import { describe, expect, it } from 'vitest';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import type { AbilityId } from '../../src/game/abilities/index.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { ACTS, LEVELS } from '../../src/game/levels/index.ts';
import * as R from '../../src/game/rooms/index.ts';
import { DanceFloor } from '../../src/game/entities/dance-floor.ts';
import { Sign } from '../../src/game/entities/sign.ts';
import { ROOMS, tryRoom } from './lab.ts';

const JUMP: Input = { ...NO_INPUT, jump: true, jumpPressed: true }, RIGHT: Input = { ...NO_INPUT, right: true };
const room = (r: R.Room, n: number, ability: AbilityId = 'shove') =>
  new World(R.defineLevel({ id: 't', name: '', hint: '', theme: THEMES.mango, ability, teams: true, rooms: () => [R.start(), r, R.exit()] }), n);
/** Put everybody down on the floor at x, side by side. */
const place = (w: World, x: number) => { w.players.forEach((p, i) => { p.body.x = Math.round(x + (i - (w.n - 1) / 2) * 32 - 14); }); };
const steps = (w: World, ticks: number, ...inputs: Input[]) => { for (let i = 0; i < ticks; i++) w.step(inputs); };

describe('mechanics that need everybody', () => {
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

describe('every room on its own', () => {
  it.each(Object.keys(ROOMS))('%s works for 2, 4 and 7', (name) => {
    for (const n of [2, 4, 7]) { const r = tryRoom(name, n); expect(r.won, `${n} players: ${r.log.join(' | ')}`).toBe(true); }
  }, 60_000);
});

it('has unique level ids, each in one act', () => {
  const ids = ACTS.flatMap((a) => a.levels.map((l) => l.id));
  expect(new Set(ids).size).toBe(ids.length);
});
