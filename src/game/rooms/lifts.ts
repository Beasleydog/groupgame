import { TILE } from '../core/constants.ts';
import { Balance } from '../entities/balance.ts';
import { Mover } from '../entities/mover.ts';
import { crowd } from '../level/scale.ts';
import { button } from './parts.ts';
import type { Room } from './room.ts';

/** Goes up once everybody is standing on it. */
export const lift = (o: { tiles?: number } = {}): Room => ({
  lay(b, r) {
    const up = o.tiles ?? 7, w = crowd(b.n, 1.5);
    b.add(Mover, { x: b.x, y: b.y, w, h: 24, dy: -up * TILE, riders: b.n, trip: true, speed: 110, returnSpeed: 220, look: 'platform' });
    b.mark(r('lift'), w / 2).x += Math.round(w) + 4;
    b.rise(up).mark(r('top')).flat(2);
  },
  *solve(bot, r) {
    yield* bot.lineUp(bot.at(r('lift')) - crowd(bot.n, 1.5) / 2 - 34);
    const floor = bot.floorAt(r('lift'));
    yield* bot.go(bot.spread(r('lift')));
    yield* bot.until(() => bot.b.bottom < floor - (o.tiles ?? 7) * TILE + 12);
  },
});

/** A raft over a pit that leaves once everybody is on it. */
export const ferry = (o: { tiles?: number } = {}): Room => ({
  lay(b, r) {
    const across = (o.tiles ?? 8) * TILE, w = crowd(b.n, 2);
    b.add(Mover, { x: b.x, y: b.y + 1, w, h: 24, dx: across, riders: b.n, trip: true, speed: 120, look: 'platform' });
    b.mark(r('raft'), w / 2).x += Math.round(w) + across;
    b.mark(r('shore')).flat(2);
  },
  *solve(bot, r) {
    // Once it sails, stop shuffling about: that holds the people behind against the shore.
    // Any order will do: from the left, whoever is there.
    const rank = () => bot.w.players.filter((p) => p.present && (p.body.cx < bot.b.cx || (p.body.cx === bot.b.cx && p.slot < bot.slot))).length;
    const place = bot.go(() => bot.spread(r('raft'), rank())), under = () => bot.w.physics.groundUnder(bot.b), sailing = () => under()?.owner instanceof Mover && Math.abs(under()!.movedX) > 0;
    while (!sailing() && !place.next().done) yield;
    yield* bot.until(() => Math.abs((under()?.right ?? 0) - bot.at(r('shore'))) < 8);
  },
});

/**
 * Two platforms on a rope. The bigger group goes down to send the others up to a ledge, where a
 * button brings out the stairs. With two players there is no bigger group, so one is a ladder.
 */
export const seesaw = (o: { sign?: string } = {}): Room => {
  const heavies = (n: number) => Math.ceil((n + 1) / 2);
  return {
    lay(b, r) {
      if (b.n < 3) {
        b.flat(3);
        b.add(Mover, { x: b.x + 2, y: b.y - 58, w: 80, h: 58, dx: -82, when: r('stairs'), stay: true, look: 'platform' });
        b.mark(r('ledge')).risePx(112).flat(1);
      } else {
        const w = Math.max(220, crowd(heavies(b.n))), up = 5 * TILE, steps = r('stairs');
        if (o.sign) b.sign(o.sign, -6, 5);
        b.flat(1);
        b.add(Balance, { x1: b.x, x2: b.x + w + 40, y: b.y, w, range: up, pulley: b.y - 9 * TILE, lock: steps, speed: 80, wake: b.n });
        b.mark(r('heavy'), w / 2).mark(r('light'), w * 1.5 + 40).x += Math.round(2 * w + 44);
        b.add(Mover, { x: b.x + 2, y: b.y - 1.7 * TILE, w: 90, h: 44, dx: -190, when: steps, stay: true, look: 'platform' });
        b.add(Mover, { x: b.x + 2, y: b.y - 3.4 * TILE, w: 90, h: 52, dx: -100, when: steps, stay: true, look: 'platform' });
        b.mark(r('ledge')).rise(5).flat(1);
      }
      button(b, r('stairs'), 1, { latch: true }).flat(2);
    },
    *solve(bot, r) {
      const { n, slot, w } = bot, stairs = () => bot.on(r('stairs')), ledge = bot.at(r('ledge'));
      if (n < 3) {
        if (slot === 0) {
          yield* bot.go(ledge - 20, { tol: 3 }); yield* bot.until(stairs);
          yield* bot.idle(1); yield* bot.go(ledge - 160);
        } else {
          yield* bot.go(ledge - 200);
          yield* bot.until(() => Math.abs(w.players[0].body.cx - ledge + 20) < 6);
          yield* bot.mount(0); yield* bot.leap(() => bot.b.cx >= ledge + 20);
          yield* bot.go(bot.at(r('stairs')));
        }
        return;
      }
      const k = heavies(n), aboard = (i: number) => w.players[i].grounded && w.players[i].body.cx > bot.at(r('light')) - (n - k) * 17;
      if (slot < k) {
        yield* bot.until(() => w.players.every((_, i) => i < k || aboard(i)));
        yield* bot.go(bot.spread(r('heavy'), slot, k), { tol: 12 });
        yield* bot.until(stairs); yield* bot.idle(3 + (n - slot) * 0.6);
      } else {
        yield* bot.until(() => slot === n - 1 || aboard(slot + 1));
        yield* bot.go(bot.spread(r('light'), slot - k, n - k));
        yield* bot.until(() => bot.b.bottom < w.players[0].body.bottom - 380 || stairs());
        yield* bot.go(bot.at(r('stairs')));
      }
    },
  };
};
