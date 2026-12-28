STATUS: DONE

# Changes

## New stretches between the puzzles
- **Ten running sections from Martin's version** of the game, one in each of the first ten levels, in place of a plain one of ours (`src/game/rooms/joyrides.ts`): spring hills, a high road, a jump-rope of clouds, conveyor belts, a mountain railway, shots along the floor, tennis balls, icy rooftops, and hardly any gravity in Going Up and Chain Gang.
- **Every puzzle is still there.** Signs that told people what to do stayed behind.
- **About as hard as before.** No two levels have the same one.
- **Hot Potato's finale with seven** is kinder: a longer runway and fuse, and whoever passed the bomb on can have it back after one other person (`memory` on `Ember`).
- **Bots:** they no longer get tangled at the airlock doors when somebody lands on a head, or push against the edge of the screen for a place they cannot get back to.

## Phone controls: one joystick
- **One stick on the left side.** It is wherever your thumb lands. The further you drag left or right, the faster you go, up to the usual running speed. It comes along behind a thumb that wanders off, so turning round is always close.
- **Drag up a little to jump**, standing or running. A Jump sign fades in as your thumb rises and turns solid gold when it counts. Jump is held while the thumb stays up; bring it down a little for the next one.
- **Walking slowly** is new in the game itself (`Input.pace`). Keys, gamepads and bots still go flat out.

## Old rooms worth having back, and skipping ahead
- **Went through every room no level used.** Three were too good to leave out:
  - *Headers* in Lost and Found: somebody on every stone, and the ball goes from head to head into the basket, twice. Planks rise out of the pits after that, because the edge of the screen used to drag the kicker in when somebody ran on.
  - *Two Lanes* in Hold The Door: half above, half below, and each half keeps the other alive.
  - *Own Shoulders* opens Second Take: film yourselves at the foot of a wall, then climb on yourselves.
- **Left out:** High Hoop (Sky Hook is the better one), Overbooked (Party of Nine is), the bonk-the-dog rooms that were cut on purpose, and plain ones such as crate steps, team ladders and walls, where nobody needs anybody.
- **Lost and Found is harder:** longer runs between the puzzles.
- **Skipping ahead** (`src/host/skip.ts`): the phone with the right name can pick any level. Everybody else still only sees what the group has got to, and cannot start one further on.

## Puzzles made of nothing but bodies
- **Carrying towers:** you can pick up somebody who is holding somebody, and the whole stack comes along if there is room above for all of it. Whoever is held can turn round and throw their own passenger, in the air too. Whoever wriggles free half way up keeps theirs. People only standing on your friend still stop you.
- **New rooms** (`src/game/rooms/physical-rooms.ts`):
  - *Overhang stairs:* a ledge no tower reaches. Everybody hangs off the edge of the head below, out over the pit, and somebody runs up and leaps. In Stand on Me, and with a throw off the top in Going Up.
  - *Leap and launch:* a gap too wide for a throw from the ground. Jump off carrying a friend and throw in the air; the thrower lands in a soft pit. In Yeet, and uphill in The Climb.
  - *Rocket stages:* A throws B, who throws C, who throws D. In Yeet, and taller and over a pit in Graduation.
  - *Stairs into a leap:* up the heads carrying a friend, off the top, then throw. In Identity Crisis.
- **Nothing good got lost:** the rooms these replaced are all still played.
  - New level *Lost and Found*, after Yeet: Skip the Pond (throw friends at a bouncy crate), Standing Room, Rear View (carry somebody who stares down the ghost) and Top Dog. Its prize is a pair of mittens on a string.
  - Doghouse Scales is back in The Climb and Zero-G Pinball in Graduation, next to the new rooms.
  - The throwing stairs of Identity Crisis are still in Stand on Me.
