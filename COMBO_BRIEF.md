# Brief: find us better teamwork puzzles

You are a puzzle designer. We have a couch co-op platformer with a lot of mechanics and 41 levels. We need **better ideas for puzzles that combine those mechanics**. Ideas only: no code needed. Everything you need to know is in this file.

## The game in one minute

- 2 to 7 friends on one couch, looking at one TV. Phones are the controllers. In spirit it is close to Pico Park.
- A phone can do three things: run left and right, jump, and one **Action** button. Phones can also show one person a private secret, and send six reactions: laugh, rage, dance, play dead, cry, cheer.
- Action **picks up a friend**, and Action again **throws them**. The friend can mash jump to wriggle free.
- People are solid. You can stand on heads, push each other, block each other and be carried around on a stack.
- One death sends everybody back to the last checkpoint. The game names who did it. A mistake costs seconds, not minutes.
- The camera never zooms out sideways. Nobody can leave the screen: whoever runs ahead takes it along, and its other edge pushes whoever stays behind.

## The feeling we want

The best idea so far is the **human stairs**. There is a gap with a ledge too high to reach. You look around for a tool, and there isn't one. Then somebody realises that *you* are the stairs: stand on each other's heads in steps, one person runs up everybody, and leaps. A button up there sends a bridge back for the people who were the stairs.

Why it is so good, and what every idea should be measured against:

1. **Simple and elegant once you know.** You can explain it in one sentence. Looking back, it was obvious.
2. **Fun to find.** Nothing on screen tells you. The group has a "wait... what if we..." moment out loud.
3. **Made from the players.** The answer is your bodies and things you already know how to do, used in a way you had not thought of. It is not a new gadget with a new rule.
4. **Easy to mess up, and funny when you do.** One wobble brings down the whole staircase, and everybody saw who it was.
5. **Great when it works.** Everybody did a part, and everybody knows it.
6. **People have to talk.** "Wait. Wait! Okay, GO."

The stairs are an **example of the feeling, not the thing to copy**. We do not want ten kinds of stairs.

### What we do not want

- **Stacking rules on top and calling it a combo.** "The same puzzle, but dark, and your bodies swap" is harder. It is not a new idea. We have too much of this (see "Where we are weak").
- **Standing on a pad until it says 5/5** as the whole puzzle. Nobody can mess it up. It is fine now and then to gather everybody, but it is not a puzzle.
- **One mechanic, then another, side by side.** In a real combo, mechanic A changes how you have to use mechanic B. If you can take one out and the puzzle still works, it was not a combo.
- **Two people do it while five watch.** With 7 players everybody needs something to do. With 2 it must still work.
- **A pure reflex test.** Hard should come from coordinating, not from pixel-perfect jumps.
- **Text that gives away the answer.** The room should show the problem, and the players should find the answer.
- **One-off gimmicks.** A new thing should be able to come back later, mixed with other things.

### A test for every idea

> Can I say the solution in one sentence, would a group laugh when it goes wrong, and would they cheer when it goes right?

## Rough numbers

One tile is about one and a bit person-widths (40 px; a person is 28 wide and 36 tall).

| Thing | Size |
|---|---|
| Jump height | 2.5 tiles |
| Longest jump on the flat | about 4 tiles |
| Each person you stand on | adds 0.9 tiles |
| A throw | clears a gap of 6.6 tiles |
| Rope between two people | 3.75 tiles |
| Screen width | 22 tiles |

The more people stand on your head, the lower you jump. While you are being carried you cannot move, only wriggle.

## Everything we have to build with

### Things people can do

- **Stack** on heads, and jump from the top.
- **Carry and throw.** Somebody on top of a stack can throw too, and can pick up whoever is standing on *their* head.
- **Turn to stone** (replaces carry and throw for the whole level, in 4 levels). Hold Action to be a statue: nothing moves you or hurts you, beams and wind stop at you, spikes don't bother you, and friends can stand on you. It lasts exactly as long as you hold.
- **Jump at the same moment.** A gong rings, or a drum throws everybody up high, only if everybody lands or jumps together.
- **Huddle** shoulder to shoulder to walk into a wind that nobody can beat alone.

### Things to wear (hats, one per head, they stay on)

