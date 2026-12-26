import { PLAYER } from '../core/constants.ts';
import type { Bot } from '../bots/bot.ts';
import { Ember } from '../entities/ember.ts';
import { crowd, lerpN } from '../level/scale.ts';
import { gate } from './parts.ts';
import { nest, type Room } from './room.ts';

/**
 * Wraps terrain: a lit bomb has to get to the far end, and nobody can hold it for long. It passes
 * by touch, and hands that just had it are too hot to take it back, so it goes round the group.
 */
export const hotPotato = (rooms: Room[], o: { fuse?: number; sign?: string } = {}): Room => {
  const inner = nest(rooms);
  return {
    lay(b, r) {
      if (o.sign) b.sign(o.sign, 0, 5);
      b.flat(2).flatPx(crowd(b.n)).mark(r('bomb'), 60);
      const x = b.x + 60, y = b.y - 26;
      b.flat(4);
      inner.lay(b, r);
      b.flat(2).mark(r('goal'));
      b.add(Ember, { x, y, fuse: o.fuse ?? lerpN(b.n, 5, 4.2), cool: b.n < 3 ? 1 : Math.min(4, 1.1 * (b.n - 1)), goalX: b.x, goalY: b.y, emits: r('boom') });
      b.flat(1.5);
      gate(b, r('boom'), r('gate'), { stay: true, speed: 900 }).flat(1.5);
    },
    *solve(bot, r) {
      const bomb = bot.w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === r('boom'))!;
      yield* bot.go(bot.at(r('bomb')) - 40 - bot.role * 33); yield* bot.settle(); yield* bot.sync();
      const legs = bot.go(() => {
        const goal = bot.at(r('goal')), x = aim(bot, bomb, goal), me = bot.b.cx;
        if (!bot.p.grounded && bot.b.vx > 60 && bot.nearEdge(0)) return goal;
        // Waiting with your toes over the edge is asking to be pushed.
        return x - me < 34 && bot.p.grounded && bot.nearEdge(1, 48) && !bot.nearEdge(-1, 50) ? me - 40 : x;
      });
      while (!bomb.state.done) { legs.next(); yield; }
      yield* bot.idle(0.5 + bot.role * 0.1);
    },
  };
};

/**
 * Nobody ever turns back: that is how people end up in pits. The carrier runs, then stops somewhere
 * solid when the fuse gets short, and whoever may take it catches up. The rest stay on their heels.
 */
function aim(bot: Bot, bomb: Ember, goal: number): number {
  const { w, slot } = bot, me = bot.b.cx;
  if (bomb.by === null) return bot.role === 0 ? bomb.props.x : me;
  const h = w.players[bomb.by].body, urgent = bomb.left < bomb.props.fuse * 0.72;
  const free = w.players.filter((p) => p.slot !== bomb.by && p.present && bomb.ready(p.slot, w));
  if (slot === bomb.by) {
    const near = free.some((p) => p.body.cx > me + 10) || !free.length;
    return !urgent || near || !bot.p.grounded || bot.nearEdge(1, 40) || bot.nearEdge(-1, 70) ? goal : me;
  }
  if (free.some((p) => p.slot === slot) && urgent) return Math.max(me, h.cx);
  const place = w.players.filter((p) => p.slot !== bomb.by && p.body.cx <= h.cx).sort((a, b) => b.body.cx - a.body.cx).findIndex((p) => p.slot === slot);
  return Math.max(me, h.cx - 44 - Math.max(0, place) * (PLAYER.w + 5));
}
