import { breather, chase, checkpoint, crateWall, danceFloor, dark, defineLevel, drumLedge, everyone, exit, flipBridge, gong, hat, hoop, run, scales, start, swapped, terrain, thicket, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

/** Rooms that need calm, without the calm. */
export const rushHour = defineLevel({
  id: 'rush-hour', name: 'Rush Hour', hint: 'It is right behind you. Do it together anyway.',
  theme: THEMES.blood, ability: 'grab',
  rooms: () => [
    start({ room: 3 }),
    chase([
      terrain((b) => b.flat(6).gap(2).flat(4).spikes(2).flat(3)),
      gong(),
      terrain((b) => b.flat(2).gap(2.6).flat(4)),
    ], { speed: () => 115 }),
    checkpoint(),
    run('stomper belt popper wide'),
    checkpoint(),
    swapped([chase([terrain((b) => b.flat(6)), crateWall(), throwGap()], { speed: () => 50 })]),
    checkpoint(),
    breather(),
    hat('fire', 0),
    chase([
      thicket(),
      drumLedge({ up: 6 }),
      terrain((b) => b.flat(3).gap(2.5).flat(3)),
      everyone({ gate: { speed: 700 } }),
      terrain((b) => b.flat(3)),
    ], { speed: () => 110 }),
    checkpoint(),
    run('spitgap beam grumps perch'),
    checkpoint(),
    chase([terrain((b) => b.flat(6)), hoop({ lid: 'echo' })], { speed: () => 48 }),
    checkpoint(),
    breather(),
    dark([chase([
      terrain((b) => b.flat(6)),
      danceFloor({ rounds: 2 }),
      terrain((b) => b.flat(3).gap(2.4).flat(3)),
    ], { speed: () => 80 })]),
    checkpoint(),
    chase([
      terrain((b) => b.flat(5)),
      flipBridge(),
      terrain((b) => b.flat(3)),
      scales(),
    ], { speed: () => 78 }),
    checkpoint(),
    exit(),
  ],
});
