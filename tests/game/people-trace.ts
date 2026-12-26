/** npx tsx tests/game/people-trace.ts <level-id> <seed> <from> <to> [n]: where everybody is, four times a second. */
import { World } from '../../src/game/core/world.ts';
import { LEVELS } from '../../src/game/levels/index.ts';
import { HumanCrew } from '../../src/game/bots/human.ts';
import { SOLVERS } from '../../src/game/bots/solvers.ts';
const [id, seed, from, to, n = '7'] = process.argv.slice(2);
const w = new World(LEVELS.find((l) => l.id === id)!, +n, 'together', +seed), crew = new HumanCrew(w, SOLVERS[id](+n), +seed);
while (w.time < +to && w.phase !== 'won') {
  const i = crew.inputs(); w.step(i);
  if (crew.stuck) w.respawn();
  for (const e of w.drainEvents()) { crew.event(e); if (w.time > +from && ['death', 'respawn', 'checkpoint'].includes(e.type)) console.log('  ', JSON.stringify(e)); }
  if (w.time > +from && w.ticks % 15 === 0) console.log(w.time.toFixed(2), w.players.map((p) => `${Math.round(p.body.cx)},${p.body.bottom}${i[w.controls[p.slot]].left ? 'L' : ''}${i[w.controls[p.slot]].right ? 'R' : ''}${i[w.controls[p.slot]].jump ? 'J' : ''}/${Object.values((crew.bots[p.slot] as any).syncs).join('.')}`).join('  '));
}
if (to) console.log(JSON.stringify(w.level.marks));
