/** npx tsx tests/game/deaths.ts <level-id> [n] [seeds]: where in a level bots that fumble die, by the last mark they passed. "14/ball" is in room 14. */
import { World } from '../../src/game/core/world.ts';
import { HumanCrew } from '../../src/game/bots/human.ts';
import { SOLVERS } from '../../src/game/bots/solvers.ts';
import { LEVELS } from '../../src/game/levels/index.ts';

const [id, size = '5', seeds = '2'] = process.argv.slice(2), n = +size, def = LEVELS.find((l) => l.id === id);
if (!def) throw new Error(`no such level "${id}"`);
for (let seed = 1; seed <= +seeds; seed++) {
  const w = new World(def, n, 'together', seed), crew = new HumanCrew(w, SOLVERS[def.id](n), seed);
  const marks = Object.entries(w.level.marks).sort((a, b) => a[1] - b[1]), at = new Map<string, number>();
  let deaths = 0, resets = 0;
  while (w.phase !== 'won' && w.time < 900 && deaths < 60) {
    w.step(crew.inputs());
    if (crew.stuck) { resets++; w.respawn(); }
    for (const e of w.drainEvents()) {
      crew.event(e);
      if (e.type !== 'death') continue;
      deaths++;
      const k = `${marks.filter(([, x]) => x <= e.x).at(-1)?.[0] ?? 'start'} ${e.cause}`;
      at.set(k, (at.get(k) ?? 0) + 1);
    }
  }
  console.log(`${id} ${n}p seed ${seed}: ${w.phase === 'won' ? 'finished' : 'NOT FINISHED'} ${Math.round(w.time)}s, ${deaths} deaths, ${resets} resets`);
  for (const [k, c] of [...at].sort((a, b) => b[1] - a[1])) console.log(`  ${c}x ${k}`);
}
