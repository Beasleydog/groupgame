import { babySteps } from './baby-steps.ts';
import { babySteps2 } from './baby-steps-2.ts';
import { standOnMe } from './stand-on-me.ts';
import { onThree } from './on-three.ts';
import { heaveHo } from './heave-ho.ts';
import { holdTheDoor } from './hold-the-door.ts';
import { goingUp } from './going-up.ts';
import { trustIssues } from './trust-issues.ts';
import { yeet } from './yeet.ts';
import { chainGang } from './chain-gang.ts';
import { hotPotatoLevel } from './hot-potato.ts';
import { nope } from './nope.ts';
import { identityCrisis } from './identity-crisis.ts';
import { snackTime } from './snack-time.ts';
import { hatShop } from './hat-shop.ts';
import { flipOut } from './flip-out.ts';
import { blowingOver } from './blowing-over.ts';
import { bigGuyLevel } from './big-guy.ts';
import { nobodyMove } from './nobody-move.ts';
import { jumpBudget } from './jump-budget.ts';
import { sunAndMoon } from './sun-and-moon.ts';
import { deadWeight } from './dead-weight.ts';
import { longWayDown } from './long-way-down.ts';
import { bodyguardLevel } from './bodyguard.ts';
import { theClimb } from './the-climb.ts';
import { whispers } from './whispers.ts';
import { otherSide } from './other-side.ts';
import { secondTake } from './second-take.ts';
import { togetherApart } from './together-apart.ts';
import { twoPlaces } from './two-places.ts';
import { stoneCold } from './stone-cold.ts';
import { lightsOut } from './lights-out.ts';
import { tiedUp } from './tied-up.ts';
import { rushHour } from './rush-hour.ts';
import { airMail } from './air-mail.ts';
import { weatherWarning } from './weather-warning.ts';
import { shotgun } from './shotgun.ts';
import { bombSquad } from './bomb-squad.ts';
import { musicalChairs } from './musical-chairs.ts';
import { eclipse } from './eclipse.ts';
import { parallelLives } from './parallel-lives.ts';
import { graduation } from './graduation.ts';
import type { RoomLevel } from '../rooms/index.ts';

/** The campaign. Each act teaches its own tricks, then asks for them on top of everything before. */
export const ACTS: { name: string; levels: RoomLevel[] }[] = [
  { name: 'First Steps', levels: [babySteps, standOnMe, onThree, heaveHo, holdTheDoor, goingUp] },
  { name: 'Bad Ideas', levels: [trustIssues, yeet, chainGang, hotPotatoLevel, nope, identityCrisis] },
  { name: 'Dress Up', levels: [hatShop, snackTime] },
  { name: 'As One', levels: [flipOut, blowingOver, bigGuyLevel, nobodyMove, jumpBudget] },
  { name: 'Better Halves', levels: [sunAndMoon, deadWeight, longWayDown, bodyguardLevel, theClimb] },
  { name: 'Elsewhere', levels: [whispers, otherSide, secondTake, togetherApart, twoPlaces] },
  { name: 'All At Once', levels: [stoneCold, lightsOut, tiedUp, rushHour, airMail, weatherWarning, shotgun] },
  { name: 'Finals', levels: [bombSquad, musicalChairs, eclipse, parallelLives, graduation] },
];

/** Other versions of levels, to compare with the real ones before one of them goes. `<id>-v2` is listed after `<id>` when watching bots, and on /host?v2. */
export const DRAFTS: RoomLevel[] = [babySteps2];
export const isDraft = (l: RoomLevel) => DRAFTS.includes(l);

/** Play order. To add a level, write its file and put it in an act; the tests pick it up from here. */
export const LEVELS: RoomLevel[] = ACTS.flatMap((a) => a.levels);
export { lobby } from './lobby.ts';
