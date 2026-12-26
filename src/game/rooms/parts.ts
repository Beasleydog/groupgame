/** Small fittings used inside rooms. They place things and move the cursor, nothing more. */
import { PLAYER, TILE } from '../core/constants.ts';
import { Button, type ButtonProps } from '../entities/button.ts';
import { Mover, type MoverProps } from '../entities/mover.ts';
import type { LevelBuilder } from '../level/builder.ts';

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

/** A pit with a bridge that slides out from the left while `when` holds. */
export function bridge(b: LevelBuilder, tiles: number, when: string, o: Partial<MoverProps> = {}) {
  const w = tiles * TILE;
  b.add(Mover, { x: b.x - w, y: b.y + 1, w, h: 22, dx: w, when, speed: 420, returnSpeed: 900, slick: true, look: 'platform', ...o });
  return b.gap(tiles);
}

/** Ground that is really a trapdoor. Looks almost like the real thing. */
export function trapdoor(b: LevelBuilder, tiles: number, when: string) {
  const w = tiles * TILE;
  b.add(Mover, { x: b.x, y: b.y, w, h: 26, dx: -w, when, speed: 1400, returnSpeed: 300, slick: true, look: 'floor' });
  return b.gap(tiles);
}
