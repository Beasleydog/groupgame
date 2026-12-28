import { breather, checkpoint, dark, defineLevel, exit, hat, hatsOff, rift, run, start } from '../rooms/index.ts';
import { blackIce, blackoutDefusal, lunarRelay, pinballRelay, riftBombVault } from '../rooms/bomb-squad-rooms.ts';
import { THEMES } from './themes.ts';

/** Pass the lit bomb through lunar chasms, black ice, neon pinball, rifts, and blackout red light. */
export const bombSquad = defineLevel({
  id: 'bomb-squad', name: 'Bomb Squad', hint: 'Pass the lit fuse across gravity, black ice, pinball, rifts, and the dark — splash it to buy time!',
  theme: THEMES.night, otherSide: THEMES.rift, ability: 'grab',
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'ice rclevi beam' : 'ice levi beam'),
    checkpoint(),
    lunarRelay(),
    checkpoint(),
    run(n >= 4 ? 'launcher sleeplevi ice' : 'launcher sleeplevi', { room: 3 }),
    checkpoint(),
    blackIce(),
    checkpoint(),
    breather(),
    pinballRelay(),
    checkpoint(),
    run(n >= 4 ? 'rclevi beamgap poppers' : 'rclevi beamgap popper'),
    checkpoint(),
    rift([riftBombVault()]),
    checkpoint(),
    run('launcher ice stomper', { room: 3 }),
    checkpoint(),
    hat('water', 0),
    dark([blackoutDefusal()]),
    hatsOff(),
    checkpoint(),
    exit(),
  ],
});