- **Human stairs:** something hangs behind them now, so a stack of people being thrown cannot skip them.
- **Tests** (`tests/game/physical.test.ts`) try the easy ways round, such as a plain jump, a straight tower and a throw from the ground, and want them to fail.
- **Not built:** a relay over islands (Yeet's Bucket Brigade is that already), the walking tower and stepping-stone heads (nothing forces either without extra rules), the shove launch (a shove is slower than a run), tower topple and throwing back down (a throw sets the speed, so neither gains anything), and the edge squeeze (nobody would see what is going on).
- **Known:** throwing in a chain also gets a group past a few older throwing rooms, and three or more can rocket past Stairs into a leap. It is harder than the intended way and nothing gets stuck.
- **Bots:** they no longer get stuck in the second half of Graduation with six or seven.

## Shoving, screen edges, and seeing what does what
- **Shoving:** running into somebody who stands still pushes them at nearly running speed, a whole row at once too. One person leaning back holds; against two they lose.
- **Screen edges:** nobody leaves the screen. Whoever walks on takes it along, and its other edge pushes whoever stayed behind, into a pit if that is where it goes. Same to the left. Walking the other way holds it.
- **Perfect bots are polite** (`Player.polite`): they wait at the edge and only nudge, so levels are proven the way they always were. People, and bots that fumble, are not.
- **Jump together:** the dotted line is a springy blue mat with hopping arrows, wired to the lid it opens, which has a lamp for each person who has to be in the air. The gong has the same mat.
- **Switches show what they work** (`src/host/wires.ts`): a spark runs from whatever was pressed to every door, lid or bridge it moves, green to open and red to shut. Doors that want several things at once have a lamp for each.
- **Buttons:** a gold dome is pressed once; a white plate wants somebody to stay. One that runs out has a bar that drains, one that wants a crate shows a crate, and the one that starts the camera has a camera.
- **Deaths:** everybody has a small white number on their shirt, how often they have died ever, kept by name on the big screen's computer.

## Old enemies back, fewer dogs, quicker tests
- **Between puzzles:** Grumps, Spitters, Poppers and Stompers are back in the runs, and Evil Levi is in at most one or two runs a level. New run part `spitgrump`: a Grump stands in the way of a Spitter, whose shots can bowl him over.
- **Bonk-him-onto-the-button rooms:** twelve of about two dozen are something else now. The Bully is in Bodyguard, Nope and Identity Crisis. The ghost is in Nobody Move, Eclipse, Musical Chairs and Weather Warning. The Magpie is back in Hat Shop. Yeet, Stone Cold, Dead Weight, Tied Up and Two Places have older rooms back, and Party of Nine wants everybody twice over, no dog.
- **Phone controls:** easing off, or coming back from a flick, no longer turns you round. Turning takes a clear nudge the other way.
- **Bots:** the last ones through Chomp Corridor leave room behind them, and whoever wears the water hat in Dog Wash no longer puts it back by mistake.
- **Tests:** whole levels are played once instead of twice, on a bundle of the game (`tests/bundle.ts`), and entities only look at what is near them. A level may need "Back to checkpoint" at most once. Three rooms still beat the bots on their own and are listed in `tests/game/prove-rooms.ts`.

## Checking the 41 remade levels
- Took the instructions off the background again: about 650 signs told people what to do or were just noise. About 100 stay: jokes, scenery and cheers after a puzzle, never a hint. Many signs quoted further down are gone from the game.
- **The Climb:** the wind that lifts people out of the canyon no longer reaches over its edge, where it could throw a pair into the first laser. `Updraft` has a `lip` for this.
- **The Vault:** the first bot waited with its toes under the crusher. The room now works on its own at every size.
- Long tests have room to finish on a busy computer.
- New pictures for "Pick a level".

## Pass 2 — Mario Bros. Wonder Elevation Across All 41 Levels
Elevated all 41 campaign levels across Acts 1–6 in a second parallel design pass focused on **delight, playable surprises, physical comedy, architectural landmarks, and 2p + 4–7p pacing** (0 TypeScript errors, 4/4 `skills.test.ts`, 100% `coast.test.ts`, 100% `mechanics.test.ts` Ember route checks, and 2–7p verified):
- **Act 1 (`baby-steps` → `going-up`):** Added secret pit-wall `Glance` comedy (`"Cozy down here"`), Sleeping/RC Evil Levi cameos, opening Mint Springboard Arch, Moving Co. Break Room attic snooze vignette, cardboard `FakeExit` pranks before the finale/Vault, 3-tier Peach Victory Podium (`"10 / 10!"`), and a Cloud Nine low-G stardust summit with Neon Sky Firework Bumpers.
- **Act 2 (`trust-issues` → `identity-crisis`):** Added betrayal/after-party `MoonZone` & disco `Bumper` payoffs, `VIP Exit (Thrown guests only)` fakeout in `yeet`, Lunar Extraction Beam in `chain-gang`, Pinball Victory Arch in `hot-potato`, a `FakeExit` + `dontPush()` evil red-button neon-bumper chaos prank in `nope`, and an Act 2 Finale Low-G Disco Celebration in `identity-crisis`.
- **Act 3 (`hat-shop` → `nobody-move`):** Added soapy `Ice` Dog Wash runway + `Sample Sale!` fakeout in `hat-shop`, Soufflé Drop & `STRIKE!!` Chili Cannon bell in `snack-time`, Pink/Teal Encore Stage rhythm bumpers in `flip-out`, Victory Wind-Flip tailwind transformations + `Storm cleared! (Probably)` fakeout in `blowing-over`, custom parade-float tints on every `BigGuy` in `big-guy`, and a 4–7p Double-Nap classic + RC Sleeping Levi twist in `nobody-move`.
- **Act 4 (`jump-budget` → `the-climb`):** Added `TAX-FREE EXIT!` prank & tax-free pinball bumpers in `jump-budget`, orbiting Sun Gold & Moon Blue Neon Star Bumpers in `sun-and-moon`, dynamic weight-limit & `Booped Levi = Weight 2!` comedy + victory ice runway in `dead-weight`, arcade Plinko cascades & `EXTRA BALL!` bumpers in `long-way-down`, Secret Service slow-mo extraction drops in `bodyguard`, and a cosmic `Moonbrella` Skywalk + classic `DEFINITELY THE SUMMIT!` False Summit fakeout in `the-climb`.
- **Act 5 (`whispers` → `stone-cold`):** Added Zero-G Disco Afterparty & spy fakeout in `whispers`, cross-dimension Sleeping Rift Evil Levi + functional Rift Basketball Backboard in `other-side`, Hollywood director staging (`ACTION!`, `CUT!`, `OSCAR STAGE ->` fakeout) in `second-take`, Ocean's Eleven Zero-G Safe House & Wonder Slam Dunk in `together-apart`, 5-Act Paradox Theater Intermission in `two-places`, and a `Jump + Stone = Anvil!` Sculpture Garden in `stone-cold`.
- **Act 6 & Grand Finale (`lights-out` → `graduation`):** Added glowing dark-house pranks (`DEFINITELY THE EXIT -> GOTCHA!`) in `lights-out`, 6-Act Big-Top Circus narrative + bungee `ENCORE!` prank in `tied-up`, highway road-rage signage + tollbooth fakeout in `rush-hour`, postal-office neon rainbow victory arches in `air-mail`, severe-weather lightning-rod neon climaxes in `weather-warning`, Sun/Moon road-trip `BigGuy` finish-line arches in `shotgun`, fixed 7p `bomb-squad` Ember route passes (0 `'was still holding it'` deaths & `>= 4` passes per Ember in `mechanics.test.ts`), game-show flair in `musical-chairs`, lantern-lit observatory storytelling in `eclipse`, two-world cross-talk comedy in `parallel-lives`, and an unforgettable **`graduation` Grand Finale** (`FINAL BOSS: KING EVIL LEVI!`, red-carpet Ice slide into `CLASS OF 2026!` confetti-pinball `FakeExit`, and `CAP TOSS TOGETHER!` Golden Sky `gradCeremony`).

## Campaign level improvements

### Evil Levi enemies (`EvilLevi`)
- Added **Evil Levi** (`src/game/entities/evil-levi.ts`), a curly-coated black doodle dog modeled after Levi: tan stitched collar with bright blue tag, glowing red eyes, sharp fangs, poodle-pom tail, lunge-on-sight behavior, ball fetching, and **boop-to-sit** (stomp his head for a high bounce and make him sit dizzy with spinning bones and a pink tongue, counting as **weight 2** on buttons!).
- Added three variants (`levi`, `levis`, `rclevi` in his red RC car with red sunglasses, and `sleeplevi` that wakes up angry if anyone jumps nearby) in `rooms/runs.ts`, and placed Evil Levi into Levels 1 (`baby-steps`) and 2 (`stand-on-me`).

### 1. Baby Steps (`baby-steps`)
- **The Red Carpet (`redCarpet`):** replaced the repeated lethal `throwGap` with a flat red floor leading right up to an open gate under a low roof. Throw a friend clear over the carpet and through the doorway so they can hold the far pad open for everyone else.
- **The Airlock (`airlock`):** moved `lastPassenger` earlier and added a finale that combines `PairDoor` with an `n - 1` holding button. One carrier drops a friend into the airlock chamber and walks back left to re-open the gate; with even groups (2, 4, 6), one final holder is stranded behind the `PairDoor` and has to be rescued.

### 2. Stand On Me (`stand-on-me`)
- **The Skylight (`skylight`):** replaced the throw-cheatable `towerWallRoom({ max: 1 })` with narrow 1.6-tile ceiling chimneys (1–3 depending on group size) into simultaneous attic switches.
- **Standing Room Only (`standingRoom`):** replaced the repeated `throwGap` with a narrow white `n - 1` button flanked by red carpets under a sliding ceiling hatch — players have to stack vertically on the white strip to fit without touching red.
- **Curb Service (`curbService`):** replaced `pinGrump` with Level 1's `PairDoor` atop a 50 px curb and 28 px doorstep, forcing head-scooping (`above` grab) before the finale.
- **Top-Floor Toss (`humanStairs({ toss: true, key: true })`):** tightened 3–4 player loft geometry against floor jump-throws and placed the exit Key on the loft as the finale, retiring the anticlimactic `keyShelf` repeat.

### 41. Graduation (`graduation`)
- **Zero-G Pinball (`zeroGPinball`):** Sun/Moon teams bank shots off neon `Bumper`s inside `MoonZone` low-gravity chambers to trigger overhead team locks.
- **Black Ice Eye (`blackIceEye`):** combine `Ice`, a red-light `Watcher` eye, `SinkPad` blast doors, and `MoonZone` arcs across a synchronized Sun/Moon gauntlet.
- **Lunar Express (`lunarExpress`):** board `BigGuy` through low-gravity `MoonZone` ramps, team barriers, and Evil Levi patrols.
- **Evil Levi Boss Arena (`leviBoss`):** face a multi-phase Evil Levi gauntlet combining normal, RC-Car, and Sleeping Evil Levis with `LeviLauncher` volleys and coordinated boop-to-sit button pins.
- **Graduation Fakeout (`gradFakeout`):** a celebratory decoy finish line that drops the floor into a surprise last-second rescue puzzle!
- **Graduation Ceremony (`gradCeremony` — Grand Finale):** all-hands cooperative celebration bringing together Sun/Moon teamwork, throws, switches, and final victory march (fixed all 5–7p baseline failures with 0 RESET across 2–7p!).

### 40. Parallel Lives (`parallel-lives`)
- **Stone Anvil (`stoneAnvil`):** turn to Stone to drop fast through heavy crushers and pin industrial `SinkPad`s before entering the Rift.
- **Hot Rift (`hotRift`):** pass a live `Ember` fuse across Rift Pass Windows while Stone anchors hold down opposing-dimension bridges and doors.
- **Rift Code Vault (`riftCodeVault`):** read secret code cues visible only on one side of the Rift and drop Stone weights onto matching vault pads in the other dimension.
- **Lunar Pinball (`lunarPinball`):** combine Stone drops, `MoonZone` low-gravity rebounds, and `Bumper` banks split across the Rift.
- **Ghost Shift (`ghostShift` — Finale):** record Stone `Echo` statues across dimensions to hold open twin Rift vaults with 0 deaths across 2–7p.

### 39. Eclipse (`eclipse`)
- **Umbra Leap (`umbraLeap`):** cross a pitch-`Dark` Sun/Moon chasm using glowing team switches, `SinkPad`s, and timed lantern-lit leaps.
- **Starlight Ricochet (`starlightRicochet`):** bank neon `Bumper` shots and hat powers through dark Sun/Moon corridors to illuminate and unlock distant team gates.
- **Eclipse Phalanx (`eclipsePhalanx`):** Sun and Moon shields advance in formation through dark laser gates and `Mover` crossings.
- **Midnight Kennels (`midnightKennels`):** sneak past Sleeping and patrolling Evil Levis in the dark while teams trade glowing hold buttons.
- **Eclipse Finale (`eclipseFinale` — Finale):** full-dark Sun/Moon relay culminating in a synchronized eclipse gate breach across 2–7p.

### 38. Musical Chairs (`musical-chairs`)
- **Musical Thin Ice (`musicalThinIce`):** slippery `Ice` crossings and `SinkPad` bridges under periodic `Swap` body-trading so every seat shift turns into instant improvisation.
- **Hot Seats (`hotSeats`):** `Swap` chaos paired with `Ember` hot-potato passing and `Hoist` lifts—whoever inherits the fuse has to sprint and tag!
- **Seat Stealer (`seatStealer`):** Evil Levi patrols and team-gated booths where a mid-climb `Swap` trades roles right as the gate opens.
- **Lunar Lounge (`lunarLounge`):** low-gravity `MoonZone` vaults and neon `Bumper` arcs scrambled by periodic `Swap` teleports.
- **Last Call (`lastCall` — Finale):** chased `Swap` finale racing a rising hazard across multi-stage holds and Evil Levi boops to the exit.

### 37. Bomb Squad (`bomb-squad`)
- **Lunar Relay (`lunarRelay`):** juggle a live `Ember` fuse across two `SinkPad`-powered `MoonZone` low-gravity chasms rising +5.2 tiles into a Goal Vault.
- **Black Ice (`blackIce`):** sprint a ticking fuse across slippery `Ice` spikes, dual `SinkPad` toothed blast doors, an RC-Car Evil Levi Ice Rink, and a periodic Laser.
- **Pinball Relay (`pinballRelay`):** bounce a live fuse off gated neon `Bumper` chains across a 4.8-tile spike pit and 9.2-tile canyon up to a +5.6-tile Goal Vault.
- **Rift Bomb Vault (`riftBombVault`):** pass a shared `Ember` back and forth through cross-dimension Pass Windows while unlocking opposite gates across the Rift.
- **Blackout Defusal (`blackoutDefusal` — Finale):** pair a Water Hat (which douses and resets the fuse!) with `Dark` lighting, a red-light `Watcher` eye, `Ice`, `SinkPad`, and Sleeping Evil Levi stealth.

### 36. Shotgun (`shotgun`)
- **Shotgun Crossfire (`shotgunCrossfire`):** Suns and Moons trade driver/gunner seats aboard `BigGuy` while shielding each other from team-colored lasers and `LeviLauncher` volleys.
- **Fire Drill (`fireDrill`):** coordinate `BigGuy` escorting with overhead `Updraft` rides, `SinkPad` gates, and Evil Levi patrols across both teams.
- **Double Decker (`doubleDecker`):** split Sun and Moon duties across a two-story convoy deck where upper riders flip switches while lower passengers steer `BigGuy` past hazards.
- **Toll Plaza (`tollPlaza`):** weave `BigGuy` through staggered Sun/Moon toll booths and RC-Car Evil Levi patrols where each team unlocks the next barrier in turn.
- **Shotgun Finale (`shotgunFinale` — Finale):** all-hands `BigGuy` convoy finale mixing Sun/Moon seat swaps, team lasers, `SinkPad`s, and Evil Levi boops (0 deaths in all 5 new rooms across 2–7p!).

### 35. Weather Warning (`weather-warning`)
- **Drop Anchor (`dropAnchor`):** turn to Stone to resist roaring headwinds on `Ice` and shelter teammates stepping onto storm switches.
- **Wind Vane (`windVane`):** toggle Pink/Teal `FlipBlock` wind reversals while Stone anchors hold position against directional gusts and Evil Levi patrols.
- **Storm Cellar (`stormCellar`):** sink as Stone down storm `Updraft` wells and `SinkPad` cellars beneath roaring wind funnels to unlock blast doors.
- **Eye of the Storm (`eyeOfTheStorm`):** freeze under a `Watcher` eye inside gale winds on `Ice` using Stone to kill slide momentum instantly on red light.
- **Blackout Gale (`blackoutGale` — Finale):** brave a `Dark` storm combining Stone windbreaks, glowing switches, `Updraft` rides, and Evil Levi patrols to reach the exit.

### 34. Air Mail (`air-mail`)
- **Ghost Mail (`ghostMail`):** record Sun/Moon Echoes holding opposite team switches so past selves catch live teammates thrown across team-gated gaps.
- **Air Sort (`airSort`):** combine a Wind Hat with Sun/Moon sorting chutes and elevated switches to sort teammates and projectiles into matching team alcoves.
- **Return to Sender (`returnToSender`):** ricochet teammates and balls off neon `Bumper`s across opposing Sun/Moon shafts guarded by Evil Levi.
- **Safety Net (`safetyNet`):** wrapped in `Dark` (keeping the campaign `dark` return cadence alive!) — coordinate glowing team throws and `MoonZone` catches in the blackout.
- **Express Post (`expressPost` — Finale):** multi-stage Sun/Moon air-mail relay chaining throws, `MoonZone` arcs, `Bumper` banks, and team gates to the exit.

### 33. Rush Hour (`rush-hour`)
- **Express Lane (`expressLane`):** chased opener combining a `SinkPad`, conveyor belt, toothed crusher, and tailwind `Gale` leap across a 7.0-tile spike chasm.
- **Carpool Lane (`carpoolLane`):** spend a single shared `Ration` jump with an `Updraft` launch and RC-Car Evil Levi toll lane (`need: 2` vents at 4–7p).
- **Crossing Guard (`crossingGuard`):** two-story Highway Overpass where upper guards pump twin `SinkPad`s on a Control Balcony while lower crews shield past Laser lanes with a Trampoline Crate and dodge RC-Car Evil Levi.
- **Merge Ahead (`mergeAhead`):** split upper and lower traffic lanes with Pink/Teal `FlipBlock`s (`need: 2` at 4–7p), dual red-light toothed crushers, and simultaneous `MergeU` + `MergeL` gates.
- **Gridlock Escape (`gridlockEscape` — Finale):** chased `Ember` hot-potato sprint across a conveyor, RC-Car Evil Levi median plaza, `SinkPad`, and tailwind `Gale` leap over an RC-Car Levi trench to the exit (0 deaths at 2p, 3p, 4p, and 7p!).

### 32. Tied Up (`tied-up`)
- **Plumb-Bob (`plumbBob`):** combine the `Tether` rope with Stone statues so heavy anchors counter-weight floating Flyers over a spiked `Updraft` pit to winch the team up to a 2.8-tile Sky-Deck.
- **Gale Dog (`galeDog`):** plant a Stone windbreak inside a roaring `Gale` while tethered teammates dodge and boop RC-Car Evil Levi dizzy onto the opener switch far ahead of the crusher gate.
- **Silent Fan (`silentFan`):** weigh down a `SinkPad` directly beneath a 2.9-tile Sky-Loft with a Sleeping Evil Levi so tethered Flyers rise through the `Updraft` with zero jumps spent.
- **Ghost Winch (`ghostWinch`):** stretch the `Tether` rope *across dimensions* through a purple Rift so Stone anchors on one side winch teammates over spike chasms on the other side to the Reunion Rift.
- **Echo Jetstream (`echoJetstream`):** record Stone Echoes inside an Echo Studio to hold dual pads, then ride a tailwind runway while Stone shields pop incoming `LeviLauncher` tennis balls.
- **Flip Trapeze (`flipTrapeze` — Finale):** coordinate flush socketed `0/99` Trampoline Crates, Evil Levi patrols, and Pink/Teal FlipBlock balconies while chained together all the way to the exit.

### 31. Lights Out (`lights-out`)
- **Don't Wake the Dog (`dontWakeTheDog`):** navigate a dark `SinkPad` and loft ambush while tiptoeing past a Sleeping Evil Levi waiting 2.6 tiles ahead in the shadows.
- **Spotlight Patrol (`spotlightPatrol`):** carry a Fire Hat along a 4.2-tile upper catwalk to illuminate the lower crusher corridor below for teammates navigating in the dark.
- **Magpie Blackout (`magpieBlackout`):** heave a Trampoline Crate SWAT shield against incoming tennis balls while clearing dark brambles with the Fire Hat.
- **Phantom Lanterns (`phantomLanterns`):** split across the purple Rift so cross-dimension phantom light illuminates both halves' traps and portals simultaneously.
- **Storm Lantern (`stormLantern`):** push a Trampoline Crate through a dark Headwind into a flush pit and launch across an upper Tailwind abyss.
- **Red-Eye Gallery (`redEyeGallery` — Finale):** enter a split `CodeLock` (`▲ ●` / `■ ★`) beneath a backlit Watcher eye glowing in the darkness (fixes pre-existing 7p baseline failure!).

### 30. Stone Cold (`stone-cold` — Act 7 Opener)
- **Diving Bell (`divingBell`):** turn to Stone to sink down through roaring `Updraft` wells onto sunken buttons that lift toothed crusher gates overhead.
- **Turret Cart (`turretCart`):** ride as a Stone shield atop a bouncy Trampoline Cart to block a floor-level horizontal laser while teammates shove you into the Launch Chimney dock.
- **Totem Kennel (`totemKennel`):** stack a 2-high Stone Totem Pole at 4–7p to plug twin cliff-face lasers while teammates boop RC-Car Evil Levi dizzy onto the weight-`n+2` kennel button.
- **Going Under (`goingUnder`):** dive on `SinkPad`s as Stone statues beneath spikes, then shelter divers from a roaring `Gale` as a Stone Windbreak before booping Evil Levi.
- **Last Stand (`lastStand` — Finale):** 3-stage Stone relay ahead of a chasing wall, crossing spikes, plugging lasers, and riding an `Updraft` up to the Sky Exit Deck (0 deaths in all 5 puzzle rooms across 2–7p!).

### 29. Two Places (`two-places` — Act 6 Finale)
- **Phantom Steps (`phantomSteps`):** record stepping-stone Echoes in Dimension 0, cross the Rift into Dimension 1, and bounce across your own solid past-self ghost heads over spikes.
- **Hotline Code (`hotlineCode`):** hold cross-dimension `SinkPad`s to raise flush bridges while calling out a split-phone `CodeLock` across the Rift.
- **Kennel Shift (`kennelShift`):** boop RC-Car Evil Levi dizzy in Dimension 0 while Dimension 1 sneaks past Sleeping Evil Levi and rides an `Updraft` overpass.
- **Paradox Vault (`paradoxVault`):** dual-dimension `Echo` + `CodeLock` heist where both halves record pad holds and hit runes simultaneously.
- **Curtain Call (`curtainCall` — Finale):** springs a `FakeExit` prank lifting a False Backstage Wall to reveal an overhead `LeviLauncher`, RC-Car Evil Levi, and Trampoline Crate cliff launch.

### 28. Together Apart (`together-apart`)
- **Silent Draft (`silentDraft`):** coordinate an `Updraft` in Dimension 1 with Sleeping Evil Levi stealth in Dimension 0 across the Rift.
- **Ghost Bounce (`ghostBounce`):** push synced Trampoline Crates across both dimensions to bounce teammates onto opposite elevated controls.
- **Vault Code (`vaultCode`):** crack a split-screen `CodeLock` across both halves of the Rift while holding cross-dimension `SinkPad`s and dodging Evil Levi.
- **Ghost Relay (`ghostRelay`):** sprint a live `Ember` fuse across Dimension 0 while Dimension 1 triggers Tailwinds and `Updraft`s to guide carriers onto the goal shelf.
- **Heist Convoy (`heistConvoy` — Finale):** drive `BigGuy` across Dimension 0 (with `apart(p.body, this)` dimension isolation in `big-guy.ts`) while Dimension 1 unlocks gates and dodges RC-Car Evil Levi below.

### 27. Second Take (`second-take`)
- **Double Booked (`doubleBooked`):** record your Echoes holding the near pad, then play back while the live team holds the far pad simultaneously.
- **Ghost Umbrella (`ghostUmbrella`):** record Echoes standing beneath a multi-laser curtain so your past selves physically shield the live crew strolling through.
- **Against the Tape (`againstTheTape`):** record Echoes holding the bridge switch while all live players huddle together into a roaring `Gale`.
- **Ghost Elevator (`ghostElevator`):** combine a `Ration` jump budget with `Echo` + `Updraft` so live players ride flush on their own Echo's head up to the cliff with zero jumps spent.
- **Party of Nine (`partyOfNine`):** stack live players, past Echoes, and a booped weight-2 Evil Levi on an exact-count scale (`= 6` to `= 16`).
- **Phantom Bounce (`phantomBounce` — Finale):** record Echoes bouncing off a Trampoline Crate onto a 5.4-tile balcony, then heave the crate silently past Sleeping Evil Levi to jam open the toothed Crusher Gate (fixes pre-existing 7p baseline failure!).

### 26. The Other Side (`other-side`)
- **Cross-Dimension Cargo Portals (`Portal`):** added reusable paired warp pads and wall arches (`src/game/entities/portal.ts`) plus `homeDim` on `Box` and `Ball` so crates and balls teleport between dimensions across the Rift.
- **Twin Pistons (`twinPistonsA`, `twinPistonsB`):** alternate `SinkPad` holds across Dimension 0 and Dimension 1 to guide each half through mirrored vertical hazards.
- **Portal Crate (`portalCrate`):** warp a Trampoline Crate back and forth across cyan/orange floor portals to clear two 5.5-tile one-way chimney lofts in opposite dimensions.
- **Silent Kennel (`silentKennel`):** coordinate an `Updraft` past Sleeping Evil Levis in Dimension 0 with a gunport Shutter + `LeviLauncher` + Cracked Wall in Dimension 1.
- **Portal Dunk (`portalDunk`):** kick a beach ball into a glowing pink wall portal in Dimension 0 so it shoots out of the matching wall portal in Dimension 1 onto a Trampoline Crate and straight into a 5.5-tile Hoop.
- **Blind Spotter & Tailwind Run (`blindSpotter`, `tailwindRun` — Finale):** call out mirage-vs-slab platforms across the Rift, then boop RC-Car Evil Levi dizzy onto a weight-scaled switch to power a cross-dimension tailwind chasm leap.

### 25. Whispers (`whispers` — Act 6 Opener)
- **Secret Bridges & Secret Doors (`SecretBridge`, `SecretDoors`, `CodeLock`):** added reusable phone-clue entities (`src/game/entities/secret-bridge.ts`, `src/game/entities/secret-doors.ts`) and custom `CodeLock` heights/panels (`ys`, `panelY`) so players must call out private phone clues to unlock safe paths.
- **Flip Code (`flipCode`):** enter a split-phone `CodeLock` across Pink/Teal FlipBlocks where every headbutt also toggles the floor beneath teammates.
- **Whisper Bridge (`whisperBridge`):** call out safe green tiles across a `SecretBridge` spike pit from elevated lookouts while teammates cross step-by-step.
- **Silent Disco (`silentDisco`):** swapped secret `DanceFloor` with Sleeping Evil Levi patrolling the dance hall so players emote quietly without jumping.
- **Don't Open That (`dontOpenThat`):** combine a `CodeLock` with a `SecretDoors` crate bay and a Trampoline Crate loft while dodging Evil Levi.
- **Emergency Broadcast (`emergencyBroadcast` — Finale):** dual-deck `CodeLock` broadcast where upper and lower teams hold `SinkPad`s, dodge Evil Levi / RC-Car Levi, and hit runes in sequence.

### 24. The Climb (`the-climb` — Act 5 Grand Finale)
- **Eclipse Chimney (`eclipseChimney`):** ascend a Z-switchback chimney of split Sun/Moon `TeamBlock` walls and 24 px laser slits using coordinated `Updraft` climbs.
- **Bounce and Sink (`bounceAndSink`):** alternate a recessed Moon Booth `SinkPad` and a right Sun Booth `SinkPad` with a Trampoline Crate bumper stop to lift both teams up the cliff.
- **Moonbrella Skywalk (`moonbrellaSkywalk`):** traverse a Sun Skywalk beneath triple downward Blue Moon Lasers over a 5.5-tile canyon guarded by RC-Car Evil Levi.
- **Doghouse Scales (`doghouseScales`):** two-story alpine kennel pairing Normal Evil Levi on Ground Exact Pad A with RC-Car Evil Levi on Second Floor Exact Pad B to extend the cliff stairs.
- **False Summit (`falseSummit` — Finale):** triggers a `FakeExit` prank before launching Suns left and Moons right off a Grand Summit Drum onto opposite clouds to power the Victory Updraft and Bridge (fixes pre-existing 7p baseline failure!).

### 23. Bodyguard (`bodyguard`)
- **Crossfire (`crossfire`):** split Sun and Moon duties across a Blue Moon Laser, `SinkPad`, safe perch, and patrolling Evil Levi floor so teammates cover each other's approach.
- **Armored Convoy (`armoredConvoy`):** heave a Trampoline Crate riot shield against low `LeviLauncher` tennis balls and dual Orange Sun Lasers before bouncing up to the 5.6-tile RC-Car Evil Levi loft.
- **Rearguard Detail (`rearguardDetail`):** carry a backward-facing Looker to freeze a chasing `Shy` ghost while crossing `SinkPad`s past Sleeping Evil Levi and a Retractable Laser Wall.
- **Changing of the Guard (`changingOfTheGuard` — Finale):** swap Sun and Moon laser escorts across single-deck (2–3p) and dual-deck (4–7p) double-escort halls with rescue bridges.

### 22. Long Way Down (`long-way-down`)
- **Neon Pinball Bumpers (`Bumper`):** added reusable springy circular pinball `Bumper` (`src/game/entities/bumper.ts`) with `'ping'` audio feedback that ricochets both players and `Ball`s into crisp arcade arcs.
- **Pinball Drop (`pinballDrop`):** drop through a neon V-triangle bumper pit onto Sun/Moon alcoves (`TeamBlock(0)` / `TeamBlock(1)`) to open the bottom gate together.
- **Bank Shot (`bankShot`):** throw teammates off a launch lip into a glowing wall bumper to ricochet around a 4.0-tile overhang onto the balcony.
- **Twin Chutes (`twinChutes`):** parallel 3-tier Sun and Moon pinball drop shafts with trapdoors, elevated `SinkPad`s, bumpers, and a Sleeping Evil Levi on Tier 2 Right.
- **Pinball Alley (`pinballAlley`):** double-bank a kicked beach ball underneath a horizontal baffle off twin powered Bumpers (`b2` held by Moon) straight up into a high Hoop.
- **Terminal Velocity (`terminalVelocity` — Finale):** coordinate an `exact: 1` bumper switch (`= 1` at 4–7p) with an `Updraft` + high wall `Bumper` victory flight across a 4.2-tile spike chasm.

### 21. Dead Weight (`dead-weight`)
- **Slippery Ice & Overweight Slammers (`Ice`, `Button({ overload })`, `Hoist`):** added reusable `Ice` (`src/game/entities/ice.ts`), `overload` signals on exact-count buttons, and `EvilLevi` weight support on `Hoist`.
- **Thin Ice (`thinIce`):** brake together on glossy cyan `Ice` bridges to hit exact-count scales without sliding into overload and dropping Toothed Overweight Slammers.
- **Exact Fare (`exactFare`):** combine exact-count balconies with a strict jump `Ration` budget so players spend only one shared hop to distribute weights across platforms.
- **Dog Scales (`dogScales`):** lure Evil Levi (and RC-Car Evil Levi at 4–7p) onto exact-count scales using dog-sized fetch balls and boop him dizzy (weight 2) without triggering the overweight slammer.
- **Dog Hoist (`dogHoist` — Finale):** ride an ice-approached `Hoist` deck while teammates boop Evil Levi onto the hoist plate to hit the exact lift height below an Overload Ceiling Laser.

### 20. Sun And Moon (`sun-and-moon` — Act 5 Opener)
- **Lunar Bubbles (`MoonZone`):** added reusable low-gravity `MoonZone` (`src/game/entities/moon-zone.ts`) that lifts players, balls, and crates into giant slow-motion arcs while powered by team signals.
- **Split Decision (`splitDecision`):** Sun and Moon teams split across upper/lower team-gated halls with Evil Levi patrolling the lower corridor so each half unlocks the other's gate.
- **Lunar Launch (`lunarLaunch`):** Moons juggle sunken `SinkPad`(s) to power a shimmering `MoonZone` launching Suns across a huge chasm to unlock the Moon escape hatch.
- **Solar Flare (`solarFlare`):** combine Chili snacks, team-colored lasers through 14 px catwalk slits, and a Cracked Wall smash across both teams.
- **Head Swap (`headSwap`):** alternate Sun and Moon `TeamBlock` islands under a low ceiling so teammates piggyback and swap carriers across every leg.
- **Total Eclipse (`totalEclipse` — Finale):** chain a sunken Moon Booth `MoonZone` vault past RC-Car Evil Levi with a twin-awning Sun/Moon laser gauntlet (0 deaths across all 2–7 players).

### 19. Jump Budget (`jump-budget`)
- **Penny Pincher (`pennyPincher`):** spend a single shared jump across the whole crew to drop bridges and open the gate without wasting the budget.
- **Free Bounce (`freeBounce`):** exploit a Trampoline Crate under a zero-jump ration so teammates launch onto high ledges without spending a jump.
- **Flip the Bill (`flipTheBill`):** ration 2 shared jumps across Pink/Teal FlipBlocks so every jump serves double duty as movement and platform toggle.
- **Red Light Fan (`redLightFan`):** pair a zero-jump ration with an `Updraft`, a Watcher's red-light gaze, and a patrolling Evil Levi on the floor below.
- Retained the chased `oneEach` finale and added `sleeplevi` / `rclevi` stretches for Act 4's closer.

### 18. Nobody Move (`nobody-move`)
- **Tiptoe Freeze (`tiptoeFreeze`):** pair the Watcher's red-light freeze with Sleeping Evil Levi and traps so rushing triggers both the eye and the dog.
- **Sit! Stay! (`sitStay`):** freeze on cue while booping RC-Car Evil Levi dizzy onto switches under the Watcher's gaze.
- **Sinking Feeling (`sinkingFeeling`):** juggle hydraulic `SinkPad`s over spikes while timing Watcher cycles so nobody gets trapped mid-sink when the eye opens.
- **Air Traffic Freeze (`skyFreeze`):** ride `Updraft`s and carry/position crates beneath the Watcher's beam to reach the elevated exit deck.
- Retained `express` and the watched `BigGuy` finale while adding `sleeplevi`, `rclevi`, and `launcher` runs.

### 17. Big Guy (`big-guy`)
- **Safari Bus (`safariBus`):** drive `BigGuy` on an elevated track above a spiked pen to herd Evil Levi(s) onto the caged floor switch unlocking the exit gate.
- **Flip Escalator (`flipEscalator`):** coordinate `BigGuy`'s group-jump with Teal/Pink FlipBlocks so riders toggle steps upward without flipping out the apron beneath him.
- **Giant Doorstop (`giantDoorstop`):** steer `BigGuy` under a low grate onto a Giant Switch and wedge his body inside a giant orange toothed crusher's jaws so the group can stroll underneath.
- **Shield Convoy (`shieldConvoy`):** park `BigGuy` in a laser bay to tank twin horizontal lasers while riders use an `Updraft` and `SinkPad`s to unlock the tall exit gate.
- **Gale Convoy (`galeConvoy` — Finale):** huddle the entire crew aboard `BigGuy` to drive through a storm gale while outrunning a chasing wall, paired with `sleeplevi`, `rclevi`, and `launcher` runs.

### 16. Blowing Over (`blowing-over`)
- **Enhanced Storm Gales (`Gale`):** upgraded `src/game/entities/gale.ts` with tailwinds (`dir: 1`), signal-gated gusts (`when`), tinted wind streams (`tint`), horizontal `Ball` curve push (`ballPush`), and solid terrain/crate leeward windbreak shelter.
- **Windbreak (`windbreak`):** push a Trampoline Crate into a storm headwind to shelter the group and slingshot airborne jumpers backward onto the West Balcony.
- **Boomerang (`boomerang`):** juggle `SinkPad`(s) to switch wind streams and curve kicked beach balls back into West/East hoops across 2–7 players.
- **Foxhole (`foxhole`):** duck into sunken `SinkPad` trenches to ride out roaring gusts while timing sprints past rapid-return Blast Gates.
- **Wind Shift (`windShift`):** jump-flip between Pink Headwind and High Teal Tailwind + `Updraft` to vault across a massive storm chasm.
- **Jetstream (`jetstream` — Finale):** coordinate a tailwind throw across an 8.6-tile chasm onto the East Storm Cliff to boop Evil Levi / RC-Car Levi onto the Storm-Breaker Latch.

### 15. Flip Out (`flip-out`)
- **Tiptoe Toggle (`tiptoeToggle`):** walk past Sleeping Evil Levi(s) across alternating Pink/Teal FlipBlocks without jumping out of turn and dropping the crew into spikes.
- **Trampoline Flip (`trampolineFlip`):** coordinate a Trampoline Crate launch with mid-air jump-flips so airborne teammates land on freshly toggled platforms.
- **Flip Flue (`flipFlue`):** ride an `Updraft` chimney while teammates time jump-flips and `SinkPad` holds to alternate the shaft's Pink/Teal baffles.
- **Doggy Drop (`doggyDrop`):** synchronize a flip drop with Evil Levi / RC-Car Levi patrols to trigger the exit latch cleanly across 2–7 players.
- **Flip Gauntlet (`flipGauntlet` — Finale):** swapped chase finale combining alternating FlipBlocks, red traps, and last-vote discipline, with `ceilingWalk` preserved to reinforce snacks.

### 14. Snack Time (`snack-time`)
- **Heavy Balance (`heavyBalance`):** eat heavy snacks to tip counterweight `Balance` scales and lift teammates to elevated controls across 2–7 players.
- **Floor Crack (`floorCrack`):** use heavy-snack ground stomps and timing to crack reinforced floors and open recessed vaults.
- **Roof Runners (`roofRunners`):** invert gravity onto the ceiling with flip snacks while ground teammates manage switches and hazards below.
- **Chili Cannon (`chiliCannon`):** ride fiery chili speed boosts past traps and Evil Levi patrols to hit timed targets and unlock the far barrier.
- **Grand Buffet (`grandBuffet` — Finale):** chain all four snack effects together across a multi-stage finale while retaining `ceilingWalk`, `hatMail`, and scaled Evil Levi / `launcher` runs.

### 13. Hat Shop (`hat-shop`)
- **Fire Brigade (`fireBrigade`):** coordinate the Fire Hat with bramble clearing, crate pushes, and elevated triggers so teammates stay protected while unlocking the route.
- **Sky Serve (`skyServe`):** pair the Wind Hat with updraft/ball trajectories to loft objects and teammates onto upper decks.
- **Dog Wash (`dogWash`):** combine Water Hat spraying and Evil Levi herding/booping to trigger switches without getting bitten.
- **Full Wardrobe (`fullWardrobe` — Finale):** chain Water, Spark, and team switches across a multi-hat finale room where every role matters across 2–7 players.
- Retained signature hat intros (`throwGap({ far: 'bush' })`, `steamLift`, `cannon`) while trimming redundant filler and scaling `levi`, `sleeplevi`, `rclevi`, and `launcher` runs.

### 12. Identity Crisis (`identity-crisis`)
- **Glass House (`glassHouse`):** use body-swaps to teleport across a sealed partition wall while teammates coordinate triggers on both sides.
- **Body Shop (`bodyShop`):** combine crate pushing, elevated switches, and mid-room swaps so each body lands where the next step needs them.
- **Hot Airmail (`hotAirmail`):** pair body-swapping with a live Ember fuse so the bomb-holder swaps out of danger right before detonation.
- **Ejector Seat (`ejectorSeat`):** ride `SinkPad`s / launch pads through timed body-swaps, scaling roles across 2–7 players.
- **Panic Buttons (`panicButtons`):** dodge evil red buttons while trading bodies across safe zones under the swap countdown.
- **Crash the Party (`crashTheParty` — Finale):** swap through Evil Levi patrols and a multi-stage exit lock for the Act 2 finale.

### 11. Nope (`nope`)
- **Sink and Spring (`sinkAndSpring`):** ride a `SinkPad` and bounce off a Trampoline Crate ahead of a relentless `Chaser` wall, scaling pad count and timing across 2–7 players.
- **Ring and Run (`ringAndRun`):** coordinate synchronized `Bells` / loft switches under pursuit without stalling stragglers in the wall's path.
- **Quiet Push (`quietPush`):** push a heavy crate past Sleeping Evil Levi(s) without jumping and waking them while the `Chaser` closes in from behind.
- **Sit, Levi, Sit (`sitLeviSit`):** boop Evil Levi(s) dizzy onto weight-2 switches to retract shutters mid-chase.
- **Court Clearance (`courtClearance` — Finale):** score on the run through lidded hoop(s) and sprint past the final barrier before the wall catches the group.
- Replaced repetitive generic chases with 5 dedicated chase puzzles and `n`-scaled Evil Levi / `launcher` runs.

### 10. Hot Potato (`hot-potato`)
- **Hot Grate (`hotGrate`):** pass a ticking fuse across a grate-and-loft gauntlet while holding open the escape shutter before the timer pops.
- **Chomp Pass (`chompPass`):** juggle `SinkPad`s and pass the live Ember underneath cycling orange toothed crushers so nobody stalls holding the bomb.
- **Hot Bounce (`hotBounce`):** combine a Trampoline Crate with live-bomb passing to launch carriers onto elevated perches and hand off mid-run.
- **Carry On (`carryOn` — Finale):** chain throws, crate pushes, and live-fuse passes across twin hazards to defuse the final Ember at the goal.
- Kept `bombMail` and the opening `hotPotato` relay while adding `n`-scaled Evil Levi (`levi`, `sleeplevi`, `rclevi`) and `launcher` stretches.

### 9. Chain Gang (`chain-gang`)
- **Bungee Loft (`bungeeBounce`):** push a Trampoline Crate under a 2.6-tile Low Ceiling into a flush spike pit, then synchronize a group bounce so grounded rope neighbors don't yank jumpers back below the 4.2-tile Loft.
- **Under the Bridge (`wreckingBall`):** lower 1–2 danglers under an 11.5-tile trapdoor catwalk rigged with 2 Red Buttons to ring under-bridge `Cord` bells before climbing up through a flush one-way Exit Hatch.
- **Hook, Line & Levi (`hookLineLevi`):** hold the Hatch Button while lowering danglers into a spiked Dog Den to boop Evil Levi (and RC-Car Levi at 4–7p) dizzy onto a weight-2 button, then haul everyone out through a one-way exit grate.
- **Pit Shot (`pitShot`):** dangle into an 8.2-tile canyon to kick a beach ball off a mid-air pedestal into a lidded Hoop (with a mid-shaft bell required at 4–7p) to extend a 5.6-tile bridge.
- **Hydraulic Heist (`winchVault` — Finale):** ride a `SinkPad` down over spikes so roped danglers gain the extra 26 px reach needed to ring a deep-shaft bell, then sprint past a Toothed Crusher Gate and haul the crew out.
- Scaled rope runs with `sleeplevi`, `rclevi`, and `launcher`, replacing repetitive flat terrain and off-theme rooms.

### 8. Yeet (`yeet`)
- **Skip the Pond (`skipThePond`):** push a Trampoline Crate to the cliff lip (and hold the near button at 4–7p) to arc thrown friends onto a 4.6-tile Far Loft above a 3.0-tile bottom gate.
- **Doggy Bounce (`doggyBounce`):** twin pits split by an Evil Levi center island — throw across Pit 1, boop Evil Levi for a high bounce across Pit 2, and extend twin bridges back for the group.
- **Alley-Oop (`alleyOop`):** throw a header partner onto a sunken center island beneath a 5.0-tile anti-cheat lintel to redirect kicked beach balls into a far elevated Hoop.
- **VIP Booth (`vipBooth`):** toss DJ(s) up to an elevated booth to drop the Blast Shield over an incoming Spitter while the group hits the `DanceFloor` below.
- **Slingshot Squad (`slingshotSquad`):** time a `Stomper` dropping onto a `Catapult` to rocket teammates across a 5.6-tile Sky Gap onto alternating Sky Ledges.
- **Bucket Brigade (`bucketBrigade` — Finale):** juggle `SinkPad`(s) to hold open a Far Crusher Shutter while chaining mid-air throws across twin pits to reach the locked-exit Key.
- Scaled action stretches with `sleeplevi`, `rclevi`, and `launcher`.

### 7. Trust Issues (`trust-issues` — Act 2 Opener)
- **Tiptoe Trap (`tiptoeTrap`):** red buttons sit flush along a trapdoor hallway directly beneath a sealed 3.2-tile Glass Loft housing Sleeping Evil Levi(s) — jumping over a red button wakes the dog(s) overhead, triggering the trapdoors and toothed gate unless the crew coordinates timing or holds the safe zone.
- **Shield Spring (`shieldSpring`):** push a Trampoline Crate flush against a 0.4-tile curb to cover most of a red strip, leaving a narrow 24 px danger sliver to clear before launching cleanly onto the 3.0-tile balcony.
- **Drop the Bass (`dropTheBass`):** combine a `DanceFloor`, a DJ Booth red button, and a recessed crate drop so cannonballs glide beneath the bumpers to smash a Cracked Wall while the DJ dodges incoming fire.
- **Wrong Lever (`wrongLever`):** pair a tempting floor red button with `SinkPad` juggling (2 pads at 2–3p, 3 pads at 4–7p) to hold open a 6.8-tile Loft Trapdoor + Laser + Latch above.
- **Double Cross (`doubleCross` — Finale):** coordinate a `LeviLauncher` firing neon-green tennis balls across a 5.8-tile pit under a 2.0-tile Safe Perch while timing Steel Gate B to clear Evil Levi(s) and smash the Cracked Wall guarding the exit Key.
- Kept `cannonDoor`, `redButtons`, and `fakeExit` while replacing filler runs with `n`-scaled `levi`, `rclevi`, `sleeplevi`, and `launcher` stretches.

### 6. Going Up (`going-up` — Act 1 Finale)
- **Powered Updrafts (`Updraft`):** added a reusable floor fan grate (`src/game/entities/updraft.ts`) that lifts players smoothly (without counting as a jump or waking Sleeping Evil Levi!) and curves `Ball`s skyward mid-air; also extended `Balance` with optional `crates?: boolean` counterweight support.
- **Counterweight Seesaw (`seesaw({ crate2p: true })`):** upgraded 2-player `seesaw` to use a real `Balance` pulley with a `need: 2` crate counterweight instead of a flat step.
- **Sky Leapfrog (`skyLeapfrog`):** 2-stage leapfrog air shafts — ground crew powers Fan 1 + Hatch 1 to lift half the group to the 5.5-tile Mid Deck, then Mid Deck powers Fan 2 + Hatch 2 to rocket ground crew past them to the 8.4-tile Penthouse.
- **Sky Alley-Oop (`skyAlleyOop`):** `SinkPad` + `Updraft` + `Ball` wind-curve basketball — 1 fan curves shots over a 5-tile wall into Hoop 1 at 2–3p, while 4–7p adds a second `SinkPad` + Fan 2 to double-boost Shot 2 clean over Hoop 1 into Hoop 2.
- **Top Dog (`topDog`):** push a Trampoline Crate silently past Sleeping Evil Levi (2–3p) or split across two 5.5-tile sky penthouses (4–7p) to boop Normal + RC-Car Evil Levi dizzy onto weight-`k+1` pads simultaneously.
- **Cloud Nine (`cloudNine` — Act 1 Grand Finale):** bounce on the Drum to the 4.2-tile West Deck, hold the pad to power the floating Sky Vent across the chasm while throwing flyers into the updraft up to the 6.4-tile East Penthouse (+ 9.4-tile Crown Stack at 4–7p), extending the Sky Bridge so everyone flies up to the Sky Exit.
- Trimmed bloated duplicates (`hoop`, `humanStairs`, `highHoop`, `airlift`, `drumLedge`, `crateWall`, `throwGap`) and scaled runs with `levi`, `rclevi`, `sleeplevi`, and `launcher`.

### 5. Hold The Door (`hold-the-door`)
- **Hydraulic Sink Pads (`SinkPad`):** added a reusable pressure button mounted over a spike pit (`src/game/entities/sink-pad.ts`) — standing on it sends its signal while steadily sinking you toward the spikes underneath! Also added white crusher teeth + crate-jam spark/clank feedback in `Mover`, and solid-wall/closed-gate collision in `EvilLevi` so gates can physically cage Evil Levis.
- **Doorstop (`doorstop`):** a giant orange toothed crusher with no far button — boost pushers onto a 3.0-tile grate, hold the crusher open, shove the crate into its jaws, and let go so the crate physically jams the crusher open.
- **Hot Seat (`hotSeat`):** juggle `SinkPad`s over spikes (2 pads at 2–3p; 3 pads requiring any 2 lit at 4–7p) to keep a flush bridge raised under a low ceiling while teammates heave a heavy crate across.
- **Bad Dog! (`badDog`):** hold a raised Control Booth button to retract Gate A, stand on the Bait Perch to lure awake Evil Levi(s) (1 at 2–3p; normal + RC-Car Evil Levi at 4–7p) out of a `44px`-laser crawlspace onto the Trap Pen floor button, and slam Gate A shut to unlock Gate B.
- **Chomp Corridor (`chompCorridor`):** cycle a `SinkPad` ON → OFF → ON to alternate 3 orange crushers while runners dash cubby-to-cubby and stack onto a 3.0-tile balcony (3–7p) to hit the Master Latch.
- **The Vault (`theVault`):** finale combining `SinkPad` juggling, RC-Car Evil Levi patrolling the vault floor, and a Reverse Doorstop pushed LEFT back into the crusher jaws from an overhead steel mezzanine.
- Cut duplicate/off-theme rooms (`hoop`, `twoLanes`, `crateShield`, `crateWall`, `humanStairs`, `throwGap`, second `relay`) and scaled runs by player count (`levi`, `rclevi`, `sleeplevi`, `launcher`).

### 4. Heave Ho (`heave-ho`)
- **Trampoline Crate (`Box({ bouncy: true })`):** added a spring-topped pushable crate in `entities/box.ts` & `entities/ball.ts` that bounces players sky-high (`vy = -940`) and launches falling balls (`vx = dir * 255, vy = -860`).
- **Moving Day (`movingDay`):** replaced the solo-crate `crateDoor` opener with a Trampoline Crate + exact-split two-loft puzzle — launch exact groups onto the left and right one-way lofts while moving the crate beneath them.
- **Walk the Dog (`walkTheDog`):** sealed glass kennels where Evil Levis chase rolled balls onto switches to raise a flush crate bridge! Scales from 1 kennel (2 Evil Levis) at 2–3 players to 2 kennels (RC-Car Levi + Sleeping Levi) at 4–7 players.
- **Scaffold (`scaffold`):** upgraded the moving-crate bell sprint to add a 4th bell at 5–7 players so bigger groups have more runway to coordinate.
- **Sky Hook (`skyHook`):** finale combining the Trampoline Crate, a red carpet, and sky-high hoops — kick balls onto the spring crate to slam-dunk hoops far above normal kick height, adding a second `Bells`-lidded hoop at 4–7 players while teammates jump together on three to open the lid mid-shot.
- Scaled action runs between rooms by player count (`sleeplevi`, `rclevi`, `launcher`).

### 3. On Three (`on-three`)
- **Air Traffic (`airTraffic`):** throw a friend at a closed shutter across a 5.8-tile pit and jump together while they fly so `Bells` pops the shutter open before they hit it.
- **Pop the Lid (`popTheLid`):** stand on a friend's head under a closed split ceiling hatch and jump all together (base included!) on three to shoot into the attic.
- **Good Boy! (`goodBoy`):** a button asking for more weight than the players have — boop Evil Levi onto the pad so he sits dizzy (weight 2) beside teammates! Scales from 1 Evil Levi (2–3p) to simultaneous Evil Levi + RC-Car Evil Levi pads (4–7p).
- **Levi's Tennis Ball Launcher (`LeviLauncher`):** added Levi's blue-and-yellow tennis ball launcher (`launcher` in `runs.ts`) firing bouncy neon-green tennis balls, with player-count-scaled runs.
- **Split the Sky (`splitTheSky`):** raised `drumLedge` to 7.5 tiles (blocking stack/partial-bounce cheats) and replaced the off-theme rooms (`humanStairs`, `jellyLedge`, `airlift`, duplicate `drumLedge`) with a finale where everyone lands on the drum together and peels both left and right in mid-air onto two opposite 7.3-tile balconies (1+1 at 2–3p, 2+2 at 4–7p).

## A new Baby Steps

Nobody gets left behind: a friend is somebody to wait for, then something to throw, then somebody to go back for.

- **You First:** the door you hold for each other comes first now, far enough from its button that you see it shut.
- **Practice Pit:** the first throw is over a hole with a floor and steps, so a bad throw hurts nobody. The camera looks down to show it, and the switch raises the floor.
- **The Last Passenger:** a door that only lets you through carrying a friend, though anybody can walk back. With an odd number of you, somebody has to come back for the last one.
- `tests/sheet.ts` now plays at full speed: a whole level in one picture in seconds, with every death marked.
- `docs/improve-level.md` is a prompt for having an agent redesign one level.

## No more counting heads

- **Gone:** buttons and floors that only asked everybody else to stand somewhere while one person did the puzzle. That was the 0/6 before every throw, under the first wall and the key shelf in Stand On Me, and at every hurdle in the shared-jump puzzles, and pads where the whole group stood to go on: at the eye, the ropes, the sun beams, the team walls and the other dimension.
- **Dangers end by themselves.** The eye and the long beams go away once everybody is past, and the rope ties itself once everybody is in.
- **One holder is enough** for a basket's lid, a guarded key and the doors of sheds.
- **Walls in shared-jump puzzles sink** once somebody is over, instead of lifting whoever was standing in the right place.
- **Rooms that were nothing else are gone:** the stand-here door, the lift and the raft.
- **Fewer numbers.** Flags rise without one, and a button stops counting once its door is open for good.
- What still counts people is where it costs them something: half hold a door for the others, everybody jumps at once, exact scales.

## Every level rebuilt around what you have learned

- **Action picks people up.** Walk about with a friend over your head, then throw them. It is the first thing the game teaches and it stays useful to the end. Shoving is gone. In four levels Action turns you to stone instead.
- **Skills build on each other.** Each new idea comes back within a few levels and keeps turning up, mixed with others inside one puzzle: throw somebody who then has to burn the thorns, jump together from both sides of a hole, play basketball on a rope, solve a code while something chases you. `rooms/skills.ts` works out what each puzzle asks for, and `skills.test.ts` fails if a skill is forgotten, used too rarely, or if levels stop combining them.
- **Human stairs.** Stand on each other's heads at the edge of a pit, and somebody runs up everybody and jumps for the ledge. Everyone is a step or the runner. Later the ledge is too far to jump to, so whoever is on top throws them, and later still it takes somebody in a fire hat to get past the thorns up there. `humanStairs` in `rooms/stairs.ts`.
- **The bell down the well.** Everybody is on one rope. Some go over the edge to ring the bell, the rest hold them, then walk back to haul them up while they all jump at once. `bellWell` in `rooms/wells.ts`. People hanging from a rope who jump together no longer hold each other down.
- **Eleven more puzzles where the answer is each other.** None of them says what to do.
  - *Pin the Grump:* a Grump walks over the button and the door never stays open long enough. Land on it while it is there. (`pinGrump`)
  - *Something to fill the hole:* a crate with no button for it, spikes too wide to jump and a ceiling too low to throw under. (`stopgap`)
  - *The moving crate:* three bells that will not ring for long, one person jumping on top, and everybody else pushing without a stop. (`scaffold`)
  - *The plank:* you are not heavy enough to send anybody up. The Stomper is, if somebody annoys it. (`stompLaunch`)
  - *Bomb by post:* nobody can throw a bomb, but anybody can throw whoever is holding it. (`bombMail`)
  - *Up, and across:* a flame pops a friend into the air and a gust catches them at the top. (`cannon`)
  - *Hanging from the ceiling:* half of you eat cake and walk across up there. The other half are on the same rope. (`ceilingWalk`)
  - *Hat by magpie:* let the thief carry the fire up to where only somebody tiny can go. (`hatMail`)
  - *Two floors short:* somebody gets heavy, and somebody else gets small. (`heavyLift`)
  - *Rear view:* run from a ghost that has to be looked at, carrying somebody who looks back. (`rearView`)
  - *Express:* a mouth on fire cannot stand still for the eye. Carry them, and throw them through the wall. (`express`)
- **Friends and hats go together.** A flame under a friend now sends them twice as high as a jump. Whoever ate a bun counts as three on hoists and see-saws, a Grump counts as one on any button, and feet on a ceiling hold a rope as well as feet on a floor.
- **Three and four things at once.** Puzzles sit inside several rules together, like a hanging walk in the dark or a tape of yourselves while roped together and watched. Swapping bodies is in fewer of them, because it made things messy without changing the answer.
- **Rules can cover part of a level.** `tied`, `dark` and `swapped` wrap any puzzle, as `watched`, `shelled`, `chase` and `rift` already did.
- **The camera stays the same size.** The edge of the screen is the leash, so people have to stay together. It only gives way when people are on floors too far apart to fit.
- **Big red buttons.** One floor between all of you. Whoever treads on one is left standing, watching everybody else fall.
- **Coat hooks** take your hat off before a puzzle that needs both hands. Hats last one level, as before.
- **New backgrounds.** Hills, mountains, mesas, woods, islands and a city at night, large and hazy, and steady when the camera changes size. Nothing back there looks like something to stand on.
- **Watching bots** shows the ones that know every level, not the ones that fumble. Add `?watch&bots=people` for those.
- **The ball is a real mechanic.** It bounces off floors, walls, the ring, the board and heads. A run-up kicks it further. Score to open the way, with lids to hold up, moving baskets, a pit it only crosses from head to head, and echoes that hold a lid for you.
- **Nothing without a purpose.** The toy areas, the coins, the awards after a level and the "Waiting for" label are gone. Breathing room is a short empty strip.
- **Pick a level** shows one big picture at a time, with its neighbours at the sides. It only has levels you have reached, and never says how many there are. Phones get two big arrows, a Play button and a strip to scroll. `tests/pictures.ts` makes the pictures.
- For whoever works on levels: `tests/game/mix.ts` tries wrappers on rooms, and `tests/game/where.ts` says which room of which level gives bots trouble.

## Sound on the big screen

- Four footfalls alternate as you walk. Landing, shoving, grabbing and throwing each have their own sound. A heavy crate scrapes only when enough people get it moving.
- Each of the six reactions has a distinct sound, pitched by player. The same set of 26 edited clips also gives the switches, gates, pickups, powers, checkpoints and finish extra detail.
- Footsteps share a short cooldown so seven players can hear the puzzles. The host downloads one sound file and keeps the synthesized cues available while it loads or if it fails.

## Controls you never have to look at, and menus on every phone

- **Nudge and flick.** The joystick is gone. Nudge a thumb left or right to run, wherever it is, and flick up to jump. There is no middle to find. The whole right half is Action. A small quick flick is enough, every flick is a full jump, and iPhones tick when one is caught.
- **Menus on every phone.** Picking a level, pausing, what comes after a level and carrying on without somebody. The first tap wins. Restarting and leaving a level have to be held.
- **No autocorrect** on the room code.

## A button you can feel

- **The Action button taps back on iPhones.** Standing still, you feel it as your finger lifts. With the other thumb moving, you feel it as you press.

## Fuller levels, with room to breathe

- **Twice as much to avoid.** Levels were counted against fourteen from Super Mario Bros. (docs/level-design.md). For their length they met danger a third as often. Now they come close to Mario, and are twice as long.
- **Three new things that want you dead.** The Stomper drops on whoever comes near, Poppers jump out of pits, and a Spitter rolls things along the floor.
- **Danger that is part of the puzzle.** Bait a Stomper onto a button too stiff for people. Get out of the way so a cannon can shoot a wall down. Two paths, one over the other, where each half makes the way safe for the other. Buttons on a Grump's daily walk. Old puzzles under cannon fire, with crates as cover.
- **Grumps live between the sheds**, so every errand goes past one.
- **Hangouts.** Every level has safe spots with something to mess about with: a disco floor that lights up when people pull faces, a ball and basket, springs, a pudding, and a button that drops your friends down a small hole.
- **Watch bots play** from the front page: pick any level and seven bots play it live, at up to three times the speed.
- **Checkpoints after each hard part**, and a wall of teeth waits until nobody is far behind before it sets off.
- **Hat puzzles cannot be lost.** There is a spare water hat where the last puzzle needs one.
- **Bots waste less time.** They still fumble, shove and pull faces, but think and wander about a third as long.

## Hats, snacks, enemies and puzzles

- **Real puzzles.** Rooms where you picked something up and used it on the spot are gone. In their place are rows of sheds you can see into: each is shut in its own way and holds what opens another, usually one you already walked past. The longest takes five steps.
- **No explaining signs.** Nothing on the walls tells you what to do. The only words left are lies.
- **Four hats and four snacks**, spread through the campaign, and two new levels: Hat Shop and Snack Time.
- **Four enemies**: Grumps, a Bully, a Shy ghost and a hat-stealing Magpie.
- **Prizes.** Each level gives one thing to wear to whoever presses action first. The host remembers who wears what.
- **Join any time.** New people get in at the next flag or death, and somebody leaving no longer restarts the level.
- **A simpler phone pad.** One big stick, where up is jump, and one big Action button. Each takes half the screen.
- **Try the controller** from the front page, without a game.
- **Names.** Phones ask for one. Deaths show who, and whose fault, in their colours.
- **New characters** with arms, legs and animations for shoving, carrying, throwing and poking.
- **Bots that play like people** (`?bots=people`), and `tests/film.ts` to film them, faster than real time.
- **Smoother.** Drawing no longer uses clipping masks, which took a small graphics card below 60 frames a second with seven players.

## Summary

The game was audited level by level with one question on top: at seven players, does everyone have something to do?

- **The bomb goes round.** Once you have held it, you cannot again until the others have. The routes have steps, gaps and late spikes, so it has to be passed many times. Nothing at the end checks who held it.
- **Fewer people can carry the rest.** Flips need everyone's jump, codes need each owner to act, teams move in pairs, far pads want the whole crossing crew, statues need everyone to turn to stone, and throws need half the group in the air.
- **Less repetition.** Drums went from 15 uses to 10 and gongs from 12 to 5. Tower walls appear once. Third helpings of the same room are gone.
- **Bugs fixed.** Secret clues were being wiped, the crate gate could split a group for good, the class photo door could shut people out, and the lift had a lip that stalled boarding.
- **The end screen gives everyone a different title.** Before, nearly everybody got "Never stopped jumping".

## Baseline

- npx tsc --noEmit passed. Concurrent Vitest had a worker timeout. Isolated npx vitest run passed 387/387 in 95 seconds.
- bash tests/game/all.sh reported no STUCK, RESET or CRASH. Four deaths in Chain Gang (5), three in Hot Potato (4), Graduation 152/179 seconds (6/7).

## Campaign map

| Act | Levels | What it adds |
| --- | --- | --- |
| First Steps | Baby Steps, Stand On Me, On Three, Heave Ho, Hold The Door, Going Up | Hold for others, climb each other, count to three, push, trust, ride |
| Bad Ideas | Trust Issues, Yeet, Chain Gang, Hot Potato, Nope, Identity Crisis | Ways to betray or be stuck with each other: lies, throws, ropes, a bomb, a chase, swapped bodies |
| As One | Flip Out, Blowing Over, Big Guy, Nobody Move, Jump Budget | The group acts as one body: jump, huddle, lean, freeze, ration |
| Better Halves | Sun And Moon, Dead Weight, Long Way Down, Bodyguard, The Climb | Two teams that need each other, and splitting by number |
| Elsewhere | Whispers, The Other Side, Second Take, Together Apart, Two Places | Things you know, places you are, and copies of yourselves |
| All At Once | Stone Cold, Lights Out, Tied Up, Rush Hour, Air Mail, Weather Warning, Shotgun | Old rooms under a new condition |
| Finals | Bomb Squad, Musical Chairs, Eclipse, Parallel Lives, Graduation | Three or more ideas at once, then a goodbye |

The order was kept.

## Levels

First pass for every entry used tests/map.ts at 2 and 7 and sampled Chromium host play at four. I stepped the host to 3.5, 8.5 and 14.5 seconds, then took over seat one with W, left and action for 49 ticks via Playwright. This samples early play and disruption, not continuous human play. Bot runs cover the full routes. Changes and rechecks are grouped below.
### baby-steps
- Best moment: The first runner has to return the favour.
- At 2 and 7: Both swap jobs. Seven split four holders and three runners then all pile on.
- Review: Good safe introduction to a latch before a live relay. Keep.
- As a player: At two I can see my partner release the door, then I have to return the favour. At seven the first crowd obscures badges briefly but the plate counter tells the back row to come forward. A safe first negotiation.
- Changed and checked: Latched relay now needs all runners on the far pad. Both sizes got through, no deaths.

### stand-on-me
- Best moment: The bottom player sees the climber come back with the key.
- At 2 and 7: Base and climber. At seven the tall build uses three bases, a step and climber, leaving two spare.
- Review: The second wall repeats the shelf build, especially at two. Give the spare players a group job.
- As a player: At two the second player gets to open the wall from behind. At seven I see the base counter climbing as the tower forms. The key is the first big payoff for the climber, with a quieter job for the base.
- Changed and checked: Swapped the second wall for the full relay, added a base pad and checkpoint before the key. The duo sign no longer promises a taller tower.

### on-three
- Best moment: The first big launch after ringing the gong.
- At 2 and 7: Both, or all seven, time every takeoff and landing. No room here can be done by part of the group.
- Review: Second gong repeats the first without a new demand.
- As a player: The gong going green tells us we jumped together. The first drum teaches that landing together is a different thing. Then two drums in a row, the second taller: we have just got the count right and have to do it again straight away.
- Changed and checked: Cut the repeated gong. The tower wall is gone too: at seven, four people stood on a plate while three climbed, and Stand On Me had just done it. A second drum takes its place, running straight into the tall one. All sizes finish, 16s to 24s, no deaths.

### heave-ho
- Best moment: Walking a crate into a live beam.
- At 2 and 7: Both push the step. At seven five can push, four can shield, everyone pushes the last crate.
- Review: A full crew can overshoot a plate and split across a closing gate. Drum unrelated.
- As a player: Two have to lean the same way immediately. At seven the early push has slack, then the beam demands cover and the last box wants every shoulder. Five seconds was the longest still stretch for the rear bot.
- Changed and checked: Removed the intervening drum and latched the pad. The last crate still needs everyone.

### hold-the-door
- Best moment: Dropping the bridge just before a friend lands.
- At 2 and 7: One holds for one. Seven split 4/3 at door and 3/4 at bridge, then reverse.
- Review: Trust escalation works. Two-player map capture showed the lobby, recapture needed.
- As a player: At two stepping off early is a very visible betrayal. At seven waiting for a count on the other side builds suspense. The red trap gives the holders a chance to be the pranksters.
- Changed and checked: Full far pad on bridges. Kept the flag before the long crossing so a prank has a short replay.

### going-up
- Best moment: Weight on one platform sends friends up on the other.
- At 2 and 7: Two improvise a ladder. Seven split four heavy and three light. Everyone boards lifts.
- Review: Gong adds little after a second ride. A horizontal trip fits better.
- As a player: The lift waits for all of us, so whoever is late hears about it. At seven the pulley is the real puzzle: four go down so three go up, and people walking the wrong way tip it. A big launch, then two rides that will not leave without everyone.
- Changed and checked: Replaced the gong with a ferry. Traced a 21s still stretch to the one-pixel boarding lip, made it flush and lined up arrivals. Retest 29s with two. Later cut the tower wall for the same reason as in On Three. Seven now take 43s, down from 54s.

### trust-issues
- Best moment: The fake finish catches the greedy runner.
- At 2 and 7: Two alternate bait and rescue. Seven dodge traps, split the bridge, all dance, one guards the key.
- Review: First dance sign omits keyboard controls. Backtracking into the trap killed the test group.
- As a player: Two see a tempting coin and then a lying door. Seven have a good reason to yell before the belt reverses. The dance makes a welcome change after the betrayal, with the key as a last favour.
- Changed and checked: Shortened the keyboard and pad instructions to avoid the dance display. Everyone except the collector now holds the laser switch.

### yeet
- Best moment: A throw lands a friend on the key.
- At 2 and 7: Two throw and fly. At seven five follow over the bridge and get a job at the relay.
- Review: Second landing is narrower. Gong breaks the throwing rhythm.
- As a player: At two I fly, then my friend crosses. In the second room the far pad wants half of us, so the thrower has to keep throwing and we argue about who stays behind. Then one last throw for the key.
- Changed and checked: Duo-specific sign, counterweight for larger crews. Removed the crush relay after its six-player queue needed a reset. Retested every size. The second throw is a new room, airlift: half the group has to be thrown over, one after another. Before, five of seven only held a plate. All sizes finish without deaths.

### chain-gang
- Best moment: Getting pulled out of a missed jump.
- At 2 and 7: Both ends manage slack. At seven the five middle links have two neighbours to watch.
- Review: Five-player deaths clustered on the second spike stretch, two pairs within 0.2s.
- As a player: At two a taut rope shows exactly who is rushing. Seven make a ridiculous wave over the gaps, then have to agree on the gong. The back seat rarely rests.
- Changed and checked: More landing room between spikes. The five-player double deaths disappeared.

### hot-potato
- Best moment: The fuse resets just as someone catches up.
- At 2 and 7: Two trade back and forth. Seven can rotate while hot hands cool. Short runs can be solo carried.
- Review: Four-player report shows two falls at x4262 and a spike death, all in the final leg. No fuse failures.
- As a player: The first leg has steps, so nobody gets through on one fuse. The second has two gaps, and I start calling for the next catcher before I jump. The last is long and rough with spikes near the end: whoever wasted their turn early cannot help there.
- Changed and checked: Rounds, gold arrows and short holds replace the exit quota. Then all three legs got steps and gaps, because flat ground needed no thought. The spikes come last. All sizes finish in 33s to 42s with no deaths. The sign now says there are no repeats until all have held it.

### nope
- Best moment: Waiting for the last person with teeth closing in.
- At 2 and 7: Both or all seven have to run the planks and assemble before the spring.
- Review: Second chase leaves only eight seconds extra at seven. Keep.
- As a player: Two barely stop running. Seven bunch up on the crumbling section and get a moment of panic waiting at the door. The spring brings relief.
- Changed and checked: Kept both chases. The seven-player rear seat never stood idle for a full second.

### identity-crisis
- Best moment: Control switches while everyone is on the same raft.
- At 2 and 7: Both exchange bodies. Seven redistribute the relay then regroup on the boat and match moves.
- Review: Two sync jumps make similar demands under swap. Keep one.
- As a player: Two swap just as the door needs a holder. Seven see a countdown and scramble to recognise a new badge. The raft gives everyone a chance to find themselves again before dancing.
- Changed and checked: Kept the gong as an early regroup and cut the drum. Both sizes cleared without dying.

### flip-out
- Best moment: One stray jump drops the whole column.
- At 2 and 7: Either player or any of seven can change the floor. All must reposition before each flip.
- Review: The second tower adds floors after a longer bridge. Cut the extra ascent.
- As a player: At two one premature jump undoes progress on the tower. At seven the arrows on the bridge let the last person set the pace. The downward reversal surprised me more than another tower would.
- Changed and checked: Bridges and drops remember separate jumps, with arrows for outstanding votes. Shortened the last section. Clarified the tower sign.

### blowing-over
- Best moment: The huddle fails until someone brings the crate.
- At 2 and 7: Both stay close. Seven move as a pack with five needed on the crate.
- Review: Drum interrupts the wind lesson. Chase gives 25-33 seconds for 9-12 of running.
- As a player: At two a small separation is enough to lose ground. Seven make a compact line and have to preserve it through the dip. When the crate appears I would call to get behind it.
- Changed and checked: Removed the drum break, tightened the chase to 21-27s and retained a recovery flag.

### big-guy
- Best moment: Everyone has to brake together for the beam.
- At 2 and 7: Both lean and jump. Seven board in order then steer by average position with five jumpers.
- Review: Three separate boarding queues. First wall lacks a jump prompt.
- As a player: At two a little lean starts the ride and I have to ask my partner to jump. Seven take longer just getting on. The back seat can see the beam and call for brakes, though nine still seconds is a long boarding wait.
- Changed and checked: Folded three rides into two, taught jumping before braking. Seven finished in 51s with one fewer boarding queue.

### nobody-move
- Best moment: Being carried past an open eye is legal.
- At 2 and 7: Both or all seven freeze, push, jump, ride and finally dance.
- Review: Airborne warning is useful. Keep the reversal into dancing.
- As a player: Two can almost dash through the introduction before the eye opens. Seven bunch up behind the first person to stop, which makes shoving tempting. The crate and drum punish a late stop. The long ride finally lets me move while it looks, then the dance lets everyone misbehave.
- Changed and checked: A two-second opening sleep makes the first freeze visible. Kept the ride despite a 16s still interval because the riders have to steer and can travel under the open eye.

### jump-budget
- Best moment: Pass the jumper role along the line.
- At 2 and 7: Two get two personal turns each. Seven get one each. Shared rooms allow one leader.
- Review: Shared finale can sideline six. Teach shared first, finish with individual responsibility.
- As a player: The counter above the pair gives me permission to spend one, then I worry about wasting the exact allowance. At seven I can hold down the lift even if I hate jumping. Personal triangles turn the last shelves into a roll call.
- Changed and checked: Added counterweights, removed the extra shared ending and let the personal jumps finish it. Checked a missing helper and staggered arrivals.

### sun-and-moon
- Best moment: Moon discovers a walking floor.
- At 2 and 7: One pair or three pairs and one spare sun. Everyone uses their own steps and teams release each other.
- Review: Replaying steps and walls after the carry weakens the ending. End on the carry.
- As a player: At two I can match the badge to the floor and my partner opens my wall. At seven the other team is visible through its walls. The gold line turns the last bridge into a question of who rides whom.
- Changed and checked: Finished on the carry. The marked crossing assigns a different sun to each moon. Tested a repeat escort.

### dead-weight
- Best moment: An extra helper sends the lift into danger.
- At 2 and 7: One each or 2/4/1 at scales. One or four on the balcony lift the rest.
- Review: Second identical hoist follows a two-person diversion. Replace with seesaw to contrast ratios.
- As a player: Two learn to divide evenly. Seven have to count out loud because one generous volunteer can ruin the split. The balcony makes the ratio physical, then the eye makes me hold still after sorting it out.
- Changed and checked: Used watched scales after the hoist. A seesaw would have repeated the two-player ladder. Checked both sizes under the eye.

### long-way-down
- Best moment: A trapped team falls past its rescuers.
- At 2 and 7: Both or all seven steer, flip together and take turns releasing the other colour.
- Review: The short initial slalom and final paired descent justify the reprise.
- As a player: At two the first turn has just enough space to read the spikes below. Seven stretch the view vertically and the rear player watches the first few land. The jump arrows reunite us before the two colours fall past one another.
- Changed and checked: Removed a second long descent after a 15s still stretch. The shorter seven-player route took 49s. The bottom of the shaft accepts recovery jumps.

### bodyguard
- Best moment: A partner becomes a walking roof.
- At 2 and 7: One sun covers one moon. Four suns cover three moons and one can lead.
- Review: Backing out during takeover killed the group. Teach which colour goes on top.
- As a player: Two can see the safe shadow and then have to swap who is on top. With seven, finding a partner in the crowd is the hard part. It ends on the long walk under five beams.
- Changed and checked: Named the stacking order. Kept the five beams for a sustained walk, with separate escorts at the gold line. Three formation tests reject reusing one sun. Cut the last escort. It repeated the first room and made this the slowest level of its act. Seven now take 68s, down from 81s.

### the-climb
- Best moment: Separate ladders meet at one plate.
- At 2 and 7: One per ladder or 4/3. All regroup for flips and the final launch.
- Review: Opening and closing drums bookend several similar climbs. Keep the high finish.
- As a player: Two bounce up, pick separate ladders and decide who works the balcony. Seven used to wait for the entire ladder to clear. I can now set off while another pair is climbing. The final launch gives a clear view of how far we came.
- Changed and checked: Staggered starts by three rungs and cut the extra ascent. Seven went from 81s to 43s and the longest still stretch halved to 8s.

### whispers
- Best moment: One player has to teach everyone the secret move.
- At 2 and 7: Two share several positions. At seven the first four-symbol code leaves three silent. All dance.
- Review: Later entities erase earlier clues. No keyboard guidance. Last chase gives 42-52 seconds.
- As a player: Two get several clues each. A phone makes me look down to read, then up to aim. Seven bubbles are crowded at spawn but they spread along the four blocks. The dance changes who speaks and the chase forces shorter calls.
- Changed and checked: Fixed erased clues, made each owner arm a step, added instructions and tightened the chase. Tested touch, keyboard and emulated pad together.

### other-side
- Best moment: The other half sees which floor is real.
- At 2 and 7: One per side or groups of four and three take turns holding and calling.
- Review: The first safe gate pair earns its repeat because the opener switches.
- As a player: At two I follow my colour through the portal and have to ask the person below to open my gate. Seven become two small queues. Switching the danger from gaps to spikes keeps giving the other half a reason to look up. The fake route needs a caller.
- Changed and checked: Kept the safe gate swap and the final mirage. Verified both views rejoin before the exit.

### second-take
- Best moment: Standing next to your own recording doubles the group.
- At 2 and 7: Both record or all seven make fourteen. One echo can serve as a step.
- Review: Second long stand-in adds waiting before the strongest double-count puzzle.
- As a player: At two the plate and progress bar give me time to wonder who can stay behind. The replay answers it. At seven the duplicates crowd the wall but the double count finally explains why we recorded everybody.
- Changed and checked: Removed repeat recordings. The first person through can save a slow friend. Tested the rescue beyond the end of a loop.

### together-apart
- Best moment: Steering a shared creature across two screens.
- At 2 and 7: One or 4/3 on each side. All ring, flip and steer but climb different obstacles.
- Review: Shared and separate drums are close together. The separate ascent is the more interesting one.
- As a player: At two a jump on one screen changes both. Seven need to call out missing arrows, then the drum side can see the tower side still climbing. The split ride looks like two creatures until both respond to one lean.
- Changed and checked: Cut the redundant shared launch. Kept the shared drop as a chance to regroup. The last ride remains slow for seven.

### two-places
- Best moment: Calling a route for people you cannot reach.
- At 2 and 7: Both or 4/3 swap instructions then record together and divide rune duties.
- Review: Two long mirages and a third in the last checkpoint. Later code clears first clues.
- As a player: At two my partner might have the block for my clue. We have to trade directions again over the false floors. Seven have enough people to cover both sets of blocks, yet every owner still has to speak or tap. Recording together is a welcome pause.
- Changed and checked: Shortened both false routes and cut the third. Rechecked the split clues and the final gate sequence.

### stone-cold
- Best moment: The stepping stone is a friend who still needs rescuing.
- At 2 and 7: One stands and one crosses. Seven can use two stones, the rest run for the switch or shelter.
- Review: At two the second crossing is identical. Add a stop-and-go twist to the crossing.
- As a player: At two I have to trust the other person to get me off the spikes. Seven can take turns being scenery, but a timid stone may spend eleven seconds holding still. The beam asks everyone to freeze together before the last crossing adds a second reason to stay still.
- Changed and checked: Gave the beam a stone-only release and gate. Watched stones end the level. Checked a lone statue and a full plate.

### lights-out
- Best moment: Separate lights converge to read a code.
- At 2 and 7: Both or all seven pool light, flip and read clues then steer down.
- Review: Another gong at the bottom adds little.
- As a player: The pair separate and the route almost vanishes. Seven make a much bigger pool until the bridge spreads us along it. Calling a symbol from outside that pool used to be a guess. The short drop lets us leave in the dark.
- Changed and checked: Lit the lock independently and removed the last gong. Checked the display with two separated lights.

### tied-up
- Best moment: The whole rope drops at once.
- At 2 and 7: Both ends or all seven manage tension through flips and wind.
- Review: Gong after the drop repeats the opening rhythm.
- As a player: At two the drum stretches the rope, then leaning away can ruin a tower jump. Seven get a visible chain through the wind. I would call a halt before the shaft so the last link can see the arrows.
- Changed and checked: Ended on the fall and cut the gong. Both sizes kept moving, with only one second of continuous stillness.

### rush-hour
- Best moment: Stopping to dance while teeth approach.
- At 2 and 7: Both or all seven jump, land, dance and divide 1/1 or 2/4/1.
- Review: Dance has 24-30 seconds for 6-10 seconds of bot work. Leave time to cycle reactions.
- As a player: A pair has to leave room for the second jumper before the drum. Seven bunch up at the stop plate, and the dance asks me to take my thumb off movement while the teeth approach. The split counts after the bridge make a good final scramble.
- Changed and checked: Tightened the dance and closing chase, kept a flag before each. Checked the time available to cycle through faces.

### air-mail
- Best moment: A passenger becomes the courier for the key.
- At 2 and 7: Both throw and carry. Seven split 4/3 for walls and pairs, five can watch each throw.
- Review: The throw sequence closely copies Yeet. Let the two teams protect the key instead.
- As a player: Two throw, trade walls and pair up before the last person goes for the key. Seven have to collect the thrower at the launch pad, then find partners again at the gold line. A troll can grab the courier but the last flag is close.
- Changed and checked: Replaced the repeat key throw with the guarded retrieval and cut the drum. Rechecked the launch and hold with two and seven. Its second throw is now airlift, with teams in the mix.

### weather-warning
- Best moment: The wind dies and the statues sprint.
- At 2 and 7: One shields one or a leader shields six. Everyone huddles and freezes.
- Review: Last gusts repeat the opener. Bring back the crate as shelter.
- As a player: Two can shelter in line, then have to cross spikes. Seven can see a row of grey statues as the gust arrives. The pack works until the last stretch, when the crate becomes the only way to make progress.
- Changed and checked: Cut the long human wind shadow and brought back stormCrate. The held-right probe needed at least five actual pushers.

### shotgun
- Best moment: A sun passenger shields a moving bus.
- At 2 and 7: Sun leads moon. Four suns protect three moons. All steer the chase.
- Review: Small groups get 50 seconds for 12 of riding. Large groups need boarding time.
- As a player: Two practise leading before steering under the beam. Seven have time to argue over the front seat. The umbrella swaps the roles, then the chase makes a slow boarding call dangerous. Riding means a lot of still time even while moving.
- Changed and checked: Scaled chase speed to party size and kept the flag before boarding. Seven have 60s for 32s of bot travel.

### bomb-squad
- Best moment: A fuse keeps running through the freeze.
- At 2 and 7: Both or all seven navigate by light, flip, share a code and pass under observation.
- Review: Strong reversal of the freeze rule. Keep.
- As a player: At two the bright circle shrinks around the runner who falls behind. The tower breaks up the sprint before the eye and symbols compete for attention. Seven get more light but have to watch the arrows while the fuse runs through the freeze.
- Changed and checked: Backlit the eye and code, lengthened both runs and gave the watched fuse 2.6s. Checked actual passes on both courses. Tried steps and gaps in the watched leg: five layouts, and each left at least one group size stuck, because the eye freezes the line on both sides of an obstacle while the fuse runs. Kept that leg flat. The eye is its obstacle. The first leg already has steps and a gap.

### musical-chairs
- Best moment: The secret changes hands with the controls.
- At 2 and 7: Both or 4/3 follow badges and redistribute at scales and hoist. All copy the dancer.
- Review: Gong duplicates Identity Crisis.
- As a player: At two I expect to trade walls, then suddenly have the other job. Seven can recognise the countdown before splitting for the scales and hoist. The final secret dance is the best reason to find my badge quickly.
- Changed and checked: Removed the extra gong. Confirmed that the host routes clues by current controller and sends an update on swap.

### eclipse
- Best moment: Lights vanish down the sieve in two waves.
- At 2 and 7: One pair or four suns and three moons descend, climb, cover and carry.
- Review: Darkness alone reprises Better Halves. Give the final pair crossing a stop signal.
- As a player: Two lights split as one partner falls through the sieve. At seven the ladders break up the pool of light, then the beam demands pairs again. I would call the last stop for my passenger because the open eye is much easier to see than the edge.
- Changed and checked: Added the watched carry and lit eye. Rechecked the shortened ladder sequence at both sizes.

### parallel-lives
- Best moment: Passing a bomb through a dimension boundary.
- At 2 and 7: One or 4/3 per world dance, freeze, tackle different obstacles, double up and take personal jumps.
- Review: Strong distinct split demands. Short bomb can be carried straight through.
- As a player: A pair trades the fuse between screens and the next call is a dance move. At seven it takes a moment to find the other possible catchers. Both halves freeze, then solve different routes and finally have to count fourteen bodies. Another queue after that felt like a restart.
- Changed and checked: Lengthened the shared relay and cut the repeat personal jumps. Seven now finish in 108s instead of 149s. The shared bomb route has a step up, a gap and a step down instead of 62 flat tiles. All sizes finish, no deaths.

### graduation
- Best moment: The graduation door lies, then the class has to pose together.
- At 2 and 7: One pair or three plus a spare, then 4/3 split, record, ride and launch together.
- Review: Too much repeated terrain and a third bomb in the act. Preserve the fake finish and huge launch.
- As a player: Two carry, climb, trade a code and rescue each other before the door lies. At seven the class photo is a rare moment to see everyone together again. One last steering argument and then the tallest launch feels like a sendoff.
- Changed and checked: Cut a third bomb in the act and shortened the ride. The photo gate now rescues latecomers. Checked the large-party split and the last jump.


## Mechanics and engine

1. In Whispers and Two Places, walk up to the first lock. Later inactive locks deleted each clue every tick, and an empty secret floor cleared them too. Bots read the answer directly. The world now clears clues once before updates and active rooms publish them. The dance passes the clue immediately on a correct move. Whispers gives everyone a symbol. The active clues test failed before and passed after, including leaving the zone and reaching the secret floor.
2. Push past the crate plate in Heave Ho. The gate closed again and a divided group could lack the strength to reverse the push. The plate now latches like the shield plate. The full crew overshoot test failed before and passed after.

3. The first draft counted distinct carriers at the exit. Removed that draft when the brief changed. Ember now locks out previous carriers, rotates through present players, and waits half a second between handoffs. Gold arrows show available catchers. The route and fuse force passes. A shoulder-to-shoulder running line cleared all six sizes of Hot Potato, Bomb Squad and Parallel Lives. The last hazards come after the first turns.
4. Graduation at six and seven split the class behind the echo door. Added a latched rescue pad on the far side of standIn. The late-arrivals test holds it open through another recording cycle. All three echo levels cleared without manual resets.
5. A solo light extends 95 pixels and the eye hangs 318 above the floor. The darkness mask now leaves a halo over the eye and timer. Map export reads the drawn canvas directly and skips padding rows without ground. Previously a lobby could leak through empty map images.
6. Stone Cold ends with watched stones. Bots hold their stone action through freezes. Eclipse ends with a watched carry. Both combinations passed at sizes 2-7 in the lab.
7. Added `airlift` in `rooms/throws.ts`: the far pad wants half the group, and nobody can throw themselves. Used in Yeet and Air Mail.
8. Added `tests/sheet.ts`: eight moments of a level on the real screen, in one picture.
9. (Titles after a level: since removed.)
10. Added footsteps and fuller jump, landing, shove, grab, throw and stone sounds, and turned everything up. The host page says so while the browser is keeping it silent.
11. On the keyboard, WASD can pick a reaction with 1 to 6. S still goes through them.

## Nobody coasts

What each room asks for, read from the built rooms. "Acting" means doing something on purpose, and holding a plate is listed apart.

| Room | 2 players | 4 players | 7 players |
| --- | --- | --- | --- |
| `gong`, `drumLedge`, `flipBridge`, `flipDrop`, `headwind` | 2 | 4 | 7 |
| `danceFloor`, and being aboard `lift`, `ferry` or the big guy | 2 | 4 | 7 |
| `codeLock` | each owner taps for their own step | same | same, with at least one step each |
| `statues` with the beam | 2 | 4 | 7 turn to stone |
| `relay`, `trustBridge` | 1 holds, 1 crosses | 2 and 2 | 4 and 3, or 3 and 4 |
| `teamWalls`, `sieve` | 1 and 1 | 2 and 2 | 4 suns, 3 moons |
| `scales` | 1, 1 | 1, 2, 1 | 2, 4, 1 |
| `hoist` | 1 up, 1 down | 2 and 2 | 4 and 3 |
| `airlift` | 1 thrown | 2 thrown | 3 thrown, 1 thrower, 3 watch |
| `crateButton` | 2 push | 4 push | 6 push |
| `crateStep`, `stormCrate` | 2 push | 3 push | 5 push |
| `crateShield` | 1 pushes | 2 push | 4 push, the rest must stay in cover |
| `overbooked` | 2 plus copies | 4 plus copies | 7 plus copies |
| `throwGap`, `throwForKey` | 2 | 2, the rest hold | 2, the thrower and five others hold |
| `keyShelf` | 2 | 3 build, 1 holds | 5 build, 2 hold |
| `towerWallRoom({ max: 1 })` | 2 | 2, the rest hold | 2, the rest hold |
| `guardedKey` | 1 fetches, 1 holds | 1 and 3 | 1 and 6 |
| `ration` | 1 or more jump | 1 or more jump | 1 or more jump, all must fit on the plates |

`tests/game/coast.test.ts` also puts two bots in charge of five people who only walk right, in 51 rooms. It fails if they get through without the five. That is one strategy, not proof against every one.

The weak rows are the last five. They stay because each is short, is a first lesson or a punchline, and is followed by a room that needs everyone.

## Leads

- **Overused rooms: confirmed.** Drums 15 to 10, gongs 12 to 5. Rifts 17 to 16: they wrap different rooms, so they do not feel alike.
- **Barely used rooms: partly.** `ferry`, `stormCrate` and `guardedKey` got a second use. `belt`, `crumbles`, `crateStep` and `seesaw` are one-off jokes or lessons and work as that.
- **One idea made longer: confirmed.** Big Guy went from three rides to two, with beams in the second. Stone Cold ends under the eye. Hot Potato keeps three legs, each asking something different.
- **The last act is a remix: partly.** Eclipse now ends with carrying partners while an eye watches in the dark. Graduation dropped its third bomb: 142s with seven instead of 179s.
- **More players means more waiting: partly.** Stand On Me with seven went from 60s to 38s, Big Guy from 70s to 51s, Two Places from 126s to 110s. Some lining up remains with seven.
- **Chases too gentle: rejected.** They give roughly 1.6 to 3.3 times what bots need. Whispers gives up to 5.4 times, on purpose: people have to talk.
- **"Nobody can finish alone" is thinly tested: confirmed.** Added the two-leader test and direct tests for the rules that matter.
- **Bots die in places: fixed or gone.** The final run had no level with three or more deaths.
- **No phone: fine.** Clues, codes and secret moves also show over each head on the big screen. A group sharing one screen can read each other's, so phones keep secrets better.

## Considered and left alone

- **Making everybody hold the bomb before the wall opens.** It turns a scramble into a checklist.
- **A different jumper for each hurdle in `ration`.** People are solid, so changing places costs a jump. `oneEach` already does turns.
- **Obstacles in the watched bomb run.** See Bomb Squad.
- **Fewer rifts.** Each one is set up differently.
- **Crates needing every last person.** One goofing off would stall six.

## Needs real people

- Does a group of seven understand "no repeats" on the bomb within one or two explosions?
- Is Whispers fun or stressful when people really talk over each other?
- Does finding a partner in Bodyguard feel like teamwork or like queueing at six and seven?
- Is throwing a friend by accident funny for the whole of Yeet?
- Are two drums in a row in On Three a satisfying repeat, or one too many?

Everything here was judged from bots, pictures and code. Nobody has played this version with people yet.

## Final checks

Run on the final code:

- `npx tsc --noEmit`: clean.
- `npx vitest run`: 482 of 482 passed, 10 files.
- `bash tests/game/all.sh`: every room and level at 2 to 7 players, nothing stuck, reset or crashed.
- `npm run build`: built.
- `npx tsx tests/party.ts`: a host page and three phone pages joined, played, lost a phone and carried on.
- Screens: all 39 levels were photographed at 7 and at 2 players. All of the 7-player set was looked at, and 18 levels of the 2-player set. The levels changed after that were checked by bots, and On Three and Hot Potato were photographed again.
