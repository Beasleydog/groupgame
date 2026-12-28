import type { Bot, Script } from '../bots/bot.ts';
import type { Dim } from '../core/body.ts';
import { TILE } from '../core/constants.ts';
import { Box } from '../entities/box.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { CodeLock, RUNE_W } from '../entities/code-lock.ts';
import { Echo } from '../entities/echo.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { FakeExit } from '../entities/fake-exit.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { Rift } from '../entities/rift.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd, lerpN } from '../level/scale.ts';
import { gate } from './parts.ts';
import type { Stretch } from './rifts.ts';
import type { Ref, Room } from './room.ts';

const away = (n: number) => Math.floor(n / 2);
const side = (n: number, d: Dim) => (d ? away(n) : n - away(n));
const tape = (bot: Bot, r: Ref) => bot.w.entities.find((e): e is Echo => e instanceof Echo && e.props.rec === r('rec'))!;

/**
 * Room 1 — Phantom Steps (Full-Group Echo + Rift):
 * Dim 0 has Rec, a 1.6t perch with a Rift to Dim 1, safe pillars over harmless 1.2t troughs, shared OpenBtn,
 * and a solid Dim 0 dead-end wall. Dim 1 has a return Rift at start, a spike pit under a 4.6t ceiling (with
 * rescue bridge on `done`), a Blast Gate (`open | done`) BEFORE shared OpenBtn, Latch `done`, and exit Rift
 * back to Dim 0 past Dim 0's wall. Shared Echo replays Dim 0's floating ghost-heads in Dim 1 AND phases ghosts
 * straight through Dim 1's Blast Gate onto OpenBtn!
 */
