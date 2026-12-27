/**
 * npx tsx tests/game/pairs.ts [n] [part]: every two parts of a run next to each other, with a full group. Prints the ones where
 * bots die, which is usually a queue for the second one standing in the first.
 */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { World } from '../../src/game/core/world.ts';
import { run as playOut } from '../../src/game/bots/play.ts';
import * as R from '../../src/game/rooms/index.ts';
import { THEMES } from '../../src/game/levels/themes.ts';

const n = +(process.argv[2] ?? 7), only = process.argv[3], names = Object.keys(R.PARTS);
function attempt(parts: string) {
  const def = R.defineLevel({ id: 'pair', name: '', hint: '', theme: THEMES.mango, ability: 'shove', rooms: () => [R.start(), R.run(parts), R.checkpoint(), R.exit()] });
  const r = playOut(new World(def, n), R.solverFor(def, n), 60, 40);
  return r.won && !r.deaths && !r.resets ? '' : `${parts.padEnd(20)} ${r.won ? r.time.toFixed(0) + 's' : 'STUCK'} ${r.deaths}x ${r.log.slice(0, 3).join(' | ')}`;
}
if (process.send) process.on('message', (p: string) => process.send!(attempt(p)));
else {
  const jobs = names.flatMap((a) => names.map((b) => `${a} ${b}`)).filter((p) => !only || p.split(' ').includes(only)), bad: string[] = [], total = jobs.length;
  await Promise.all(Array.from({ length: Math.min(12, Math.max(1, availableParallelism() - 3)) }, () => new Promise<void>((done) => {
    const child = fork(process.argv[1], [String(n)], { execArgv: process.execArgv });
    const next = () => { const j = jobs.shift(); if (j) child.send(j); else { child.kill(); done(); } };
    child.on('message', (m: string) => { if (m) bad.push(m); next(); }); next();
  })));
  console.log(bad.sort().join('\n')); console.log(`${total - bad.length} of ${total} clean with ${n}`);
}
