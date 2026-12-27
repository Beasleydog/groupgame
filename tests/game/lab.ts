/** Every room on its own, between a start and an exit: npx tsx tests/game/lab.ts [name-part] [n]. */
import { World } from '../../src/game/core/world.ts';
import { run } from '../../src/game/bots/play.ts';
import * as R from '../../src/game/rooms/index.ts';
import { nest } from '../../src/game/rooms/room.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import type { AbilityId } from '../../src/game/abilities/index.ts';

const { terrain, blocked, mirages, splitCode, shared, apiece } = R;
export const ROOMS: Record<string, { room: (n: number) => R.Room; ability?: AbilityId }> = {
  walk: { room: () => terrain(b => b.flat(10)) },
  grumps: { room: () => R.grumps({ count: 3 }) },
  bully: { room: () => R.bully() },
  shyGhost: { room: () => R.shyGhost() },
  magpie: { room: () => nest([R.hat('fire', 0), R.magpie(), R.thicket()]) },
  blaze: { room: () => nest([R.hat('water', 0), R.blaze()]) },
  steamLift: { room: () => nest([R.hat('fire', 0), R.hat('water', 1), R.steamLift()]) },
  ballShot: { room: () => nest([R.hat('wind', 0), R.ballShot()]) },
  liveWireSpare: { room: () => nest([R.hat('spark', 0), R.liveWire({ spare: 'water' })]) },
  liveWire: { room: () => nest([R.hat('water', 1), R.hat('spark', 0), R.liveWire()]) },
  jellyLedge: { room: () => R.jellyLedge() },
  relay: { room: () => R.relay() },
  latchedRelay: { room: () => R.relay({ latch: true }) },
  trustBridge: { room: () => R.trustBridge() },
  seesaw: { room: () => R.seesaw() },
  tower1: { room: () => R.towerWallRoom({ max: 1 }) },
  tower2: { room: () => R.towerWallRoom({ max: 2 }) },
  keyShelf: { room: () => R.keyShelf() },
  humanStairs: { room: () => R.humanStairs() },
  stairsToss: { room: () => R.humanStairs({ toss: true }) },
  stairsBush: { room: () => nest([R.hat('fire', 0), R.humanStairs({ bush: true })]) },
  stairsTossBush: { room: () => nest([R.hat('fire', 0), R.humanStairs({ toss: true, bush: true })]) },
  bellWell: { room: () => R.bellWell() },
  bellWellWind: { room: () => nest([R.hat('fire', 0), R.thicket(), R.bellWell()]) },
  stairsSwapped: { room: () => R.swapped([R.humanStairs()]) },
  stairsWatched: { room: () => R.watched([R.humanStairs()]) },
  stairsShelled: { room: () => R.shelled([R.humanStairs()]) },
  stairsChase: { room: () => R.chase([terrain((b) => b.flat(6)), R.humanStairs()], { speed: () => 40 }) },
  throwGap: { room: () => R.throwGap() },
  throwGong: { room: () => R.throwGap({ far: 'gong' }) },
  throwBush: { room: () => nest([R.hat('fire', 0), R.throwGap({ far: 'bush' })]) },
  airlift: { room: () => R.airlift() },
  throwForKey: { room: () => R.throwForKey() },
  guardedKey: { room: () => R.guardedKey() },
  crateStep: { room: () => R.crateStep() },
  crateButton: { room: () => R.crateButton() },
  crateShield: { room: () => R.crateShield() },
  comboWatchedBomb: { room: () => R.watched([R.hotPotato([terrain(b => b.flat(71))], { fuse: 2.6 })]) },
  gong: { room: () => R.gong() },
  drum5: { room: () => R.drumLedge({ up: 5 }) },
  drum14: { room: () => R.drumLedge({ up: 14 }) },
  flipTower: { room: () => R.flipTower({ floors: 5 }) },
  flipBridge: { room: () => R.flipBridge({ count: 5 }) },
  flipDrop: { room: () => R.flipDrop() },
  teamSteps: { room: () => R.teamSteps() },
  teamWalls: { room: () => R.teamWalls({ count: 3 }) },
  piggyback: { room: () => R.piggyback() },
  bodyguard: { room: () => R.bodyguard({ tiles: 18 }) },
  umbrella: { room: () => R.umbrella({ count: 5 }) },
  scales: { room: () => R.scales() },
  hoist: { room: () => R.hoist() },
  headwind: { room: () => R.headwind({ spikes: true, tiles: 16 }) },
  stormCrate: { room: () => R.stormCrate() },
  statuesBeam: { room: () => R.statues({ tiles: 26 }), ability: 'stone' },
  statuesWind: { room: () => R.statues({ with: 'wind', tiles: 28 }), ability: 'stone' },
  stones1: { room: () => R.steppingStones({ stones: 1 }), ability: 'stone' },
  stones: { room: () => R.steppingStones(), ability: 'stone' },
  sieve2: { room: () => R.sieve({ floors: 2 }) },
  sieve3: { room: () => R.sieve() },
  slalom: { room: () => R.slalom() },
  rungs: { room: () => R.rungs({ count: 7 }) },
  bigGuy: { room: () => R.bigGuy() },
  bigGuyWalls: { room: () => R.bigGuy({ tiles: 28, walls: [4, 12, 20] }) },
  bigGuyBeams: { room: () => R.bigGuy({ tiles: 24, beams: [6, 17] }) },
  bigGuyEscort: { room: () => R.bigGuy({ escort: true }) },
  bombRelay: { room: () => R.hotPotato([terrain((b) => b.flat(14).rise(1).flat(12).rise(-1).flat(13).gap(2).flat(10).spikes(1.4).flat(10))]) },
  bombFlat: { room: () => R.hotPotato([terrain((b) => b.flat(9))]) },
  bombRough: { room: () => R.hotPotato([terrain((b) => b.flat(2).gap(2.4).flat(4).rise(2).flat(4).gap(3).flat(4).spikes(2).flat(5))]) },
  dance: { room: () => R.danceFloor() },
  danceSecret: { room: () => R.danceFloor({ secret: true, rounds: 4 }) },
  sharedDance: { room: () => R.rift([shared(R.danceFloor({ secret: true }))]) },
  codeLock: { room: () => R.codeLock() },
  watchedFlat: { room: () => R.watched([terrain((b) => b.flat(14))], { shut: 2 }) },
  watchedRough: { room: () => R.watched([terrain((b) => b.flat(5).gap(2.4).flat(5).rise(1).flat(5).gap(2.4).flat(4))]) },
  ration: { room: () => R.ration() },
  oneEach: { room: () => R.oneEach() },
  standIn: { room: () => R.standIn() },
  shoulders: { room: () => R.ownShoulders() },
  overbooked: { room: () => R.overbooked() },
  comboWatchedCarry: { room: () => R.watched([R.piggyback({ tiles: 9 })]) },
  comboWatchedStones: { room: () => R.watched([R.steppingStones({ stones: 2 })]), ability: 'stone' },
  comboWatchedCode: { room: () => R.watched([R.codeLock()]) },
  comboWatchedCrate: { room: () => R.watched([R.crateButton()]) },
  comboWatchedScales: { room: () => R.watched([R.scales()]) },
  comboWatchedFlip: { room: () => R.watched([R.flipBridge()]) },
  comboChaseScales: { room: () => R.chase([terrain((b) => b.flat(5)), R.scales()], { speed: () => 75 }) },
  comboChaseCode: { room: () => R.chase([terrain((b) => b.flat(5)), R.codeLock()], { speed: () => 60 }) },
  comboChaseWind: { room: () => R.chase([terrain((b) => b.flat(6)), R.headwind({ tiles: 12 })], { speed: () => 85 }) },
  comboChaseDance: { room: () => R.chase([terrain((b) => b.flat(6)), R.danceFloor({ rounds: 2 })], { speed: () => 80 }) },
  comboChaseGuy: { room: () => R.chase([terrain((b) => b.flat(4)), R.bigGuy({ tiles: 16, walls: [8] })], { speed: () => 60 }) },
  comboSharedScales: { room: () => R.rift([shared(R.scales())]) },
  comboSharedCrate: { room: () => R.rift([shared(R.crateButton())]) },
  comboSharedShoulders: { room: () => R.rift([shared(R.ownShoulders())]) },
  comboSharedBooked: { room: () => R.rift([shared(R.overbooked())]) },
  comboApieceTeam: { room: () => R.rift([apiece(R.flipBridge(), R.headwind({ tiles: 9 }))]) },
  riftGates: { room: () => R.rift([blocked(0, 'gate'), blocked(1, 'gate')]) },
  riftMixed: { room: () => R.rift([blocked(1, 'bridge'), blocked(0, 'spikes'), blocked(1, 'wall')]) },
  riftMirage: { room: () => R.rift([mirages(0), mirages(1, 'uddud')]) },
  sharedFlip: { room: () => R.rift([shared(R.flipBridge())]) },
  sharedTower: { room: () => R.rift([shared(R.flipTower())]) },
  sharedDrum: { room: () => R.rift([shared(R.drumLedge())]) },
  sharedGong: { room: () => R.rift([shared(R.gong())]) },
  sharedWind: { room: () => R.rift([shared(R.headwind())]) },
  sharedGuy: { room: () => R.rift([shared(R.bigGuy({ walls: [8] }))]) },
  sharedRelay: { room: () => R.rift([shared(R.hotPotato([terrain((b) => b.flat(62))]))]) },
  sharedBomb: { room: () => R.rift([shared(R.hotPotato([terrain((b) => b.flat(9))]))]) },
  sharedDrop: { room: () => R.rift([shared(R.flipDrop())]) },
  apieceUp: { room: () => R.rift([apiece(R.drumLedge({ up: 7.2 }), R.flipTower({ floors: 4 }))]) },
  apieceFlat: { room: () => R.rift([apiece(R.headwind({ tiles: 9 }), R.gong())]) },
  sharedStandIn: { room: () => R.rift([shared(R.standIn())]) },
  sharedRation: { room: () => R.rift([shared(R.ration({ hurdles: ['gap', 'wall'] }))]) },
  sharedWatched: { room: () => R.rift([shared(R.watched([terrain((b) => b.flat(9).gap(2.4).flat(4))]))]) },
  ...Object.fromEntries(Object.entries(R.PUZZLES).map(([k, room]) => ['puzzle-' + k, { room }])),
  ...Object.fromEntries(['gap wide', 'spikes perch', 'up down', 'ledge', 'grump grumps', 'popper poppers', 'stomper stompers', 'crumble', 'beam beamgap', 'spitter', 'spitgap', 'belt', 'grump popper stomper spitter gap'].map((k) => ['run-' + k.replaceAll(' ', '-'), { room: () => R.run(k) }])),
  ...Object.fromEntries(Object.entries({
    relay: () => R.relay(), code: () => R.codeLock(), dance: () => R.danceFloor({ rounds: 2 }), scales: () => R.scales(), 
    gong: () => R.gong(), throwGap: () => R.throwGap(), hoist: () => R.hoist(), flip: () => R.flipBridge(), standIn: () => R.standIn(),
    potato: () => R.hotPotato([terrain((b) => b.flat(12).rise(1).flat(8).gap(2).flat(10))]), guy: () => R.bigGuy({ tiles: 16, walls: [10] }), piggyback: () => R.piggyback({ tiles: 9 }), wind: () => R.headwind({ tiles: 9 }), 
  }).map(([k, room]) => ['shelled-' + k, { room: () => R.shelled([room()]),}])),
  redButtons: { room: () => R.redButtons() },
  breather: { room: () => R.breather() },
  hoop: { room: () => R.hoop() },
  hoopLid: { room: () => R.hoop({ lid: 'held' }) },
  hoopSway: { room: () => R.hoop({ sway: true }) },
  hoopLidSway: { room: () => R.hoop({ lid: 'held', sway: true }) },
  hoopJump: { room: () => R.hoop({ lid: 'jump' }) },
  hoopCrate: { room: () => R.hoop({ lid: 'crate' }) },
  hoopEcho: { room: () => R.hoop({ lid: 'echo' }) },
  highHoop: { room: () => R.highHoop() },
  crateWall: { room: () => R.crateWall() },
  tied: { room: () => R.tied([R.terrain((b) => b.gap(2.5).flat(4).rise(1).flat(3))]) },
  headers: { room: () => R.headers({ goals: 2 }) },
  baitDoor: { room: () => R.baitDoor() },
  twoLanes: { room: () => R.twoLanes() },
  twoLanesBeams: { room: () => R.twoLanes({ beams: true, legs: 3 }) },
  cannonDoor: { room: () => R.cannonDoor() },
  patrolled: { room: () => R.patrolled() },
  underFire: { room: () => R.underFire() },
  newPin: { room: () => R.pinGrump() },
  newStopgap: { room: () => R.stopgap() },
  newScaffold: { room: () => R.scaffold() },
  newCannon: { room: (n) => nest([...(n > 2 ? [R.hat('fire', 0)] : []), R.hat('wind', 1), R.cannon()]) },
  newLaunch: { room: () => R.stompLaunch() },
  newBomb: { room: () => R.bombMail() },
  newRear: { room: () => R.rearView() },
  newExpress: { room: () => R.express() },
  newCeiling: { room: () => R.ceilingWalk() },
  newHeavy: { room: () => R.heavyLift() },
  softGap: { room: () => R.throwGap({ soft: true }) },
  farRelay: { room: () => R.relay({ latch: true, away: 5 }) },
  lastPassenger: { room: () => R.lastPassenger() },
  redCarpet: { room: () => R.redCarpet() },
  airlock: { room: () => R.airlock() },
  newMail: { room: () => R.hatMail() },
  riftCode: { room: () => R.rift([splitCode()]) },
};