export const phantomSteps = (): Room => {
  const stonesFor = (n: number) => (n === 2 ? 1 : n === 3 ? 2 : 3);
  const chasmTiles = (n: number) => (n === 2 ? 6.2 : n === 3 ? 8.4 : 10.6);
  const pillarOffsets = (n: number) => {
    const k = stonesFor(n), c = chasmTiles(n);
    if (k === 2) return [2.7, 5.7];
    return Array.from({ length: k }, (_, i) => ((i + 1) * c) / (k + 1));
  };

  return {
    lay(b, r) {
      const n = b.n;
      const stones = stonesFor(n);
      const openNeed = Math.max(1, n - stones);
      const chasm = chasmTiles(n);
      const offsets = pillarOffsets(n);

      const startX = b.x;
      const y0 = b.y;
      const leadW = Math.round(5.4 * TILE + crowd(n, 1));
      const recW = Math.max(76, n * 34 + 12);
      const preChasmW = Math.round(2.4 * TILE);
      const chasmW = Math.round(chasm * TILE);
      const landW = Math.round(0.8 * TILE);
      const gateW = Math.round(0.8 * TILE);
      const afterGateGap = 6;
      const openW = Math.max(56, openNeed * 34 + 16);
      const wallW = Math.round(0.6 * TILE);
      const doneGap = 10;
      const doneW = 50;
      const exitGap = Math.round(1.4 * TILE);
      const tailW = Math.round(2.4 * TILE);

      const recX = startX + leadW;
      const perchX = startX + Math.round(3.0 * TILE);
      const chasmX = recX + recW + preChasmW;
      const farX = chasmX + chasmW;
      const gateX = farX + landW;
      const openX = gateX + gateW + afterGateGap;
      const wallX = openX + openW + 8;
      const doneX = wallX + wallW + doneGap;
      const exitRiftX = doneX + doneW + exitGap;
      const totalW = exitRiftX + tailW - startX;

      // Marks for solvers & tests
      b.mark(r('start'), 0);
      b.mark(r('rec'), recX + recW / 2 - startX);
      b.mark(r('perch'), perchX - startX);
      b.mark(r('chasm'), chasmX - startX);
      b.mark(r('far'), farX - startX);
      b.mark(r('gate'), gateX + gateW / 2 - startX);
      b.mark(r('open'), openX + openW / 2 - startX);
      b.mark(r('wall'), wallX - startX);
      b.mark(r('done'), doneX + doneW / 2 - startX);
      b.mark(r('exitRift'), exitRiftX - startX);
      offsets.forEach((off, i) => b.mark(r(`pillar${i}`), chasmX + Math.round(off * TILE) - startX));

      // Shared Echo (both dims) covering from left of Rec across OpenBtn
      b.add(Echo, {
        x: recX - 36,
        y: y0 - 330,
        w: openX + openW + 16 - (recX - 36),
        h: 410,
        seconds: lerpN(n, 10.5, 13.5),
        rec: r('rec'),
      });
      // Shared OpenBtn (both dims) — Echoes recorded in Dim 0 phase through Dim 1's Blast Gate onto it!
      b.add(Button, {
        x: openX,
        y: y0,
        w: openW,
        emits: r('open'),
        need: openNeed,
        linger: 0.75,
        until: r('done'),
      });
      // Shared exit Rift back to Dim 0 past Dim 0's dead-end wall
      b.add(Rift, { x: exitRiftX, y: y0, to: 0, h: 150 });

      // Dimension 0: Rec, 1.6t perch with Rift({ to: 1 }), safe pillars over harmless 1.2t troughs, dead-end wall
      b.inDim(0, () => {
        b.sign('ACT I: Film your bridges!', (recX - startX) / TILE - 0.4, 3.6);
        b.sign('Warp ->', (perchX - startX) / TILE - 0.8, 3.7);
        b.sign('Dead end! Use Mirror!', (wallX - startX) / TILE - 3.6, 3.2);
        b.flatPx(chasmX - startX);
        b.add(Button, { x: recX, y: y0, w: recW, emits: r('rec'), need: n, live: true, stop: true });
        // 1.6t one-way perch with Rift({ to: 1 }) safely above walking players' heads
        const perchLeft = (perchX - chasmX) / TILE - 1.1;
        b.block(perchLeft, 1.6, 2.2, 0.45, true);
        b.add(Rift, { x: perchX, y: y0 - 1.6 * TILE, to: 1, h: 72 });
        // Harmless 1.2t trough floor under chasm + safe 1.2t pillars rising flush to y0
        b.rise(-1.2).flatPx(chasmW).rise(1.2);
        for (const off of offsets) {
          b.block(-(chasm - off) - 0.6, 0, 1.2, 1.2);
        }
        // Far floor up to solid Dim 0 dead-end wall, then exit deck past the wall
        b.flatPx(wallX - farX);
        b.block(0, 30, wallW / TILE, 30); // Solid Dim 0 dead-end wall!
        b.flatPx(startX + totalW - wallX);
      });

      // Dimension 1: Return Rift at start, spike pit under 4.6t ceiling + rescue bridge, Blast Gate BEFORE OpenBtn, Latch done
      b.inDim(1, () => {
        b.sign('Walk on your ghosts!', (chasmX - startX) / TILE - 1.8, 3.4);
        b.sign('Rescue bridge ->', (doneX - startX) / TILE - 1.4, 3.2);
        b.add(MoonZone, { x: chasmX, y: y0 - 4.4 * TILE, w: exitRiftX - chasmX, h: 4.4 * TILE, gravity: 0.45, when: r('done') });
        b.flatPx(chasmX - startX);
        b.add(Rift, { x: startX + 0.5 * TILE, y: y0, to: 0, h: 84 });
        // 4.6t ceiling framing the spike pit
        b.block(-0.5, 30, chasm + 1.0, 30 - 4.6);
        // Deep spike pit + vertical rescue bridge (rises flush on `done`)
        b.add(Spikes, { x: chasmX, y: y0 + 112, w: chasmW });
        b.add(Mover, {
          x: chasmX,
          y: y0 + 136,
          w: chasmW,
          h: 22,
          dy: -136,
          when: r('done'),
          stay: true,
          look: 'platform',
          speed: 540,
        });
        b.risePx(-160).flatPx(chasmW).risePx(160);
        // Far bank + Blast Gate BEFORE OpenBtn
        b.flatPx(gateX - farX);
        b.block(0, 30, gateW / TILE, 30 - 3.0);
        b.add(Mover, {
          x: gateX,
          y: y0 - 120,
          w: gateW,
          h: 120,
          dy: -114,
          when: `${r('open')} | ${r('done')}`,
          look: 'gate',
          speed: 400,
          returnSpeed: 160,
        });
        // Floor under OpenBtn, through wall space (no wall in Dim 1!), Latch `done`, exit Rift
        b.flatPx(startX + totalW - gateX);
        b.add(Button, { x: doneX, y: y0, w: doneW, emits: r('done'), need: 1, latch: true });
      });

      b.x = startX + totalW;
      b.y = y0;
    },
    *solve(bot, r) {
      const n = bot.n;
      const stones = stonesFor(n);
      const openNeed = Math.max(1, n - stones);
      const t = tape(bot, r);
      const recX = bot.at(r('rec'));
      const perchX = bot.at(r('perch'));
      const chasmX = bot.at(r('chasm'));
      const farX = bot.at(r('far'));
      const openX = bot.at(r('open'));
      const doneX = bot.at(r('done'));
      const exitRiftX = bot.at(r('exitRift'));
      const y0 = bot.floorAt(r('rec'));
      const pillars = Array.from({ length: stones }, (_, i) => bot.at(r(`pillar${i}`)));
      const bridge = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('done'))!;
      const done = () => bot.on(r('done'));

      // Phase 1: If anyone accidentally hopped into Dim 1 on entry, return via Dim 1's start Rift; then line up & film on Rec
      while (bot.b.dim === 1 && !done()) {
        yield* bot.go(bot.at(r('start')) + 0.5 * TILE, { tol: 8, max: 3 });
      }
      yield* bot.sync();
      yield* bot.lineUp(recX - 18);
      while (bot.b.dim === 1 && !done()) {
        yield* bot.go(bot.at(r('start')) + 0.5 * TILE, { tol: 8, max: 3 });
      }
      yield* bot.hold(bot.spread(r('rec')), () => t.mode === 'rec' || done());

      // Phase 2: During recording, front `openNeed` bots sprint onto OpenBtn first, back `stones` bots follow onto pillars!
      const isOpener = bot.role < openNeed;
      const targetX = isOpener
        ? openX + ((openNeed - 1) / 2 - bot.role) * 30
        : pillars[n - 1 - bot.role];
      if (!isOpener) yield* bot.idle(0.45);

      while (t.mode === 'rec' && !done()) {
        if (bot.b.bottom > y0 + 2) {
          yield* bot.hopTo(targetX);
        } else if (Math.abs(bot.b.cx - targetX) > 7) {
          yield* bot.go(targetX, { tol: 6, max: 0.4 });
        } else {
          bot.left = bot.right = bot.jump = false;
        }
        yield;
      }

      // Phase 3: Everybody returns to the 1.6t perch (left of Rec) and hops right into Dim 1 (away from return Rift)
      while (bot.b.dim === 0) {
        yield* bot.go(perchX - 38, { tol: 12, max: 6 });
        while (bot.b.dim === 0) {
          yield* bot.hopTo(perchX);
          if (bot.b.dim === 0) yield* bot.go(perchX - 36, { tol: 10, max: 1.5 });
        }
      }
      // Line up cleanly in Dim 1 safely back from the spike pit (well right of return Rift!)
      yield* bot.go(chasmX - 90 - bot.role * 24, { tol: 16, max: 5 });
      yield* bot.sync();
      yield* bot.lineUp(chasmX - 84);
      // Safety: if anyone ever drifted back into return Rift, hop right back to Dim 1!
      while ((bot.b.dim as Dim) === 0) {
        yield* bot.go(perchX - 36, { tol: 10, max: 4 });
        yield* bot.hopTo(perchX);
      }
      yield* bot.settle();
      yield* bot.sync();

      // Clean PD-damped ghost-head jump landing dead-center on the actual ghost figure!
      const ghostX = (k: number) => {
        const px = pillars[k];
        const f = t.figures.find((g) => g.active && Math.abs(g.cx - px) < 26 && Math.abs(g.bottom - y0) <= 2);
        return f ? f.cx : px;
      };
      const leapTo = function* (target: () => number): Script {
        bot.perched = true;
        // Wait until grounded (bot.jump was already false during descent, so jumpPressed fires immediately!)
        while (!bot.p.grounded && !done()) { yield; }
        if (done()) return;
        bot.jump = true;
        yield;
        while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
          bot.jump = bot.b.vy < 0;
          const dx = target() - (bot.b.cx + bot.b.vx * 0.11);
          if (Math.abs(dx) > 4) bot.steer(Math.sign(dx));
          yield;
        }
      };

      // Phase 4: Cross Dim 1 across the floating stone ghost-heads (or Rescue Bridge once `done`!)
      const ghostsReady = (minLeft = 4.2) => {
        if (t.mode !== 'play' || t.left < minLeft || !bot.on(r('open'))) return false;
        return pillars.every((px) => t.figures.some((f) => f.active && Math.abs(f.cx - px) < 22 && Math.abs(f.bottom - y0) <= 2));
      };

      // Staggered crossing: front wave crosses the ghost-heads while at most 2 back players cluster at the chasm edge (well inside PACK!)
      const leadWave = Math.max(1, n - 2);
      if (bot.role < leadWave) {
        yield* bot.until(() => done() || ghostsReady(4.8));
        if (!done()) {
          yield* bot.idle(bot.role * 0.5);
          if (!done() && ghostsReady(3.8)) {
            // Walk cleanly on the ground up to the bank edge (no jumping over teammates!)
            while ((bot.b.cx < chasmX - 8 || !bot.p.grounded) && !done()) {
              if (bot.b.cx < chasmX - 6) bot.right = true;
              yield;
            }
            for (let k = 0; k < stones && !done(); k++) {
              yield* leapTo(() => ghostX(k));
              bot.perched = true;
            }
            if (!done()) {
              yield* leapTo(() => farX + 28);
              bot.perched = false;
            }
            if (!done()) yield* bot.go(doneX, { tol: 12, max: 4 });
          }
        }
      } else {
        // Walk tight up to the chasm edge once lead wave takes off so lead player never hits PACK (795px) leash!
        const edgeSpot = chasmX - 20 - (bot.role - leadWave) * 30;
        yield* bot.until(() => done() || ghostsReady(5.2));
        yield* bot.idle(leadWave * 0.55);
        while (!done()) {
          if (Math.abs(bot.b.cx - edgeSpot) > 10 && bot.b.cx < chasmX - 18) bot.steer(Math.sign(edgeSpot - bot.b.cx));
          yield;
        }
      }

      // Wait for `done` latch & Rescue Bridge to lock flush, then everyone crosses into the exit Rift and reunites in Dim 0!
      yield* bot.until(() => done() && bridge.slab.y <= y0 + 2);
      yield* bot.go(exitRiftX + 46 + bot.slot * 8, { through: true });
      yield* bot.until(() => bot.w.players.every((p) => !p.present || p.body.dim === 0));
      yield* bot.sync();
    },
  };
};

