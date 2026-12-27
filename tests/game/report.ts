/** npx tsx tests/game/report.ts [level-id] [n] [seconds]: how the bots did, and where they got stuck. */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { DRAFTS, LEVELS as CAMPAIGN } from '../../src/game/levels/index.ts';
import { play } from '../../src/game/bots/play.ts';

const LEVELS = [...CAMPAIGN, ...DRAFTS];
const SIZES = [2, 3, 4, 5, 6, 7];
const [id, only, seconds = '300'] = process.argv.slice(2);
const detail = !!id && !process.send;

function run(levelId: string, n: number) {
  try {
    const r = play(LEVELS.find((l) => l.id === levelId)!, n, +seconds);
    const cell = r.won ? `${n}:ok ${r.time.toFixed(0)}s${r.deaths ? ` ${r.deaths}x` : ''}${r.resets ? ` RESET${r.resets}` : ''}` : `${n}:STUCK`;
    const note = r.won && !detail && !r.resets ? '' : `   n=${n} t=${r.time.toFixed(0)} ${r.w.players.map((p, i) => `P${i}[${r.crew.bots[i].stage}]${p.exited ? 'out' : `${Math.round(p.body.cx)},${p.body.bottom}`}`).join(' ')}\n      ${r.log.slice(0, 5).join(' | ')}${detail ? `\n      ${JSON.stringify(r.w.level.marks)}` : ''}`;
    return { cell, note, won: r.won };
  } catch (e) { return { cell: `${n}:CRASH`, note: `   n=${n} ${(e as Error).message}`, won: false }; }
}

if (process.send) {
  process.on('message', (m: { id: string; n: number }) => process.send!({ ...m, ...run(m.id, m.n) }));
} else {
  const jobs = LEVELS.filter((l) => !id || l.id === id).flatMap((l) => (only ? [+only] : SIZES).map((n) => ({ id: l.id, n })));
  const results = new Map<string, ReturnType<typeof run>>();
  // Biggest groups first: they take longest.
  const queue = [...jobs].sort((a, b) => b.n - a.n);
  if (jobs.length === 1) results.set(`${jobs[0].id}${jobs[0].n}`, run(jobs[0].id, jobs[0].n));
  else await Promise.all(Array.from({ length: Math.min(jobs.length, 8, Math.max(1, availableParallelism() - 3)) }, () => new Promise<void>((done) => {
    const child = fork(process.argv[1], [], { execArgv: process.execArgv });
    const next = () => { const j = queue.shift(); if (j) child.send(j); else { child.kill(); done(); } };
    child.on('message', (m: any) => { results.set(`${m.id}${m.n}`, m); next(); });
    next();
  })));
  for (const l of LEVELS) {
    const mine = jobs.filter((j) => j.id === l.id).map((j) => results.get(`${j.id}${j.n}`)!);
    if (!mine.length) continue;
    console.log(l.id.padEnd(16), mine.map((r) => r.cell).join('  '));
    for (const r of mine) if (r.note) console.log(r.note);
  }
  process.exit([...results.values()].every((r) => r.won) ? 0 : 1);
}