export function fixture(name: string) {
  const { room, ability = 'grab' } = ROOMS[name];
  const key = ['keyShelf', 'throwForKey', 'guardedKey'].includes(name);
  return R.defineLevel({ id: name, name, hint: '', theme: THEMES.mango, ability, teams: true, rooms: (k) => [R.start(), room(k), ...(key ? [] : [R.checkpoint()]), R.exit({ locked: key })] });
}

export function tryRoom(name: string, n: number, seconds = 200) {
  const def = fixture(name);
  return run(new World(def, n), R.solverFor(def, n), seconds, 75);
}

if (process.argv[1]?.endsWith('lab.ts')) {
  const [part = '', only] = process.argv.slice(2);
  for (const name of Object.keys(ROOMS).filter((k) => k.includes(part))) {
    const notes: string[] = [];
    const cells = (only ? [+only] : [2, 3, 4, 5, 6, 7]).map((n) => {
      try {
        const r = tryRoom(name, n);
        if (!r.won || r.resets) notes.push(`   n=${n} ${r.w.players.map((p) => `${p.exited ? 'out' : `${Math.round(p.body.cx)},${p.body.bottom}`}`).join(' ')} | ${r.log.join(' | ')}${only ? '\n   ' + JSON.stringify(r.w.level.marks) : ''}`);
        return r.won ? `${n}:ok ${r.time.toFixed(0)}s${r.deaths ? ` ${r.deaths}x` : ''}${r.resets ? ` RESET${r.resets}` : ''}` : `${n}:STUCK`;
      } catch (e) { notes.push('   ' + (e as Error).stack?.split('\n').slice(0, 3).join(' ')); return `${n}:CRASH`; }
    });
    console.log(name.padEnd(14), cells.join('  ')); for (const s of notes.slice(0, only ? 9 : 2)) console.log(s);
  }
}
