import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { NO_INPUT } from '../../src/game/core/input.ts';
import { Ember } from '../../src/game/entities/ember.ts';
import { Box } from '../../src/game/entities/box.ts';
import { Watcher } from '../../src/game/entities/watcher.ts';
import { World } from '../../src/game/core/world.ts';
import { solverFor } from '../../src/game/rooms/index.ts';
import { fixture } from './lab.ts';

// Probe the room before the checkpoint or exit. Five held-right controllers
// cannot brake on a target, jump, use an ability, call a rune or dance.
// A blocked script is only evidence for this strategy. Test critical rules
// directly in mechanics.test.ts as well.
function coast(name: string) {
  const def = fixture(name);
  const w = new World(def, 7), crew = new BotCrew(w, solverFor(def, 7));
  const end = w.level.marks['2/flag'] ?? w.level.marks['2/door'];
  const walk = { ...NO_INPUT, right: true };
  for (const p of w.players.slice(0, 5)) p.react = () => {};
  // Even with just two drivers, these rooms must still use the other bodies.
  const box = w.entities.find(e => e instanceof Box);
  const eye = w.entities.find(e => e instanceof Watcher);
  const bomb = w.entities.find(e => e instanceof Ember);
  let pushers = 0, froze = false;
  for (let i = 0; i < 60 * 40; i++) {
    const inputs = crew.inputs();
    inputs.fill(walk, 0, 5);
    w.step(inputs);
    pushers = Math.max(pushers, box?.pushers ?? 0);
    froze ||= !!eye?.active;
    if (w.lastDeath) return false;
    if (w.players.every(p => p.exited || p.body.cx >= end - 36)) {
      // Deliberate exceptions. A jam can stop a whole line under the eye.
      // Pushing and touch passes all work with horizontal input alone.
      if (name === 'stormCrate') return pushers < 5;
      if (name === 'watchedFlat' || name === 'tiptoeFreeze') return !froze;
      if (name === 'comboWatchedBomb') return !froze || !bomb?.state.done || bomb.passes < 4;
      return true;
    }
  }
  return false;
}

describe('two leaders and five passengers', () => {
  it('can cross open ground', () => expect(coast('walk')).toBe(true));
  const names = [
    'relay', 'latchedRelay', 'trustBridge', 'seesaw',
    'tower1', 'tower2', 'keyShelf', 'throwGap', 'throwForKey', 'airlift', 'guardedKey',
    'crateStep', 'crateButton', 'crateShield', 'gong', 'drum5', 'flipTower', 'flipBridge',
    'flipDrop', 'piggyback', 'bodyguard', 'umbrella', 'scales', 'hoist',
    'headwind', 'stormCrate', 'statuesBeam', 'statuesWind', 'stones', 'bigGuyWalls',
    'bigGuyEscort', 'bombRelay', 'dance', 'danceSecret', 'codeLock', 'watchedFlat',
    'ration', 'oneEach', 'standIn', 'shoulders', 'overbooked', 'riftGates', 'riftMirage',
    'riftCode', 'sharedRelay', 'comboWatchedBomb', 'redCarpet', 'airlock',
    'skylight', 'standingRoom', 'curbService', 'goodBoy', 'airTraffic', 'popTheLid', 'splitTheSky',
    'movingDay', 'walkTheDog', 'skyHook',
    'doorstop', 'hotSeat', 'badDog', 'chompCorridor', 'theVault',
    'seesawCrate', 'skyLeapfrog', 'skyAlleyOop', 'topDog', 'cloudNine',
    'tiptoeTrap', 'shieldSpring', 'dropTheBass', 'wrongLever', 'doubleCross',
    'skipThePond', 'doggyBounce', 'alleyOop', 'vipBooth', 'slingshotSquad', 'bucketBrigade',
    'bungeeBounce', 'wreckingBall', 'hookLineLevi', 'pitShot', 'winchVault',
    'hotGrate', 'chompPass', 'hotBounce', 'carryOn',
    'sinkAndSpring', 'ringAndRun', 'quietPush', 'sitLeviSit', 'courtClearance',
    'glassHouse', 'bodyShop', 'hotAirmail', 'ejectorSeat', 'panicButtons', 'crashTheParty',
    'fireBrigade', 'skyServe', 'dogWash', 'fullWardrobe',
    'heavyBalance', 'floorCrack', 'roofRunners', 'chiliCannon', 'grandBuffet',
    'tiptoeToggle', 'trampolineFlip', 'flipFlue', 'doggyDrop', 'flipGauntlet',
    'windbreak', 'boomerang', 'foxhole', 'windShift', 'jetstream',
    'safariBus', 'flipEscalator', 'giantDoorstop', 'shieldConvoy', 'galeConvoy',
    'tiptoeFreeze', 'sitStay', 'sinkingFeeling', 'skyFreeze',
    'pennyPincher', 'freeBounce', 'flipTheBill', 'redLightFan',
    'splitDecision', 'lunarLaunch', 'solarFlare', 'headSwap', 'totalEclipse',
    'thinIce', 'exactFare', 'dogScales', 'dogHoist',
    'pinballDrop', 'bankShot', 'twinChutes', 'pinballAlley', 'terminalVelocity',
    'crossfire', 'armoredConvoy', 'rearguardDetail', 'changingOfTheGuard',
    'eclipseChimney', 'bounceAndSink', 'moonbrellaSkywalk', 'doghouseScales', 'falseSummit',
    'flipCode', 'whisperBridge', 'silentDisco', 'dontOpenThat', 'emergencyBroadcast',
    'twinPistons', 'portalCrate', 'silentKennel', 'portalDunk', 'blindTailwind',
    'doubleBooked', 'ghostUmbrella', 'againstTheTape', 'ghostElevator', 'partyOfNine', 'phantomBounce',
    'silentDraft', 'ghostBounce', 'vaultCode', 'ghostRelay', 'heistConvoy',
    'phantomSteps', 'hotlineCode', 'kennelShift', 'paradoxVault', 'curtainCall',
    'divingBell', 'turretCart', 'totemKennel', 'goingUnder', 'lastStand',
    'dontWakeTheDog', 'spotlightPatrol', 'magpieBlackout', 'phantomLanterns', 'stormLantern', 'redEyeGallery',
    'plumbBob', 'galeDog', 'silentFan', 'ghostWinch', 'echoJetstream', 'flipTrapeze',
    'expressLane', 'carpoolLane', 'crossingGuard', 'mergeAhead', 'gridlockEscape',
    'ghostMail', 'airSort', 'returnToSender', 'safetyNet', 'expressPost',
    'dropAnchor', 'windVane', 'stormCellar', 'eyeOfTheStorm', 'blackoutGale',
    'shotgunCrossfire', 'fireDrill', 'doubleDecker', 'tollPlaza', 'shotgunFinale',
    'lunarRelay', 'blackIce', 'pinballRelay', 'riftBombVault', 'blackoutDefusal',
    'musicalThinIce', 'hotSeats', 'seatStealer', 'lunarLounge', 'lastCall',
    'umbraLeap', 'starlightRicochet', 'eclipsePhalanx', 'midnightKennels', 'eclipseFinale',
    'stoneAnvil', 'hotRift', 'riftCodeVault', 'lunarPinball', 'ghostShift',
    'zeroGPinball', 'blackIceEye', 'lunarExpress', 'leviBoss', 'gradCeremony',
  ];
  // Not here: teamWalls, sieve, and gradFakeout (pure comedy fakeout room). Each side has to open the way for the other, but walking on is all it takes.
  it.each(names)('%s blocks or requires the passengers to contribute', name => expect(coast(name)).toBe(false), 15000);
});
