import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Button } from '../entities/button.ts';
import { Key } from '../entities/key.ts';
import { Mover } from '../entities/mover.ts';
import { towerFor, towerWall } from '../level/scale.ts';
import { button } from './parts.ts';
import type { Room } from './room.ts';

/**
 * Bots: build a tower of k against the wall at `wallX`. The one nearest is the bottom, the last in
 * line climbs, and big towers need one more person beside them as a step.
 */
function* climbTower(bot: Bot, k: number, wallX: number, reward: () => Script, done: () => boolean): Script {
  const who = (role: number) => bot.n - 1 - role, P = (role: number) => bot.w.players[who(role)];
  yield* bot.lineUp(wallX - 70);
  const role = bot.role, foot = wallX - 20, climber = bot.n - 1, step = k >= 3 ? k : -1;
  const up = (i: number) => P(i).grounded && Math.abs(P(i).body.cx - foot) < 14 && P(i).body.y === P(0).body.y - i * PLAYER.h;
  if (role === climber) {
    yield* bot.go(wallX - 226 - (climber - k) * 34);
    yield* bot.until(() => k === 0 || up(k - 1)); yield* bot.idle(0.3);
    if (step >= 0) {
      yield* bot.until(() => P(step).grounded && Math.abs(P(step).body.cx - (foot - 34)) < 6);
      yield* bot.mount(who(step));
    }
    if (k > 0) yield* bot.mount(who(k - 1));
    yield* bot.leap(() => bot.b.cx >= wallX + 20);
    yield* reward();
  } else if (role === 0 && k > 0) {
    yield* bot.go(foot, { tol: 3 });
    yield* bot.until(done);
  } else if (role < k) {
    yield* bot.go(wallX - 80 - role * 34);
    while (!done()) {
      yield* bot.until(() => up(role - 1) || done()); yield* bot.idle(0.2);
      if (!done()) yield* bot.mount(who(role - 1));
      // Somebody else may have climbed up first: get off and let them sort it out.
      while (up(role) && !done()) yield;
      if (!done()) yield* bot.go(wallX - 80 - role * 34);
    }
  } else if (role === step) {
    yield* bot.go(wallX - 190); yield* bot.until(() => up(k - 1));
    yield* bot.go(foot - 34, { tol: 3 });
    yield* bot.until(done);
  } else {
    yield* bot.go(wallX - 226 - (role - k) * 34);
    yield* bot.until(done);
  }
}

const height = (n: number, max = 9) => Math.min(max, towerFor(n));

/**
 * A wall only the top of a human tower can get over. On the far side a button opens the door at
 * its foot for everyone who was a step. `max` caps the tower.
 */
export const towerWallRoom = (o: { max?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    b.uses('stack');
    const wall = towerWall(height(b.n, o.max)), door = 60;
    if (o.sign) b.sign(o.sign, 0, 5.5);
    // The supporting crew keeps the floor down while the climber opens the other side.
    const width = 240 + b.n * 34;
    b.flatPx(width).mark(r('wall'));
    if (b.n > 2) b.add(Button, { x: b.x - width, y: b.y, w: width, emits: r('base'), need: b.n - 1, across: b.x + 2 * TILE });
    b.block(0, wall / TILE, 2, (wall - door) / TILE);
    b.add(Mover, { x: b.x + 4, y: b.y - door, w: 24, h: door, dy: -door + 4, when: b.n > 2 ? `${r('open')} & ${r('base')}` : r('open'), stay: true, look: 'gate', speed: 300 });
    b.flat(4);
    button(b, r('open'), 1, { latch: true }).flat(2);
  },
  *solve(bot, r) {
    const open = () => bot.on(r('open'));
    yield* climbTower(bot, height(bot.n, o.max), bot.at(r('wall')), () => bot.go(bot.at(r('open'))), open);
  },
});

/** A key on a shelf as high as the whole tower. Goes before a locked exit. */
export const keyShelf = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    b.uses('stack');
    const up = towerWall(height(b.n)) / TILE;
    if (o.sign) b.sign(o.sign, 0, 6.4);
    const width = Math.max(280, 140 + b.n * 34);
    if (b.n > 2) b.add(Button, { x: b.x, y: b.y, w: width, emits: r('base'), need: b.n - 1, across: b.x + width });
    b.flatPx(width).block(0, up, 4, 0.5).mark(r('shelf'));
    b.add(Key, { x: b.x + 110, y: b.y - up * TILE - 30, when: b.n > 2 ? r('base') : undefined }).flat(8);
  },
  *solve(bot, r) {
    const shelf = bot.at(r('shelf')), taken = () => bot.keyTaken();
    yield* climbTower(bot, height(bot.n), shelf, function* () { yield* bot.go(shelf + 100); yield* bot.until(taken); }, taken);
    // Whoever has the key goes first, or the others steal it back and forth all day.
    if (!bot.hasKey()) yield* bot.until(() => bot.doorOpen());
  },
});
