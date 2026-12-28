import { breather, checkpoint, defineLevel, exit, fakeExit, run, start } from '../rooms/index.ts';
import { againstTheTape, doubleBooked, ghostElevator, ghostUmbrella, partyOfNine, phantomBounce } from '../rooms/second-take-rooms.ts';
import { THEMES } from './themes.ts';

/** Working with recordings of yourselves. The film only helps if the whole group acted it out. */
export const secondTake = defineLevel({
  id: 'second-take', name: 'Second Take', hint: 'You are going to need more of you.',
  theme: THEMES.coral, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'LIGHTS! CAMERA!\nACTION!' }),
    run(n >= 4 ? 'gap beam levi popper' : 'gap beam popper'),
    checkpoint(),
    doubleBooked(),
    checkpoint(),
    ghostUmbrella(),
    checkpoint(),
    run(n >= 4 ? 'launcher sleeplevi wide stomper' : 'launcher sleeplevi wide'),
    checkpoint(),
    againstTheTape(),
    checkpoint(),
    breather(),
    ghostElevator(),
    checkpoint(),
    run(n >= 4 ? 'rclevi beamgap crumble poppers' : 'rclevi beamgap crumble'),
    checkpoint(),
    partyOfNine(),
    checkpoint(),
    phantomBounce(),
    checkpoint(),
    fakeExit({ sign: 'OSCAR STAGE ->' }),
    exit(),
  ],
});
