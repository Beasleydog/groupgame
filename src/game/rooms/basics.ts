import type { LevelBuilder } from '../level/builder.ts';
import type { Room } from './room.ts';

/** Where everybody appears. */
export const start = (o: { sign?: string; room?: number } = {}): Room => ({
  lay(b) { b.start(); if (o.sign) b.sign(o.sign, -4, 4.4); b.flat(o.room ?? 0.5); },
});

/** Any terrain that one person can get through by running and jumping. */
export const terrain = (lay: (b: LevelBuilder) => unknown): Room => ({ lay(b) { lay(b); } });

export const checkpoint = (): Room => ({
  checkpoint: true,
  lay(b, r) { b.checkpoint(r('flag')); },
  *solve(bot, r) { yield* bot.go(bot.spread(r('flag'))); },
});

/** The way out. `wait`: seconds between people, for bots that would otherwise trip over each other. */
export const exit = (o: { locked?: boolean; wait?: number } = {}): Room => ({
  lay(b, r) { b.exit(o.locked, r('door')); },
  *solve(bot, r) { yield* bot.idle(bot.role * (o.wait ?? 0)); yield* bot.go(bot.at(r('door'))); },
});
