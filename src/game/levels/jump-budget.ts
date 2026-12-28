import { breather, chase, checkpoint, defineLevel, exit, fakeExit, oneEach, run, start, terrain } from '../rooms/index.ts';
import { flipTheBill, freeBounce, pennyPincher, redLightFan } from '../rooms/ration-rooms.ts';
import { THEMES } from './themes.ts';

/** First share a shrinking budget, then give everyone their own turn. */
export const jumpBudget = defineLevel({
  id: 'jump-budget', name: 'Jump Budget', hint: 'There are not enough jumps for everybody.',
  theme: THEMES.bile, ability: 'grab',
  rooms: () => [
    start({ sign: 'JUMP TAX IN EFFECT\nSave your hops.' }),
    run('belt sleeplevi gap spikes'),
    checkpoint(),
    pennyPincher(),
    checkpoint(),
    run('stomper popper beam beamgap'),
    checkpoint(),
    freeBounce(),
    checkpoint(),
    breather(),
    flipTheBill(),
    checkpoint(),
    redLightFan(),
    checkpoint(),
    run('rclevi ledge spitgap poppers', { room: 3 }),
    checkpoint(),
    chase([terrain((b) => b.sign('TAX COLLECTOR!\n1 jump each!', 0.4, 4.4).flat(6)), oneEach()], { speed: () => 50 }),
    checkpoint(),
    fakeExit({ sign: 'TAX-FREE EXIT!' }),
    exit(),
  ],
});
