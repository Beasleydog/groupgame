# Building levels and mechanics

From small to large: an **entity** is one mechanic, a **room** is a reusable stretch of level made of entities, and a **level** is a list of rooms.

## A level

Write `src/game/levels/snack-run.ts`, then put it in one of the `ACTS` in `levels/index.ts`. The menu, saves and tests pick it up from there.

```ts
import { checkpoint, crateStep, defineLevel, exit, relay, start, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

export const snackRun = defineLevel({
  id: 'snack-run', name: 'Snack Run', hint: 'Bring everyone.',
  theme: THEMES.candy, ability: 'grab',
  rooms: (n) => [
    start(),
    ...(n > 3 ? [relay()] : []),
    throwGap(),
    checkpoint(),
    crateStep(),
    exit(),
  ],
});
```

`id` is what progress is saved under, so do not change it later. `ability` is the action button: `grab` or `stone`. `modifiers` applies rules to a whole level: `Tether` (rope), `Swap` (swapped controls) and `Dark` (everyone carries a little light). `teams: true` splits people into sun and moon. `otherSide` is the look of the second dimension, for levels with a `rift`.

### Rooms you have

| File | Rooms |
| --- | --- |
| basics | `start` `terrain` `checkpoint` `exit` `fakeExit` |
| buttons | `relay` `trustBridge` |
| towers | `towerWallRoom` `keyShelf` |
| crates | `crateStep` `crateButton` `crateShield` |
| lifts | `seesaw` |
| hazards | `belt` `crumbles` `lies` `beams` `guardedKey` |
| throws | `throwGap` `throwForKey` `airlift` (need `grab`) |
| keys | `floatingKey` |
| together | `gong` `drumLedge` `flipTower` `flipBridge` |
| teams | `teamSteps` `teamWalls` `piggyback` `bodyguard` `umbrella` (need `teams`) |
| counts | `scales` `hoist` |
| weather | `headwind` `stormCrate` `statues` (needs `stone`) |
| stones | `steppingStones` (needs `stone`) |
| rides | `bigGuy` |
| codes | `codeLock` (each step needs its owner's Action) |
| dances | `danceFloor` (`secret`: only one phone knows the move) |
| shafts | `flipDrop` `sieve` `slalom` going down, `rungs` going up |
| rations | `ration` `oneEach` |
| runs | `run('gap grump popper')`: obstacles by name, see `PARTS` |
| perils | `baitDoor` `twoLanes` `cannonDoor` `patrolled` `underFire`: a puzzle and a danger at once |
| hangouts | `hangout('disco')`, or `ball` `bounce` `jelly` `prank`: safe, with toys |
| echoes | `standIn` `ownShoulders` `overbooked` |

### Rooms that wrap rooms

This is where most of the variety comes from. Any of these can go round rooms you already have:

| Wrapper | What it adds |
| --- | --- |
| `chase([...])` | Teeth come after everybody |
| `shelled([...])` | A cannon behind you rolls something along the floor. Crates and doors stop it. Not for rooms where people must stand still or carry crates for long |
| `watched([...])` | An eye opens now and then, and nobody may move |
| `hotPotato([terrain])` | A bomb has to be carried and passed on. Terrain only |
| `rift([shared(room)])` | The same room across both dimensions: half the group in each |
| `rift([apiece(a, b)])` | A different room for each side, at the same time |
| `rift([blocked(0, 'gate'), mirages(1), splitCode()])` | Stretches where one side opens the way for the other |

So `chase([danceFloor()])` and `watched([codeLock()])` need no new code. Add a fixture and a two-leader case in `tests/game/coast.test.ts` for a new main room. To watch bots play a level, open `/host?watch`. Try a combination in `tests/game/lab.ts` first: `npx tsx tests/game/lab.ts name` runs it alone with 2 to 7 players.

### How the campaign is put together

See [level-design.md](level-design.md) for how full a level should be. `npx tsx tests/game/density.ts` counts yours, and `npx tsx tests/game/pairs.ts` plays every two obstacles next to each other with a full group.

Each act teaches its own tricks, then asks for them on top of the earlier ones. Inside a level: show it safely, make it harder, turn it around, then combine it with something from before. End on a combination, not on a longer copy of the first room.

- Never count heads for its own sake. Imagine the room without the number: if people would do the same things, or would only be spared going to stand somewhere, leave it out. Ask for several people only where standing there costs them something, like holding a door for others and then needing them to hold it back.
- Everybody should be needed. A room one person can run through belongs only between other rooms.
- Give people different things to know or do, so the loudest one cannot play it for them.
- Leave room for talking. `npx tsx tests/game/slack.ts` shows how much longer than the bots people get in a chase; aim for about double.
- Any reaction a door asks for must be one of the first four, as gamepads only reach those directly.

## A room

A room has `lay`, which builds it, and `solve`, which says how one bot gets through it. Every bot runs `solve` at once; `bot.role` is its place in line, 0 at the front.

```ts
export const doorbell = (o: { fraction?: number } = {}): Room => ({
  lay(b, r) {
    button(b, r('bell'), share(b.n, o.fraction ?? 0.5), { latch: true }).flat(3);
    gate(b, r('bell'), r('door')).flat(3);
  },
  *solve(bot, r) {
    yield* bot.go(bot.spread(r('bell')));
    yield* bot.until(() => bot.on(r('bell')));
    yield* bot.go(bot.at(r('door')) + 60);
  },
});
```

- The builder `b` has a cursor (`b.x`, `b.y`). Pieces go at the cursor and move it along. Start wherever it is and leave it at your far end.
- Name every signal and mark with `r('...')`. The names stay private to this copy, so a room can appear twice.
- Size things from `b.n`: `share(n, 0.6)` is 60% of the group, `lerpN(n, small, big)` grows with it, `crowd(n)` is the width a group needs, `towerWall(k)` is a wall that takes a tower of k.
- `parts.ts` has the usual fittings: `button`, `gate`, `bridge`, `trapdoor`.
- Signals can be combined where something listens: `'a & b'`, `'a | b'`, `'!a'`.
- Leave `solve` out if walking right is enough.

Then run `npx tsx tests/game/report.ts snack-run`. A run that never finishes means a real dead end or a missing step in `solve`. `RESET` means the bots got tangled up and used "Back to checkpoint", as people can. `tests/game/trace.ts` shows what the bots were doing.

## A mechanic

One file in `src/game/entities`, extending `Entity`. `spring.ts` is a good short one to copy.

- `props` is what the level asked for. It never changes.
- `state` is plain JSON that changes. With `persistent = true` it is kept when players go back to a checkpoint. Everything else starts over after a death.
- `move` runs before players (platforms go here), `update` after (triggers, hazards), and `draw` paints it.
- Use `w.emit(...)` for sound, bursts and phone buzzes. Use the world's own random numbers and time, never `Math.random` or `Date`, or replays and tests stop agreeing.

Place it with `b.add(Spring, { ... })`, then wrap it in a room.

**A new action button:** a file in `abilities/` and an entry in its `index.ts`. **A new whole-level rule:** a `Modifier` in `modifiers/`.

**Dimensions:** `body.dim` and `entity.dim` say which one something is in; leaving it out means both. Use `apart(a, b)` before letting two things touch. The screen splits by itself when the group does.

### Designing jobs for the whole group

- A Button with `stop` counts players who release movement. Use `live` to ignore echoes. `across` is the far edge of an obstacle. Each extra crosser after the first replaces one helper on the near side. This lets a team recover if it throws two people over. Latch the result after both sides have helped.
- To end a danger once everybody is through, use `arrival(b, r('safe'))` from `parts.ts`. Nobody has to stand on anything. A button that something else takes over from gets `until`, so its number goes away.
- Give echo gates a release on the far side. Test the last person separately.
- Flipper with `need` collects different players' jumps in any order. Include the landing in the zone so early arrivals can help. Towers use one jump. An Escort line assigns a different sun to each moon. Set `teams: true` for these rooms.
- Ember grants a fresh fuse per catch. After 0.5 seconds it can pass to a nearby eligible player. The gold arrows show who can catch this round, across both dimensions for a shared bomb. Delivery only checks position. A runner covers about 15 tiles on the default 2.25 seconds. Allow for forward reach on each pass and leave the hard jumps for later in the route.
- CodeLock gives everyone at least one clue. The current caller taps Action to arm the next block. A player in reach jumps into it. Keep the symbols and watcher timer readable in darkness.

**Secrets:** `w.secrets.set(slot, text)` tells one person something. It goes to their phone, or over their head on the big screen if they have none. The world clears clues at the start of each tick. Publish active clues every update and leave other rooms' entries alone. The host maps the slot to the current controller after a swap.

## Keep it fair

- One death resets everyone, so put a checkpoint after each hard part.
- Nobody should be able to make a room unwinnable. If they can, make it kill them so it resets.
- Trolling should cost seconds, not the run.
- Try 2 and 7 players. Two have nobody spare; seven need floor space.
