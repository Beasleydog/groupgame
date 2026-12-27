/**
 * npx tsx tests/game/density.ts [n]: how much there is to avoid in each level, counted the way docs/level-design.md
 * counts it in Super Mario Bros.: things that kill, meetings with them, and the longest stretch without one.
 */
import { World } from '../../src/game/core/world.ts';
import { TILE } from '../../src/game/core/constants.ts';
import { LevelBuilder } from '../../src/game/level/builder.ts';
import { LEVELS } from '../../src/game/levels/index.ts';

/** Where along the level each kind of entity is dangerous. */
const DEADLY = /^(Spikes|Laser|Grump|EvilLevi|LeviLauncher|Bully|Crumble|Shy|Blaze|Stomper|Popper|Spitter|BigGuy)$/;
export function density(l: (typeof LEVELS)[number], n: number) {
  const w = new World(l, n, 'together', 1), width = w.level.bounds.right / TILE;
  // A pit is a stretch with no deep ground under it.
  const pits: number[] = [];
  for (let x = 0, was = true; x < w.level.bounds.right; x += 10) {
    const ground = w.level.solids.some((s) => s.h > 400 && s.x <= x + 10 && s.x + s.w > x);
    if (!ground && was) pits.push(x / TILE);
    was = ground;
  }
  const at = [...pits, ...w.entities.filter((e) => DEADLY.test(e.constructor.name)).map((e) => ((e.props as { x: number }).x) / TILE)].sort((a, b) => a - b);
  const meetings = at.filter((x, i) => !i || x - at[i - 1] > 4).length;
  const [calm, from] = [0, ...at].map((x, i) => [(at[i] ?? width) - x, x]).sort((a, b) => b[0] - a[0])[0];
  // Which rooms the quiet stretch runs through, counted from 0.
  const probe = new LevelBuilder(n), quiet: number[] = [];
  l.rooms(n).forEach((room, i) => { const x0 = probe.x / TILE; room.lay(probe, (s) => `${i}/${s}`); if (probe.x / TILE > from + 3 && x0 < from + calm - 3 && !room.checkpoint) quiet.push(i); });
  return { quiet: quiet.join(','), width, dangers: at.length, per100: (100 * at.length) / width, meetings: (100 * meetings) / width, calm };
}
if (process.argv[1]?.includes('density')) {
  const n = +(process.argv[2] ?? 4), all = LEVELS.map((l) => ({ id: l.id, ...density(l, n) }));
  console.log('level'.padEnd(17) + 'tiles  dangers/100  meetings/100  longest calm');
  for (const d of all) console.log(d.id.padEnd(17) + d.width.toFixed(0).padEnd(7) + d.per100.toFixed(1).padEnd(13) + d.meetings.toFixed(1).padEnd(14) + d.calm.toFixed(0) + (d.meetings < 4 || d.calm > 35 ? `  <- rooms ${d.quiet}` : ''));
  const mean = (k: 'width' | 'per100' | 'meetings' | 'calm') => (all.reduce((a, d) => a + d[k], 0) / all.length).toFixed(1);
  console.log(`mean             ${mean('width')}  ${mean('per100')}  ${mean('meetings')}  ${mean('calm')}`);
}
