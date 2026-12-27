> Written by Astra 6.3 (low) from [improve-level.md](../improve-level.md). A, C and D are built, in `src/game/levels/baby-steps.ts`, with the fixes below. The pit ended up 6 tiles deep with two steps.
>
> **Checked against the code afterwards:**
> - **A, The Last Passenger:** works for 2 to 7. With an odd group, exactly one person has to come back.
> - **B, Throw Me Back:** broken as written. Throw one person over while somebody holds A, and they walk straight through the exit to the release. Nobody needs B, the bridge or a throw back.
> - **C, The Practice Pit:** a far bank 1.4 tiles higher shortens a throw from about 6.8 tiles to about 5.9, so it no longer clears 6.6. Instead make both banks 3.2 above the floor, with a 1.5 wide, 1.8 high step at the left to climb back out.
> - **D, You First:** the sums are right (0.75 s to run, 0.44 s to close). It is the relay we have, with more distance.

# Baby Steps — Nobody gets left behind

The first level should get somebody shouting “Wait, come back for me!” within the first minute. Then somebody should actually have to go back.

The biggest missed opportunity is **carrying somebody without immediately throwing them**. The game already has two ways to travel together, but Baby Steps only gives one of them a purpose.

## 1. What is wrong now

| Current room | Verdict | Why |
|---|---|---|
| Start | Keep | Give everybody room to find their character. |
| Two steps and a gap | Change | Teach movement, then get to the first cooperative discovery sooner. |
| Grump, gap, spikes, perch | Shorten | Seven beginners can die repeatedly before discovering what makes this game special. |
| Throw gap | Change | Excellent discovery. Give people a harmless first attempt. |
| Breather | Keep | Good place to experiment with throwing friends. |
| Spikes | Cut | Just did these. |
| Latched relay | Change | The first group has a job. The second mostly walks right. |
| Ledge, perch, wide gap | Shorten | Keep the Grump on the ledge. Lose the repeated jumps. |
| Throw gap with gong | Cut | Introduces synchronized jumping before its dedicated level. |
| Ordinary relay | Replace | Nearly the same answer as before, with less forgiveness. |
| Exit | Keep | Everybody getting through should feel earned. |

Keep checkpoints immediately around the harder puzzles.

## 2. The idea of the level

**A friend can be your passenger, your projectile, or the person who comes back to rescue you.**

## 3. Four puzzles, best first

### A. The Last Passenger

**Carry each other through a doorway that only admits pairs, then send somebody back for whoever is left.**

```text
             ♡ ♡
             ┌──┐
             │  │
_____________│  │_____________
   7 tiles    1     7 tiles
```

The doorway has two little character silhouettes, one sitting on the other's head. Walking into it alone makes the lower silhouette light up. Picking somebody up lights both and opens it.

This is the one new object I would build. A **piggyback door**. It admits a carrier and their passenger together, in either direction. It closes between pairs.

No written instructions. Let the first person discover it by accidentally grabbing whoever is blocking them.

| Players | What happens |
|---|---|
| 2 | One picks up the other and walks through. |
| 4 | Two pairs. They will probably disagree about who gets carried. |
| 7 | Three pairs get through. One person is stranded. Somebody has to arrange a return trip. |

There's an important catch. If the door requires pairs **both ways**, an odd group can never finish. Every crossing changes the population by two.

**That's the interesting bit. Give the door a little ordinary return hatch.** A single person can walk back from right to left. The hatch has a painted left arrow and a one-way flap.

Now the seventh person is the punchline. Everybody thinks they're done until the camera stops moving.

The stranded player can also be the loudest person in the group, frantically demanding a taxi.

**Breaking it.** A seven-person stack is 6.3 tiles tall. A normal jump reaches 2.5 tiles. Neither matters with a full-height frame and a 2.1-tile passage. Check the actual carry relationship at the crossing, so a thrown player or somebody standing on a head cannot slip through. Admit the pair as one transaction to prevent escape mashing from trapping somebody inside.

