import { breather, checkpoint, defineLevel, exit, rift, run, start } from '../rooms/index.ts';
import { ghostShift, hotRift, lunarPinball, riftCodeVault, stoneAnvil } from '../rooms/parallel-lives-rooms.ts';
import { THEMES } from './themes.ts';

/** The penultimate gauntlet: two parallel dimensions, Stone anvils, and cross-dimensional ghosts. */
export const parallelLives = defineLevel({
  id: 'parallel-lives',
  name: 'Parallel Lives',
  hint: 'Two worlds, one ghost.',
  theme: THEMES.lagoon,
  ability: 'stone',
  otherSide: THEMES.rift,
  rooms: () => [
    start({ room: 1, sign: 'Two worlds.\nOne rock-solid crew.' }),
    run('ice launcher wide'),
    checkpoint(),
    stoneAnvil(),
    checkpoint(),
    rift([hotRift()]),
    checkpoint(),
    run('stomper rclevi ice'),
    checkpoint(),
    breather(),
    rift([riftCodeVault()]),
    checkpoint(),
    run('poppers sleeplevi beamgap'),
    checkpoint(),
    rift([lunarPinball()]),
    checkpoint(),
    rift([ghostShift()]),
    checkpoint(),
    exit(),
  ],
});