/**
 * Room 2 — Hotline Code (Stretch inside `rift([hotlineCode()])`):
 * Each dim has a SinkPad (`need: Math.max(1, side(n, d) - 1)`, `linger: 0.72`, `until: code`) wired to raise
 * the OPPOSITE dim's vertical rising flush bridge (`dy: -130, when: padOther | code`) over a 7.4t spike pit
 * underneath a split CodeLock (`dims: [0, 1, 0, 1]`, `length: Math.max(4, n)`), then a `stay: true` Exit Gate.
 */
export const hotlineCode = (): Stretch => {
  const padW = (n: number) => Math.max(76, Math.max(1, side(n, 0) - 1) * 36 + 16);
  const ENTRY = 2.0 * TILE;
  const LIP = 2.2 * TILE;
  const PIT = 7.4 * TILE;
  const LAND = 1.6 * TILE;
  const GATE = 0.8 * TILE;
  const TAIL = 2.0 * TILE;
  const DEPTH = 88;
  const runeOffsets = [24, 90, 156, 222];

  const width = (n: number) => Math.round(ENTRY + padW(n) + LIP + PIT + LAND + GATE + TAIL);

  return {
    width,
    lay(b, d, r) {
      const n = b.n;
      const pw = padW(n);
      const y0 = b.y;
      const need = Math.max(1, side(n, d) - 1);
      const padSig = r(`pad${d}`);
      const otherSig = r(`pad${1 - d}`);
      const codeSig = r('code');

      // Entry deck
      b.sign(d === 0 ? "Hop! Don't sink!" : 'Keep partner afloat!', 1.2, 3.2);
      b.flatPx(ENTRY);
      // SinkPad over spike pit
      const padX = b.x;
      b.add(SinkPad, {
        x: padX,
        y: y0,
        w: pw,
        emits: padSig,
        need,
        depth: DEPTH,
        sinkSpeed: 30,
        perRider: 10,
        riseSpeed: 135,
        linger: 0.72,
        until: codeSig,
      });
      b.add(Spikes, { x: padX + 4, y: y0 + DEPTH - 8, w: pw - 8, off: codeSig });
      b.risePx(-(DEPTH + 14)).flatPx(pw).risePx(DEPTH + 14);

      // Staging lip before 7.4t spike pit
      b.flatPx(LIP);
      const pitX = b.x;
      b.add(Spikes, { x: pitX, y: y0 + 112, w: PIT });
      b.add(Mover, {
        x: pitX,
        y: y0 + 136,
        w: PIT,
        h: 22,
        dy: -136,
        when: `${otherSig} | ${codeSig}`,
        look: 'platform',
        speed: 460,
        returnSpeed: 220,
      });
      b.add(MoonZone, { x: pitX, y: y0 - 5.0 * TILE, w: PIT + LAND, h: 4.8 * TILE, gravity: 0.44, when: codeSig });
      b.add(Bumper, { x: pitX + PIT / 2, y: y0 - 3.8 * TILE, r: 22, power: 680, when: codeSig, color: '#ff2ec4' });
      b.risePx(-160).flatPx(PIT).risePx(160);

      // Far landing + stay:true Exit Gate + tail
      b.flatPx(LAND);
      b.block(0, 30, GATE / TILE, 30 - 3.0);
      b.add(Mover, {
        x: b.x,
        y: y0 - 120,
        w: GATE,
        h: 120,
        dy: -114,
        when: codeSig,
        stay: true,
        look: 'gate',
        speed: 380,
      });
      b.flatPx(GATE + TAIL);
    },
    both(b, r) {
      const pw = padW(b.n);
      const startX = b.x;
      const pitX = startX + ENTRY + pw + LIP;
      const xs = runeOffsets.map((dx) => pitX + dx);
      b.sign('ACT II: HOTLINE CODE', (pitX - startX) / TILE + 0.6, 5.4);
      b.mark(r('pad'), ENTRY + pw / 2);
      b.mark(r('lip'), ENTRY + pw + LIP * 0.55);
      b.mark(r('pit'), ENTRY + pw + LIP);
      b.mark(r('gate'), ENTRY + pw + LIP + PIT + LAND + GATE / 2);
      xs.forEach((x, i) => b.mark(r(`rune${i}`), x - startX + RUNE_W / 2));
      b.add(CodeLock, {
        xs,
        y: b.y - 86,
        zone: { x: startX, w: width(b.n) - TAIL },
        length: Math.max(4, b.n),
        emits: r('code'),
        dims: [0, 1, 0, 1],
      });
    },
    *solve(bot, d, place, r) {
      const lock = bot.w.entities.find((e): e is CodeLock => e instanceof CodeLock && e.props.emits === r('code'))!;
      const myPad = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r(`pad${d}`))!;
      const myBridge = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.dim === d && e.props.when === `${r(`pad${1 - d}`)} | ${r('code')}`)!;
      const y0 = bot.floorAt(r('pit'));
      const pitX = bot.at(r('pit'));
      const padCenter = bot.at(r('pad'));
      const lipX = bot.at(r('lip'));
      const s = side(bot.w.n, d);
      const isDedicatedHolder = place < s - 1;
      const done = () => lock.state.done;

      // Helper: hold on our SinkPad, doing a quick synchronized hop whenever it sinks > 44%
      const bounceHold = function* (spotX: number, stopWhen: () => boolean): Script {
        while (!stopWhen()) {
          if (Math.abs(bot.b.cx - spotX) > 10) {
            yield* bot.go(spotX, { tol: 8, max: 0.35 });
          } else if (myPad.sunk > 0.44 && bot.p.grounded && !myPad.state.locked) {
            // Short vertical hop (~0.42s) lets the pad spring flush while linger (0.72s) holds the signal!
            for (let k = 0; k < 10 && !stopWhen(); k++) { bot.jump = true; yield; }
            while (!bot.p.grounded && !stopWhen()) {
              if (Math.abs(bot.b.cx - spotX) > 6) bot.steer(Math.sign(spotX - bot.b.cx));
              yield;
            }
          } else {
            yield;
          }
        }
      };

      if (isDedicatedHolder) {
        const count = s - 1;
        const spot = padCenter + (place - (count - 1) / 2) * 30;
        yield* bot.go(spot, { tol: 8, max: 4 });
        yield* bounceHold(spot, done);
      } else {
        // Runner (or dual-role sole player when s === 1!)
        const solo = s === 1;
        while (!done()) {
          const next = lock.code[lock.at];
          const myTurn = next % 2 === d;
          if (myTurn) {
            // Wait safely until our bridge is flush!
            if (myBridge.slab.y > y0 + 2) {
              if (bot.b.cx > pitX - 18) yield* bot.go(lipX, { tol: 10, max: 1 });
              yield* bot.until(() => done() || myBridge.slab.y <= y0 + 2 || lock.code[lock.at] % 2 !== d);
              continue;
            }
            const target = bot.at(r(`rune${next}`));
            yield* bot.go(target, { tol: 9, max: 1.5 });
            if (done() || lock.code[lock.at] !== next || myBridge.slab.y > y0 + 4) { yield; continue; }
            yield* bot.until(() => done() || lock.armed || lock.code[lock.at] !== next || myBridge.slab.y > y0 + 4);
            if (!done() && lock.armed && lock.code[lock.at] === next && myBridge.slab.y <= y0 + 2) {
              yield* bot.hop();
              yield* bot.idle(0.14);
            } else {
              yield;
            }
          } else if (solo) {
            // Sole player on this dim: run back to our SinkPad to raise the other dim's bridge!
            yield* bot.go(padCenter, { tol: 10, max: 3 });
            const otherSafe = () => bot.w.players.filter((p) => p.body.dim === (1 - d)).every((p) => p.body.cx < pitX - 8);
            yield* bounceHold(padCenter, () => done() || (lock.code[lock.at] % 2 === d && otherSafe()));
          } else {
            // Wait safely on the staging lip until it's our dim's turn
            if (Math.abs(bot.b.cx - lipX) > 12) yield* bot.go(lipX, { tol: 10, max: 2 });
            else yield;
          }
        }
      }

      yield* bot.until(() => bot.on(r('code')) && myBridge.slab.y <= y0 + 2);
      yield* bot.idle(0.35);
    },
  };
};