**Build from** `relay`, `gate`, `Mover` and the existing grab relationship. The piggyback door and its return flap are the new reusable entity.

**Later payoff.** Put a piggyback door before a hazard that requires jumping. People must decide where to put their passenger down. Later still, put one in a chase so the return journey has consequences.

---

### B. Throw Me Back

**Throw somebody across a hole, then have them throw a different friend back to operate the original side.**

This is the finale.

```text
  near pad       pit            far pad     exit
    [ A ]     |       |          [ B ]       ║
______________|       |______________________║
     6          6.6            7
```

A bridge is tucked into the near bank. The far button extends it. The near button opens the exit. Neither button initially stays down.

The first discovery is familiar. Throw somebody across to extend the bridge.

The surprise comes when everybody runs across and the exit shuts behind the person who abandoned the near button.

A little matching pad just beyond the exit permanently opens everything. Somebody must get through and take over.

| Players | What happens |
|---|---|
| 2 | One throws. The flyer holds B. The thrower holds A. B's holder leaves for the exit while the bridge retracts, then permanently releases both mechanisms. |
| 4 | One holds A, one throws, one flies to B, one crosses and takes over beyond the exit. |
| 7 | Two hold A, two operate the launch, two cross immediately, one takes the release. Let the group choose who changes jobs. |

The fun comes from the recovery. If everybody has already crossed and forgotten A, somebody on the far bank can throw a volunteer back. They can also cooperate to send someone back over the bridge. Both answers should work.

The first time somebody gets hurled backwards against their wishes should be memorable.

**Last person.** The release beyond the exit permanently extends the bridge and opens the gate. Both original holders can walk home.

**Breaking it.** The 6.6-tile pit beats a roughly four-tile flat jump. A high tower might produce an alternative crossing. That's fine. It still cannot operate the two separated controls. Use a full-height gate. Keep the far pad at least three tiles from the gate so a lone player cannot operate both sides.

At seven, the whole interaction fits within approximately 20 tiles. Keep the release immediately beyond the gate.

**Build from** `throwGap`, `trustBridge`, `relay`, two ordinary buttons, a latched release, a bridge and a gate. No new entity.

Bridge opens on `B | release`. Gate opens on `A | release`. The far side must have solid ground all the way from B to the release.

**Later payoff.** In Hold the Door, remove the permanent release and make the group organize a genuine handover.

---

### C. The Practice Pit

**Throw a friend over a hole that looks impossible, with a safe way to recover from a bad throw.**

```text
                           [button]
__________                 __________
          |               |
          |_______________|
              6.6 wide
              1.8 deep
```

Keep the classic throw gap silhouette. Change the bottom.

A failed first throw lands somebody in a shallow, harmless depression. They can jump back onto the starting bank. The far side needs an overhang or a higher retaining wall so they cannot simply jump out forwards.

The clue is that the first ordinary jump lands embarrassingly short. Now everybody is standing at the edge, facing each other, with an Action button they haven't needed yet.

| Players | What happens |
|---|---|
| 2 | Experiment with picking up and throwing. |
| 4 | Two attempt the crossing while the others retrieve failed volunteers or try their own throws. |
| 7 | Multiple pairs can experiment. The crowd itself creates trouble. |

A bad throw should produce a little pile of friends in the bottom. Someone will inevitably throw the next person directly onto them.

**Last person.** The far button permanently extends the bridge.

**Breaking it.** Make the far bank 3.2 tiles above the pit floor and the near bank 1.8 above it. A solo jump from the bottom cannot clear 3.2. Two people can use a head for an extra 0.9 and potentially escape together. Accept that answer. It's an excellent accidental preview of level two.

The raised far bank changes throw clearance, so prototype the lip and landing before settling its height. A recessed forward wall is another option if the ordinary throw becomes too fussy.

