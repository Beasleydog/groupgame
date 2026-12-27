# How full should a level be?

Levels felt short and empty, so we counted. `tests/game/density.ts` does the same sum for ours: things that can kill you, meetings with them (dangers within 4 tiles of each other are one meeting), and the longest stretch without any.

| | Tiles | Dangers per 100 tiles | Meetings per 100 tiles | Longest calm |
| --- | --- | --- | --- | --- |
| Super Mario Bros., 14 levels | 197 | 13.5 | 7.4 | 26 |
| Ours before | 159 | 2.9 | 2.6 | 72 |
| Ours now | 323 | 7.0 | 5.8 | 57 |

The maps are from the [Video Game Level Corpus](https://github.com/TheVGLC/TheVGLC). Mario counts are enemies, pits and cannons. Our pits, enemies, beams, spikes and falling planks are counted the same way, at four players.

We aim for about 6 meetings, a little under Mario. Seven people need floor to stand on, and a group game needs time to talk, shove and laugh.

## What we took from it

- **Introduce, develop, twist, conclude.** [Nintendo's four steps](https://www.mcvuk.com/development/video-nintendos-level-design-secrets-in-four-steps): meet a thing where it is harmless, use it for real, add a second thing, move on. A new hazard gets room to itself the first time.
- **Evolve or expand.** [Patrick Holleman's reading of Super Mario World](https://code.tutsplus.com/the-super-mario-world-method-using-evolutions-and-expansions--cms-25295a): the next challenge is a harder kind of the last one, or more of it. `run('grump')`, then `run('ledge popper')`.
- **Known dangers get better with company.** Holding a button is easy. Holding it on a Grump's path is a conversation.
- **Tension, then a breather.** After a hard part comes a checkpoint, and at least once a level a `hangout`: safe, with a toy, and no reason to hurry.
