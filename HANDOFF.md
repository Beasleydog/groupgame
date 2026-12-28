# Handoff: make the levels properly hard, for every group size

> **Newer than the rest of this file:** do not make the levels much harder. Seven people are already a handful.

Work on the branch `pleaseimprove`, not `main`. The job before this one, physical puzzles, is done: `docs/handoff-physical-puzzles.md` has it, with the owner's taste, the measured numbers (jump heights, throw distances) and how to build and test rooms. Read "What makes a puzzle good here", "Numbers" and "How to work" there first. They all still hold.

## What the owner said

> I want these levels to be kinda hard, I want players to die and struggle!

They also like the chaos of the screen edge pushing people about, into pits too. Do not soften it. They asked "did you remove cool levels/features?", so nothing good may quietly drop out of the game: if a room leaves a level, it goes into another one.

## Where things stand

All pushed, nothing deployed or merged. Details are at the top of `CHANGES.md`.

- New level Lost and Found after Yeet, holding rooms that had been replaced. Doghouse Scales is back in The Climb, Zero-G Pinball in Graduation.
- Every room no level used was looked at. Headers went into Lost and Found, Two Lanes into Hold The Door, Own Shoulders into Second Take. The rest stay out; the reasons are in `CHANGES.md`.
- Lost and Found got longer runs. No other level has been made harder on purpose.
- One phone name can pick any level (`src/host/skip.ts`). The owner asked for that by name.
- The last full `npm test`: 64 files, 2003 tests, all passing.

## How hard it is now

Bots that fumble like people, at 2 and 4 players with three seeds each and at 6 with two. Average deaths and time per run. A run fails at 60 deaths or 900 seconds.

| Players | Middle level: deaths | Middle level: time | Failed runs |
| --- | --- | --- | --- |
| 2 | 5 | 127 s | 3 of 126 |
| 4 | 8 | 189 s | 9 of 126 |
| 6 | 60 | 318 s | 49 of 84 |

- **2 to 4 players: too easy, and flat.** Level 2 costs four players about 7 deaths, level 42 about 6.
- **6 players: a wall, not a challenge.** In 24 of 42 levels no run finished.
- These bots know every answer, so real people die more and take much longer. Use the numbers to compare levels, not as a forecast.
- They stop fumbling after a few deaths in one place, so 60 deaths means something keeps killing them however careful they are.

### What is known about the walls, and what is a guess

- **Seen:** in Headers, whoever ran on after the goal dragged the kicker into a pit with the screen edge. Fixed with planks that rise once it is won.
- **Seen:** at 7 players nearly all deaths in Going Up, On Three and Hold The Door are falls in the opening run. In Yeet they are falls after the flag of room 15. In Lost and Found the same kind of falls went away when runs with `crumble`, `perch` and `poppers` were swapped for others.
- **Guess:** the screen edge drags the last ones into gaps in the others too. Nobody has checked level by level.
- **Unknown:** Nobody Move fails at every size, 2 included. It may be the bots, who are bad at standing still under the eye, and not the level. Find out before changing it.
- **Unknown:** Dead Weight at 4 runs out of time more than it kills. Rush Hour at 6 does the same, with 3 deaths.
- Perfect bots now and then need one "Back to checkpoint" in The Vault (Hold The Door), when they crowd into the sinking pads. Older than this work, and one is allowed.

## The plan, proposed and not yet confirmed by the owner

1. **Take down the walls for 5 to 7 players.** For each level that fails, find the spot with `tests/game/deaths.ts`, see why, and change the gaps or the run, not the pushing. Room to land and gather on the far side of a gap is the first thing to try. A wall is done when the clumsy bots finish.
2. **Then make it climb.** Early levels stay friendly but not dull, and from the middle on each act should cost more than the one before. A starting point for four clumsy bots, to be tuned: about 5 deaths in act 1, 10 to 15 in the middle, 20 to 25 at the end, always finished.
   - Harder means tighter timing, longer runs between flags, hazards that overlap and puzzles that punish a sloppy handover. It does not mean guessing, waiting, or deaths nobody could have seen coming.
   - Easiest now, at 4: Chain Gang, Tied Up, The Climb, Other Side, Weather Warning, Baby Steps, Graduation. The last one should not be on that list.
   - A mistake still costs seconds, and nothing may become unwinnable.
3. Check 2, 4 and 7 after every change. What is hard for 2 can be impossible for 7.

## Measuring

```
npx tsx tests/game/deaths.ts <level> [n] [seeds]   # where clumsy bots die in one level
npx tsx tests/game/people.ts <n> <seeds> <level>   # deaths and time for a level
npx tsx tests/game/report.ts <level>               # perfect bots, 2 to 7: must always finish
npx tsx tests/sheet.ts <outdir> <n> <level>        # look at it
```

`people.ts` keeps four cores free, so on a small machine it plays one level at a time and all of them take over ten minutes. Start one process per level instead, as many at once as there are cores.

## Finishing

- Top of `CHANGES.md` in plain words, pictures remade for levels that look different (`tests/pictures.ts`), `npm test`, push to `pleaseimprove`.
- Do not merge to `main` and do not deploy. Tell the owner it is ready.
- The repo is public: no surnames, home folders, addresses or keys in it.