**Build from** `throwGap`, terrain blocks, `Button` and `Mover`. Add a safe-bottom variant. Ensure the extending bridge cannot trap somebody underneath it. Give the pit a permanent escape back to the left.

**Later payoff.** The finale removes the safety floor and makes the flyer responsible for everybody else.

---

### D. You First

**Hold the door for somebody, then discover that they have to let you through too.**

```text
      [ A ]          ║          [ B ]
_____________________║_________________
       5 tiles       ║       5 tiles
```

Use the existing latched relay with a more deliberate introduction.

Place the first button directly on the walking route. The door opens as the leader steps onto it and closes as they approach it. Put enough distance between the button and door that this happens very visibly.

The second button should be visible through the bars, with the same shape and colour.

| Players | What happens |
|---|---|
| 2 | One stays. The other crosses and presses B. |
| 4 | Two keep the door open while two cross. |
| 7 | Four hold, three cross. The group has to physically untangle itself. |

Someone will pick up a person standing on the button and accidentally shut the door on their friends. Make the gate harmless so this is a joke.

**Last person.** B latches permanently.

**Breaking it.** A runner travels 6.625 tiles per second. With five tiles between the pad and gate, the journey takes about 0.75 seconds. The standard gate closes in roughly 0.44 seconds. Leave no linger on A. The full-height frame prevents jumping or throwing over it.

Stacking on the button is allowed. It costs actual people who could otherwise be crossing.

**Build from** `relay({ latch: true })` with fixed minimum spacing and generous gathering space. No new object.

**Later payoff.** The finale separates the controls with a pit and makes abandoning either one consequential.

## 4. The new level, start to finish

| Order | Room | What it adds |
|---|---|---|
| 1 | Start, two low steps, 2.5-tile gap | Find yourself. Learn to move. |
| 2 | You First | First conversation. Somebody has to stop running. |
| 3 | Checkpoint | |
| 4 | Grump, small gap | First danger. Learn to jump over something moving. |
| 5 | Checkpoint | |
| 6 | The Practice Pit | Discover throwing without repeated deaths. |
| 7 | Checkpoint and breather | Time to throw friends backwards. |
| 8 | The Last Passenger | Discover carrying, pairing and returning. |
| 9 | Checkpoint | |
| 10 | Ledge Grump, spikes, wide gap | A short burst of chaos using familiar dangers. |
| 11 | Checkpoint | |
| 12 | Throw Me Back | Combine throwing, holding and rescuing. |
| 13 | Checkpoint and exit | Everybody gets home. |

I'd keep the existing control hint. It explains the button without explaining any puzzle.

The first cooperative decision should arrive before the first Grump. That's the most important pacing change.

## 5. What the next levels should change

- **Stand On Me.** Keep human stairs completely intact. Discovering an occasional head-assisted shortcut in Baby Steps makes this level more satisfying.
- **On Three.** Let this be the first appearance of the gong. Its opening suddenly has a real discovery again.
- **Heave Ho.** Leave the crates and basketball alone. They already provide a good change of vocabulary.

There's also a discrepancy worth fixing in the design documentation. The current grab code rejects somebody who is already carrying another player. Nested carrying cannot be assumed to work.

## 6. What I am least sure of

The return hatch is the first thing I'd prototype. The odd-player problem is genuinely interesting, but only if people understand that returning alone is possible.

Test with **three, then seven, then two** completely new players.

Watch for three things:

- Does somebody discover carrying without being told?
- When the odd player is stranded, does somebody voluntarily come back?
- In the finale, does the group start naming jobs before attempting the crossing?

If the third thing happens, the level has done its job.

**My strongest recommendation is to build The Last Passenger first.** It gives carrying a purpose, creates a different experience with odd-sized groups, and makes the person who normally races ahead responsible for going back to help.

This is a design proposal as requested by the guide. No files were changed, and the proposed geometry still needs playtesting.