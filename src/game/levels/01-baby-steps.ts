import { Coin } from '../entities/coin.ts';
import { checkpoint, defineLevel, everyone, exit, floatingKey, relay, start, terrain } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

export const babySteps = defineLevel({
  id: 'baby-steps', name: 'Baby Steps', hint: 'Everybody gets out, or nobody does.',
  theme: THEMES.mango, ability: 'shove',
  rooms: () => [
    start({ sign: 'Jump. If one person dies,\neverybody goes back.' }),
    terrain((b) => b.rise(1).flat(3).rise(1).flat(4).add(Coin, { x: b.x + 60, y: b.y - 110 }).gap(3).flat(3).rise(-1).flat(2)),
    everyone({ sign: 'All of you. On the button.' }),
    checkpoint(),
    terrain((b) => b.spikes(2).flat(3).spikes(2.5).flat(3)),
    relay({ latch: true, sign: 'Some hold it.\nSome go through.' }),
    checkpoint(),
    floatingKey({ sign: 'Bump into whoever has the key\nto steal it. Just saying.' }),
    terrain((b) => b.spikes(3)),
    exit({ locked: true }),
  ],
});