/**
 * Room 3 — Kennel Shift (Stretch inside `rift([kennelShift()])`):
 * Dim 0 boops RC-Car EvilLevi onto SitPad (`need: side0 + 2`, non-latched, `linger: 0.45`, `until: d1latch`)
 * to lift Dim 1's Toothed Crusher Gate (`d0sat | d1latch`) and power Dim 1's silent Updraft.
 * Dim 1 walks silently (ZERO jumps!) past Sleeping EvilLevi into the Updraft up onto a 3.8t overpass
 * (`d1latch`, `need: side1, latch: true`) sealed by a solid 3.8t wall, unlocking Dim 0's Exit Crusher Gate!
 */
export const kennelShift = (): Stretch => {
  const sitW = (n: number) => Math.max(164, side(n, 0) * 34 + 74);
  const upW = (n: number) => Math.round((n >= 6 ? 2.0 : 1.6) * TILE);
  const LEAD = Math.round(2.4 * TILE);
  const GATE = Math.round(0.8 * TILE);
  const HALL = Math.round(4.4 * TILE);
  const OVER = Math.round(3.8 * TILE);
  const DROP = Math.round(2.2 * TILE);
  const OVER_H = 3.8;

  const width = (n: number) => Math.round(LEAD + sitW(n) + GATE + HALL + upW(n) + OVER + DROP);

  return {
    width,
    lay(b, d, r) {
      const n = b.n;
      const sw = sitW(n);
      const uw = upW(n);
      const startX = b.x;
      const y0 = b.y;
      const totalW = width(n);
      const satSig = r('d0sat');
      const latchSig = r('d1latch');
      const power = `${satSig} | ${latchSig}`;

      if (d === 0) {
        const sitX = startX + LEAD;
        const exitGateX = sitX + sw + GATE + Math.round(2.8 * TILE);
        b.sign('ACT III: Boop RC Levi onto pad!', LEAD / TILE - 0.6, 3.4);
        b.sign('Good boy!', (exitGateX - startX) / TILE + 1.0, 3.2);
        b.flatPx(totalW);
        // SitPad: needs all Dim 0 players PLUS dazed RC-Car EvilLevi (weight 2)!
        b.add(Button, {
          x: sitX,
          y: y0,
          w: sw,
          emits: satSig,
          need: side(n, 0) + 2,
          linger: 0.45,
          until: latchSig,
        });
        // RC-Car EvilLevi patrolling across SitPad
        b.add(EvilLevi, {
          x: sitX - 18,
          to: sitX + sw + 18,
          y: y0,
          startX: sitX + sw * 0.55,
          speed: 112,
          rc: true,
        });
        // Dim 0 Exit Toothed Crusher Gate unlocked by Dim 1's overpass latch!
        b.block((exitGateX - (startX + totalW)) / TILE, 30, GATE / TILE, 30 - 3.0);
        b.add(Mover, {
          x: exitGateX,
          y: y0 - 120,
          w: GATE,
          h: 120,
          dy: -114,
          when: latchSig,
          stay: true,
          crush: true,
          look: 'gate',
          speed: 380,
        });
      } else {
        const gateX = startX + LEAD + sw;
        const hallX = gateX + GATE;
        const upX = hallX + HALL;
        const wallX = upX + uw;
        const latchW = Math.max(56, side(n, 1) * 34 + 14);
        const latchX = wallX + Math.round((OVER - latchW) / 2);

        b.sign('SHHH! Zero jumps!', (hallX - startX) / TILE - 0.2, 3.1);
        b.sign('Free Dim 0!', (wallX - startX) / TILE + 0.4, 5.8);
        b.flatPx(totalW);
        // Dim 1 Toothed Crusher Gate (`d0sat | d1latch`)
        b.block((gateX - (startX + totalW)) / TILE, 30, GATE / TILE, 30 - 3.0);
        b.add(Mover, {
          x: gateX,
          y: y0 - 120,
          w: GATE,
          h: 120,
          dy: -114,
          when: power,
          crush: true,
          look: 'gate',
          speed: 380,
          returnSpeed: 280,
        });
        // Sleeping EvilLevi in hallway (strictly right of Dim 0's SitPad!)
        b.add(EvilLevi, {
          x: hallX + 18,
          to: upX - 18,
          y: y0,
          startX: hallX + HALL / 2,
          sleep: true,
        });
        // Silent Updraft + dreamy Lunar Draft lifting Dim 1 smoothly onto the 3.8t overpass without waking Sleeping Levi
        b.add(Updraft, {
          x: upX,
          y: y0,
          w: uw,
          h: Math.round(4.9 * TILE),
          when: power,
          speed: 330,
        });
        b.add(MoonZone, {
          x: upX - 8,
          y: y0 - 6.0 * TILE,
          w: uw + 2.4 * TILE,
          h: 2.5 * TILE,
          gravity: 0.62,
          when: power,
        });
        // Solid 3.8t wall + overpass holding d1latch
        b.block((wallX - (startX + totalW)) / TILE, OVER_H, OVER / TILE, OVER_H);
        b.add(Button, {
          x: latchX,
          y: y0 - Math.round(OVER_H * TILE),
          w: latchW,
          emits: latchSig,
          need: side(n, 1),
          latch: true,
        });
      }
    },
    both(b, r) {
      const sw = sitW(b.n);
      const uw = upW(b.n);
      b.mark(r('sitL'), LEAD);
      b.mark(r('sit'), LEAD + sw / 2);
      b.mark(r('sitR'), LEAD + sw);
      b.mark(r('d1gate'), LEAD + sw + GATE / 2);
      b.mark(r('hall'), LEAD + sw + GATE + HALL / 2);
      b.mark(r('up'), LEAD + sw + GATE + HALL + uw / 2);
      b.mark(r('wall'), LEAD + sw + GATE + HALL + uw);
      b.mark(r('d1latch'), LEAD + sw + GATE + HALL + uw + OVER / 2);
      b.mark(r('d0gate'), LEAD + sw + GATE + Math.round(2.8 * TILE) + GATE / 2);
    },
    *solve(bot, d, place, r) {
      const done = () => bot.on(r('d1latch'));
      const y0 = bot.floorAt(r('sit'));

      if (d === 0) {
        const sitL = bot.at(r('sitL'));
        const sitR = bot.at(r('sitR'));
        const sitMid = bot.at(r('sit'));
        const s0 = side(bot.w.n, 0);
        const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.dim === 0 && e.props.x >= sitL - 40 && e.props.x <= sitR + 40)!;
        const onPad = () => levi.daze > 0 && levi.x > sitL + 8 && levi.x < sitR - 8;

        if (place === s0 - 1) {
          // Frontmost Dim 0 player is the lead booper: bait RC-Car EvilLevi onto SitPad, boop him, and stand beside him!
          while (!done()) {
            if (onPad()) {
              const spot = Math.max(sitL + 20, Math.min(sitR - 20, levi.x + (levi.x > sitMid ? -28 : 28)));
              if (!bot.p.grounded) {
                if (Math.abs(bot.b.cx - spot) > 6) bot.steer(Math.sign(spot - bot.b.cx));
                yield;
              } else if (Math.abs(bot.b.cx - spot) > 10) {
                bot.steer(Math.sign(spot - bot.b.cx));
                yield;
              } else {
                yield;
              }
              continue;
            }
            if (levi.daze > 0) {
              // Dazed outside SitPad — wait safely left until he wakes and drives onto SitPad
              if (Math.abs(bot.b.cx - (sitL - 32)) > 12) yield* bot.go(sitL - 32, { tol: 10, max: 0.4 });
              yield;
              continue;
            }
            // Levi is awake! Position just left of SitPad and jump cleanly onto his head as he approaches inside SitPad
            const waitX = sitL - 22;
            if (bot.b.cx > sitL - 6 && Math.abs(levi.x - bot.b.cx) > 95) {
              bot.left = true;
              yield;
              continue;
            }
            const inRange = levi.x > sitL + 18 && levi.x < sitR - 18 && Math.abs(levi.x - bot.b.cx) < 92;
            if (inRange && bot.p.grounded) {
              // Jump straight over onto RC-Car Levi's head!
              const aimX = () => Math.max(sitL + 20, Math.min(sitR - 20, levi.x + levi.dir * 8));
              bot.jump = true;
              yield;
              for (let k = 0; k < 42 && !levi.daze && !done(); k++) {
                bot.jump = bot.b.vy < 0 && bot.b.bottom > y0 - 78;
                const dx = aimX() - bot.b.cx;
                if (Math.abs(dx) > 4) bot.steer(Math.sign(dx));
                if (bot.p.grounded && k > 4) break;
                yield;
              }
            } else {
              const dx = waitX - bot.b.cx;
              if (Math.abs(dx) > 8) bot.steer(Math.sign(dx));
              yield;
            }
          }
        } else {
          // Teammates behind wait safely outside Levi's kennel until he's booped onto SitPad, then sprint on!
          const backIdx = s0 - 1 - place;
          const safeX = sitL - 44 - backIdx * 32;
          const padSpot = sitL + 22 + (place / Math.max(1, s0 - 1)) * (sitR - sitL - 64);
          while (!done()) {
            if (onPad()) {
              const dx = padSpot - bot.b.cx;
              if (Math.abs(dx) > 8) bot.steer(Math.sign(dx));
              yield;
            } else {
              if (Math.abs(bot.b.cx - safeX) > 12) yield* bot.go(safeX, { tol: 10, max: 0.4 });
              else yield;
            }
          }
        }
        yield* bot.idle(0.35);
      } else {
        // Dim 1: wait cleanly left of Toothed Crusher Gate, then walk SILENTLY (ZERO JUMPS!) past Sleeping Levi into Updraft!
        const gateX = bot.at(r('d1gate'));
        const upX = bot.at(r('up'));
        const wallX = bot.at(r('wall'));
        const latchX = bot.at(r('d1latch'));
        const s1 = side(bot.w.n, 1);
        const d1Gate = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.dim === 1 && e.props.when === `${r('d0sat')} | ${r('d1latch')}`)!;
        const overY = y0 - Math.round(OVER_H * TILE);

        const queueX = gateX - 44 - (s1 - 1 - place) * 32;
        yield* bot.go(queueX, { tol: 8, max: 4 });
        yield* bot.until(() => done() || (bot.on(r('d0sat')) && d1Gate.slab.bottom < y0 - 48));

        // Walk silently through hallway into the Updraft — NEVER touch bot.jump!
        const spot = latchX + (place - (s1 - 1) / 2) * 30;
        while (!done()) {
          if (bot.b.bottom <= overY + 2 && bot.b.cx > wallX + 6) {
            // Safely on top of the 3.8t overpass — walk onto d1latch!
            const dx = spot - bot.b.cx;
            if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
          } else if (bot.b.cx < upX - 8) {
            // Walking silently past Sleeping EvilLevi (zero jumps!)
            if (d1Gate.slab.bottom < y0 - 44 || bot.b.cx > gateX + 16) bot.right = true;
          } else if (bot.b.bottom > overY + 2) {
            // Inside the Updraft column — hold near center while floating up above 3.8t!
            const dx = upX - bot.b.cx;
            if (Math.abs(dx) > 8) bot.steer(Math.sign(dx));
          } else {
            // Above the 3.8t lip — glide right onto the overpass!
            bot.right = true;
          }
          yield;
        }
        // Walk off the right side of the 3.8t overpass down to y0
        while (bot.b.bottom < y0 - 4) { bot.right = true; yield; }
        yield* bot.idle(0.2);
      }
    },
  };
};

