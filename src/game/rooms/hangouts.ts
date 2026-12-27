import { crowd } from '../level/scale.ts';
import type { Room } from './room.ts';

/** A breather: a short strip of nothing at all, right after a checkpoint. Anything worth playing with belongs in a puzzle. */
export const breather = (): Room => ({
  lay(b) { b.flat(2.5).flatPx(crowd(b.n, 0) / 2); },
});
