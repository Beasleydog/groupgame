import { TILE } from '../core/constants.ts';
import { Bumper } from '../entities/bumper.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { crowd } from '../level/scale.ts';
import { checkpoint, defineLevel, exit, rift, run, start, terrain } from '../rooms/index.ts';
import { curtainCall, hotlineCode, kennelShift, paradoxVault, phantomSteps } from '../rooms/two-places-rooms.ts';
import { THEMES } from './themes.ts';

/** Act 6 finale: two places — and two times — at once. */
export const twoPlaces = defineLevel({
  id: 'two-places', name: 'Two Places at Once', hint: 'Be in two places — and two times — at once.',
  theme: THEMES.slate, ability: 'grab', otherSide: THEMES.rift,
  rooms: () => [
    start(),
    run('crumble belt grump wide'),
    checkpoint(),
    phantomSteps(),
    checkpoint(),
    rift([hotlineCode()]),
    checkpoint(),
    terrain((b) => {
      const w = Math.round(2.5 * TILE + crowd(b.n, 0) / 2);
      b.sign('INTERMISSION: Stretch your timelines!', 0.2, 4.4);
      b.add(MoonZone, { x: b.x + 8, y: b.y - 5.2 * TILE, w: Math.max(120, w - 16), h: 5.0 * TILE, gravity: 0.42 });
      b.add(Bumper, { x: b.x + w / 2, y: b.y - 3.6 * TILE, r: 22, power: 680, color: '#c084fc' });
      b.flat(2.5).flatPx(crowd(b.n, 0) / 2);
    }),
    checkpoint(),
    rift([kennelShift()]),
    checkpoint(),
    run('spitter beam popper perch'),
    checkpoint(),
    rift([paradoxVault()]),
    checkpoint(),
    curtainCall(),
    exit(),
  ],
});
