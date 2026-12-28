import { breather, checkpoint, defineLevel, exit, rocketStages, run, start } from '../rooms/index.ts';
import { blackIceEye, gradCeremony, gradFakeout, leviBoss, lunarExpress, zeroGPinball } from '../rooms/graduation-rooms.ts';
import { THEMES } from './themes.ts';

/** Grand Finale: everything you learned, Evil Levi's fortress, and the graduation photo. */
export const graduation = defineLevel({
  id: 'graduation', name: 'Graduation', hint: 'One last ride. Leave nobody behind.',
  theme: THEMES.mango, ability: 'grab', teams: true,
  rooms: () => [
    start({ room: 2 }),
    run('ice grump beamgap'),
    checkpoint(),
    zeroGPinball(),
    checkpoint(),
    rocketStages({ tall: true, pit: true }),
    checkpoint(),
    breather(),
    blackIceEye(),
    checkpoint(),
    run('spitgrump spitgap poppers'),
    checkpoint(),
    lunarExpress(),
    checkpoint(),
    breather(),
    leviBoss(),
    checkpoint(),
    gradFakeout(),
    checkpoint(),
    gradCeremony(),
    exit(),
  ],
});