## Progress

- [x] Measured every level at 2, 4 and 6
- [ ] Owner has said yes to the plan
- [ ] Walls for 5 to 7 players
- [ ] Nobody Move: the bots or the level?
- [ ] Difficulty climbs from act to act
- [ ] Measured again, table below replaced

## Every level

Average deaths and time per run.

| # | Level | 2 players | 4 players | 6 players |
| --- | --- | --- | --- | --- |
| 1 | `baby-steps` | 2, 60 s | 5, 120 s | 6, 272 s |
| 2 | `stand-on-me` | 5, 108 s | 7, 152 s | 10, 244 s |
| 3 | `on-three` | 5, 85 s | 6, 151 s | 60, 244 s, **2 of 2 failed** |
| 4 | `heave-ho` | 2, 95 s | 5, 180 s | 4, 260 s |
| 5 | `hold-the-door` | 8, 158 s | 7, 185 s | 60, 574 s, **2 of 2 failed** |
| 6 | `going-up` | 6, 154 s | 9, 173 s | 60, 200 s, **2 of 2 failed** |
| 7 | `trust-issues` | 4, 235 s | 8, 225 s | 37, 393 s |
| 8 | `yeet` | 9, 126 s | 9, 184 s | 60, 393 s, **2 of 2 failed** |
| 9 | `lost-and-found` | 7, 117 s | 7, 187 s | 8, 319 s |
| 10 | `chain-gang` | 0, 57 s | 2, 108 s | 2, 172 s |
| 11 | `hot-potato` | 5, 96 s | 15, 202 s | 6, 276 s |
| 12 | `nope` | 9, 119 s | 16, 180 s | 60, 202 s, **2 of 2 failed** |
| 13 | `identity-crisis` | 5, 124 s | 11, 182 s | 60, 343 s, **2 of 2 failed** |
| 14 | `hat-shop` | 5, 272 s | 11, 292 s | 11, 306 s |
| 15 | `snack-time` | 5, 142 s | 5, 178 s | 60, 359 s, **2 of 2 failed** |
| 16 | `flip-out` | 4, 120 s | 9, 163 s | 10, 262 s |
| 17 | `blowing-over` | 7, 117 s | 11, 214 s | 60, 485 s, **2 of 2 failed** |
| 18 | `big-guy` | 3, 108 s | 5, 188 s | 60, 189 s, **2 of 2 failed** |
| 19 | `nobody-move` | 60, 726 s, **3 of 3 failed** | 60, 781 s, **3 of 3 failed** | 60, 451 s, **2 of 2 failed** |
| 20 | `jump-budget` | 4, 167 s | 7, 265 s | 60, 690 s, **2 of 2 failed** |
| 21 | `sun-and-moon` | 3, 102 s | 5, 159 s | 60, 462 s, **2 of 2 failed** |
| 22 | `dead-weight` | 10, 193 s | 8, 721 s, **2 of 3 failed** | 10, 590 s, **1 of 2 failed** |
| 23 | `long-way-down` | 8, 137 s | 12, 203 s | 22, 338 s |
| 24 | `bodyguard` | 7, 148 s | 5, 211 s | 60, 472 s, **2 of 2 failed** |
| 25 | `the-climb` | 4, 116 s | 4, 176 s | 60, 219 s, **2 of 2 failed** |
| 26 | `whispers` | 12, 187 s | 13, 226 s | 60, 542 s, **2 of 2 failed** |
| 27 | `other-side` | 3, 172 s | 4, 208 s | 13, 314 s |
| 28 | `second-take` | 5, 142 s | 9, 226 s | 30, 348 s |
| 29 | `together-apart` | 8, 159 s | 14, 271 s | 60, 290 s, **2 of 2 failed** |
| 30 | `two-places` | 5, 182 s | 11, 212 s | 60, 200 s, **2 of 2 failed** |
| 31 | `stone-cold` | 6, 122 s | 7, 161 s | 8, 212 s |
| 32 | `lights-out` | 7, 133 s | 12, 210 s | 60, 444 s, **2 of 2 failed** |
| 33 | `tied-up` | 0, 75 s | 4, 288 s | 3, 234 s |
| 34 | `rush-hour` | 5, 129 s | 8, 189 s | 3, 900 s, **2 of 2 failed** |
| 35 | `air-mail` | 7, 120 s | 9, 201 s | 60, 137 s, **2 of 2 failed** |
| 36 | `weather-warning` | 3, 87 s | 4, 123 s | 6, 184 s |
| 37 | `shotgun` | 8, 139 s | 45, 379 s, **2 of 3 failed** | 14, 374 s |
| 38 | `bomb-squad` | 4, 127 s | 39, 680 s, **2 of 3 failed** | 60, 724 s, **2 of 2 failed** |
| 39 | `musical-chairs` | 1, 69 s | 7, 125 s | 60, 348 s, **2 of 2 failed** |
| 40 | `eclipse` | 3, 85 s | 5, 135 s | 60, 442 s, **2 of 2 failed** |
| 41 | `parallel-lives` | 6, 245 s | 9, 164 s | 60, 258 s, **2 of 2 failed** |
| 42 | `graduation` | 3, 128 s | 6, 205 s | 6, 317 s |
