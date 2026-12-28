/** Small fittings used inside rooms. They place things and move the cursor, nothing more. */
import { PLAYER, TILE } from '../core/constants.ts';
import { Arrival } from '../entities/arrival.ts';
import { Button, type ButtonProps } from '../entities/button.ts';
import { Mover, type MoverProps } from '../entities/mover.ts';
import type { LevelBuilder } from '../level/builder.ts';
import type { Ref } from './room.ts';

/** Door frame up to the sky with a gate in it, open while `when` holds. */
export function gate(b: LevelBuilder, when: string, mark: string, o: Partial<MoverProps> = {}) {
  const h = 120;
  b.block(0, 30, 0.8, 30 - h / TILE);
  b.add(Mover, { x: b.x, y: b.y - h, w: 32, h, dy: -h + 6, when, look: 'gate', speed: 380, returnSpeed: 260, ...o });
  return b.mark(mark, 16).flat(0.8);
}

/** A button wide enough for the people it asks for. Its middle is marked with the signal's name. */
export function button(b: LevelBuilder, emits: string, need = 1, o: Partial<ButtonProps> = {}) {
  const w = o.w ?? Math.max(48, need * (PLAYER.w + 8) + 8);
  b.add(Button, { x: b.x, y: b.y, emits, need, ...o, w });
  return b.mark(emits, w / 2).flatPx(w);
}

/** `emits` once everybody is past here. Room for all of them on the far side, with its middle marked with the signal's name. */
export function arrival(b: LevelBuilder, emits: string) {
  const w = Math.max(48, b.n * (PLAYER.w + 8) + 8);
  b.add(Arrival, { x: b.x, emits });
  return b.mark(emits, w / 2).flatPx(w);
}

/** A pit with a bridge that slides out from the left while `when` holds. */
export function bridge(b: LevelBuilder, tiles: number, when: string, o: Partial<MoverProps> = {}) {
  const w = tiles * TILE;
  b.add(Mover, { x: b.x - w, y: b.y + 1, w, h: 22, dx: w, when, speed: 420, returnSpeed: 900, slick: true, look: 'platform', ...o });
  return b.gap(tiles);
}

/**
 * Something too high to get up to, across a pit, with a button on top. Pressing it lets everybody else walk through underneath.
 * `need`: how many have to get up there. `pit`: lays what is in the way instead of a hole with a bridge. Marks 'edge', 'loft' and 'open'.
 */
export function loft(b: LevelBuilder, r: Ref, o: { gap: number; up: number; wide: number; need?: number; pit?: () => unknown }) {
  const { gap, up, wide, need = 1 } = o, DOOR = 60, w = need > 1 ? need * (PLAYER.w + 8) + 8 : 52;
  b.mark(r('edge'));
  if (o.pit) o.pit();
  else if (gap) bridge(b, gap, r('open'), { stay: true });
  b.block(0, up / TILE, wide, (up - DOOR) / TILE).mark(r('loft'));
  b.add(Mover, { x: b.x, y: b.y - DOOR, w: 24, h: DOOR, dy: -DOOR + 4, when: r('open'), stay: true, look: 'gate', speed: 300 });
  b.add(Button, { x: b.x + wide * TILE - 8 - w, y: b.y - up, w, need, emits: r('open'), latch: true }).mark(r('open'), wide * TILE - 8 - w / 2);
  return b.flat(wide);
}

/** Ground that is really a trapdoor. Looks almost like the real thing. */
export function trapdoor(b: LevelBuilder, tiles: number, when: string) {
  const w = tiles * TILE;
  b.add(Mover, { x: b.x, y: b.y, w, h: 26, dx: -w, when, speed: 1400, returnSpeed: 300, slick: true, look: 'floor' });
  return b.gap(tiles);
}
