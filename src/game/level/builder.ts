import type { Entity, EntityClass } from '../core/entity.ts';
import type { Dim } from '../core/body.ts';
import { PLAYER, TILE } from '../core/constants.ts';
import { Checkpoint } from '../entities/checkpoint.ts';
import { Exit } from '../entities/exit.ts';
import { Sign } from '../entities/sign.ts';
import { Spikes } from '../entities/spikes.ts';
import { crowd } from './scale.ts';
import type { BuiltLevel, Modifier } from './types.ts';

const DEEP = 900;

/**
 * Lays a level out from left to right with a cursor: `x` is where the next piece starts and
 * `y` is the height of the ground there. Each call adds a piece and moves the cursor, so a piece
 * can be any width for any number of players and everything after it simply shifts along.
 * Widths given in tiles; anything ending in Px is in pixels.
 */
export class LevelBuilder {
  x = 0;
  y = 0;
  private solids: BuiltLevel['solids'] = [];
  private entities: Entity[] = [];
  private rules: Modifier[] = [];
  marks: Record<string, number> = {};
  private heights: Record<string, number> = {};
  private spawnAt = { x: 80, y: 0 };
  private top = 0;
  private low = 0;

  constructor(public n: number) {}

  private dim: Dim | undefined;
  private put(s: BuiltLevel['solids'][number]) { this.solids.push({ ...s, dim: this.dim }); }
  /** Everything placed by `lay` exists in one dimension only. The cursor goes back to where it was. */
  inDim(dim: Dim, lay: () => void, n = this.n) {
    const { x, y } = this, all = this.n;
    this.dim = dim; this.n = n; lay(); this.dim = undefined; this.n = all;
    this.x = x; this.y = y;
    return this;
  }

  // --- ground -------------------------------------------------------------
  flat(tiles: number) { return this.flatPx(tiles * TILE); }
  flatPx(w: number) {
    // Merge with the piece before, so there is no seam in the drawing.
    const last = this.solids.find((s) => s.x + s.w === this.x && s.y === this.y && s.h === DEEP && s.dim === this.dim);
    if (last) last.w += Math.round(w);
    else this.put({ x: this.x, y: this.y, w: Math.round(w), h: DEEP });
    this.x += Math.round(w);
    this.low = Math.max(this.low, this.y);
    this.top = Math.min(this.top, this.y);
    return this;
  }
  gap(tiles: number) { this.x += Math.round(tiles * TILE); return this; }
  /** Raise (+) or lower (-) the ground from here on. */
  rise(tiles: number) { return this.risePx(tiles * TILE); }
  risePx(px: number) { this.y -= Math.round(px); this.top = Math.min(this.top, this.y); return this; }
  /** A dip in the floor full of spikes. */
  spikes(tiles: number, off?: string) {
    const w = tiles * TILE;
    this.add(Spikes, { x: this.x, y: this.y + TILE - 22, w, off });
    this.put({ x: this.x, y: this.y + TILE, w, h: DEEP - TILE });
    this.x += w;
    return this;
  }

  // --- things -------------------------------------------------------------
  /** Any solid rectangle, relative to the cursor. up is the height of its top above the ground. */
  block(dx: number, up: number, w: number, h: number, oneWay = false) {
    this.put({ x: this.x + dx * TILE, y: this.y - up * TILE, w: w * TILE, h: h * TILE, oneWay });
    this.top = Math.min(this.top, this.y - up * TILE);
    return this;
  }
  add<P extends object>(cls: EntityClass<P>, props: P) { const e = new cls(props); e.dim = this.dim; this.entities.push(e); return this; }
  /** Something people have to be able to do here that no object gives away, see rooms/skills.ts. */
  readonly skills = new Set<string>();
  uses(skill: string) { this.skills.add(skill); return this; }
  /** A rule for part of the level. Its `area` says which. */
  rule(m: Modifier) { this.rules.push(m); return this; }
  /** Remember a place by name, for solver bots and camera work. */
  mark(name: string, dxPx = 0) { this.marks[name] = this.x + dxPx; this.heights[name] = this.y; return this; }

  // --- common pieces --------------------------------------------------------
  start(tiles = 2) {
    this.put({ x: this.x - 40, y: this.y - 1200, w: 40, h: 1200 + DEEP });
    this.spawnAt = { x: this.x + 24, y: this.y };
    return this.flatPx(crowd(this.n) + tiles * TILE);
  }
  sign(text: string, dx = 1, up = 3.2) {
    return this.add(Sign, { x: this.x + dx * TILE, y: this.y - up * TILE, text });
  }
  checkpoint(mark = 'checkpoint') {
    const w = crowd(this.n, 2);
    this.add(Checkpoint, { x: this.x + w / 2, y: this.y, w });
    this.mark(mark, w / 2);
    return this.flatPx(w);
  }
  /** The door out. Locked until someone brings the key, if `locked`. */
  exit(locked = false, mark = 'exit') {
    this.flat(3);
    this.add(Exit, { x: this.x, y: this.y, locked });
    this.mark(mark, 32);
    this.flat(4);
    this.put({ x: this.x, y: this.y - 1200, w: 40, h: 1200 + DEEP });
    return this;
  }

  done(): BuiltLevel {
    return {
      solids: this.solids, entities: this.entities, rules: this.rules, spawn: this.spawnAt, marks: this.marks, heights: this.heights,
      bounds: { left: -40, right: this.x + 40, top: this.top - 400, killY: this.low + 420 },
    };
  }
}

/** Where person i of n stands when a group appears around x. */
export const slotX = (i: number, n: number, center: number) =>
  Math.round(center + (i - (n - 1) / 2) * (PLAYER.w + 6) - PLAYER.w / 2);
