import { badDog, breather, checkpoint, chompCorridor, defineLevel, doorstop, exit, hotSeat, relay, run, start, theVault } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Buttons again, except now letting go hurts — and standing still hurts too. */
export const holdTheDoor = defineLevel({
  id: 'hold-the-door', name: 'Hold The Door', hint: 'Your lives are in the hands of whoever is on the button.',
  theme: THEMES.lilac, ability: 'grab',
  rooms: (n) => [
    start({ room: 1 }),
    run(n >= 4 ? 'stomper levi popper spikes' : 'stomper popper spikes'),
    checkpoint(),
    relay({ crush: true }),
    checkpoint(),
    doorstop(),
    checkpoint(),
    hotSeat(),
    checkpoint(),
    breather(),
    run(n >= 4 ? 'launcher rclevi stompers' : 'launcher stomper wide'),
    checkpoint(),
    badDog(),
    checkpoint(),
    chompCorridor(),
    checkpoint(),
    run(n >= 4 ? 'sleeplevi poppers rclevi' : 'sleeplevi poppers wide'),
    checkpoint(),
    theVault(),
    checkpoint(),
    exit(),
  ],
});