With a hat on, Action uses the hat, so **you cannot carry or throw**. Every hat also affects friends.

- **Fire:** burns thorns, lights a pot. A friend in front gets popped into the air.
- **Water:** holds down burning ground for a few seconds, fills a pot or gutter. Pushes a friend back.
- **Wind:** blows a friend about eight tiles, or blows a ball.
- **Spark:** powers a wet gutter. Stuns a friend for a moment.
- **Coat hooks** take your hat off when you walk under. A **magpie** steals hats and puts them on a high ledge.

### Things to eat (a few seconds each, then it wears off wherever you are)

- **Big bun:** twice the size, and you weigh as much as three people.
- **Pea:** half the size, fits through tiny holes.
- **Upside-down cake:** you fall up and walk on the ceiling.
- **Hot chili:** you run fast, cannot stop, and smash through cracked walls.

### Objects

- **Crates** that need several people to push. Cover, a step, or a weight.
- **Beach ball and basket.** Kick it, or head it. It bounces off heads. The basket can move or have a lid that friends hold open.
- **Buttons** that need some people, exactly so many people, or a crate. Doors, bridges, lifts and trapdoors.
- **Seesaw:** two platforms on a rope, the heavier side sinks.
- **Hoist:** rises one floor per person on a plate. Too few or too many are both wrong.
- **Drum, spring, pudding** (everybody pokes it until it is big, then bounces off it).
- **Bell on a cord**, rung by touching it.
- **Key** that follows whoever touched it last. Friends can steal it.
- **The big guy:** a friendly animal the whole group rides. He walks the way people lean, and jumps when they jump together.
- **Tape machine:** films the group, then plays back echoes of them. Echoes press buttons and can be stood on.
- **Conveyor belts, crumbling planks, floors that swap on every jump.**

### Things that are out to get you

- **Grump:** walks up and down, prickly at the sides. Landing on it dazes it.
- **Bully:** charges at the nearest person and cannot stop. Bait him into a cracked wall.
- **Shy ghost:** only moves while nobody is looking at it. Somebody has to stare.
- **Stomper:** drops on whoever comes near. Heavy enough to press buttons people can't.
- **Popper** jumps out of pits. **Spitter** is a cannon that rolls things along the floor; its shots break cracked walls.
- **Beams** that blink, sweep, or only hurt one team. **Spikes** everywhere.
- **Big red buttons** that drop the floor under everybody else.

### Rules that can cover a stretch of level

- **Rope:** everybody tied together in a line. Whoever has their feet down holds whoever fell.
- **Chase:** a wall of teeth comes from behind.
- **The eye:** now and then it opens, and then nobody may move. Being carried is fine. So is being stone.
- **Cannon behind you:** something rolls along the floor every few seconds.
- **Bomb:** whoever holds it must pass it by touch before it blows. Everybody gets a turn before anybody gets it again.
- **Body swap:** every so often everybody's controls move to the next person.
- **Dark:** everybody glows a little, and people close together glow a lot.
- **Two teams, sun and moon:** some platforms, walls and beams only exist for one team.
- **Two worlds:** half the group is in another dimension with its own half of the screen. They cannot touch, but buttons, gongs, drums and the bomb are shared.
- **Shared jumps:** the group has a handful of jumps in total.
- **Secrets:** each phone knows one step of a code, or one person knows the dance move and has to act it out.

## The puzzles we have now