/**
 * Room 4 — Paradox Vault (Stretch inside `rift([paradoxVault()])`):
 * Shared Rec (`need: n, live: true, stop: true`), shared Hold (`need: n, linger: 0.35, until: code`),
 * shared Echo (`seconds: lerpN(n, 9.5, 11.5)`). `Hold | code` raises a shared vertical flush bridge over a
 * 7.6t spike pit underneath split CodeLock (`dims: [0, 1, 0, 1]`, `length: Math.max(4, n)`), guarded by
 * twin Toothed Vault Crusher Gates (`when: code, stay: true`).
 */
export const paradoxVault = (): Stretch => {
  const padW = (n: number) => Math.max(80, side(n, 0) * 34 + 14);
  const ENTRY = 1.6 * TILE;
  const GAP = 0.8 * TILE;
  const LIP = 1.6 * TILE;
  const PIT = 7.6 * TILE;
  const LAND = 1.3 * TILE;
  const GATE = 0.8 * TILE;
  const TAIL = 1.8 * TILE;
  const runeOffsets = [24, 92, 160, 228];

  const width = (n: number) => Math.round(ENTRY + padW(n) + GAP + padW(n) + LIP + PIT + LAND + GATE + TAIL);

  return {
    width,
    lay(b, _d, r) {
      const n = b.n;
      const pw = padW(n);
      const y0 = b.y;
      const prePit = ENTRY + pw + GAP + pw + LIP;

      // Ground before pit, deep pit, landing + Toothed Vault Crusher Gate + tail
      b.flatPx(prePit);
      b.risePx(-160).flatPx(PIT).risePx(160);
      b.flatPx(LAND);
      b.block(0, 30, GATE / TILE, 30 - 3.0);
      b.add(Mover, {
        x: b.x,
        y: y0 - 120,
        w: GATE,
        h: 120,
        dy: -114,
        when: r('code'),
        stay: true,
        crush: true,
        look: 'gate',
        speed: 380,
      });
      b.flatPx(GATE + TAIL);
    },
    both(b, r) {
      const n = b.n;
      const pw = padW(n);
      const startX = b.x;
      const y0 = b.y;
      const recX = startX + ENTRY;
      const holdX = recX + pw + GAP;
      const pitX = holdX + pw + LIP;
      const xs = runeOffsets.map((dx) => pitX + dx);

      b.sign('ACT IV: Film on Hold!', (recX - startX) / TILE - 0.4, 3.4);
      b.sign('PARADOX VAULT', (pitX - startX) / TILE + 1.0, 5.4);
      b.mark(r('rec'), recX + pw / 2 - startX);
      b.mark(r('hold'), holdX + pw / 2 - startX);
      b.mark(r('lip'), holdX + pw + LIP * 0.55 - startX);
      b.mark(r('pit'), pitX - startX);
      b.mark(r('gate'), pitX + PIT + LAND + GATE / 2 - startX);
      xs.forEach((x, i) => b.mark(r(`rune${i}`), x - startX + RUNE_W / 2));

      // Shared Rec, Hold, and Echo covering both pads!
      b.add(Button, { x: recX, y: y0, w: pw, emits: r('rec'), need: n, live: true, stop: true });
      b.add(Button, { x: holdX, y: y0, w: pw, emits: r('hold'), need: n, linger: 0.35, until: r('code') });
      b.add(Echo, {
        x: recX - 32,
        y: y0 - 330,
        w: holdX + pw + 24 - (recX - 32),
        h: 340,
        seconds: lerpN(n, 9.5, 11.5),
        rec: r('rec'),
      });
      // Shared spike pit + vertical rising flush bridge (`hold | code`)
      b.add(Spikes, { x: pitX, y: y0 + 112, w: PIT });
      b.add(Mover, {
        x: pitX,
        y: y0 + 136,
        w: PIT,
        h: 22,
        dy: -136,
        when: `${r('hold')} | ${r('code')}`,
        look: 'platform',
        speed: 480,
        returnSpeed: 240,
      });
      // Split CodeLock over the 7.6t spike pit + celebratory Paradox Halo on unlock!
      b.add(CodeLock, {
        xs,
        y: y0 - 86,
        zone: { x: startX, w: width(n) - TAIL },
        length: Math.max(4, n),
        emits: r('code'),
        dims: [0, 1, 0, 1],
      });
      b.add(MoonZone, { x: pitX, y: y0 - 5.0 * TILE, w: PIT + LAND, h: 4.8 * TILE, gravity: 0.45, when: r('code') });
      b.add(Bumper, { x: pitX + PIT / 2, y: y0 - 3.8 * TILE, r: 22, power: 680, when: r('code'), color: '#c084fc' });
    },
    *solve(bot, d, place, r) {
      const t = tape(bot, r);
      const lock = bot.w.entities.find((e): e is CodeLock => e instanceof CodeLock && e.props.emits === r('code'))!;
      const bridge = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.dy === -136 && e.props.when === `${r('hold')} | ${r('code')}`)!;
      const s = side(bot.w.n, d);
      const y0 = bot.floorAt(r('pit'));
      const pitX = bot.at(r('pit'));
      const lipX = bot.at(r('lip'));
      const done = () => lock.state.done;

      // Step 1: Both dims line up on Rec and film together
      const recSpot = bot.at(r('rec')) + (place - (s - 1) / 2) * 30;
      const holdSpot = bot.at(r('hold')) + (place - (s - 1) / 2) * 30;
      yield* bot.go(recSpot, { tol: 8, max: 4 });
      yield* bot.sync(true);
      yield* bot.hold(recSpot, () => t.mode === 'rec' || done());

      // Step 2: Step right onto Hold and stand still until tape enters playback!
      yield* bot.hold(holdSpot, () => t.mode === 'play' || done());

      // Step 3: Non-runners wait safely on the staging lip; lead runner on each dim solves split CodeLock!
      if (place > 0) {
        yield* bot.go(pitX - 28 - place * 30, { tol: 10, max: 4 });
        yield* bot.until(done);
      } else {
        while (!done()) {
          // Retreat before the tape rewinds so nobody drops when the bridge retracts!
          if (t.left < 1.5 || bridge.slab.y > y0 + 3) {
            if (bot.b.cx > pitX - 18) yield* bot.go(lipX, { tol: 10, max: 1.5 });
            yield* bot.until(() => done() || (t.mode === 'play' && bridge.slab.y <= y0 + 2 && t.left > 2.2));
            continue;
          }
          const next = lock.code[lock.at];
          if (next % 2 === d) {
            const target = bot.at(r(`rune${next}`));
            yield* bot.go(target, { tol: 9, max: 1.5 });
            if (done() || t.left < 1.35 || bridge.slab.y > y0 + 3 || lock.code[lock.at] !== next) { yield; continue; }
            yield* bot.until(() => done() || lock.armed || t.left < 1.35 || lock.code[lock.at] !== next);
            if (!done() && lock.armed && t.left >= 1.35 && lock.code[lock.at] === next && bridge.slab.y <= y0 + 2) {
              yield* bot.hop();
              yield* bot.idle(0.12);
            } else {
              yield;
            }
          } else {
            // Pre-position near our next rune on the bridge while waiting for the other dim!
            const upcoming = lock.code.slice(lock.at).find((k) => k % 2 === d);
            const hoverX = upcoming !== undefined ? bot.at(r(`rune${upcoming}`)) : bot.at(r(`rune${d}`));
            if (t.left > 2.3 && Math.abs(bot.b.cx - hoverX) > 14) {
              yield* bot.go(hoverX, { tol: 12, max: 0.35 });
            } else if (t.left <= 2.3 && bot.b.cx > pitX - 18) {
              yield* bot.go(lipX, { tol: 10, max: 1 });
            } else {
              yield;
            }
          }
        }
      }

      yield* bot.until(() => bot.on(r('code')) && bridge.slab.y <= y0 + 2);
      yield* bot.idle(0.35);
    },
  };
};

