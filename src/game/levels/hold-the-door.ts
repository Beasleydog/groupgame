import { crowd } from '../level/scale.ts';
import { badDog, checkpoint, chompCorridor, defineLevel, doorstop, exit, fakeExit, hotSeat, relay, run, start, terrain, theVault, twoLanes } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Buttons again, except now letting go hurts — and standing still hurts too. */
export const holdTheDoor = defineLevel({
  id: 'hold-the-door', name: 'Hold The Door', hint: 'Your lives are in the hands of whoever is on the button.',
  theme: THEMES.lilac, ability: 'grab',
  rooms: (n) => [
    start({ room: 1 }),
    run(n >= 4 ? 'spitgrump popper spikes' : 'stomper popper spikes'),
    checkpoint(),
    relay({ crush: true }),
    checkpoint(),
    doorstop(),
    checkpoint(),
    hotSeat(),
    checkpoint(),
    terrain((b) => b.sign('Still have all\nyour fingers?', 0.6, 3.8).flat(2.5).flatPx(crowd(b.n, 0) / 2)),
    run(n >= 4 ? 'grumps stompers' : 'grumps stomper wide'),
    checkpoint(),
    badDog(),
    checkpoint(),
    chompCorridor(),
    checkpoint(),
    twoLanes({ beams: true }),
    checkpoint(),
    run(n >= 4 ? 'stomper poppers spitgrump' : 'stomper poppers wide'),
    checkpoint(),
    // Mario Wonder Fakeout: cardboard exit right before The Vault!
    fakeExit({ sign: 'Phew! Made it!' }),
    terrain((b) => b.sign('Just kidding.\nWelcome to The Vault.', 0.4, 4.0).flat(2.5)),
    checkpoint(),
    theVault(),
    checkpoint(),
    exit(),
  ],
});
