/** Every level, played by bots, recorded and played again. In parts, so that they run side by side. */
import { expect, it } from 'vitest';
import { World } from '../../src/game/core/world';
import { resume } from '../../src/game/core/resume';
import { LEVELS } from '../../src/game/levels';
import { SOLVERS } from '../../src/game/bots/solvers';
import { BotCrew } from '../../src/game/bots/bot';
import { HumanCrew } from '../../src/game/bots/human';
import { Recorder, Replayer, type Op } from '../../src/host/feed';

const spot = (w: World) => [w.time, w.phase, ...w.players.flatMap((p) => [p.body.x, p.body.y, p.body.vx, p.body.vy, p.dead, p.exited])];
const wire = (ops: readonly Op[]): Op[] => JSON.parse(JSON.stringify(ops));

export const replays = (part: number) => it.each(LEVELS.filter((_, i) => i % 3 === part).map((d) => [d.id, d] as const))('plays %s again from its inputs alone', (id, def) => {
  const seed = 7, n = 4, rec = new Recorder(), live = new Replayer();
  let w = new World(def, n, 'together', seed);
  rec.add(['s', id, n, 'together', seed]);
  let crew = id.length % 2 ? new HumanCrew(w, SOLVERS[id](n), seed) : new BotCrew(w, SOLVERS[id](n));
  for (let t = 0; t < 60 * 50; t++) {
    if (t === 700) { w.respawn(); rec.add(['r']); crew.event({ type: 'respawn' }); }
    if (t === 900) { w.players[1].react(w, 2); rec.add(['e', 1, 2]); }
    if (t === 1500) {
      w = resume(w, [0, 2, 3]); rec.add(['g', [0, 2, 3]]);
      crew = new BotCrew(w, SOLVERS[id](3)); crew.event({ type: 'respawn' });
    }
    const inputs = crew.inputs();
    rec.step(w, inputs); w.step(inputs); rec.check(w);
    for (const e of w.drainEvents()) crew.event(e);
    if (t % 7 === 0) for (const op of wire(rec.take())) live.do(op);
  }
  for (const op of wire(rec.take())) live.do(op);
  expect(live.lost).toBe(false);
  expect(spot(live.world!)).toEqual(spot(w));
  const late = new Replayer();
  for (const op of wire(rec.history())) late.do(op);
  expect(spot(late.world!)).toEqual(spot(w));
});
