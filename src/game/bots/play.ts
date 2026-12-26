import { World } from '../core/world.ts';
import type { LevelDef } from '../level/types.ts';
import { BotCrew, type Solver } from './bot.ts';
import { HumanCrew } from './human.ts';
import { SOLVERS } from './solvers.ts';

/**
 * Have bots play a level without drawing it. Used by the tests. Bots that get tangled up do what
 * people do, and pick "Back to checkpoint": `resets` counts those. A level that needs one every
 * time has a dead end.
 */
export function play(def: LevelDef, n: number, maxSeconds = 300) {
  return run(new World(def, n), SOLVERS[def.id](n), maxSeconds);
}
/** The same with bots who fumble and mess about, see human.ts. */
export function playLikePeople(def: LevelDef, n: number, seed = 1, maxSeconds = 900) {
  const w = new World(def, n, 'together', seed);
  return run(w, [], maxSeconds, undefined, new HumanCrew(w, SOLVERS[def.id](n), seed), 60);
}
export function run(w: World, solver: Solver, maxSeconds: number, patience?: number, crew = new BotCrew(w, solver), lives = 12) {
  if (patience) crew.patience = patience;
  let deaths = 0, resets = 0, reached = 0;
  const log: string[] = [];
  while (w.phase !== 'won' && w.time < maxSeconds && deaths < lives) {
    w.step(crew.inputs());
    if (crew.stuck) { resets++; log.push(`${w.time.toFixed(1)}s gave up: ${w.players.map((p) => `${Math.round(p.body.cx)},${p.body.bottom}`).join(' ')}`); w.respawn(); }
    for (const e of w.drainEvents()) {
      if (e.type === 'checkpoint') reached++;
      if (e.type === 'death') { deaths++; if (log.length < 12) log.push(`${w.time.toFixed(1)}s P${e.player} ${e.cause} at ${Math.round(e.x)},${Math.round(e.y)}`); }
      crew.event(e);
    }
  }
  return { won: w.phase === 'won', time: w.time, deaths, resets, reached, log, w, crew };
}
