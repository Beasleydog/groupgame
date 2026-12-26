import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { NO_INPUT } from '../../src/game/core/input.ts';
import { Ember } from '../../src/game/entities/ember.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { Box } from '../../src/game/entities/box.ts';
import { Watcher } from '../../src/game/entities/watcher.ts';
import { World } from '../../src/game/core/world.ts';
import { solverFor } from '../../src/game/rooms/index.ts';
import { fixture } from './lab.ts';

// Probe the room before the checkpoint or exit. Five held-right controllers
// cannot brake on a target, jump, use an ability, call a rune or dance.
// A blocked script is only evidence for this strategy. Test critical rules
// directly in mechanics.test.ts as well.
function coast(name: string) {
  const def = fixture(name);
  const w = new World(def, 7), crew = new BotCrew(w, solverFor(def, 7));
  const end = w.level.marks['2/flag'] ?? w.level.marks['2/door'];
  const walk = { ...NO_INPUT, right: true };
  for (const p of w.players.slice(0, 5)) p.react = () => {};
  // Even with just two drivers, these rooms must still use the other bodies.
  const mover = w.entities.find(e => e instanceof Mover && e.props.riders) as Mover | undefined;
  const box = w.entities.find(e => e instanceof Box);
  const eye = w.entities.find(e => e instanceof Watcher);
  const bomb = w.entities.find(e => e instanceof Ember);
  let riders = 0, pushers = 0, froze = false;
  for (let i = 0; i < 60 * 40; i++) {
    const inputs = crew.inputs();
    inputs.fill(walk, 0, 5);
    w.step(inputs);
    riders = Math.max(riders, mover?.have ?? 0);
    pushers = Math.max(pushers, box?.pushers ?? 0);
    froze ||= !!eye?.active;
    if (w.lastDeath) return false;
    if (w.players.every(p => p.exited || p.body.cx >= end - 36)) {
      // Deliberate exceptions. A jam can stop a whole line under the eye.
      // Pushing, boarding and touch passes all work with horizontal input alone.
      if (name === 'lift' || name === 'ferry') return riders < 7;
      if (name === 'stormCrate') return pushers < 5;
      if (name === 'watchedFlat') return !froze;
      if (name === 'comboWatchedBomb') return !froze || !bomb?.state.done || bomb.passes < 4;
      return true;
    }
  }
  return false;
}

describe('two leaders and five passengers', () => {
  it('can cross open ground', () => expect(coast('walk')).toBe(true));
  const names = [
    'everyone', 'relay', 'latchedRelay', 'trustBridge', 'lift', 'ferry', 'seesaw',
    'tower1', 'tower2', 'keyShelf', 'throwGap', 'throwForKey', 'airlift', 'guardedKey',
    'crateStep', 'crateButton', 'crateShield', 'gong', 'drum5', 'flipTower', 'flipBridge',
    'flipDrop', 'teamWalls', 'piggyback', 'bodyguard', 'umbrella', 'scales', 'hoist',
    'headwind', 'stormCrate', 'statuesBeam', 'statuesWind', 'stones', 'sieve3', 'bigGuyWalls',
    'bigGuyEscort', 'bombRelay', 'dance', 'danceSecret', 'codeLock', 'watchedFlat',
    'ration', 'oneEach', 'standIn', 'shoulders', 'overbooked', 'riftGates', 'riftMirage',
    'riftCode', 'sharedRelay', 'comboWatchedBomb',
  ];
  it.each(names)('%s blocks or requires the passengers to contribute', name => expect(coast(name)).toBe(false), 15000);
});