| Puzzle | What you do |
|---|---|
| **Human stairs** | Stack as steps, one runs up and leaps. Later the top person has to throw the runner. Later still the runner needs the fire hat for thorns up there. |
| **Bell in the well** | All on one rope. Some hang down a pit to ring a bell, the rest hold them, then walk back to haul them out while everybody jumps at once. |
| **Throw across** | Throw one person over a gap. They press the switch, or both sides jump together, or they burn thorns. |
| **Airlift** | Throw half the group over, one by one. Somebody has to be the last thrower. |
| **Human tower** | Stack to get one person over a wall or up to a key. |
| **Crate wall** | A friend on a crate, and somebody over the top from there. |
| **Hold the door** | Some hold the button for the others, who then hold it from the far side. |
| **Trust bridge** | A bridge that is only there while a friend stands on the button. |
| **Basketball** | Kick the ball in, with a lid held by friends, by a crate, by jumping, or by echoes. |
| **Headers** | A pit the ball only crosses from head to head. |
| **High basket** | Somebody on a crate heads the ball in. |
| **Gong, drum, pudding** | Jump, land or poke together. |
| **Flip floors** | Floors swap on every jump. Jump together, or somebody falls. Upwards, sideways and downwards. |
| **Bait the stomper** | One person annoys it so it lands on a button while the rest run. |
| **Two lanes** | One group above, one below, each making the way safe for the other. |
| **Cannon door** | Get out of the way so the cannon behind you can shoot the wall down. |
| **Crate shield** | Push the crate and hide behind it from a sweeping beam. |
| **Stepping stones** | Friends turn to stone in the spikes, and you walk on them. |
| **Statues** | Hide behind a stone friend each time the wind or beam comes. |
| **Huddle in the wind** | Walk shoulder to shoulder. |
| **Sun and moon** | Carry the other team over ground they can't touch, or shade them from beams. |
| **Scales, hoist** | Split into exactly the right groups. |
| **Code lock, secret dance** | One person knows, and the rest have to find out. |
| **Echoes** | Film yourselves on a button, or as a step, then use the recording. |
| **Jump sharing** | Decide who gets to jump. |
| **Hat and snack sheds** | Little sheds that open in different ways, holding hats and snacks that open the others. |
| **Steam lift** | One lights the fire, one fills the pot, everybody rides the steam. |
| **Bully, ghost, magpie** | Bait him, stare at it, or stack up to get your hat back. |
| **Big guy** | Steer him together over spikes, walls and beams. |
| **Red buttons** | Don't touch them. Somebody will. |

## The 41 levels

Every level also has short obstacle runs (gaps, spikes, Grumps, cannons and so on) between its puzzles. Those are left out. **Whole level** means that rule is on from start to finish.

