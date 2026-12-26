import type { MoverProps } from '../entities/mover.ts';
import { crowd, share } from '../level/scale.ts';
import { bridge, button, gate } from './parts.ts';
import type { Room } from './room.ts';

/** Nobody goes on until everybody is on the button. */
export const everyone = (o: { sign?: string; gate?: Partial<MoverProps> } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, -4, 4).flat(1);
    button(b, r('all'), b.n, { latch: true, stop: true }).flat(1);
    gate(b, r('all'), r('gate'), { stay: true, ...o.gate }).flat(1);
  },
  *solve(bot, r) {
    // Fussy about the exact spot at first, and then not: two people who both insist never stand still.
    const x = bot.spread(r('all')), on = () => bot.on(r('all')), since = bot.w.time;
    while (!on()) { if (Math.abs(x - bot.b.cx) > (bot.w.time - since > 8 ? 60 : 14)) yield* bot.go(x, { max: 3 }); yield* bot.idle(0.05); }
    yield* bot.idle(0.3);
  },
});

/**
 * Some hold a door for the others, who then hold it from the far side.
 * `latch`: the second button stays down, so only the first group has to be trusted.
 * `crush`: the door does not wait for people standing under it.
 */
export const relay = (o: { fraction?: number; latch?: boolean; crush?: boolean; sign?: string } = {}): Room => {
  const holders = (n: number) => share(n, o.fraction ?? 0.5), rest = (n: number) => Math.max(1, n - holders(n));
  return {
    lay(b, r) {
      if (o.sign) b.sign(o.sign, 0, 4).flat(2);
      button(b, r('near'), holders(b.n)).flatPx(crowd(rest(b.n))).flat(1);
      gate(b, `${r('near')} | ${r('far')}`, r('gate'), o.crush ? { crush: true, returnSpeed: 900 } : {}).flat(2);
      button(b, r('far'), rest(b.n), { latch: o.latch }).flat(2);
    },
    *solve(bot, r) {
      const k = holders(bot.n), gateX = bot.at(r('gate'));
      if (bot.slot < k) {
        yield* bot.hold(bot.spread(r('near'), bot.slot, k), () => bot.on(r('far')));
        yield* bot.idle(0.3);
        // The others are holding it for us, so do not hang about.
        yield* bot.go(gateX + 60 + bot.slot * 20, { through: true });
        return;
      }
      yield* bot.go(gateX - 48 - bot.role * 32);
      yield* bot.until(() => bot.on(`${r('near')} | ${r('far')}`));
      yield* bot.idle(0.4);
      if (o.latch) { yield* bot.hold(bot.spread(r('far'), bot.slot - k, bot.n - k), () => bot.on(r('far'))); return; }
      yield* bot.hold(bot.spread(r('far'), bot.slot - k, bot.n - k), () => bot.w.players.slice(0, k).every((p) => p.body.x > gateX + 20));
    },
  };
};

/** A bridge that is only there while somebody you trust stands on the button. */
export const trustBridge = (o: { tiles?: number; fraction?: number; sign?: string } = {}): Room => {
  const holders = (n: number) => share(n, o.fraction ?? 0.34);
  return {
    lay(b, r) {
      if (o.sign) b.sign(o.sign, 0, 4);
      b.flat(1);
      button(b, r('hold'), holders(b.n)).flat(1).flatPx(crowd(b.n)).mark(r('edge'));
      bridge(b, o.tiles ?? 9, `${r('hold')} | ${r('safe')}`).flat(2);
      button(b, r('safe'), Math.max(1, b.n - holders(b.n)),  { latch: true }).flat(3);
    },
    *solve(bot, r) {
      const k = holders(bot.n);
      if (bot.slot < k) yield* bot.hold(bot.spread(r('hold'), bot.slot, k), () => bot.on(r('safe')));
      else {
        yield* bot.go(bot.at(r('edge')) - 40 - bot.role * 32);
        yield* bot.until(() => bot.on(`${r('hold')} | ${r('safe')}`));
        yield* bot.idle(1);
        yield* bot.hold(bot.spread(r('safe'), bot.slot - k, bot.n - k), () => bot.on(r('safe')));
      }
      yield* bot.until(() => bot.on(r('safe')));
      yield* bot.idle(1);
    },
  };
};
