import { Ember } from '../entities/ember.ts';
import { crowd } from '../level/scale.ts';
import { gate } from './parts.ts';
import { nest, type Room } from './room.ts';

/**
 * Wraps terrain: a lit bomb has to get to the far end, and nobody can hold it for long. It passes
 * by touch, in rounds. Aim for a gold arrow.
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
      b.add(Ember, { x, y, fuse: o.fuse ?? 2.25, goalX: b.x, goalY: b.y, emits: r('boom') });
      b.flat(1.5);
      gate(b, r('boom'), r('gate'), { stay: true, speed: 900 }).flat(1.5);
    },
    *solve(bot, r) {
      const bomb = bot.w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === r('boom'))!;
      yield* bot.lineUp(bot.at(r('bomb')) - 55, undefined, 31);
      const goal = bot.at(r('goal'));
      // Keep the queue tight. Each runner jumps from the same spot instead of
      // waiting for the previous runner to land and losing contact with the fuse.
      while (!bomb.state.done) {
        const b = bot.b, floor = bot.w.physics.groundUnder(b);
        bot.right = b.cx < goal + 34;
        bot.jump = bot.p.grounded ? !!floor && floor.right - b.cx < 39 && floor.right < goal : b.vy < 0;
        // Splash whoever is about to go off, if they are just ahead.
        const at = bomb.by === null ? null : bot.w.players[bomb.by].body;
        bot.action = bot.p.power === 'water' && !!at && !bomb.doused && bomb.left < 0.7 && at.x > b.cx && at.x - b.cx < 110;
        yield;
      }
      yield* bot.idle(0.5 + bot.role * 0.1);
    },
  };
};
