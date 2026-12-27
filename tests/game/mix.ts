/** Two things at once: npx tsx tests/game/mix.ts <wraps> <rooms> [sizes]. mix.ts tied,watched gong,hoop 2,4,7. Rooms are names from lab.ts; "all" is all of them. */
import { fork } from 'node:child_process';
import { availableParallelism } from 'node:os';
import { World } from '../../src/game/core/world.ts';
import { run } from '../../src/game/bots/play.ts';
import * as R from '../../src/game/rooms/index.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { ROOMS } from './lab.ts';

export const WRAPS: Record<string, (room: R.Room) => R.Room> = {
  plain: (r) => r, tied: (r) => R.tied([r]), swapped: (r) => R.swapped([r]), watched: (r) => R.watched([r]), shelled: (r) => R.shelled([r]),
  dark: (r) => R.dark([r]), darkSwap: (r) => R.dark([R.swapped([r])]), watchSwap: (r) => R.swapped([R.watched([r])]), chaseSwap: (r) => R.swapped([R.chase([R.terrain((b) => b.flat(5)), r], { speed: () => 45 })]), chaseTied: (r) => R.chase([R.terrain((b) => b.flat(5)), R.tied([r])], { speed: () => 45 }), watchTied: (r) => R.watched([R.tied([r])]), darkTied: (r) => R.dark([R.tied([r])]), swapTied: (r) => R.swapped([R.tied([r])]), shellSwap: (r) => R.swapped([R.shelled([r])]), shellTied: (r) => R.shelled([R.tied([r])]), bomb: (r) => R.hotPotato([r]), riftSwap: (r) => R.swapped([R.rift([R.shared(r)])]), riftWatch: (r) => R.watched([R.rift([R.shared(r)])]), riftChase: (r) => R.chase([R.terrain((b) => b.flat(5)), R.rift([R.shared(r)])], { speed: () => 45 }),
  chase: (r) => R.chase([R.terrain((b) => b.flat(5)), r], { speed: () => 60 }), rift: (r) => R.rift([R.shared(r)]),
};
export function mixed(wrap: string, name: string, n: number, seconds = 170) {
  const { room, ability = 'grab' } = ROOMS[name];
  const def = R.defineLevel({ id: 'mix', name, hint: '', theme: THEMES.mango, ability, teams: true, rooms: (k) => [R.start(), WRAPS[wrap](room(k)), R.checkpoint(), R.exit()] });
  return run(new World(def, n), R.solverFor(def, n), seconds, 60);
}
if (process.send) process.on('message', (j: any) => {
  let cell: string, note = '';
  try { const r = mixed(j.wrap, j.name, j.n); cell = `${j.n}:${r.won ? 'ok' : 'NO'} ${r.time.toFixed(0)}s${r.deaths ? ` ${r.deaths}x` : ''}${r.resets ? ` R${r.resets}` : ''}`; if (!r.won) note = r.log.slice(0, 2).join(' | ').slice(0, 170); } catch (e) { cell = `${j.n}:CRASH`; note = (e as Error).message; }
  process.send!({ ...j, cell, note });
});
else if (process.argv[1]?.endsWith('mix.ts')) {
  const [wraps, names, sizes = '2,4,7'] = process.argv.slice(2), known = Object.keys(ROOMS);
  const jobs = wraps.split(',').flatMap((wrap) => (names === 'all' ? known : names.split(',')).flatMap((name) => sizes.split(',').map((n) => ({ wrap, name, n: +n })))), queue = [...jobs], out = new Map<string, any>();
  await Promise.all(Array.from({ length: Math.min(jobs.length, 10, Math.max(1, availableParallelism() - 6)) }, () => new Promise<void>((done) => {
    const child = fork(process.argv[1], [], { execArgv: process.execArgv }), next = () => { const j = queue.shift(); if (j) child.send(j); else { child.kill(); done(); } };
    child.on('message', (m: any) => { out.set(m.wrap + m.name + m.n, m); next(); }); next();
  })));
  for (const key of new Set(jobs.map((j) => `${j.wrap} ${j.name}`))) { const row = jobs.filter((j) => `${j.wrap} ${j.name}` === key).map((j) => out.get(j.wrap + j.name + j.n)); console.log(key.padEnd(24), row.map((m) => m.cell).join('  '), row.find((m) => m.note) ? '\n     ' + row.find((m) => m.note).note : ''); }
}
