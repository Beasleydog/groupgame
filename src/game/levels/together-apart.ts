import { breather, checkpoint, defineLevel, exit, rift, run, start } from '../rooms/index.ts';
import { ghostBounce, ghostRelay, heistConvoy, silentDraft, vaultCode } from '../rooms/together-apart-rooms.ts';
import { THEMES } from './themes.ts';

/** Two parallel dimensions running one coordinated heist — neither side can cross alone. */
export const togetherApart = defineLevel({
  id: 'together-apart', name: 'Together Apart', hint: 'Two halves. One heist.',
  theme: THEMES.lagoon, ability: 'grab', otherSide: THEMES.rift,
  rooms: () => [
    start(),
    run('sleeplevi crumble beamgap'),
    checkpoint(),
    rift([silentDraft()]),
    checkpoint(),
    run('launcher rclevi poppers'),
    checkpoint(),
    rift([ghostBounce()]),
    checkpoint(),
    rift([vaultCode()]),
    checkpoint(),
    breather(),
    rift([ghostRelay()]),
    checkpoint(),
    run('launcher beamgap levis'),
    checkpoint(),
    rift([heistConvoy()]),
    checkpoint(),
    exit(),
  ],
});
