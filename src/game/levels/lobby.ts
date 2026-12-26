import type { LevelDef } from '../level/types.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { Mover } from '../entities/mover.ts';
import { Spring } from '../entities/spring.ts';
import { TILE } from '../core/constants.ts';
import { THEMES } from './themes.ts';

/** Where people wait for the others. Nothing here can kill anyone, so it is safe to be horrible. */
export const lobby: LevelDef = {
  id: 'lobby', name: 'Lobby', hint: '', theme: THEMES.mango, ability: 'shove',
  build(b) {
    b.start(1);
    b.add(Box, { x: b.x + 40, y: b.y, need: 1 }).flat(5);
    b.add(Spring, { x: b.x, y: b.y, power: 980 }).flat(4);
    b.block(-3.5, 5.2, 5, 0.5, true);
    b.add(Button, { x: b.x, y: b.y, emits: 'up', evil: true }).flat(2.5);
    b.add(Mover, { x: b.x, y: b.y, w: 4 * TILE, h: 26, dy: -170, when: 'up', speed: 900, returnSpeed: 160, look: 'floor' });
    b.gap(4).exit();
  },
};
