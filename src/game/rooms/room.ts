import type { Bot, Script, Solver } from '../bots/bot.ts';
import type { LevelBuilder } from '../level/builder.ts';
import type { LevelDef } from '../level/types.ts';

/**
 * A room is a reusable stretch of level: its layout, and how a team gets through it.
 *
 * Levels are lists of rooms, so a room must not care what comes before or after it. It starts at
 * the builder's cursor, leaves the cursor at its far end, and sizes itself from `b.n`.
 *
 * `r` gives names that are private to this copy of the room. Use it for every signal and mark, and
 * the same room can appear twice in a level: b.mark(r('edge')), emits: r('open').
 */
export interface Room {
  lay(b: LevelBuilder, r: Ref): void;
  /**
   * What one bot does here, run by every bot at once. Leave it out if just walking right works.
   * This is what lets the tests prove a level can be finished by any number of players.
   */
  solve?(bot: Bot, r: Ref): Script;
  /** Ends a stage: after a death, bots start again from the room after this one. */
  checkpoint?: boolean;
}
export type Ref = (name: string) => string;

const refFor = (prefix: string): Ref => (name) => `${prefix}/${name}`;

export function layRooms(rooms: Room[], b: LevelBuilder, prefix = '') {
  rooms.forEach((room, i) => room.lay(b, refFor(`${prefix}${i}`)));
}
export function* solveRooms(rooms: Room[], bot: Bot, prefix = '', from = 0): Script {
  for (let i = from; i < rooms.length; i++) {
    if (!prefix && rooms[i].solve) yield* bot.enter(String(i));
    yield* rooms[i].solve?.(bot, refFor(`${prefix}${i}`)) ?? [];
    if (rooms[i].checkpoint) return;
  }
}

/** Rooms inside rooms: lets one room wrap others, as `chase` does. */
export const nest = (rooms: Room[]) => ({
  lay: (b: LevelBuilder, r: Ref) => layRooms(rooms, b, r('')),
  solve: (bot: Bot, r: Ref) => solveRooms(rooms, bot, r('')),
});

export interface RoomLevel extends LevelDef { rooms(n: number): Room[] }

/** Make a level out of rooms. Everything else about it is in LevelDef. */
export function defineLevel(def: Omit<RoomLevel, 'build'>): RoomLevel {
  return { ...def, build(b, n) { layRooms(def.rooms(n), b); } };
}

/** The bots' plan for a level, put together from its rooms. */
export function solverFor(def: RoomLevel, n: number): Solver {
  const rooms = def.rooms(n), starts = [0];
  rooms.forEach((room, i) => { if (room.checkpoint) starts.push(i + 1); });
  return starts.map((from) => (bot) => solveRooms(rooms, bot, '', from));
}
