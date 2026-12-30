import { expect, it } from 'vitest';
import { World } from '../../src/game/core/world';
import { LEVELS } from '../../src/game/levels';
import { Recorder, Replayer } from '../../src/host/feed';

it('notices when it is no longer the same game', () => {
  const r = new Replayer(), w = new World(LEVELS[0], 2), rec = new Recorder();
  rec.add(['s', LEVELS[0].id, 2, 'together', 1]);
  for (let i = 0; i < 60; i++) { const inputs = w.players.map(() => ({ left: false, right: true, jump: false, action: false, jumpPressed: false, actionPressed: false })); rec.step(w, inputs); w.step(inputs); rec.check(w); }
  for (const op of rec.take()) { if (typeof op === 'number') r.world!.players[0].body.x -= 60; r.do(op); }
  expect(r.lost).toBe(true);
  const other = new Replayer(); other.do(['s', 'not-a-level', 2, 'together', 1]); expect(other.lost).toBe(true);
});
