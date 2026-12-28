import { describe, expect, it } from 'vitest';
import { NO_INPUT } from '../../src/game/core/input.ts';
import type { Player } from '../../src/game/core/player.ts';
import { World } from '../../src/game/core/world.ts';
import { Popper } from '../../src/game/entities/popper.ts';
import { Spitter } from '../../src/game/entities/spitter.ts';
import { Stomper } from '../../src/game/entities/stomper.ts';
import { LEVELS } from '../../src/game/levels/index.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import type { LevelBuilder } from '../../src/game/level/builder.ts';
import * as R from '../../src/game/rooms/index.ts';

/** One flat room with a hazard in the middle, and one player put next to it. */
function scene<T>(kind: abstract new (...a: any[]) => T, lay: (b: LevelBuilder) => void) {
  const w = new World(R.defineLevel({ id: 't', name: '', hint: '', theme: THEMES.mango, ability: 'grab', teams: false, rooms: () => [R.start(), R.terrain((b) => { b.flat(12); lay(b); b.flat(14); }), R.exit()] }), 1);
  const it = w.entities.find((e) => e instanceof kind) as T, p = w.players[0], causes: string[] = [];
  const run = (secs: number, each?: () => void) => {
    for (let i = 0; i < secs * 60; i++) { each?.(); w.step([NO_INPUT]); for (const e of w.drainEvents()) if (e.type === 'death') causes.push(e.cause); }
  };
  run(0.5);
  return { w, it, p, run, causes };
}
const put = (p: Player, x: number, bottom: number) => { p.body.x = x; p.body.y = bottom - p.body.h; p.body.vx = p.body.vy = 0; };

describe('Stomper', () => {
  const at = () => scene(Stomper, (b) => b.add(Stomper, { x: b.x, y: b.y, emits: 'down' }));
  it('hangs still until somebody comes close', () => {
    const { it: s, run } = at(); run(4); expect(s.mode).toBe('up');
  });
  it('squashes whoever stands under it, and holds its button down', () => {
    const { w, it: s, p, run, causes } = at();
    put(p, s.props.x + 26, s.props.y);
    let pressed = false;
    run(2, () => { pressed ||= w.signals.test('down'); });
    expect(causes).toEqual(['got squashed']); expect(pressed).toBe(true);
  });
  it('can be baited from the edge without harm', () => {
    const { it: s, p, run, causes } = at();
    put(p, s.props.x - p.body.w - 20, s.props.y); run(1.2);
    expect(s.mode).toBe('down'); expect(causes).toEqual([]);
  });
});

describe('Popper', () => {
  it('kills only when it is out of its pit', () => {
    const { w, it: s, p, run, causes } = scene(Popper, (b) => b.add(Popper, { x: b.x, y: b.y }));
    while (!s.clear(w, 1.2)) run(1 / 60);
    put(p, s.props.x - 14, s.props.y); run(1); expect(causes).toEqual([]);
    run(2); expect(causes).toContain('met a Popper');
  });
});

describe('Spitter', () => {
  const at = () => scene(Spitter, (b) => b.add(Spitter, { x: b.x, y: b.y, dir: 1, range: 400 }));
  it('hits people standing in the way', () => {
    const { it: s, p, run, causes } = at(); put(p, s.props.x + 220, s.props.y); run(5);
    expect(causes).toContain('was spat at');
  });
  it('holds its fire while somebody is at its nose', () => {
    const { it: s, p, run, causes } = at(); s.shots = []; put(p, s.props.x + 60, s.props.y); run(6, () => expect(s.shots).toEqual([]));
    expect(causes).toEqual([]);
  });
  it('is popped by landing on what it spits', () => {
    const { it: s, p, run, causes } = at(); s.shots = [{ x: s.props.x + 200, dir: 1 }];
    put(p, s.props.x + 200, s.props.y - 60); p.body.vy = 300; run(0.25);
    expect(s.shots).toEqual([]); expect(causes).toEqual([]);
  });
});

it('puts something to avoid in every level', () => {
  for (const l of LEVELS) {
    const w = new World(l, 4), kinds = new Set(w.entities.map((e) => e.constructor.name));
    expect(['Stomper', 'Popper', 'Spitter', 'Grump', 'EvilLevi', 'LeviLauncher'].some((k) => kinds.has(k)), l.id).toBe(true);
  }
});
