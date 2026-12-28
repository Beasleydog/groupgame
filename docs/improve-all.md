# Improving every level, one at a time

For an agent working through the whole campaign. You are the lead: subagents think of ideas, you judge them and build the good ones.

## Setting up

Node 22, then `npm install`. Playwright needs Chrome, or `npx playwright install chromium`. Read [building.md](building.md) once. It explains how levels, rooms and entities fit together.

The order of the levels is `ACTS` in `src/game/levels/index.ts`. Go in that order, because each level builds on what the ones before it taught. `docs/improve-progress.md` says which are done. Make it if it is not there, and carry on from it if it is.

## For each level

1. **See it.** `npx tsx tests/sheet.ts sheets 4 <level-id>` has bots play it at full speed and puts the whole level in one picture.
2. **Spawn one subagent**, with [improve-level.md](improve-level.md) as its prompt and the level's id. Tell it what you changed in earlier levels. It hands back a design and edits nothing.
3. **Judge it.** Use improve-level.md as guidelines, not law. Look hard for the lazy way through: can people skip the step the puzzle is named after? Check its sums against the code. Usually one or two ideas in five are worth building. If none beats what is there, leave the level alone and say so.
4. **Build the good parts into the level.** Prefer rooms that exist. A new room goes in `src/game/rooms/` with a `solve` for the bots, and a line in `tests/game/lab.ts`. Keep what already works, above all the human stairs.
5. **Prove it.**
   - `npx tsc --noEmit -p .`
   - `npx tsx tests/game/lab.ts <room>` for each new room.
   - `npx tsx tests/game/report.ts <level-id>`: bots have to finish with 2 to 7 people, without RESET.
   - `npx vitest run tests/game/skills.test.ts`: new skills have to come back in later levels.
   - Try to cheat new puzzles with a small test, as `tests/game/first-steps.test.ts` does.
   - Make the picture again with 2 and 7 people, and look at it. Is everything people need to see on screen?
6. **Write it down.** A few plain lines at the top of CHANGES.md, and one in `docs/improve-progress.md`: the level, what changed, what you turned down and why.
7. **Commit and push**, one commit per level, to your own fork if you cannot push here, then go on to the next. Then nothing is lost if you run out.

## Good to know

- **Signs are for jokes.** A sign may be funny, set the scene or cheer afterwards. It may never say what to do, name the trick or label a part. One or two in a room at most. If people need a sign, the room is not clear enough yet.
- **Level 1 gets remade too**, the same way as the rest. It was redone recently, and that is roughly the bar: see `docs/level-ideas/baby-steps.md` for the design it came from and what was wrong with it.
- Change each level's own file. Keep its `id`: progress is saved under it.
- Do not use the same new idea in level after level. Bring it back when it needs a different answer.
- Some tests in the full suite already fail, mostly long levels with 7 people. Run `npx vitest run` once at the start and keep the list, so you know which are not yours. It takes several minutes.
- Do not deploy, and do not push to `main`.