/**
 * Room 5 — Curtain Call (Hilarious Fake-Out Twist Before Real Exit):
 * Calm runway -> FakeExit + flush Button(prank, latch: true) -> False Backstage Wall rises slowly
 * (`speed: 180, dy: -200`) revealing RC-Car EvilLevi, overhead LeviLauncher at `y0 - 60` (`lob: 160`,
 * safely clearing standing pushers!), Trampoline Crate (`need: Math.max(1, Math.floor(n / 2)), bouncy: true`),
 * and BoxLatch (`need: n + 1, boxes: true, latch: true`) flush against a 5.6t sheer cliff leading to
 * `gate(real, stay: true)` -> real exit!
 */
export const curtainCall = (): Room => {
  const CLIFF = 5.6;
  const CRATE_W = 96;
  const CRATE_H = 60;

  return {
    lay(b, r) {
      const n = b.n;
      const y0 = b.y;
      const pushNeed = Math.max(1, Math.floor(n / 2));

      // Calm runway -> FakeExit + flush prank button aligned with FakeExit trigger
      b.flat(2.4).flatPx(crowd(n, 0));
      const prankX = b.x;
      b.sign('THE END! Take a bow!', -0.4, 3.4);
      b.add(FakeExit, { x: prankX, y: y0 });
      b.add(Button, { x: prankX + 16, y: y0, w: 48, emits: r('prank'), need: 1, latch: true });
      b.mark(r('prank'), 40);
      b.flatPx(64 + 16);

      // False Backstage Wall (200px tall, sealed overhead, rises smoothly when FakeExit prank triggers!)
      const wallX = b.x;
      b.sign('PSYCH! ENCORE!!', 1.4, 4.4);
      b.block(0, 30, 0.9, 30 - 5.0);
      b.add(Mover, {
        x: wallX,
        y: y0 - 200,
        w: 36,
        h: 200,
        dy: -200,
        when: r('prank'),
        stay: true,
        look: 'floor',
        speed: 180,
      });
      b.mark(r('wall'), 18);
      b.flatPx(36).flat(2.4);

      // Trampoline Crate
      const crateX = b.x;
      b.sign('Duck balls! Shove ->', -0.2, 3.3);
      b.mark(r('crate'));
      b.add(Box, { x: crateX, y: y0, w: CRATE_W, h: CRATE_H, need: pushNeed, bouncy: true });
      b.flat(5.6);

      // BoxLatch flush against the 5.6t sheer cliff
      const latchW = 56;
      b.flatPx(CRATE_W - latchW);
      const latchX = b.x;
      b.add(Button, { x: latchX, y: y0, w: latchW, emits: r('real'), need: n + 1, boxes: true, latch: true });
      b.mark(r('latch'), latchW / 2);
      b.flatPx(latchW);

      const cliffX = b.x;
      b.mark(r('cliff'));

      // RC-Car EvilLevi patrolling backstage floor (caged behind False Backstage Wall until prank triggers!)
      b.add(EvilLevi, {
        x: wallX + 54,
        to: cliffX - 10,
        y: y0,
        startX: crateX + CRATE_W + 70,
        speed: 112,
        rc: true,
      });

      // Overhead LeviLauncher at y0 - 62 (lob: 160 — safely clears standing pushers AND the 60px crate!)
      b.add(LeviLauncher, {
        x: cliffX,
        y: y0 - 62,
        dir: -1,
        range: cliffX - wallX + 150,
        every: 3.0,
        speed: 185,
        lob: 160,
      });

      // 5.6t sheer cliff -> Victory MoonZone + Encore Bumper + gate(real, stay: true) -> real exit!
      b.rise(CLIFF);
      b.sign('NOW take a bow!', 0.4, 3.4);
      b.add(MoonZone, { x: cliffX, y: y0 - (CLIFF + 4.4) * TILE, w: 5.4 * TILE, h: 4.4 * TILE, gravity: 0.48, when: r('real') });
      b.add(Bumper, { x: cliffX + 1.6 * TILE, y: y0 - (CLIFF + 3.6) * TILE, r: 22, power: 680, when: r('real'), color: '#ff2ec4' });
      b.flat(2.4);
      gate(b, r('real'), r('gate'), { stay: true }).flat(2.2);
    },
    *solve(bot, r) {
      const prankX = bot.at(r('prank'));
      const wallX = bot.at(r('wall'));
      const crateStart = bot.at(r('crate'));
      const cliffX = bot.at(r('cliff'));
      const gateX = bot.at(r('gate'));
      const y0 = bot.floorAt(r('crate'));
      const cliffY = y0 - Math.round(CLIFF * TILE);

      const wall = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('prank'))!;
      const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.x >= wallX && e.props.x <= cliffX)!;
      const launcher = bot.w.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher && e.props.x === cliffX)!;
      /** True when overhead airspace above `x` is guaranteed clear for >1.5s! */
      const skyClear = (x: number, ahead = 250) =>
        !launcher.balls.some((b) => b.x >= x - 44 && b.x <= x + ahead)
        && (cliffX - x > ahead || launcher.balls.some((b) => b.x < x - 44 && b.x > x - 145));

      // Phase 1: Front bot eagerly walks up to the FakeExit and triggers the prank!
      yield* bot.lineUp(prankX - 40);
      if (bot.role === 0) {
        while (!bot.on(r('prank'))) {
          bot.right = true;
          yield;
        }
        // Recover from FakeExit punt while backstage wall rises
        yield* bot.until(() => bot.p.grounded && wall.slab.bottom < y0 - 70);
      } else {
        yield* bot.hold(prankX - 50 - bot.role * 32, () => bot.on(r('prank')) && wall.slab.bottom < y0 - 70);
      }

      // Phase 2: Wait safely outside backstage until scout boops RC-Car Levi (under clear sky!), then shove crate flush to cliff!
      const flush = () => bot.on(r('real')) && cliffX - crate.right <= 8;
      while (!flush()) {
        // If bounced onto top of the Trampoline Crate early, steer cleanly OFF its left edge!
        if (bot.b.bottom <= crate.y + 4 && bot.b.right > crate.x - 10) {
          bot.left = true;
          yield;
          continue;
        }
        if (levi.awake) {
          // Never walk left through an awake EvilLevi! If already right of him, keep pushing flush!
          if (bot.b.cx > levi.x + 24) {
            if (bot.b.right < crate.x + 4) bot.right = true;
            else if (bot.b.x > crate.x - 10) bot.left = true;
            else bot.right = true;
            yield;
            continue;
          }
          if (bot.role === 0) {
            // Scout waits safely outside Bot.dodge range (gap > 36px from levi patrol left!) and boops Levi under clear sky!
            const waitX = wallX - 24;
            if (bot.b.cx > wallX - 8 && Math.abs(levi.x - bot.b.cx) > 95) {
              bot.left = true;
            } else if (Math.abs(bot.b.cx - waitX) > 10) {
              bot.steer(Math.sign(waitX - bot.b.cx));
            } else if (bot.p.grounded && levi.x < wallX + 145 && skyClear(bot.b.cx, 310)) {
              bot.jump = true;
              bot.right = true;
              yield;
              for (let k = 0; k < 36 && levi.awake && !flush(); k++) {
                bot.jump = bot.b.vy < 0 && bot.b.bottom > y0 - 72;
                bot.steer(Math.sign(levi.x - bot.b.cx));
                if (bot.p.grounded && k > 4) break;
                yield;
              }
              continue;
            }
          } else {
            // Pushers wait safely left of scout until Levi is dazed!
            const safeX = wallX - 54 - bot.role * 22;
            if (Math.abs(bot.b.cx - safeX) > 12) bot.steer(Math.sign(safeX - bot.b.cx));
          }
          yield;
          continue;
        }
        // Levi is dazed! Everybody rushes in and shoves the Trampoline Crate flush against the 5.6t cliff!
        if (bot.b.right < crate.x + 4) {
          bot.right = true;
        } else if (bot.b.x > crate.x - 10) {
          bot.left = true;
        } else {
          bot.right = true;
        }
        yield;
      }

      // Phase 3: Bounce off the Trampoline Crate up onto the 5.6t cliff right behind a passing tennis ball!
      yield* bot.idle(bot.role * 0.03);
      while (bot.b.bottom > cliffY + 4) {
        if (bot.p.grounded && bot.b.bottom === y0) {
          const approach = crate.x - 28;
          // If RC-Car Levi woke up and is lunging from the left while we wait, dodge left/right safely!
          if (levi.awake && Math.abs(levi.x - bot.b.cx) < 115) {
            if (skyClear(bot.b.cx) && bot.b.cx >= crate.x - 44) {
              // Escape straight up onto the Trampoline Crate!
            } else {
              bot.steer(levi.x < bot.b.cx ? 1 : -1);
              yield;
              continue;
            }
          }
          if (Math.abs(bot.b.cx - approach) > 16) {
            bot.steer(Math.sign(approach - bot.b.cx));
            yield;
            continue;
          }
          if (!skyClear(bot.b.cx)) {
            yield;
            continue;
          }
          bot.jump = true;
          yield;
          for (let k = 0; k < 36 && bot.b.vy > -750 && bot.b.bottom > cliffY + 4; k++) {
            bot.jump = bot.b.vy < 0;
            bot.steer(Math.sign(crate.cx - bot.b.cx));
            yield;
          }
        }
        // Riding the -940 Trampoline Crate launch up onto the 5.6t cliff!
        while ((!bot.p.grounded || bot.b.vy < 0) && bot.b.bottom > cliffY + 4) {
          if (bot.b.vy < 0 || bot.b.bottom <= cliffY + 24) bot.right = true;
          else if (Math.abs(bot.b.cx - crate.cx) > 10) bot.steer(Math.sign(crate.cx - bot.b.cx));
          yield;
        }
        yield;
      }

      // Walk cleanly through the open real exit gate!
      yield* bot.go(gateX + 50 + bot.slot * 14, { through: true });
    },
  };
};
