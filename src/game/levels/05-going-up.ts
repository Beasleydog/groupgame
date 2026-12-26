import { beams, checkpoint, defineLevel, exit, lift, seesaw, start } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

export const goingUp = defineLevel({
  id: 'going-up', name: 'Going Up', hint: 'The lift waits for everyone. Please stop jumping in the lift.',
  theme: THEMES.sky, ability: 'shove',
  rooms: () => [start(), lift(), checkpoint(), beams(), checkpoint(), seesaw(), exit()],
});
