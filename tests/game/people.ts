/** npx tsx tests/game/people.ts [n] [seeds] [level-id...]: how a group that fumbles and messes about gets on. */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { LEVELS } from '../../src/game/levels/index.ts';
import { playLikePeople } from '../../src/game/bots/play.ts';

const [n = '7', seeds = '5', ...ids] = process.argv.slice(2);
if (process.send) {
  process.on('message', (m: { id: string; seed: number }) => {
    const r = playLikePeople(LEVELS.find((l) => l.id === m.id)!, +n, m.seed);
    process.send!({ ...m, won: r.won, time: r.time, deaths: r.deaths, resets: r.resets, log: r.log });
  });
} else {
  const levels = LEVELS.filter((l) => !ids.length || ids.includes(l.id));
  const queue = levels.flatMap((l) => Array.from({ length: +seeds }, (_, i) => ({ id: l.id, seed: i + 1 }))), all: any[] = [];
  await Promise.all(Array.from({ length: Math.max(1, availableParallelism() - 4) }, () => new Promise<void>((done) => {
    const child = fork(process.argv[1], process.argv.slice(2), { execArgv: process.execArgv });
    const next = () => { const j = queue.shift(); if (j) child.send(j); else { child.kill(); done(); } };
    child.on('message', (m) => { all.push(m); next(); });
    next();
  })));
  for (const l of levels) {
    const mine = all.filter((r) => r.id === l.id).sort((a, b) => a.seed - b.seed);
    console.log(l.id.padEnd(16), mine.map((r) => `${r.won ? '' : 'STUCK '}${r.time.toFixed(0)}s ${r.deaths}x${r.resets ? ` R${r.resets}` : ''}`.padEnd(13)).join(' '));
    if (ids.length) for (const r of mine) console.log(`  ${r.seed}: ${r.log.join(' | ')}`);
  }
}
