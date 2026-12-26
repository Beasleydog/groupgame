/**
 * npx tsx tests/game/slack.ts: how much time people have to spare where something chases them.
 * Bots do not talk, hesitate or argue, so a chase they only just survive is unfair.
 */
import { World } from '../../src/game/core/world.ts';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { SOLVERS } from '../../src/game/bots/solvers.ts';
import { LEVELS } from '../../src/game/levels/index.ts';
import { Chaser } from '../../src/game/entities/chaser.ts';

for (const l of LEVELS) {
  const cells: string[] = [];
  for (const n of [2, 4, 7]) {
    const w = new World(l, n), crew = new BotCrew(w, SOLVERS[l.id](n));
    if (!w.entities.some((e) => e instanceof Chaser)) break;
    const took = new Map<number, { from: number; to: number; speed: number; start: number; end: number }>();
    while (w.phase !== 'won' && w.time < 200) {
      w.step(crew.inputs());
      for (const e of w.drainEvents()) if (e.type === 'respawn') crew.respawned();
      for (const e of w.entities) if (e instanceof Chaser) {
        const xs = w.players.filter((p) => p.present).map((p) => p.body.x), t = took.get(e.id);
        if (!t && e.x > e.props.x) took.set(e.id, { from: w.time, to: 0, speed: e.props.speed, start: e.props.x, end: e.props.endAt });
        if (t && !t.to && xs.length && Math.min(...xs) > e.props.endAt) t.to = w.time;
      }
    }
    cells.push(`${n}: ` + [...took.values()].map((t) => `${(t.to - t.from).toFixed(0)}s of ${((t.end - t.start) / t.speed).toFixed(0)}s`).join(', '));
  }
  if (cells.length) console.log(l.id.padEnd(16), cells.join('  |  '));
}
