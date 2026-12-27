import { breather, checkpoint, defineLevel, exit, flipDrop, run, start, tied } from '../rooms/index.ts';
import { bankShot, pinballAlley, pinballDrop, terminalVelocity, twinChutes } from '../rooms/pinball-rooms.ts';
import { THEMES } from './themes.ts';

/** A neon pinball plunge where Sun & Moon fall, ricochet, and reunite on the way down. */
export const longWayDown = defineLevel({
  id: 'long-way-down', name: 'Long Way Down', hint: 'The way on is down. Bounce, bank, and catch each other.',
  theme: THEMES.slate, ability: 'grab', teams: true,
  rooms: () => [
    start(),
    run('rclevi popper crumble'),
    checkpoint(),
    pinballDrop(),
    checkpoint(),
    run('launcher crumble popper'),
    checkpoint(),
    bankShot(),
    checkpoint(),
    breather(),
    tied([flipDrop({ floors: 3 })]),
    checkpoint(),
    run('sleeplevi gap beamgap'),
    checkpoint(),
    twinChutes(),
    checkpoint(),
    pinballAlley(),
    checkpoint(),
    run('rclevi beamgap launcher'),
    checkpoint(),
    terminalVelocity(),
    checkpoint(),
    exit(),
  ],
});
