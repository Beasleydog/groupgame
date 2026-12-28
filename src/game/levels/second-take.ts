import { breather, checkpoint, defineLevel, exit, fakeExit, ownShoulders, run, start } from '../rooms/index.ts';
import { againstTheTape, doubleBooked, ghostElevator, ghostUmbrella, partyOfNine, phantomBounce } from '../rooms/second-take-rooms.ts';
import { THEMES } from './themes.ts';

/** Working with recordings of yourselves. The film only helps if the whole group acted it out. */
export const secondTake = defineLevel({
  id: 'second-take', name: 'Second Take', hint: 'You are going to need more of you.',
  theme: THEMES.coral, ability: 'grab',
  rooms: (n) => [
    start(),
    run(n >= 4 ? 'gap beam grump popper' : 'gap beam popper'),
    checkpoint(),
    ownShoulders(),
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
    run(n >= 4 ? 'grump beamgap crumble poppers' : 'grump beamgap crumble'),
    checkpoint(),
    partyOfNine(),
    checkpoint(),
    phantomBounce(),
    checkpoint(),
    fakeExit({ sign: 'OSCAR STAGE ->' }),
    exit(),
  ],
});
