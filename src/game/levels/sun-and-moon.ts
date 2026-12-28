import { breather, checkpoint, defineLevel, exit, run, start } from '../rooms/index.ts';
import { headSwap, lunarLaunch, solarFlare, splitDecision, totalEclipse } from '../rooms/lunar-rooms.ts';
import { THEMES } from './themes.ts';

/** Half of you are sun, half are moon. Split paths, low-gravity Lunar Bubbles, and cross-team laser awnings. */
export const sunAndMoon = defineLevel({
  id: 'sun-and-moon', name: 'Sun and Moon', hint: 'Half of you are sun. Half are moon. Check your badge.',
  theme: THEMES.noon, ability: 'grab', teams: true,
  rooms: () => [
    start({ sign: 'CHECK YOUR BADGE!\nSun = Gold • Moon = Blue' }),
    run('levi gap launcher ledge'),
    checkpoint(),
    splitDecision(),
    checkpoint(),
    lunarLaunch(),
    checkpoint(),
    breather(),
    solarFlare(),
    checkpoint(),
    run('sleeplevi beamgap popper rclevi'),
    checkpoint(),
    headSwap(),
    checkpoint(),
    totalEclipse(),
    checkpoint(),
    exit(),
  ],
});
