/** npx tsx tests/game/where.ts <sizes> [levels]: only what went wrong in each level, and in which room of it. "7,2 yeet,nope" */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { readFileSync } from 'node:fs';
import { World } from '../../src/game/core/world.ts';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { LEVELS } from '../../src/game/levels/index.ts';
import { SOLVERS } from '../../src/game/bots/solvers.ts';

function go(id: string, n: number) {
  const def = LEVELS.find((l) => l.id === id)!, w = new World(def, n), crew = new BotCrew(w, SOLVERS[id](n)), bad = new Map<string, number>();
  const source = readFileSync(new URL(`../../src/game/levels/${id}.ts`, import.meta.url), 'utf8').split('\n').slice(0), from = source.findIndex((l) => l.includes('  rooms:'));
  const names: string[] = [];
  for (const l of source.slice(from + 1)) { if (/^ {4}[a-zA-Z]/.test(l)) names.push(l.trim().slice(0, 70)); else if (/^ {4}\/\//.test(l)) continue; if (l.startsWith('  ],')) break; }
  const starts = Object.entries(w.level.marks).map(([k, x]) => ({ i: +k.split('/')[0], x })).filter((m) => !Number.isNaN(m.i)), first = new Map<number, number>();
  for (const { i, x } of starts) first.set(i, Math.min(first.get(i) ?? Infinity, x));
  const room = (x: number) => { let best = 0; for (const [i, at] of first) if (at - 60 <= x && i > best) best = i; return (names[best]?.startsWith('checkpoint') ? names[best + 1] : names[best]) ?? String(best); };
  const note = (what: string, x: number) => { const k = `${what} @ ${room(x)}`; bad.set(k, (bad.get(k) ?? 0) + 1); };
  let resets = 0;
  while (w.phase !== 'won' && w.time < 420 && resets < 3) {
    w.step(crew.inputs());
    if (crew.stuck) { resets++; note('STUCK ' + w.players.map((p) => Math.round(p.body.cx) + ',' + p.body.bottom).join(' '), Math.max(...w.players.map((p) => p.body.cx)) - 40); w.respawn(); }
    for (const e of w.drainEvents()) { if (e.type === 'death') note(e.cause, e.x); crew.event(e); }
  }
  return { id, n, won: w.phase === 'won', t: Math.round(w.time), bad: [...bad].map(([k, c]) => `${c}x ${k}`) };
}
if (process.send) process.on('message', (m: any) => { try { process.send!(go(m.id, m.n)); } catch (e) { process.send!({ ...m, won: false, t: 0, bad: ['CRASH ' + (e as Error).stack?.slice(0, 200)] }); } });
else {
  const [sizes = '2,3,4,5,6,7', only] = process.argv.slice(2), queue = sizes.split(',').flatMap((n) => LEVELS.filter((l) => !only || only.split(',').includes(l.id)).map((l) => ({ id: l.id, n: +n }))), out: any[] = [];
  await Promise.all(Array.from({ length: Math.min(queue.length, 12, Math.max(1, availableParallelism() - 5)) }, () => new Promise<void>((done) => {
    const child = fork(process.argv[1], [], { execArgv: process.execArgv }), next = () => { const j = queue.shift(); if (j) child.send(j); else { child.kill(); done(); } };
    child.on('message', (m) => { out.push(m); next(); }); next();
  })));
  out.sort((a, b) => LEVELS.findIndex((l) => l.id === a.id) - LEVELS.findIndex((l) => l.id === b.id) || a.n - b.n);
  for (const r of out) if (!r.won || r.bad.some((b: string) => b.includes('STUCK')) || r.bad.length > 1) console.log(`${r.id} ${r.n}: ${r.won ? 'ok' : 'NO'} ${r.t}s\n   ${r.bad.join('\n   ')}`);
  console.log(`${out.filter((r) => r.won).length}/${out.length} finished, longest ${Math.max(...out.map((r) => r.t))}s`);
}
