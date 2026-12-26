import { World } from '../core/world.ts';
import type { LevelDef } from '../level/types.ts';
import { BotCrew, type Solver } from './bot.ts';
import { SOLVERS } from './solvers.ts';

/** Longer than any one stretch between checkpoints takes. */
const PATIENCE = 75;

/**
 * Have bots play a level without drawing it. Used by the tests. Bots that get tangled up do what
 * people do, and pick "Back to checkpoint": `resets` counts those. A level that needs one every
 * time has a dead end.
 */
export function play(def: LevelDef, n: number, maxSeconds = 300) {
  return run(new World(def, n), SOLVERS[def.id](n), maxSeconds);
}
export function run(w: World, solver: Solver, maxSeconds: number, patience = PATIENCE) {
  const crew = new BotCrew(w, solver);
  let deaths = 0, resets = 0, since = 0, reached = 0;
  const log: string[] = [];
  while (w.phase !== 'won' && w.time < maxSeconds && deaths < 12) {
    w.step(crew.inputs());
    if (w.time - since > patience) { resets++; since = w.time; log.push(`${w.time.toFixed(1)}s gave up: ${w.players.map((p) => `${Math.round(p.body.cx)},${p.body.bottom}`).join(' ')}`); w.respawn(); }
    for (const e of w.drainEvents()) {
      if (e.type === 'checkpoint') { reached++; since = w.time; }
      if (e.type === 'death') { deaths++; since = w.time; if (log.length < 12) log.push(`${w.time.toFixed(1)}s P${e.player} ${e.cause} at ${Math.round(e.x)},${Math.round(e.y)}`); }
      if (e.type === 'respawn') crew.respawned();
    }
  }
  return { won: w.phase === 'won', time: w.time, deaths, resets, reached, log, w, crew };
}
