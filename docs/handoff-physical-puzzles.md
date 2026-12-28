# Handoff: physical puzzles, and levels worth playing for them

You were told to "do this file". This is the whole job. Work on the branch `pleaseimprove`, not `main` (`main` is far behind).

## The job

Build the puzzles below, put them in levels, and make those levels really good. In the owner's words:

> i like the having to form a stair case, i dont think we force the player to form more efficient stairs tho where its literally like
> ```
>                     PLAYER
>           PLAYER
> PLAYER
> ```
> with each just hanging off the edge of the other. i like the throwing over the gap but we dont push the player to jump off something and then throw midair. we dont push them to form a chain and jump then throw the top then that person throws etc like a whole tower of throws. [...] i feel like these more physical puzzle solutions are so satisfying. [...] for now try pure physical

> im prolly fine with changing it so we can stack throws [...] idk if we need new balance stuff for the weighting, i just want u to implement those cool ideas and make the levels super good

Pure physical means bodies, heads, throws, shoves, ledges and gaps. No codes, hats, dimensions or timers as the main idea of these rooms.

### The puzzles, in the order to build them

The first three teach. The rest combine them. Everything after 4 is an idea, not an order: if one plays badly, change it or leave it out and say so.

1. **Overhang stairs.** A ledge that a straight tower plus a jump cannot reach, but people hanging off each other's edges can. Everybody stands with a sliver of foot on the head below, each further out over the pit. Then somebody runs up and leaps.
2. **Leap and launch.** A gap too wide for a throw from the ground. Jump off the edge carrying a friend, and throw them at the top of the jump. The thrower needs somewhere harmless to land: a soft pit with a way back, or a low island.
3. **Rocket stages.** A jumps and throws B, who is carrying C. B throws C at the peak, and so on, up to a ledge nothing else reaches. Needs the rule change below.
4. **Stairs into a leap.** Run up the human stairs carrying a friend, jump off the top, then throw. This is 1 and 2 together.
5. **Relay catch.** Throw somebody to a person on a tiny island, who has to throw them on before the next one lands.
6. **Walking tower.** The whole stack walks under low beams, and the people on top hop over each one.
7. **Stepping-stone heads.** People stand in a deep trench, the rest cross on their heads, and the last head runs round to the front.
8. **Shove launch.** The group shoves somebody off a ledge at speed, and they jump at the last moment to clear a gap a run-up cannot.
9. **Tower topple.** A tower at a cliff edge steps off together, and each person jumps off the one below while falling.
10. **Throw back down.** The one thrown up drops back onto a thrower's head, so the next one goes higher.
11. **Edge squeeze.** Use the edge of the screen to push a friend along somewhere they cannot walk themselves. Only if it is clear what is going on.

A horizontal human bridge held down by weight at the back was also on the list. The owner does not think new balance physics is needed, so do not build any.

### Where they go

- Teach early, combine later. `stand-on-me` is the natural home for 1 (it has `humanStairs()` and `humanStairs({ toss: true, key: true })` now), `yeet` for 2 and 3. `heave-ho`, `going-up`, `identity-crisis`, `the-climb` and `graduation` are good places to bring them back mixed with what those levels already do.
- Replace the weakest room in a level rather than making the level longer and longer. Swap out rooms that are only "stand on a pad until it says 5/5".
- A new level or two is fine if the ideas need room. Early levels must not feel stupid or boring.
- Do not remove rooms from `src/game/rooms`, only from levels. Their tests stay.

### The rule change for 3

In `src/game/abilities/grab.ts` and `src/game/core/player.ts`, today:

- You can only pick up somebody who holds nobody and has nobody on their head (`usable`).
- Somebody who is held cannot act (`thinkHeld` returns before the action button is looked at).
- Throwing in the air already works. Picking up only works on the ground.
- A throw **sets** the speed of whoever flies (440 along, 680 up). It does not add the speed of the thrower.

Wanted: you can pick up somebody who is carrying somebody, the whole stack rides along, and whoever is thrown keeps hold of their own passenger and can throw them in the air. Check that there is room above for the whole stack, that wriggling free half way up drops the ones above sensibly, and that death, exit, checkpoint and body swaps let go of everybody. Add engine tests. Look at whether other rooms can now be skipped with a chain of throws: walls that were safe because a throw only goes so high may not be any more.

## What makes a puzzle good here

Read `COMBO_BRIEF.md` (the feeling), `docs/level-design.md` and `docs/building.md` (how levels, rooms and bots are written) before starting. Beyond those, the owner has said:

