import { breather, checkpoint, defineLevel, everyone, exit, relay, run, start, terrain, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Buttons: some of you, then the others, then all of you. */
export const babySteps = defineLevel({
  id: 'baby-steps', name: 'Baby Steps', hint: 'Action picks up a friend. Action again throws them.',
  theme: THEMES.mango, ability: 'grab',
  rooms: () => [
    start(),
    terrain((b) => b.rise(1).flat(3).rise(1).flat(4).gap(2.5).flat(3)),
    everyone(),
    checkpoint(),
    run('grump gap spikes perch'),
    checkpoint(),
    throwGap(),
    checkpoint(),
    breather(),
    terrain((b) => b.spikes(2).flat(2)),
    relay({ latch: true }),
    checkpoint(),
    run('ledge perch wide'),
    checkpoint(),
    throwGap({ far: 'gong' }),
    checkpoint(),
    relay(),
    checkpoint(),
    exit(),
  ],
});
