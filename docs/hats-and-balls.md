# Hats, snacks, sheds and prizes

## One button
Action does the most useful thing here: use the hat you wear, else poke the thing in front of you, else the level's own move (shove, grab, stone).

## Tools
Hats stay on until you swap them. There is one of each, so whoever wears it has to be told what the rest need.

| Hat | Alone | With another |
| --- | --- | --- |
| Fire | burns thorns, is a lamp in the dark, cooks a Grump | + water: steam lifts everybody |
| Water | holds a blaze down, buys the bomb time, dazes a Grump | + spark: carries a charge |
| Wind | blows balls a long way, and Grumps | |
| Spark | starts motors | + water: starts motors out of reach |

Snacks wear off after a few seconds wherever you are.

| Snack | What it does |
| --- | --- |
| Bun | Twice the size, and counts as three people on a pad |
| Pea | Half the size: fits through a mouse hole |
| Upside-down cake | You fall up and walk on ceilings |
| Chili | You cannot stop running, and go through cracked walls |

## Puzzles
`errands(sheds, goal)` in `rooms/errands.ts`. A shed is a little house you can see into and walk over. It is shut in one way and holds one tool:

| Lock | Opens with |
| --- | --- |
| bush | fire |
| hole | the pea |
| crack | the chili |
| shelf | the cake: walk the ceiling and come down on it |
| held | everybody else on the pad |

A puzzle is a list of sheds, left to right. What makes it a puzzle is the order: put the thing people need first behind the last lock, so that they walk past what they cannot open, find something, and have to go back. `plan` works out the steps for the bots, and throws if there is no way through. `PUZZLES` has the ones in the game, shortest first.

Nothing is explained in words. People see what is in a shed before they can get at it, and the lock says what it wants. Do not add signs that say what to do. The two that are left are lies.

## Enemies

| Who | What it does | Ways round it |
| --- | --- | --- |
| Grump | walks to and fro, prickly at the sides | hop over, land on it, or any hat |
| Bully | charges the nearest person and tosses them | wave it into the cracked wall it is guarding |
| Shy | comes closer while nobody looks | somebody faces it while the rest work |
| Magpie | steals a hat you are wearing | a friend's shoulders reach its nest |

## Prizes
Every level has one thing to wear, drawn in `host/wardrobe.ts` under the level's id. After a win it drops onto a stand, and the first to press action has it. There is one of each: win it again and it comes off whoever had it. Outfits are saved on the host by name.

## Coming and going
`resume` in `core/resume.ts` builds the level again for a new number of people, from the last flag. New people get in at the next flag, death or "Back to checkpoint".
