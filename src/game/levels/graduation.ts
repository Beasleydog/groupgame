import { breather, checkpoint, defineLevel, exit, run, start } from '../rooms/index.ts';
import { blackIceEye, gradCeremony, gradFakeout, leviBoss, lunarExpress, zeroGPinball } from '../rooms/graduation-rooms.ts';
import { THEMES } from './themes.ts';

/** Grand Finale: everything you learned, Evil Levi's fortress, and the graduation photo. */
export const graduation = defineLevel({
  id: 'graduation', name: 'Graduation', hint: 'One last ride. Leave nobody behind.',
  theme: THEMES.mango, ability: 'grab', teams: true,
  rooms: () => [
    start({ room: 2, sign: 'Final Exam!\nLeave nobody behind.' }),
    run('ice sleeplevi beamgap'),
    checkpoint(),
    zeroGPinball(),
    checkpoint(),
    breather(),
    blackIceEye(),
    checkpoint(),
    run('rclevi launcher poppers'),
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
