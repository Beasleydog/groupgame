import { blocked, breather, checkpoint, defineLevel, exit, rift, run, start } from '../rooms/index.ts';
import { blindSpotter, portalCrate, portalDunk, silentKennel, tailwindRun, twinPistonsA, twinPistonsB } from '../rooms/other-side-rooms.ts';
import { THEMES } from './themes.ts';

/** Two dimensions, two cameras. Each half holds the key to the other half. */
export const otherSide = defineLevel({
  id: 'other-side', name: 'The Other Side', hint: 'Half of you are about to leave.',
  theme: THEMES.dusk, ability: 'grab', otherSide: THEMES.rift,
  rooms: () => [
    start({ sign: 'TWO WORLDS.\nONE TEAM.' }),
    run('gap levi popper'),
    checkpoint(),
    rift([blocked(0, 'gate'), blocked(1, 'gate')]),
    checkpoint(),
    rift([twinPistonsA(), twinPistonsB()]),
    checkpoint(),
    rift([portalCrate()]),
    checkpoint(),
    breather(),
    run('sleeplevi gap launcher'),
    checkpoint(),
    rift([silentKennel()]),
    checkpoint(),
    rift([portalDunk()]),
    checkpoint(),
    rift([blindSpotter(), tailwindRun()]),
    checkpoint(),
    exit(),
  ],
});
