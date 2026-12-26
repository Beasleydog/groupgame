import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Key } from '../entities/key.ts';
import { Spring } from '../entities/spring.ts';
import { bridge, button } from './parts.ts';
import type { LevelBuilder } from '../level/builder.ts';
import type { Ref, Room } from './room.ts';

/** Too far to jump, not too far to be thrown. */
export const THROW_GAP = 6.6;

/** The launch team holds a counterweight while the flyer sets the far switch. */
function launch(b: LevelBuilder, r: Ref) {
  if (b.n > 2) {
    const w = (b.n - 1) * 36 + 8;
    button(b, r('crew'), b.n - 1, { w, across: b.x + w + (4 + THROW_GAP) * TILE }).flat(1);
  }
  b.flat(3).mark(r('edge'));
  return bridge(b, THROW_GAP, b.n > 2 ? `${r('crew')} & ${r('over')}` : r('over'), { stay: true });
}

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
  }
  const ready = () => bot.on(bot.n > 2 ? `${r('crew')} & ${r('over')}` : r('over'));
  if (bot.role && bot.n > 2) yield* bot.hold(bot.spread(r('crew'), bot.slot, bot.n - 1), ready);
  else yield* bot.until(ready);
  yield* bot.idle(0.6);
}

/** Throw somebody across; they send the bridge. Needs the grab ability. `landing` in tiles. */
export const throwGap = (o: { sign?: string; landing?: number } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 4.2);
    launch(b, r).flat(o.landing ?? 2);
    button(b, r('over'), 1, { latch: true }).flat(o.landing ?? 2);
  },
  solve: throwOver,
});

/** Half the group, but somebody always has to stay behind and throw. */
const flyers = (n: number) => Math.max(1, Math.floor(n / 2));

/**
 * The far pad wants half the group, so it is one throw after another. Nobody can throw themselves:
 * the last one left has to be somebody everyone else trusts to stay behind.
 */
export const airlift = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 4.2);
    b.flat(2).flatPx(b.n * 34).mark(r('edge'));
    bridge(b, THROW_GAP, r('over'), { stay: true }).flat(1.5);
    button(b, r('over'), flyers(b.n), { latch: true }).flat(1.5);
  },
  *solve(bot, r) {
    const x = bot.at(r('edge')), over = () => bot.on(r('over')), { role, w } = bot, crew = flyers(bot.n);
    // Second in line throws. The first flies, then the third, the fourth...
    const order = [0, ...Array.from({ length: crew - 1 }, (_, i) => i + 2)], turn = order.indexOf(role);
    const who = (k: number) => w.players[bot.n - 1 - k], ready = (k: number) => {
      const p = who(k); return p.grounded && Math.abs(p.body.cx - x + 26) < 9 && Math.abs(p.body.vx) < 10;
    };
    const across = (k: number) => who(k).grounded && who(k).body.cx > x + THROW_GAP * TILE;
    yield* bot.lineUp(x - 26);
    if (role === 1) {
      for (const k of order) {
        while (!across(k)) {
          yield* bot.go(x - 60, { tol: 4 });
          yield* bot.until(() => ready(k) || across(k));
          if (across(k)) break;
          bot.right = true; yield; yield* bot.idle(0.1);
          while (!bot.p.holding) yield* bot.press();
          while (bot.b.cx < x - 4) { bot.right = true; yield; }
          yield* bot.press();
          yield* bot.until(() => who(k).grounded);
        }
      }
    } else if (turn >= 0) {
      if (turn) {
        const home = () => who(1).grounded && !who(1).holding && Math.abs(who(1).body.cx - x + 60) < 8 && Math.abs(who(1).body.vx) < 10;
        yield* bot.go(x - 96 - (turn - 1) * 34);
        yield* bot.until(() => across(order[turn - 1]) && home());
        yield* bot.go(x - 96, { tol: 5 });
        yield* bot.settle();
        yield* bot.hopTo(x - 26);
      } else yield* bot.go(x - 26, { tol: 4 });
      yield* bot.until(() => bot.p.heldBy !== null);
      yield* bot.until(() => bot.p.heldBy === null);
      while (!bot.p.grounded) { bot.right = true; yield; }
      yield* bot.hold(bot.spread(r('over'), turn, crew), over);
    } else yield* bot.go(x - 96 - (role - 2) * 34);
    yield* bot.until(over);
    yield* bot.idle(0.6);
  },
});

/** As throwGap, but the key is over there too, and a spring sends its hero back up. */
export const throwForKey = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 4.2);
    launch(b, r);
    b.add(Key, { x: b.x + 2 * TILE + 10, y: b.y - 40 }).flat(3);
    button(b, r('over'), 1, { latch: true }).flat(1);
    b.add(Spring, { x: b.x, y: b.y, power: 900 }).flat(2);
  },
  *solve(bot, r) {
    yield* throwOver(bot, r);
    if (bot.role > 0) yield* bot.idle(0.8 + bot.role * 0.1);
  },
});
