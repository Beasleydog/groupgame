import { TILE } from '../core/constants.ts';
import { Balance } from '../entities/balance.ts';
import { Box } from '../entities/box.ts';
import { Mover } from '../entities/mover.ts';
import { crowd } from '../level/scale.ts';
import { heave } from './crates.ts';
import { button } from './parts.ts';
import type { Room } from './room.ts';

/**
 * Two platforms on a rope. The bigger group goes down to send the others up to a ledge, where a
 * button brings out the stairs. With two players there is no bigger group, so one is a ladder
 * (or, with `crate2p`, both push a heavy counterweight crate onto Pan A!).
 */
export const seesaw = (o: { sign?: string; crate2p?: boolean } = {}): Room => {
  const heavies = (n: number) => Math.ceil((n + 1) / 2);
  return {
    lay(b, r) {
      if (b.n < 3 && !o.crate2p) {
        b.flat(3);
        b.add(Mover, { x: b.x + 2, y: b.y - 58, w: 80, h: 58, dx: -82, when: r('stairs'), stay: true, look: 'platform' });
        b.mark(r('ledge')).risePx(112).flat(1);
      } else if (b.n < 3 && o.crate2p) {
        const w = 180, up = 5.2 * TILE, steps = r('stairs');
        if (o.sign) b.sign(o.sign, -6, 5);
        b.flat(2.4).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 52, h: 48, need: 2 }).flat(2.5);
        b.add(Balance, { x1: b.x, x2: b.x + w + 40, y: b.y, w, range: up, pulley: b.y - 9 * TILE, lock: steps, speed: 80, wake: 3, crates: true });
        b.mark(r('heavy'), w / 2).mark(r('light'), w * 1.5 + 40).x += Math.round(2 * w + 44);
        b.add(Mover, { x: b.x + 2, y: b.y - 1.75 * TILE, w: 90, h: 44, dx: -190, when: steps, stay: true, look: 'platform' });
        b.add(Mover, { x: b.x + 2, y: b.y - 3.5 * TILE, w: 90, h: 52, dx: -100, when: steps, stay: true, look: 'platform' });
        b.mark(r('ledge')).rise(5.2).flat(1);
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
      if (n < 3 && !o.crate2p) {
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
      if (n < 3 && o.crate2p) {
        const crateX = bot.at(r('crate')), floor = bot.floorAt(r('crate'));
        const bal = w.entities.find((e): e is Balance => e instanceof Balance && Math.abs(e.props.x1 + e.props.w / 2 - bot.at(r('heavy'))) < 4)!;
        yield* bot.lineUp(crateX - 18);
        yield* heave(bot, crateX, (c) => c.x >= bal.a.x + 12 || stairs());
        yield* bot.sync();
        if (bot.role === 0) {
          yield* bot.go(bal.b.cx, { tol: 12 });
          yield* bot.until(() => bal.b.y <= floor - 5 * TILE + 10 || stairs());
          yield* bot.go(bot.at(r('stairs')));
        } else {
          yield* bot.until(() => (w.players[n - 1].grounded && w.players[n - 1].body.cx >= bal.b.x + 8) || stairs());
          yield* bot.go(bal.a.x + 120, { tol: 12 });
          yield* bot.until(() => stairs() && bal.a.y <= floor + 4);
          yield* bot.idle(0.5);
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
