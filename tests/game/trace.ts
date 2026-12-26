/** npx tsx tests/game/trace.ts level n slot|all from to [every]: one bot, moment by moment. */
import { World } from '../../src/game/core/world.ts';
import { LEVELS } from '../../src/game/levels/index.ts';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { SOLVERS } from '../../src/game/bots/solvers.ts';
const [id, n, slot, from, to, every = '3'] = process.argv.slice(2);
const def = LEVELS.find((l) => l.id === id)!, w = new World(def, +n), crew = new BotCrew(w, SOLVERS[id](+n));
while (w.time < +to && w.phase !== 'won') {
  const i = crew.inputs();
  w.step(i);
  for (const e of w.drainEvents()) { if (e.type === 'respawn') crew.respawned(); if (e.type === 'death' && w.time > +from) console.log('  death', e.player, e.cause); }
  if (w.time < +from || w.ticks % +every) continue;
  if (slot === 'all') { console.log(w.time.toFixed(2), w.players.map((p) => `${Math.round(p.body.cx)},${Math.round(p.body.bottom)}${i[p.slot].left ? 'L' : ''}${i[p.slot].right ? 'R' : ''}${i[p.slot].jump ? 'J' : ''}/${Object.values((crew.bots[p.slot] as any).syncs).join('.')}`).join('  ')); continue; }
  const p = w.players[+slot], k = i[+slot], g = w.physics.groundUnder(p.body);
  console.log(w.time.toFixed(2), `x${p.body.x}..${p.body.right} feet${p.body.bottom} v${p.body.vx.toFixed(0)},${p.body.vy.toFixed(0)}`,
    `${k.left ? 'L' : '-'}${k.right ? 'R' : '-'}${k.jump ? 'J' : '-'}${k.action ? 'A' : '-'}`, p.grounded ? `on ${(g?.owner as any)?.constructor?.name ?? 'ground'}` : 'air', `load${w.physics.loadOn(p.body).size}`, `stage${crew.bots[+slot].stage}`);
}
