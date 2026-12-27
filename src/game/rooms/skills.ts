import { Ball } from '../entities/ball.ts';
import { Balance } from '../entities/balance.ts';
import { Bells } from '../entities/bells.ts';
import { BigGuy } from '../entities/big-guy.ts';
import { Box } from '../entities/box.ts';
import { Bramble } from '../entities/bramble.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { Catapult } from '../entities/catapult.ts';
import { Chaser } from '../entities/chaser.ts';
import { CodeLock } from '../entities/code-lock.ts';
import { DanceFloor } from '../entities/dance-floor.ts';
import { Drum } from '../entities/drum.ts';
import { Echo } from '../entities/echo.ts';
import { Ember } from '../entities/ember.ts';
import { Escort } from '../entities/escort.ts';
import { Flipper } from '../entities/flip.ts';
import { Gale } from '../entities/gale.ts';
import { Gong } from '../entities/gong.ts';
import { Hat } from '../entities/hat.ts';
import { Hoist } from '../entities/hoist.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Ration } from '../entities/ration.ts';
import { Rift } from '../entities/rift.ts';
import { SecretBridge } from '../entities/secret-bridge.ts';
import { SecretDoors } from '../entities/secret-doors.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Plate } from '../entities/snack.ts';
import { Spitter } from '../entities/spitter.ts';
import { TeamBlock } from '../entities/team-block.ts';
import { Updraft } from '../entities/updraft.ts';
import { Watcher } from '../entities/watcher.ts';
import { LevelBuilder } from '../level/builder.ts';
import type { Entity } from '../core/entity.ts';
import type { RoomLevel } from './room.ts';

/**
 * What people learn to do, in the order the game teaches it. A level is supposed to add to the ones before it: a new skill
 * goes on turning up in the levels after it, and puzzles ask for several at once. tests/game/skills.test.ts holds it to that.
 */
export const SKILLS = ['throw', 'hold', 'stack', 'together', 'crate', 'ball', 'ride', 'cannon', 'careful', 'dance', 'rope', 'bomb', 'chase', 'swap', 'hat', 'snack', 'flip', 'wind', 'giant', 'eye', 'ration', 'teams', 'count', 'code', 'rift', 'echo', 'stone', 'dark'] as const;
export type Skill = (typeof SKILLS)[number];

const RULES: Record<string, Skill> = { tether: 'rope', swap: 'swap', dark: 'dark' };
const SIGNS: [abstract new (...a: any[]) => Entity<any, any>, Skill][] = [
  [Gong, 'together'], [Drum, 'together'], [Bells, 'together'], [Box, 'crate'], [Ball, 'ball'], [Balance, 'ride'], [Catapult, 'ride'], [Spitter, 'cannon'], [DanceFloor, 'dance'], [Ember, 'bomb'], [Chaser, 'chase'],
  [Hat, 'hat'], [Bramble, 'hat'], [Plate, 'snack'], [Flipper, 'flip'], [Gale, 'wind'], [BigGuy, 'giant'], [Watcher, 'eye'], [Ration, 'ration'], [TeamBlock, 'teams'], [Escort, 'teams'], [Hoist, 'count'],
  [CodeLock, 'code'], [SecretBridge, 'code'], [SecretDoors, 'code'], [Rift, 'rift'], [Echo, 'echo'], [SinkPad, 'hold'], [Updraft, 'ride'], [MoonZone, 'ride'], [Bumper, 'ride'],
];

/** What each room of a level asks people to be able to do. A plain run asks for nothing. */
export function skillsOf(def: RoomLevel, n = 4): Set<Skill>[] {
  const always = (def.modifiers?.(n) ?? []).map((m) => RULES[m.name]).filter(Boolean);
  return def.rooms(n).map((room) => {
    const b = new LevelBuilder(n); room.lay(b, (s) => s);
    const { entities, rules } = b.done(), out = new Set([...b.skills] as Skill[]);
    for (const m of rules) if (RULES[m.name]) out.add(RULES[m.name]);
    for (const e of entities) {
      for (const [kind, skill] of SIGNS) if (e instanceof kind) out.add(skill);
      // Somebody stays on it for the others, who are elsewhere.
      if (e instanceof Button && !e.props.evil && (e.props.need ?? 1) < n && !e.props.latch) out.add(e.props.exact ? 'count' : 'hold');
      if (e instanceof Button && e.props.exact) out.add('count');
    }
    if (out.size) for (const s of always) out.add(s);
    return out;
  });
}
