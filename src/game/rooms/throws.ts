import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Key } from '../entities/key.ts';
import { Spring } from '../entities/spring.ts';
import { bridge, button } from './parts.ts';
import type { Ref, Room } from './room.ts';

/** Too far to jump, not too far to be thrown. */
export const THROW_GAP = 6.6;

/** Bots: the two in front do it, and the one nearest the edge flies. */
function* throwOver(bot: Bot, r: Ref): Script {
  const x = bot.at(r('edge')), flyer = bot.w.players[bot.n - 1];
  yield* bot.lineUp(x - 26);
  if (bot.role === 1) {
    yield* bot.go(x - 60, { tol: 4 });
    yield* bot.until(() => flyer.grounded && Math.abs(flyer.body.cx - x + 26) < 8 && Math.abs(flyer.body.vx) < 10);
    bot.right = true; yield; yield* bot.idle(0.1);
    while (!bot.p.holding) yield* bot.press();
    while (bot.b.cx < x - 4) { bot.right = true; yield; }
    yield* bot.press();
  } else if (bot.role === 0) {
    yield* bot.go(x - 26, { tol: 4 });
    yield* bot.until(() => bot.p.heldBy !== null);
    yield* bot.until(() => bot.p.heldBy === null);
    while (!bot.p.grounded) { bot.right = true; yield; }
    yield* bot.go(bot.at(r('over')));
  } else yield* bot.go(x - 130 - (bot.role - 1) * 34);
  yield* bot.until(() => bot.on(r('over')));
  yield* bot.idle(0.6);
}

/** Throw somebody across; they send the bridge. Needs the grab ability. `landing` in tiles. */
export const throwGap = (o: { sign?: string; landing?: number } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 4.2);
    b.flat(3).mark(r('edge'));
    bridge(b, THROW_GAP, r('over'), { stay: true }).flat(o.landing ?? 2);
    button(b, r('over'), 1, { latch: true }).flat(o.landing ?? 2);
  },
  solve: throwOver,
});

/** As throwGap, but the key is over there too, and a spring sends its hero back up. */
export const throwForKey = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 4.2);
    b.flat(3).mark(r('edge'));
    bridge(b, THROW_GAP, r('over'), { stay: true });
    b.add(Key, { x: b.x + 2 * TILE + 10, y: b.y - 40 }).flat(3);
    button(b, r('over'), 1, { latch: true }).flat(1);
    b.add(Spring, { x: b.x, y: b.y, power: 900 }).flat(2);
  },
  *solve(bot, r) {
    yield* throwOver(bot, r);
    if (bot.role > 0) yield* bot.idle(0.8 + bot.role * 0.1);
  },
});
