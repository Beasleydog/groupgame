import { Coin } from '../entities/coin.ts';
import { Tether } from '../modifiers/tether.ts';
import { checkpoint, defineLevel, everyone, exit, gong, grumps, start, terrain, run, hangout } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** With a rope, plain gaps stop being a solo job. */
export const chainGang = defineLevel({
  id: 'chain-gang', name: 'Chain Gang', hint: 'You are tied together. Hang on a rope, press jump to climb.',
  theme: THEMES.sand, ability: 'shove', modifiers: () => [new Tether()],
  rooms: () => [
    start({ room: 2 }),
    run('gap up gap grump'),
    checkpoint(),
    terrain((b) => b.gap(2).flat(5).gap(2.5).flat(5).rise(1).flat(3).rise(1).flat(4)),
    checkpoint(),
    hangout('disco'),
    checkpoint(),
    run('down gap grump'),
    checkpoint(),
    terrain((b) => {
      b.flat(4);
      for (let i = 0; i < 3; i++) b.gap(2.4).add(Coin, { x: b.x - 48, y: b.y - 90 }).flat(3.2);
      b.gap(2.4).flat(3);
    }),
    gong(),
    checkpoint(),
    terrain((b) => b.spikes(1.4).flat(5).spikes(1.4).flat(4).rise(2).flat(3).rise(-2).flat(2)),
    grumps(),
    everyone(),
    terrain((b) => b.block(1, 2, 2, 0.5, true).add(Coin, { x: b.x + 80, y: b.y - 110 }).flat(4).gap(2.5)),
    exit(),
  ],
});
