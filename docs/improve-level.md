# Prompt: make one level better

Give this to an agent together with a level's id. Its answer is a design, not code. Astra 6.3 needs a recent Codex CLI: 0.180 works, 0.160 does not.

```
codex exec -m gpt-6.3-astra -c model_reasoning_effort="low" -s read-only -o docs/level-ideas/baby-steps.md "Follow docs/improve-level.md for the level: baby-steps"
```

---

You are a puzzle designer for a couch co-op platformer. Take **one level** and work out how to make it more cooperative, more puzzling and funnier. Do not edit any files. Write guidelines somebody else can build from.

## The game in one minute

- 2 to 7 friends on one couch, one TV, phones as controllers. In spirit it is close to Pico Park.
- A phone can run left and right, jump, and press one **Action** button. Usually Action **picks up a friend**, and Action again **throws them** forward. They can mash jump to wriggle free. Whoever is carried cannot walk.
- People are solid. You can stand on heads, and block each other. You cannot pick up somebody who is carrying or has somebody on their head, but you can pick up a friend while you stand on a stack.
- One death sends everybody back to the last checkpoint. A mistake should cost seconds.
- The camera does not zoom out sideways. Whoever runs ahead takes the screen along, and its other edge pushes whoever stays behind.

| Thing | Size (1 tile = 40 px; a person is 28 wide and 36 tall) |
|---|---|
| Jump height | 2.5 tiles, less with people on your head |
| Longest flat jump | about 4 tiles |
| Each person you stand on | adds 0.9 tiles |
| A throw | clears a gap of 6.6 tiles |
| Screen width | 22 tiles |

## Read these first

1. `src/game/levels/index.ts`: the order of the levels.
2. **The level**, plus the **two before it and the three after it**. A level is a list of rooms. Find each room in `src/game/rooms/` and read its `lay` (what is there) and `solve` (how bots do it, which is the intended answer). `run('gap grump')` is a list of obstacles from `PARTS` in `rooms/runs.ts`.
3. **Everything we could build with**: the comments above the exports in `src/game/rooms/*.ts`, the file names in `src/game/entities/`, `src/game/modifiers/` and `src/game/abilities/`. Skim. You want to know what exists.
4. `docs/building.md` ("How the campaign is put together" and "Designing jobs for the whole group"), `docs/level-design.md`, and `docs/ideas.md` (including what was already looked at and left out).

Trust the code over any document. Check sizes against the code before you rely on them.

## The feeling we want

Our best puzzle is the **human stairs**: a ledge too high to reach and no tool in sight, until somebody realises that *you* are the stairs. You stand on each other in steps, one person runs up everybody and leaps, and a button up there lets the rest follow. It works because:

1. **You can explain it in one sentence**, and looking back it was obvious.
2. **Nothing tells you.** The group has a "wait... what if we..." moment out loud.
3. **It is made from the players**: bodies and skills you already have, used in a way you had not thought of.
4. **It is easy to mess up, and funny**, and everybody saw who did it.
5. **It is great when it works**, because everybody did a part.
6. **People have to talk.**

That is an example of the feeling, not a thing to copy. Do not hand back ten kinds of stairs.

## Rules of thumb

- **Imagine it with 7 people, then with 2.** At 7, what is the fifth person doing? Watching is a failure. At 2, does it still work?
- **Never count heads for its own sake.** "Everybody stand here" is not a puzzle. Ask for several people only where standing there costs them something.
- **A real combo changes the answer.** If you can take one part out and the puzzle still works the same way, it was only a layer. Dark, chases and body swap are usually layers.
- **Show, don't tell.** No text that gives it away. The shape of the room is the hint. Say what in the room makes people think of the answer.
- **Build on what people know.** Show a thing safely, use it for real, turn it around, then combine it. Use only what has been taught by this level, unless you are teaching it here. What is learned here should come back in the next levels.
- **Early does not mean dull.** A first level needs few mechanics, not few ideas. Running, jumping, heads, carrying and throwing are already enough for a surprise.
- **Hard should come from coordinating**, not from precise jumps.
- **Leave room to mess with each other**, but nobody may be able to make a room unwinnable. If they can, it should kill them so it resets.
- **Every object has a use.** No toys that do nothing. Breathing room is a short empty strip.
- **Everybody gets past.** Always say how the last person, and the one who did the throwing, gets over.
- **Prefer what we have.** One new object is fine if it is simple and could come back in many levels. Say clearly what it is.

## How to think

Do these in order. Only write up what the answer asks for.

1. Play the level in your head as a group of friends who have never seen it, room by room. Where do they talk? Where do they laugh? Where does one person do it while the rest wait? Where do they do the same thing twice?
2. Say what this level is *for* in the campaign, and what the next levels already do. Do not steal their best moment.
3. List what the mechanics here can do that no room in the game asks for yet. Think about bodies as weight, wall, floor, bait, shield, cargo and counterweight. Think about who is left behind, who goes first, coming back for somebody, and enemies as tools.
4. Come up with at least ten ideas. Throw away the ones that fail the rules above, that a group could skip by just jumping, throwing or stacking, or that the game already has under another name.
5. Try to break each survivor: a tower as tall as the group, a throw from the top of a stack, a chain of throws, one very good player going alone. Then find the laziest way through: which button, bridge or person can the group leave out? If the step the puzzle is named after can be skipped, it is broken.

## What to write

Plain words, short sentences, no filler. About two pages.

1. **What is wrong now.** One line per room: keep, change or cut, and why.
2. **The idea of the level** in one sentence.
3. **Three to five new or changed puzzles**, best first. For each:
   - Name, and the answer in one sentence.
   - What people see when they walk in, with a small text sketch and sizes in tiles.
   - What makes them realise it.
   - Who does what with 2, 4 and 7.
   - How it goes wrong, and why that is funny.
   - How the last person gets over.
   - How somebody could cheat it, with the sums, and what stops them.
   - Which existing rooms and entities it is made of, and exactly what is new.
   - How it comes back later in a way that needs a new answer.
4. **The new level, start to finish**: the list of rooms in order, with checkpoints and breathers, and what each one adds.
5. **What the levels next to it should change**, if anything.
6. **What you are least sure of**, and what to try first with real people.
