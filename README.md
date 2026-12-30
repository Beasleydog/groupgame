# Group Game

A couch co-op puzzle platformer. One browser on the big screen runs the game; everyone else joins from a phone, keyboard or gamepad. Built for 2–7 players, and up to 12 phones can connect.

Live: https://groupgame.samschneider.dev (open **Host a game** on the big screen, then join with the code or QR on phones).

## Run it

```
npm install
npm run dev
```

Host at http://localhost:5180/host. Phones on the same wifi use the address on the lobby screen.

| Command | Does |
| --- | --- |
| `npm test` | Unit tests, plus bots finishing every level with 2 to 7 players. Two to eight minutes, depending on the computer |
| `npm run typecheck` | Types |
| `npx tsx tests/game/report.ts [level] [players]` | How bots did, level by level |
| `npx tsx tests/game/people.ts [players] [seeds] [level...]` | How bots that act like people get on |
| `npx tsx tests/game/density.ts [players]` | How much there is to avoid in each level |
| `bash tests/game/all.sh` | Every room and level at every size, about 20 seconds, printing only problems |
| `npx tsx tests/map.ts <outdir> <url> [players] [level]` | A picture of each whole level |
| `npx tsx tests/sheet.ts <outdir> [players] [level...]` | Bots play each level at full speed: 20 moments and every death in one picture |
| `npx tsx tests/party.ts <url>` | A real host page and three phone pages playing together |
| `npx tsx tests/pad.ts <url> [outdir]` | The phone controls with real touches, and every phone menu |
| `npx tsx tests/film.ts <outdir> <url> [players] [at-once] [level...]` | A video of each level, with sound, played by bots that act like people. Films faster than real time |
| `bash deploy/deploy.sh` | Tests, builds and releases to the server set in `.env.deploy` (`GROUPGAME_TARGET`, `GROUPGAME_SSH_KEY`) |

## Joining, names and prizes

Phones ask for a name, and so does the host's own screen when somebody plays on it (click the name in the lobby to change it). Deaths are announced by it. Anyone can join at any time: they come in at the next flag, the next death or the next level. Each finished level puts up one thing to wear, and whoever presses Action first gets it. The host's browser remembers what each name wears.

## Trying things alone

- `/host?watch` lets you pick a level and watch seven bots play it. It is on the front page too.
- `/host?level=yeet&n=5&bots` starts a level with five bots. Press **W** to take over the first one. Add `&speed=3` to go faster.
- `/host?level=yeet&n=4` starts it with four dummies you move yourself.
- Add `&skip=30` to start 30 seconds in, with bots.
- **N** adds a dummy, **Shift+N** removes one, **Tab** switches who you control, **F** makes them all copy you, **R** goes back to the checkpoint.

## Controls

| | Move | Jump (also joins) | Action |
| --- | --- | --- | --- |
| Phone | Thumb anywhere on the left half | Push up | Anywhere on the right half |
| Keyboard 1 | A D | W or Space | E |
| Keyboard 2 | ← → | ↑ | Right Shift or / |
| Keyboard 3 | J L | I | O |

Join with the code on a computer and you see the game there too, drawn by that computer itself from what everybody presses, with keys instead of a stick: WASD or the arrows, Space to jump, E or Shift for action. Host on a phone or tablet and touching the screen joins you, with the same stick and button on top of the game.

**Code locks** give everyone a turn. Read your clue on your phone or above your character if you use a keyboard or gamepad. When you see **Action!**, tap Action to arm a symbol. Anyone who can reach it can jump into the block. Secret dances use the same clue locations.

Plates that only count people standing still light up when you let go of movement. Gold arrows mark available bomb catchers. Pass by touching after half a second. Used carriers sit out until everyone has had a turn. On a flip bridge or drop, the up arrows show who still needs to jump.

**Reactions** are acted out by your character, and some doors ask for them. Phones have a face for each. On a keyboard, S, ↓ or K goes through them, and 1 to 6 picks one for keyboard 1; on a gamepad, down does, or hold a shoulder button and press a face button. On a split pad the right half uses B.

Gamepads join by pressing a button. Pressing both shoulder buttons splits one pad between two people. In dev, `/src/host/input/bench.html` shows what a pad is sending.

## How it fits together

- `src/game` is the whole game, with no DOM. It runs at a fixed 60 steps a second and gives the same result for the same input.
- `src/host` is the big screen: drawing, sound, menus, saves (localStorage), input.
- `src/controller` is the phone pad. `src/server` only passes messages and hands out room codes.
- Computers that join run the same world themselves (`src/host/feed.ts`, `src/controller/mirror.ts`), so nothing may change the world outside `step` without telling the `Recorder`. If one ever comes out differently, it gets a video of the host instead.
- `src/shared/protocol.ts` is what phones and host say to each other.

To add levels, rooms or mechanics, read [docs/building.md](docs/building.md). For things worth adding, [docs/ideas.md](docs/ideas.md). To have an agent improve the levels one by one, [docs/improve-all.md](docs/improve-all.md).
