import { World } from '../core/world.ts';
import type { LevelDef } from '../level/types.ts';
import { BotCrew } from './bot.ts';
import { SOLVERS } from './solvers.ts';

/** Have bots play a level without drawing it. Used by the tests. */
export function play(def: LevelDef, n: number, maxSeconds = 150) {
  const w = new World(def, n), crew = new BotCrew(w, SOLVERS[def.id](n));
  let deaths = 0;
  const log: string[] = [];
  while (w.phase !== 'won' && w.time < maxSeconds && deaths < 12) {
    w.step(crew.inputs());
    for (const e of w.drainEvents()) {
      if (e.type === 'death') { deaths++; if (log.length < 12) log.push(`${w.time.toFixed(1)}s P${e.player} ${e.cause} at ${Math.round(e.x)},${Math.round(e.y)}`); }
      if (e.type === 'respawn') crew.respawned();
    }
  }
  return { won: w.phase === 'won', time: w.time, deaths, log, w, crew };
}
