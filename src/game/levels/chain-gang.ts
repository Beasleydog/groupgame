import { Tether } from '../modifiers/tether.ts';
import { bellWell, breather, checkpoint, crateButton, defineLevel, drumLedge, exit, gong, hoop, redButtons, run, start, terrain, underFire } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** With a rope, plain gaps stop being a solo job. */
export const chainGang = defineLevel({
  id: 'chain-gang', name: 'Chain Gang', hint: 'You are tied together. Hang on a rope, press jump to climb.',
  theme: THEMES.sand, ability: 'grab', modifiers: () => [new Tether()],
  rooms: () => [
    start({ room: 2 }),
    run('gap up gap grump'),
    checkpoint(),
    terrain((b) => b.gap(2).flat(5).gap(2.5).flat(5).rise(1).flat(3).rise(1).flat(4)),
    checkpoint(),
    gong(),
    checkpoint(),
    crateButton(),
    checkpoint(),
    breather(),
    run('down gap grump'),
    checkpoint(),
    hoop({ lid: 'jump' }),
    checkpoint(),
    terrain((b) => {
      b.flat(4);
      for (let i = 0; i < 3; i++) b.gap(2.4).flat(3.2);
      b.gap(2.4).flat(3);
    }),
    checkpoint(),
    bellWell({ roped: true }),
    checkpoint(),
    redButtons({ count: 3 }),
    checkpoint(),
    underFire(),
    checkpoint(),
    terrain((b) => b.spikes(1.4).flat(5).spikes(1.4).flat(4).rise(2).flat(3).rise(-2).flat(2)),
    checkpoint(),
    hoop({ lid: 'held' }),
    checkpoint(),
    drumLedge({ up: 5 }),
    checkpoint(),
    exit(),
  ],
});
