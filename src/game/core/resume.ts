import { Checkpoint } from '../entities/checkpoint.ts';
import { World } from './world.ts';

const flags = (w: World) => w.entities.filter((e): e is Checkpoint => e instanceof Checkpoint);

/**
 * The same level for a different number of people, from the last flag the old group reached. A level is
 * built to fit its group, so somebody joining or leaving halfway needs a new one. `was`: for each new
 * place, the slot that person had before, or null for somebody new.
 */
export function resume(old: World, was: readonly (number | null)[]): World {
  const w = new World(old.def, was.length, old.mode, old.seed);
  const reached = flags(old).filter((f) => f.state.done).length, all = flags(w);
  w.time = old.time;
  was.forEach((s, i) => { if (s !== null) Object.assign(w.stats[i], old.stats[s]); });
  if (!reached) return w;
  for (const f of all.slice(0, reached)) f.state = { touched: was.map((_, i) => i), done: true };
  const { x, y } = all[reached - 1].props;
  // Hats come along: the stands they came from are behind us.
  const lost = old.savedPowers.filter((_, s) => !was.includes(s)).filter((p) => p !== null);
  w.players.forEach((p, i) => { const s = was[i]; p.power = s === null ? null : old.savedPowers[s] ?? null; });
  for (const p of w.players) if (!p.power && lost.length) p.power = lost.pop()!;
  w.saveCheckpoint(x, y);
  w.respawn();
  w.events = w.events.filter((e) => e.type === 'respawn');
  return w;
}
