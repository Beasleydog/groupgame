import type { RoomLevel } from '../rooms/room.ts';
import { babySteps } from './01-baby-steps.ts';
import { standOnMe } from './02-stand-on-me.ts';
import { heaveHo } from './03-heave-ho.ts';
import { holdTheDoor } from './04-hold-the-door.ts';
import { goingUp } from './05-going-up.ts';
import { trustIssues } from './06-trust-issues.ts';
import { yeet } from './07-yeet.ts';
import { chainGang } from './08-chain-gang.ts';
import { nope } from './09-nope.ts';
import { identityCrisis } from './10-identity-crisis.ts';

/** Play order. To add a level, write its file and put it in this list; the tests pick it up. */
export const LEVELS: RoomLevel[] = [
  babySteps, standOnMe, heaveHo, holdTheDoor, goingUp, trustIssues, yeet, chainGang, nope, identityCrisis,
];
export { lobby } from './lobby.ts';