- Everybody's body is part of the solution, and it is funny when it goes wrong. Nobody coasts.
- Never count heads for its own sake.
- Skills are taught, then combined. No level about one gimmick.
- **No instructions in the background.** No sign may tell people what to do. A joke is fine if it gives nothing away. Teach with the shape of the room: something they can see, cannot reach, and can try again in seconds.
- A mistake or a troll costs seconds. Checkpoint after each hard part. Nothing may become unwinnable.
- Breathing room is a short empty strip. No toys to fill space.
- Everything works for 2 to 7 people and changes with the group. With 2, there is nobody spare.
- The camera stays at its smallest size, 22 tiles across.
- Phones have move, jump and one Action. Nothing may need looking at the phone.
- Build rooms and entities so other levels can use them.
- The owner's examples show a direction. Take the idea further, do not copy them literally everywhere.

## Numbers

A tile is 40 px. A person is 28 wide and 36 tall. Constants are in `src/game/core/constants.ts`.

| Thing | Measured |
| --- | --- |
| Jump | 2.5 tiles up, about 4 across |
| Jump carrying somebody | 0.7 tiles up |
| Each head you stand on | 0.9 tiles up |
| How far somebody can hang over the edge below | up to 27 of their 28 px: a single pixel holds |
| Thrown from the ground | feet reach 3.2 tiles up. Clears 5.8 tiles from edge to edge of the bodies; `THROW_GAP` is 6.6 because feet may hang over at both ends |
| Thrown at the top of a jump | feet reach 3.9 tiles up, and clears 7.3 |
| Thrown as late as possible in that jump | clears about 7.9, but no higher than from the ground |

So a gap for "leap and launch" is somewhere above 6.6 and safely under what a throw in the air reaches. Measure in the engine, do not trust this table to the pixel, and prove the easy way does **not** work: a test should try the ground throw, the straight tower and the plain jump, and fail to get across.

## New since the last time anybody looked

Built and tested, **not on the live site yet**. Details are at the top of `CHANGES.md`.

- **Shoving.** Running into somebody pushes them at 220 px/s, a whole row at once. Leaning back holds against one person, not two.
- **Screen edges.** Whoever walks on takes the screen along, and the other edge pushes whoever stays behind, into pits too. The owner wants that chaos. Do not soften it.
- **Polite bots.** `Player.polite` is set on perfect bots: they wait at the edge and only nudge. If a new room needs a real shove (8) or the edge (11), its solver has to be able to switch that off for a moment.
- **`src/host/wires.ts`** draws a spark from a switch to what it moves, and lamps on doors that want several things. `src/game/entities/jump-strip.ts` is the blue mat for jumping together. Reuse both.
- Deaths are counted on people's shirts, kept by name on the host's computer.

## How to work

```
npm install
npx playwright install chromium     # only for pictures
npx tsx tests/game/lab.ts <room> [n]            # one room alone, with bots. Add yours to ROOMS in that file
npx tsx tests/game/report.ts <level> [n]        # one level
npx tsx tests/sheet.ts <outdir> <n> <level...>  # contact sheet of a level: look at every one you change
npm run typecheck
npm test                                        # everything, 2 to 8 minutes depending on the computer
```

- Always test with the perfect bots. They run far faster than real time. Do not watch the game in a browser: use the contact sheets.
- Every room needs a `solve` that gets 2, 3, 4, 5, 6 and 7 bots through. Start from `humanStairs` in `src/game/rooms/stairs.ts` and `src/game/rooms/yeet-rooms.ts`.
- While building, run the room and its level only. Run `npm test` before each push. If it runs long, run separate files side by side, and never two full runs at once.
- `src/game/rooms/skills.ts` says which skills a room uses, and `tests/game/skills.test.ts` checks that every skill comes back often enough and that no level teaches too many at once.
- `BEATEN` in `tests/game/prove-rooms.ts` lists three rooms bots fail alone. That is known. Do not add to it.
- Look at each new room at 2, 4 and 7 on a contact sheet. Is it clear where to go and what is out of reach? Is it dull? Fix that before the next one.

## Finishing

- Add what changed to the top of `CHANGES.md`, in plain words. Tick off the list below as you go, so another session can carry on.
- The repo is public: no names, home folders, addresses or keys in it.
- Commit in sensible steps and push to `pleaseimprove`. Do not merge to `main`.
- Do not deploy. That needs a key that is not in the repo. Tell the owner it is ready instead.
- Pictures in the level picker (`src/host/pictures/`) are old for levels that changed. Remake them last with `tests/pictures.ts`; how to run it is at the top of the file.
- Tell the owner in a few short lines: which puzzles went in and where, what was left out and why, and the test result.

## Progress

- [x] Stacked carrying and throwing
- [x] 1 Overhang stairs
- [x] 2 Leap and launch
- [x] 3 Rocket stages
- [x] 4 Stairs into a leap
- [x] 5 to 11: none went in, the reasons are at the top of `CHANGES.md`
- [x] In levels, easy ways round ruled out by tests
- [x] Contact sheets looked at for 2, 4 and 7
- [x] `npm test` passes
- [x] Level pictures, `CHANGES.md`, pushed
