import { TICK } from '../core/constants.ts';
import { Watcher } from '../entities/watcher.ts';
import { crowd, lerpN } from '../level/scale.ts';
import { button } from './parts.ts';
import { nest, type Room } from './room.ts';

/** Longer than any jump, with a moment to skid to a halt. */
const SETTLE = 0.95;

/**
 * Wraps other rooms: an eye opens over them now and then, and while it does nobody may move. It
 * goes away once everybody is through, so nobody gets to stand safely at the end and laugh.
 */
export const watched = (rooms: Room[], o: { shut?: number; open?: number; sign?: string } = {}): Room => {
  const inner = nest(rooms);
  return {
    lay(b, r) {
      if (o.sign) b.sign(o.sign, 0, 5.4);
      b.flat(3).flatPx(crowd(b.n, 0));
      const x = b.x, top = b.y;
      inner.lay(b, r);
      b.flat(1);
      button(b, r('safe'), b.n, { latch: true });
      const y = Math.min(top, b.y) - 700;
      b.add(Watcher, { x, y, w: b.x - x, h: Math.max(top, b.y) - y, shut: o.shut ?? lerpN(b.n, 3.2, 3.8), open: o.open ?? 1.5, off: r('safe') });
      b.flat(2);
    },
    *solve(bot, r) {
      const eye = bot.w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.off === r('safe'))!;
      const legs = (function* () { yield* inner.solve(bot, r); yield* bot.hold(bot.spread(r('safe')), () => bot.on(r('safe'))); })();
      const inside = () => bot.b.right > eye.props.x - 20;
      for (;;) {
        const freeze = inside() && !bot.on(r('safe')) && (eye.active || eye.left < SETTLE);
        // Whatever is already in the air has to come down first.
        if (freeze && bot.p.grounded && eye.left < SETTLE) { bot.action = bot.p.stone; yield; continue; }
        if (legs.next().done) break;
        yield;
      }
      yield* bot.idle(TICK * 6);
    },
  };
};
