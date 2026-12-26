/** npx tsx tests/game/room-trace.ts room n slot from to [every]: one bot in one lab room, moment by moment. */
import { ROOMS } from './lab.ts';
import * as R from '../../src/game/rooms/index.ts';
import { World } from '../../src/game/core/world.ts';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
const [name, n, slot, from, to, every = '4'] = process.argv.slice(2);
const def = R.defineLevel({ id: name, name, hint: '', theme: THEMES.mango, ability: ROOMS[name].ability ?? 'shove', teams: true, rooms: (k) => [R.start(), ROOMS[name].room(k), R.checkpoint(), R.exit()] });
const w = new World(def, +n), crew = new BotCrew(w, R.solverFor(def, +n));
console.log(JSON.stringify(w.level.marks));
while (w.time < +to && w.phase !== 'won') {
  const i = crew.inputs(); w.step(i);
  for (const e of w.drainEvents()) { if (e.type === 'respawn') crew.respawned(); if (e.type === 'death' && w.time > +from) console.log('  death', e.player, e.cause); }
  if (w.time < +from || w.ticks % +every) continue;
  if (slot === 'all') { console.log(w.time.toFixed(2), w.players.map((p) => `${Math.round(p.body.cx)},${Math.round(p.body.bottom)}${i[p.slot].left ? 'L' : ''}${i[p.slot].right ? 'R' : ''}${i[p.slot].jump ? 'J' : ''}/${Object.values((crew.bots[p.slot] as any).syncs).join('.')}`).join('  ')); continue; }
  const p = w.players[+slot], k = i[+slot], g = w.physics.groundUnder(p.body);
  console.log(w.time.toFixed(2), `x${p.body.cx} feet${p.body.bottom} v${p.body.vx.toFixed(0)},${p.body.vy.toFixed(0)}`, `${k.left ? 'L' : '-'}${k.right ? 'R' : '-'}${k.jump ? 'J' : '-'}${k.action ? 'A' : '-'}`, p.grounded ? `on ${(g?.owner as object)?.constructor?.name ?? 'ground'}` : 'air');
}
