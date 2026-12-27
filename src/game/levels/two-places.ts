import { breather, checkpoint, defineLevel, exit, rift, run, start } from '../rooms/index.ts';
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
    breather(),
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