| # | Level | Puzzles in it, in order |
|---|---|---|
| 1 | Baby Steps | everyone on a button; throw across; hold the door; throw across and jump together; hold the door |
| 2 | Stand On Me | human tower; throw across; hold the door; **human stairs**; **stairs + throw**; key on a tower-high shelf |
| 3 | On Three | gong; throw + jump together; drum; **stairs + throw**; pudding; airlift; higher drum |
| 4 | Heave Ho | crate step; crate wall; basketball; basketball + crate; basketball + jumping; throw + jump together; high basket |
| 5 | Hold The Door | crushing door; basketball + crate; basketball + held lid; throw + jump together; two lanes; crate shield; crate wall; **stairs**; moving basket + jumping; crushing door |
| 6 | Going Up | basketball + held lid; **stairs + throw**; crate step; seesaw; high basket; airlift; drum; crate wall; throw + jump together; raft |
| 7 | Trust Issues | belt with a prank button; cannon door; red buttons; throw under cannon fire; everyone on a button under fire; basketball + jumping under fire; fake exit; dance floor under fire; crate shield; raft under fire; guarded key |
| 8 | Yeet | airlift; moving basket; throw + jump together under fire; crate wall; headers; dance under fire; seesaw; throw for the key |
| 9 | Chain Gang | **Whole level roped.** gaps; gong; crate on a button; basketball + jumping; more gaps; **bell in the well**; red buttons; button under fire; basketball + held lid; drum |
| 10 | Hot Potato | bomb; headers; bomb under fire; **bell in the well**; basketball + crate, roped; bomb, roped; crate wall; long bomb run |
| 11 | Nope | chase; throw + crate, chased; drum, roped; bomb; basketball + gong, chased; **bell in the well, chased**; crumbling planks + everyone at the door, chased |
| 12 | Identity Crisis | **Whole level body swap.** gong; stairs + throw; basketball + held lid; crate wall; trust bridge, chased; seesaw; red buttons; throw + jump together; bomb; dance |
| 13 | Hat Shop | fire person thrown over to burn thorns; sheds; thorns and burning ground; steam lift with body swap; wind hat over a pudding; wind blows the ball in; more sheds; wet gutter + spark |
| 14 | Snack Time | sheds (bun); sheds (pea); **stairs + throw + fire hat**; sheds (cake); basketball with body swap; sheds (chili); crate wall; sheds with everything |
| 15 | Flip Out | flip tower; flip bridge, then under fire; sheds; wind ball; flip tower, roped; flip drop; moving basket + jumping; flip bridge, chased + swap; flip drop + swap |
| 16 | Blowing Over | huddle in the wind; storm and a crate; wind + spikes, roped; sheds; wind ball; flip tower; wind + swap; well + swap; wind, chased |
| 17 | Big Guy | big guy; high basket; wind, roped; big guy + swap; flip bridge; stairs + throw + swap; big guy with walls and beams, chased |
| 18 | Nobody Move | the eye on its own; **stairs under the eye**; ghost; basketball under the eye; red buttons under the eye; wind + spikes; flip bridge, eye + swap; big guy under the eye |
| 19 | Jump Budget | shared jumps; shared jumps under the eye; gong, roped under the eye; ghost; tighter shared jumps; one jump each, chased |
| 20 | Sun and Moon | team steps; two lanes; team walls under fire, then under the eye; piggyback; team steps, chased; stairs + throw, eye + swap; piggyback, roped |
| 21 | Dead Weight | scales; scales, fire + swap; hoist; bait the stomper; sheds; shared jumps + swap; team walls; scales under the eye; hoist, chased |
| 22 | Long Way Down | zigzag shaft; flip drop, roped; team floors; magpie; **stairs + throw + fire hat**; zigzag under the eye; scales under fire; team floors |
| 23 | Bodyguard | shade from beams; umbrella; shared jumps under the eye; shade + swap; basketball, eye + swap; piggyback under fire; bully; team floors; umbrella under the eye |
| 24 | The Climb | flip tower; team ladder; crate wall; sheds; steam lift; pudding, roped; hoist; high basket; team ladder + swap; drum, chased + swap |
| 25 | Whispers | code lock; code under fire; scales; secret dance; button on a Grump's walk; code under the eye; stairs + throw, eye + swap; secret dance, rope + swap; team ladder; long code, chased |
| 26 | The Other Side | **Two worlds in most puzzles.** gates for each other; gong and crate; bridge, spikes, wall; high basket; code under fire; basketball; well + swap; fake stones only the other side can see |
| 27 | Second Take | echoes hold a button; same under fire; stand on your own echo; echoes hold the lid; ghost; scales that need twice as many of you; echoes across two worlds; shared jumps, chased; echoes, rope + eye + swap |
| 28 | Together Apart | **Two worlds in most puzzles.** gong; basketball + jumping; flip bridge; pudding; echoes and a moving basket; drum on one side while the other climbs a flip tower; flip drop; code + swap; big guy |
| 29 | Two Places at Once | **Two worlds in most puzzles.** split code; fake stones; flip bridge under the eye; echoes; bait the stomper; headers; echoes, rope + swap; split code with obstacles |
| 30 | Stone Cold | **Stone.** stepping stones; statues; echo basketball; stepping stones under the eye; well, two worlds + swap; statues in the wind, roped; split code; stepping stones, chased |
| 31 | Lights Out | **Whole level dark.** stairs + throw + fire hat; flip bridge; code, eye + swap; crate wall; red buttons; stand on your own echo; magpie and thorns; bell in the well; zigzag shaft |
| 32 | Tied Up | **Stone, whole level roped.** drum; echo basketball; well; flip bridge, eye + swap; button under fire and basketball + crate in the dark; statues in the wind; stand on your own echo; flip drop |
| 33 | Rush Hour | **Mostly chases.** gong; crate wall + throw + swap; thorns + drum + everyone at the door; echo basketball; dance in the dark; flip bridge + scales |
| 34 | Air Mail | stairs + throw, eye + swap; airlift under the eye; team walls; moving basket + held lid; magpie and wind ball; airlift + swap; piggyback; well, dark + swap; guarded key |
| 35 | Weather Warning | **Stone.** statues in the wind; stepping stones; storm and a crate; wind + spikes, roped; sheds; wet gutter + spark; statues in the dark; stepping stones + swap |
| 36 | Shotgun | shade from beams; big guy with sun riding in front; high basket; umbrella + swap; bully; well, dark + swap; piggyback in the dark; cannon door; big guy, chased |
| 37 | Bomb Squad | **Whole level dark.** bomb; flip tower; moving basket + held lid; two lanes; code under the eye; bomb, roped; stairs + throw + swap; bomb under the eye |
| 38 | Musical Chairs | **Whole level body swap, with teams.** team walls; stairs + throw under the eye; scales under fire; team walls under the eye; hoist; high basket; big guy, chased; secret dance, dark + rope |
| 39 | Eclipse | **Whole level dark, with teams.** team steps; sheds; team floors; well + swap; crate wall; shade from beams; umbrella; basketball, rope + swap; button on a Grump's walk; piggyback under the eye |
| 40 | Parallel Lives | **Stone, two worlds.** bomb; secret dance; stepping stones; the eye; echo basketball; crate, rope + swap; flip bridge on one side while the other walks into wind; double scales |
| 41 | Graduation | piggyback; airlift; well, dark + swap; split code in two worlds; headers; sheds, thorns, burning ground, steam lift; stairs + throw, dark + swap; fake exit; throw under the eye; echo basketball; big guy + swap; scales, chased; giant drum |

