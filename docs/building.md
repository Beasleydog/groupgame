# Building levels and mechanics

From small to large: an **entity** is one mechanic, a **room** is a reusable stretch of level made of entities, and a **level** is a list of rooms.

## A level

Write `src/game/levels/11-snack-run.ts`, then add it to `LEVELS` in `levels/index.ts`. The menu, saves and tests pick it up from there.

```ts
import { checkpoint, crateStep, defineLevel, everyone, exit, relay, start, throwGap } from '../rooms/index.ts';
import { THEMES } from './themes.ts';

export const snackRun = defineLevel({
  id: 'snack-run', name: 'Snack Run', hint: 'Bring everyone.',
  theme: THEMES.candy, ability: 'grab',
  rooms: (n) => [
    start({ sign: 'Hungry?' }),
    everyone(),
    checkpoint(),
    ...(n > 3 ? [relay()] : []),
    throwGap(),
    checkpoint(),
    crateStep(),
    exit(),
  ],
});
```

`id` is what progress is saved under, so do not change it later. `ability` is the action button: `shove` or `grab`. `modifiers` applies rules to a whole level, such as `Tether` (rope) and `Swap` (swapped controls).

### Rooms you have

| File | Rooms |
| --- | --- |
| basics | `start` `terrain` `checkpoint` `exit` |
| buttons | `everyone` `relay` `trustBridge` |
| towers | `towerWallRoom` `keyShelf` |
| crates | `crateStep` `crateButton` `crateShield` |
| lifts | `lift` `ferry` `seesaw` |
| hazards | `belt` `crumbles` `lies` `beams` `guardedKey` `chase` |
| throws | `throwGap` `throwForKey` (need `grab`) |
| keys | `floatingKey` |

`chase([...rooms])` wraps other rooms and sends something nasty through them.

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

Then run `npx tsx tests/game/report.ts snack-run`. A run that never finishes means a real dead end or a missing step in `solve`. `tests/game/trace.ts` shows what the bots were doing.

## A mechanic

One file in `src/game/entities`, extending `Entity`. `spring.ts` is a good short one to copy.

- `props` is what the level asked for. It never changes.
- `state` is plain JSON that changes. With `persistent = true` it is kept when players go back to a checkpoint. Everything else starts over after a death.
- `move` runs before players (platforms go here), `update` after (triggers, hazards), and `draw` paints it.
- Use `w.emit(...)` for sound, bursts and phone buzzes. Use the world's own random numbers and time, never `Math.random` or `Date`, or replays and tests stop agreeing.

Place it with `b.add(Spring, { ... })`, then wrap it in a room.

**A new action button:** a file in `abilities/` and an entry in its `index.ts`. **A new whole-level rule:** a `Modifier` in `modifiers/`.

## Keep it fair

- One death resets everyone, so put a checkpoint after each hard part.
- Nobody should be able to make a room unwinnable. If they can, make it kill them so it resets.
- Trolling should cost seconds, not the run.
- Try 2 and 7 players. Two have nobody spare; seven need floor space.
