import { breather, checkpoint, defineLevel, exit, run, start } from '../rooms/index.ts';
import { doubleDecker, fireDrill, shotgunCrossfire, shotgunFinale, tollPlaza } from '../rooms/shotgun-rooms.ts';
import { THEMES } from './themes.ts';

/** Sun calls shotgun. Until it is Moon's turn. */
export const shotgun = defineLevel({
  id: 'shotgun',
  name: 'Shotgun',
  hint: "Sun calls shotgun. Until it is Moon's turn.",
  theme: THEMES.peach,
  ability: 'grab',
  teams: true,
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'spitter grump spikes perch' : 'spitter spikes perch'),
    checkpoint(),
    shotgunCrossfire(),
    checkpoint(),
    fireDrill(),
    checkpoint(),
    run(n >= 4 ? 'stomper spitgrump crumble beamgap' : 'stomper crumble beamgap'),
    checkpoint(),
    breather(),
    doubleDecker(),
    checkpoint(),
    run(n >= 4 ? 'launcher sleeplevi poppers' : 'launcher sleeplevi popper'),
    checkpoint(),
    tollPlaza(),
    checkpoint(),
    shotgunFinale(),
    checkpoint(),
    exit(),
  ],
});