## Which combos are good, and where we are weak

**Good ones, where each part changes the others:**

- **Stairs + throw + fire hat.** Whoever has the hat has to be the runner, because hats can't throw and only fire clears the thorns. So the hat decides who stands where.
- **Rope + well.** The same rope that saves you also lets you be lowered, and your friends are the winch.
- **Crate + friend + ball.** The crate makes you tall enough to head the ball in.
- **Bait + heavy button.** An enemy is the only thing heavy enough.
- **Cannon + cracked wall.** The thing trying to hit you is the key, if you get out of its way.
- **The eye + carrying.** Being carried doesn't count as moving, so carrying becomes a way to travel. We hardly use this yet.

**Weak spots:**

- **Too much body swap.** It is in 28 of the 41 levels. It got added to so many puzzles because it fits on top of anything. It makes them chaotic, and it doesn't change the answer.
- **Dark, chase, the eye and the cannon are often just layers.** They add pressure to a puzzle whose answer stays the same.
- **The stairs and the well are used many times** with a different layer each time.
- **Snacks only appear in the shed puzzles.** Big, tiny, upside-down and unstoppable friends hardly ever meet stacking, throwing, ropes, balls or the big guy.
- **Hats mostly act on objects.** They also launch, push and stun *friends*, and almost no puzzle needs that.
- **Enemies are mostly in the way.** Few puzzles use them as a tool.
- **The early levels** have few mechanics to work with, but they must not feel dull. They need clever ideas made from only running, jumping, stacking, carrying, throwing, crates and buttons.

## Ideas already on our list

Don't just hand these back. Improve them or go past them. None of these are built.

- Hang somebody off a ledge on the rope and swing them to a switch.
- Throw a friend to somebody on top of a stack, who has to throw them again.
- Two people carry the ends of a plank while others ride on it.
- Everybody walks on one rolling log.
- Catch a thrown friend, because there is nowhere to land.
- Stone friends block a cannon while the rest sneak past behind them.

## What to give us

**About 20 ideas, best first.** Fewer great ones beat many okay ones. Please include:

- **At least 6 for the early levels**, using only: run, jump, stack, carry, throw, jump together, crates, ball, buttons, Grumps, spikes.
- **At least 8 that need three or more mechanics**, where each one changes how you use the others.
- **At least 4 that use snacks or hats on friends**, outside the sheds.
- **At most 2 with body swap.**
- **Mostly things we already have.** A new object is fine if it is simple and could come back in many levels. Say clearly when an idea needs one.

For each idea:

1. **Name**, and **the answer in one sentence.**
2. **What people see** when they walk in, before they know the answer.
3. **The "oh!" moment:** what they realise, and what gives them the hint without any text.
4. **Who does what** with 2, 4 and 7 players.
5. **How it goes wrong**, and why that's funny.
6. **What it is made of**, and why it falls apart if you take one part out.
7. **Can somebody cheat it?** For example by throwing, stacking or just jumping past. If so, how to stop that, or why it's fine.
8. **How it could come back later**, changed in a way that needs a new answer and not only more pressure.

Finish with your **top 5**, and for each one the level it should go in and what it should replace.
