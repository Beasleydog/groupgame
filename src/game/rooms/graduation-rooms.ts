import { TICK, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Ball } from '../entities/ball.ts';
import { BigGuy } from '../entities/big-guy.ts';
import { Box } from '../entities/box.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { Cracked } from '../entities/cracked.ts';
import { DanceFloor } from '../entities/dance-floor.ts';
import { Drum } from '../entities/drum.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { FakeExit } from '../entities/fake-exit.ts';
import { Gale } from '../entities/gale.ts';
import { Ice } from '../entities/ice.ts';
import { Laser } from '../entities/laser.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { TeamBlock } from '../entities/team-block.ts';
import { Watcher } from '../entities/watcher.ts';
import { crowd, share } from '../level/scale.ts';
import { gate } from './parts.ts';
import type { Room } from './room.ts';

const SINK_DEPTH = 80;
const GUY_TALL = 84;
const guyWidth = (n: number) => Math.round(crowd(n, 3) + 24);

/** Index of this bot within its own team (0 = front-most). */
const teamRank = (bot: Bot) => {
  const same = bot.mates.filter((p) => p.team === bot.p.team).map((p) => p.slot).reverse();
  return same.indexOf(bot.slot);
};

/** Place a floor-mounted SinkPad over spikes and advance cursor by `wPx`. */
function placeFloorSinkPad(
  b: Parameters<Room['lay']>[0],
  wPx: number,
  emits: string,
  o: { need?: number; depth?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const x = b.x, y = b.y, depth = o.depth ?? SINK_DEPTH;
  b.add(SinkPad, { x, y, w: wPx, emits, depth, ...o });
  b.add(Spikes, { x: x + 2, y: y + depth, w: wPx - 4, off: o.until });
  b.block(0, -(depth + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/** Place an elevated SinkPad enclosed in a solid pit box without moving the cursor. */
function placeLedgeSinkPad(
  b: Parameters<Room['lay']>[0],
  x: number,
  y: number,
  wPx: number,
  emits: string,
  o: { need?: number; depth?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const depth = o.depth ?? 52;
  b.add(SinkPad, { x, y, w: wPx, emits, depth, ...o });
  b.add(Spikes, { x: x + 2, y: y + depth, w: wPx - 4, off: o.until });
  b.block((x - b.x) / TILE, (b.y - (y + depth + 22)) / TILE, wPx / TILE, 0.45);
  b.block((x - b.x) / TILE - 0.2, (b.y - y) / TILE, 0.2, (depth + 40) / TILE);
  b.block((x - b.x + wPx) / TILE, (b.y - y) / TILE, 0.2, (depth + 40) / TILE);
}

/**
 * 1. Zero-G Pinball ({ ride, hold }):
 * 1 SinkPad `p0` (2-3p, powers both) or 2 SinkPads `p0` (MoonZone) & `p1` (Bumper) (4-7p) under a 4.2t West ceiling
 * -> 3.5t Ice cliff -> 7.2t spike chasm with MoonZone (g: 0.38, starting 8px past edge) + Neon Bumper launching flyers
 * up onto a +8.5t one-way Sky Vault Latch `open` (need 1 at 2-3p, need 2 at 4-7p), raising the flush ground Moon Bridge
 * and permanently opening the full-height ground Gate!
 */
export const zeroGPinball = (): Room => ({
  lay(b, r) {
    const four = b.n >= 4;
    const moonWhen = `${r('p0')} | ${r('open')}`;
    const bumpWhen = four ? `${r('p1')} | ${r('open')}` : moonWhen;

    b.flat(1.4);
    const x0 = b.x, floor = b.y;
    b.mark(r('start'));

    // West SinkPad bay under a 4.2t solid ceiling (stops cleanly before the Ice launch cliff).
    b.sign(four ? 'Power the Moon\n& Bumper!' : 'Power the Moon!', 0.4, 3.6);
    if (!four) {
      b.block(0, 30, 3.6, 30 - 4.2);
      b.flat(1.1);
      b.mark(r('p0'), 32);
      placeFloorSinkPad(b, 64, r('p0'), { need: 1, linger: 0.95, sinkSpeed: 24, perRider: 6, riseSpeed: 150, until: r('open') });
      b.flat(0.9);
    } else {
      b.block(0, 30, 5.2, 30 - 4.2);
      b.flat(1.0);
      b.mark(r('p0'), 28);
      placeFloorSinkPad(b, 56, r('p0'), { need: 1, linger: 0.95, sinkSpeed: 24, perRider: 6, riseSpeed: 150, until: r('open') });
      b.flat(0.8);
      b.mark(r('p1'), 28);
      placeFloorSinkPad(b, 56, r('p1'), { need: 1, linger: 0.95, sinkSpeed: 24, perRider: 6, riseSpeed: 150, until: r('open') });
      b.flat(0.6);
    }

    // 3.5t Ice launch cliff (open sky overhead for the low-gravity arc!).
    const iceX = b.x;
    b.sign('Takeoff runway ->', 0.4, 3.4);
    b.add(Ice, { x: iceX, y: floor, w: 3.5 * TILE, slip: 0.11 });
    b.flat(3.5).mark(r('edge'));
    const edge = b.x;

    // 7.2t spike chasm + flush Moon Bridge sliding left from the far bank once `open` latches.
    b.spikes(7.2, r('open'));
    const farX = b.x;
    b.add(Mover, {
      x: farX, y: floor, w: 7.2 * TILE, h: 22, dx: -7.2 * TILE,
      when: r('open'), stay: true, look: 'platform', speed: 680,
    });

    // MoonZone starting 8px past `edge` covering chasm & Sky Vault arc.
    b.add(MoonZone, {
      x: edge + 8, y: floor - 11.4 * TILE, w: 8.6 * TILE, h: 11.8 * TILE,
      gravity: 0.38, when: moonWhen,
    });

    // Neon Bumper hovering over the spike chasm.
    b.add(Bumper, {
      x: edge + 3.0 * TILE, y: floor - 3.6 * TILE, r: 25, power: 760,
      when: bumpWhen, color: '#ff2ec4',
    });

    // +8.5t one-way Sky Vault with Latch `open` (need 2 at 4-7p, need 1 at 2-3p), strictly left of Gate wall.
    const vaultX = edge + 4.4 * TILE, vaultW = 4.0 * TILE;
    b.block((vaultX - b.x) / TILE, 8.5, vaultW / TILE, 0.45, true);
    b.sign('Sky Vault!', (vaultX - b.x) / TILE + 0.6, 10.6);
    const padW = four ? 84 : 56;
    const padX = vaultX + Math.round((vaultW - padW) / 2);
    b.add(Button, { x: padX, y: floor - 8.5 * TILE, w: padW, emits: r('open'), need: four ? 2 : 1, latch: true });
    b.mark(r('open'), padX - b.x + padW / 2);

    // Solid far landing + full-height ground Gate (`open`, stay: true).
    b.mark(r('far')).flat(1.4);
    gate(b, r('open'), r('gate'), { stay: true });
    b.sign('Exam 1: A+!', 0.4, 3.4);
    b.flat(2.4).mark(r('end'), -24);
    void x0;
  },
  *solve(bot, r) {
    const four = bot.n >= 4;
    const startX = bot.at(r('start')), edge = bot.at(r('edge')), openX = bot.at(r('open'));
    const endX = bot.at(r('end'));
    const floor = bot.floorAt(r('start')), vaultY = floor - 8.5 * TILE;
    const p0 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p0'))!;
    const p1 = four ? bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))! : null;
    const bridge = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('open') && e.props.look === 'platform')!;
    const open = () => bot.on(r('open'));

    yield* bot.lineUp(startX - 24);

    const flyerCount = four ? 2 : 1;
    const isFlyer = bot.role < flyerCount;
    const isP0Holder = bot.role === flyerCount;
    const isP1Holder = four && bot.role === flyerCount + 1;

    const jugglePad = function* (pad: SinkPad, safeX: number): Script {
      // Wait for flyers to clear the SinkPad bay before stepping on.
      const flyers = Array.from({ length: flyerCount }, (_, k) => bot.w.players[bot.n - 1 - k]);
      yield* bot.hold(safeX, () => flyers.every((p) => p.body.x > pad.pad.right + 12) || open());
      let resting = false;
      while (!open()) {
        if (pad.sunk > 0.58) resting = true;
        if (resting && pad.sunk < 0.14) resting = false;
        const dest = resting ? safeX : pad.pad.cx;
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        if (resting && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }
      if (bot.b.bottom > floor + 2) yield* bot.hopTo(safeX);
    };

    if (isP0Holder) {
      yield* jugglePad(p0, p0.props.x - 22);
    } else if (isP1Holder) {
      yield* jugglePad(p1!, p0.props.x + p0.width + 16);
    } else if (isFlyer) {
      const idx = bot.role;
      const bumperX = edge + 3.0 * TILE;
      const bumperY = floor - 3.6 * TILE;
      const spotX = openX + (four ? (idx === 0 ? 18 : -18) : 0);
      const powerReady = () => bot.on(r('p0')) && (!four || bot.on(r('p1'))) && p0.sunk < 0.5 && (!p1 || p1.sunk < 0.5);
      const leadFlyer = bot.w.players[bot.n - 1];

      if (idx > 0) {
        // Wait cleanly left of Ice cliff until lead flyer has launched onto the Sky Vault so flyers never collide on Ice!
        yield* bot.hold(edge - 3.8 * TILE, () => leadFlyer.body.bottom <= vaultY + 8 || open());
      }
      while ((bot.b.bottom > vaultY + 6 || !bot.p.grounded) && !open()) {
        // Cross the SinkPad bay using bot.go (hops any sunken lip!), then brake on the Ice cliff.
        if (bot.b.cx < edge - 2.9 * TILE || bot.b.cx > edge - 2.0 * TILE) {
          yield* bot.go(edge - 2.5 * TILE, { tol: 14, max: 3 });
        }
        while ((Math.abs(bot.b.vx) > 35 || !bot.p.grounded) && !open()) {
          if (bot.p.grounded && Math.abs(bot.b.vx) > 25) bot.steer(-Math.sign(bot.b.vx));
          yield;
        }
        yield* bot.until(() => powerReady() || open());
        if (open()) break;

        // Run toward the edge and leap into MoonZone!
        while (bot.b.cx < edge - 14 && !open()) { bot.right = true; yield; }
        if (open()) break;
        bot.jump = true; bot.right = true; yield;
        let hitBumper = false;
        while ((!bot.p.grounded || bot.b.vy < 0) && !open()) {
          bot.jump = bot.b.vy < 0;
          if (bot.b.bottom <= vaultY + 6 && bot.b.cx >= edge + 4.4 * TILE) {
            const d = spotX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          } else if (hitBumper || (bot.b.vy < -520 && bot.b.bottom < bumperY - 12 && bot.b.cx > bumperX - 24)) {
            hitBumper = true;
            const d = spotX - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          } else {
            // Guide directly onto the top-right shoulder of the Neon Bumper (never overshooting into spikes!).
            const aim = bumperX + 8;
            const d = aim - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          }
          yield;
        }
        yield;
      }
      // Hold our spot on the Sky Vault Latch until `open` latches!
      while (!open()) {
        const d = spotX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      // Drop cleanly off the left edge of the one-way Sky Vault onto the flush Moon Bridge and walk through the Gate!
      yield* bot.until(() => bridge.slab.x <= edge + 16);
      while (bot.b.bottom < floor - 6) {
        if (bot.b.bottom <= vaultY + 8) bot.left = true;
        else bot.right = true;
        yield;
      }
      yield* bot.until(() => bot.p.grounded);
      yield* bot.go(endX - idx * 24, { through: true });
      return;
    } else {
      // Spare players (5-7p) wait safely west of SinkPad bay until the Moon Bridge slides out!
      const waitIdx = bot.role - (flyerCount + (four ? 2 : 1));
      yield* bot.hold(startX - 24 - waitIdx * 28, () => open() && bridge.slab.x <= edge + 16);
    }

    // Holders & spares cross the flush Moon Bridge through the open ground Gate!
    yield* bot.until(() => open() && bridge.slab.x <= edge + 16);
    yield* bot.idle(0.15 + bot.role * 0.08);
    yield* bot.go(endX - bot.role * 20, { through: true });
  },
});

/**
 * 2. Black Ice Eye ({ eye, wind, teams, hold }):
 * Watcher (shut: 3.6, open: 1.4, off: s0 & s1) over West Ice (4.2t, slip: 0.11) -> Stone Center Island (`calm`,
 * need: floor(n/2), until: s0) -> East Ice (4.6t, slip: 0.11) swept by Gale(dir: -1, need: Infinity, off: calm | s0)
 * -> 2-Story Sun/Moon Duplex: Ground Sun Alcove behind TeamBlock(1) (`s0` latch, need: ceil(n/2)) & +2.4t Moon Alcove
 * behind TeamBlock(0) (`s1` latch, need: floor(n/2)) -> Exit Gate (`s0 & s1`, stay: true)!
 */
export const blackIceEye = (): Room => ({
  lay(b, r) {
    const suns = Math.ceil(b.n / 2), moons = Math.floor(b.n / 2);
    const doneExpr = `${r('s0')} & ${r('s1')}`;
    const islandW = Math.max(2.8, (moons * 34 + 38) / TILE);
    const alcoveW = Math.max(2.6, (suns * 34 + 44) / TILE);
    // Keep 3.4t Stone Forecourt past 4.6t East Ice so East Ice entry is > LEE (280px) from Duplex walls (zero wind shelter!).
    const foreW = 3.4;

    b.flat(1.8).flatPx(crowd(b.n, 0));
    const zoneX = b.x, floor = b.y;
    b.mark(r('zone'));

    // West Ice (4.2t, slip: 0.11)
    b.sign('Red light...\non BLACK ICE!', -1.4, 4.0);
    b.add(Ice, { x: b.x, y: floor, w: 4.2 * TILE, slip: 0.11 });
    b.flat(4.2);

    // Stone Center Island with `calm` button (need: moons, until: s0)
    const islX = b.x;
    b.sign('Moons calm the gale!', 0.1, 3.6);
    const calmW = Math.max(56, moons * 34 + 12);
    const calmX = islX + Math.round((islandW * TILE - calmW) / 2);
    b.add(Button, { x: calmX, y: floor, w: calmW, emits: r('calm'), need: moons, linger: 0, until: r('s0') });
    b.mark(r('calm'), calmX - islX + calmW / 2);
    b.flat(islandW);

    // East Ice (4.6t, slip: 0.11) swept by unbreakable Gale (off: calm | s0)
    const eastX = b.x;
    b.add(Ice, { x: eastX, y: floor, w: 4.6 * TILE, slip: 0.11 });
    b.add(Gale, {
      x: eastX - 6, y: floor - 7 * TILE, w: 4.6 * TILE + 12, h: 7 * TILE,
      dir: -1, need: Infinity, push: 460, off: `${r('calm')} | ${r('s0')}`,
    });
    b.mark(r('east')).flat(4.6);

    // Stone Forecourt (3.4t) with a low 1.1t one-way step so Moons hop effortlessly up to the +2.4t Moon Alcove.
    b.mark(r('fore'));
    b.sign('Moons upstairs ^\nSuns downstairs v', 0.2, 4.6);
    b.block(foreW - 1.5, 1.15, 1.1, 0.35, true);
    b.flat(foreW);

    // 2-Story Sun/Moon Duplex!
    const dupX = b.x;
    b.mark(r('duplex'));

    // Ground Sun Alcove (y = floor): TeamBlock(1, off: s0) lets only Suns in until s0 latches, then dissolves for exit!
    b.add(TeamBlock, { x: dupX, y: floor - 2.0 * TILE, w: 0.5 * TILE, h: 2.0 * TILE, team: 1, off: r('s0') });
    const s0W = Math.max(56, suns * 34 + 10);
    const s0X = dupX + Math.round((alcoveW * TILE - s0W) / 2) + 8;
    b.add(Button, { x: s0X, y: floor, w: s0W, emits: r('s0'), need: suns, latch: true });
    b.mark(r('s0'), s0X - dupX + s0W / 2);

    // Duplex Mid Floor / Ceiling (y = floor - 2.4t, thickness 0.4t -> 2.0t ground headroom)
    b.block(0, 2.4, alcoveW, 0.4);

    // Upper +2.4t Moon Alcove: TeamBlock(0) lets only Moons in -> Latch `s1` (need: moons)!
    b.add(TeamBlock, { x: dupX, y: floor - 5.2 * TILE, w: 0.5 * TILE, h: 2.8 * TILE, team: 0 });
    const s1W = Math.max(56, moons * 34 + 10);
    const s1X = dupX + Math.round((alcoveW * TILE - s1W) / 2) + 8;
    b.add(Button, { x: s1X, y: floor - 2.4 * TILE, w: s1W, emits: r('s1'), need: moons, latch: true });
    b.mark(r('s1'), s1X - dupX + s1W / 2);
    // Roof above Moon Alcove so nobody can hop over the Exit Gate wall.
    b.block(0, 5.6, alcoveW + 0.8, 0.4);

    b.flat(alcoveW);

    // Watcher spans from West Ice entry all the way through the Duplex!
    const watchY = floor - 720;
    b.add(Watcher, { x: zoneX, y: watchY, w: b.x - zoneX, h: floor - watchY, shut: 3.6, open: 1.4, off: doneExpr });

    // Ground Exit Gate (`s0 & s1`, stay: true, sealed to sky).
    gate(b, doneExpr, r('gate'), { stay: true });
    b.sign('Exam 2: A+!', 0.4, 3.4);
    b.flat(2.4).mark(r('end'), -24);
  },
  *solve(bot, r) {
    const suns = Math.ceil(bot.n / 2), moons = Math.floor(bot.n / 2);
    const calmX = bot.at(r('calm')), foreX = bot.at(r('fore')), dupX = bot.at(r('duplex'));
    const s0X = bot.at(r('s0')), s1X = bot.at(r('s1')), endX = bot.at(r('end'));
    const floor = bot.floorAt(r('zone')), moonY = floor - 2.4 * TILE;
    const doneExpr = `${r('s0')} & ${r('s1')}`;
    const eye = bot.w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.off === doneExpr)!;
    const done = () => bot.on(doneExpr);
    const rank = teamRank(bot);
    const amSun = bot.p.team === 0;

    const eyeTicking = () => eye.active || eye.left < eye.props.shut - 0.05;
    const mustFreeze = () => {
      if (done() || !eyeTicking()) return false;
      const onIce = bot.p.slip < 0.5;
      const margin = onIce ? 0.92 : 0.42;
      return eye.active || eye.left <= margin;
    };
    const greenReady = (need: number) => done() || !eyeTicking() || (!eye.active && eye.left > need);

    /** Walk/skate horizontally to `dest`, actively counter-braking on Ice before red light! */
    const skateTo = function* (dest: number, tol = 8): Script {
      while (Math.abs(bot.b.cx - dest) > tol || !bot.p.grounded) {
        if (mustFreeze()) {
          if (bot.p.grounded && Math.abs(bot.b.vx) > 10 && eye.left > 0.22) {
            bot.steer(-Math.sign(bot.b.vx));
          }
          yield;
          continue;
        }
        const d = dest - bot.b.cx;
        if (Math.abs(d) > tol) {
          // Ease off early on Ice so we settle cleanly onto stone targets without overshooting.
          if (bot.p.slip < 0.5 && Math.abs(d) < 34 && Math.sign(bot.b.vx) === Math.sign(d) && Math.abs(bot.b.vx) > 95) {
            bot.steer(-Math.sign(bot.b.vx));
          } else {
            bot.steer(Math.sign(d));
          }
        }
        yield;
      }
    };

    // Gather everyone right outside Watcher zone before sorting Suns in front, Moons behind (prevents PACK/timeout splits after breather!).
    yield* bot.go(eye.props.x - 40 - bot.seat * 30, { max: 5 });
    yield* bot.sync();
    const sunSlots = bot.mates.filter((p) => p.team === 0).map((p) => p.slot).reverse();
    const moonSlots = bot.mates.filter((p) => p.team === 1).map((p) => p.slot).reverse();
    yield* bot.lineUp(eye.props.x - 20, [...sunSlots, ...moonSlots]);

    // Phase 1: Everyone crosses West Ice onto the Stone Center Island!
    const islSpot = amSun
      ? calmX + 24 + (suns - 1 - rank) * 18
      : calmX + ((moons - 1) / 2 - rank) * 28;
    // Wait for a full fresh green window before stepping onto West Ice.
    yield* bot.until(() => greenReady(2.2));
    yield* skateTo(islSpot, 10);

    if (amSun) {
      // Phase 2 (Suns): Wait until Moons hold `calm` AND a generous green window is available, then skate across East Ice to Ground Sun Alcove!
      const s0Spot = s0X + ((suns - 1) / 2 - rank) * 28;
      yield* bot.until(() => (bot.on(r('calm')) || bot.on(r('s0'))) && greenReady(2.4));
      yield* skateTo(s0Spot, 8);
      while (!done()) {
        if (mustFreeze()) { yield; continue; }
        const d = s0Spot - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.idle(0.18 + rank * 0.1);
      yield* bot.go(endX - rank * 22, { through: true });
      return;
    }

    // Phase 2 (Moons): Hold `calm` on Stone Center Island until Suns latch `s0`!
    while (!bot.on(r('s0'))) {
      if (mustFreeze()) { yield; continue; }
      const d = islSpot - bot.b.cx;
      if (Math.abs(d) > 8) bot.steer(Math.sign(d));
      yield;
    }

    // Phase 3 (Moons): Gale is OFF! Wait for a fresh green window, skate across East Ice onto the Stone Forecourt, then hop into +2.4t Moon Alcove!
    yield* bot.until(() => greenReady(2.4));
    const stepX = dupX - 1.0 * TILE;
    yield* skateTo(foreX + 1.2 * TILE + rank * 16, 10);

    const s1Spot = s1X + ((moons - 1) / 2 - rank) * 28;
    while (!done()) {
      if (bot.b.bottom > moonY + 6) {
        if (mustFreeze()) { yield; continue; }
        // Only start jumping up onto the +2.4t alcove when we have plenty of green time!
        if (!greenReady(1.35)) { yield; continue; }
        if (bot.b.bottom > floor - 16) {
          // Hop onto the 1.15t step first.
          if (Math.abs(bot.b.cx - (stepX - 24)) > 16) {
            bot.steer(Math.sign((stepX - 24) - bot.b.cx));
            yield;
            continue;
          }
          yield* bot.hopTo(stepX);
        } else {
          // Hop from the 1.15t step right into the +2.4t Moon Alcove!
          yield* bot.hopTo(dupX + 36);
        }
      } else {
        if (mustFreeze()) { yield; continue; }
        const d = s1Spot - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        yield;
      }
    }

    // Watcher is asleep & Exit Gate is open! Drop left off the +2.4t Moon Alcove cleanly to ground, then walk straight out (never jumping back up)!
    while (bot.b.bottom < floor - 4 || bot.b.cx > dupX - 1.7 * TILE) {
      bot.left = true;
      yield;
    }
    yield* bot.until(() => bot.p.grounded && Math.abs(bot.b.bottom - floor) <= 2);
    yield* bot.idle(0.15 + rank * 0.12);
    while (bot.b.cx < endX - rank * 22) {
      bot.right = true;
      yield;
    }
  },
});

/**
 * 3. Lunar Express ({ giant, ride, together }):
 * Ride BigGuy across a spiked canyon sealed by 2 Toothed Crusher Gates!
 * - Station 1: MoonZone 1 (g: 0.38) hovers over BigGuy -> +5.1t above back Rafter 1 (`g1`, need ceil(n/2), latch) opens Gate 1.
 * - Mid-canyon: 1.2t wall (group jump together!) + blinking overhead Laser.
 * - Station 2: MoonZone 2 (g: 0.38) + floating Neon Bumper (-4.8t) -> +7.1t above back Rafter 2 (`g2`, need floor(n/2), latch) opens Gate 2 -> Shore!
 */
export const lunarExpress = (): Room => ({
  lay(b, r) {
    b.uses('together');
    const w = guyWidth(b.n), wT = w / TILE;
    const n1 = Math.ceil(b.n / 2), n2 = Math.floor(b.n / 2);

    b.flat(3.5).flatPx(crowd(b.n) * 0.4).mark(r('board'));
    b.sign('All aboard the\nLunar Express!', -3.0, 3.8);
    const board = b.x, floor = b.y;
    const canyonY = floor + TILE;
    const backY = canyonY - GUY_TALL; // floor - 44px

    // Segment positions in tiles from `board`:
    const gate1Dx = wT + 3.6;
    const wallDx = gate1Dx + 4.8;
    const laserDx = wallDx + 5.0;
    const gate2Dx = laserDx + wT + 4.4;
    const totalT = gate2Dx + 3.2;

    // BigGuy spawns at board + 10 on the spiked canyon floor.
    b.add(BigGuy, { x: board + 10, y: canyonY, w, h: GUY_TALL, hop: share(b.n, 0.6), endX: board + totalT * TILE, emits: r('there') });

    // --- Station 1: MoonZone 1 + +5.1t Rafter 1 (`g1`) centered directly over BigGuy's parked center + Toothed Crusher Gate 1 ---
    const g1GateX = board + gate1Dx * TILE;
    const s1Left = g1GateX - w - 0.5 * TILE;
    b.add(MoonZone, {
      x: s1Left, y: backY - 8.6 * TILE, w: w + 0.5 * TILE, h: 8.8 * TILE,
      gravity: 0.38,
    });
    const r1PadW = Math.max(56, n1 * 34 + 14);
    const r1W = Math.max(3.6, (r1PadW + 44) / TILE);
    const r1X = Math.min(g1GateX - r1W * TILE - 0.35 * TILE, g1GateX - w / 2 - (r1W * TILE) / 2);
    const r1Y = backY - 5.1 * TILE;
    b.block((r1X - board) / TILE, (floor - r1Y) / TILE, r1W, 0.45, true);
    b.sign('Station 1: Moon Hop!', (r1X - board) / TILE + 0.2, (floor - r1Y) / TILE + 2.2);
    const g1BtnX = r1X + Math.round((r1W * TILE - r1PadW) / 2);
    b.add(Button, { x: g1BtnX, y: r1Y, w: r1PadW, emits: r('g1'), need: n1, latch: true });
    b.mark(r('g1'), g1BtnX - board + r1PadW / 2);
    b.mark(r('r1L'), r1X - board);

    // Toothed Crusher Gate 1 sealed to sky (200px tall clearance when open!)
    const gateH = 200;
    b.block(gate1Dx, 30, 0.8, 30 - (gateH - TILE) / TILE);
    b.add(Mover, { x: g1GateX, y: canyonY - gateH, w: 32, h: gateH, dy: -(gateH - 6), when: r('g1'), stay: true, crush: true, look: 'gate', speed: 380 });
    b.mark(r('gate1'), gate1Dx * TILE);

    // --- Mid-canyon: 1.2t Wall + Blinking Overhead Laser ---
    b.block(wallDx, 1.2 - 1, 1, 1.2);
    b.sign('Jump together!', wallDx - 1.4, 3.8);
    b.mark(r('wall'), wallDx * TILE);
    b.add(Laser, { x: board + laserDx * TILE, y: floor - 8 * TILE, aim: 'down', on: 1.2, pause: (w + 150) / 140 + 3.0, phase: 0.4 });
    b.mark(r('laser'), laserDx * TILE);

    // --- Station 2: MoonZone 2 + Floating Neon Bumper (-4.8t) + +7.1t Rafter 2 (`g2`) centered over BigGuy + Toothed Crusher Gate 2 ---
    const g2GateX = board + gate2Dx * TILE;
    const s2Left = g2GateX - w - 0.5 * TILE;
    b.add(MoonZone, {
      x: s2Left, y: backY - 11.2 * TILE, w: w + 0.5 * TILE, h: 11.4 * TILE,
      gravity: 0.38,
    });
    const bumpX = g2GateX - w / 2;
    const bumpY = floor - 4.8 * TILE;
    b.add(Bumper, { x: bumpX, y: bumpY, r: 24, power: 760, color: '#00e5ff' });
    b.mark(r('bump'), bumpX - board);

    const r2PadW = Math.max(56, n2 * 34 + 14);
    const r2W = Math.max(3.6, (r2PadW + 44) / TILE);
    const r2X = Math.min(g2GateX - r2W * TILE - 0.35 * TILE, g2GateX - w / 2 - (r2W * TILE) / 2);
    const r2Y = backY - 7.1 * TILE;
    b.block((r2X - board) / TILE, (floor - r2Y) / TILE, r2W, 0.45, true);
    b.sign('Station 2: Pinball Stop!', (r2X - board) / TILE + 0.1, (floor - r2Y) / TILE + 2.2);
    const g2BtnX = r2X + Math.round((r2W * TILE - r2PadW) / 2);
    b.add(Button, { x: g2BtnX, y: r2Y, w: r2PadW, emits: r('g2'), need: n2, latch: true });
    b.mark(r('g2'), g2BtnX - board + r2PadW / 2);
    b.mark(r('r2L'), r2X - board);

    b.block(gate2Dx, 30, 0.8, 30 - (gateH - TILE) / TILE);
    b.add(Mover, { x: g2GateX, y: canyonY - gateH, w: 32, h: gateH, dy: -(gateH - 6), when: r('g2'), stay: true, crush: true, look: 'gate', speed: 380 });
    b.mark(r('gate2'), gate2Dx * TILE);

    // Spiked canyon floor + far shore!
    b.spikes(totalT).mark(r('shore'));
    b.sign('Next stop:\nKing Evil Levi!', 0.4, 3.8);
    b.flat(4.5).mark(r('end'), -24);
  },
  *solve(bot, r) {
    const { n, slot, w } = bot;
    const board = bot.at(r('board')), gate1X = bot.at(r('gate1')), wallX = bot.at(r('wall'));
    const gate2X = bot.at(r('gate2')), g1X = bot.at(r('g1')), g2X = bot.at(r('g2')), bumpX = bot.at(r('bump'));
    const shore = bot.at(r('shore')), endX = bot.at(r('end'));
    const floor = bot.floorAt(r('board')), backY = floor + TILE - GUY_TALL;
    const r1Y = backY - 5.1 * TILE, r2Y = backY - 7.1 * TILE;
    const n1 = Math.ceil(n / 2), n2 = Math.floor(n / 2);
    const r1Left = bot.at(r('r1L'));
    const r2Left = bot.at(r('r2L'));

    const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy && Math.abs(e.props.x - board - 10) < 2)!;
    const back = guy.back;
    const laser = w.entities.find((e): e is Laser => e instanceof Laser && e.props.aim === 'down' && e.props.x > board && e.props.x < shore)!;
    const gate1 = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - gate1X) < 4)!;
    const gate2 = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - gate2X) < 4)!;

    const order = w.players.map((p) => p.slot).reverse();
    const place = order.indexOf(slot);
    const seat = ((n - 1) / 2 - place) * 31;
    const slack = Math.max(22, (back.w - (n - 1) * 31 - 28) / 2 - 10);
    const onBack = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - back.y) <= 2 && p.body.cx > back.x + 4 && p.body.cx < back.right - 4;
    const seated = (s: number) => {
      const p = w.players[s], k = order.indexOf(s);
      return p.grounded && Math.abs(p.body.bottom - back.y) <= 2 && Math.abs(p.body.cx - (back.cx + ((n - 1) / 2 - k) * 31)) < 16;
    };

    // Board BigGuy cleanly front-to-back.
    yield* bot.lineUp(board - 56, order);
    yield* bot.go(board - 56 - place * 33, { max: 3 });
    yield* bot.settle();
    if (place) yield* bot.until(() => seated(order[place - 1]));
    while (!onBack(bot.p)) {
      const target = place === n - 1 ? back.x + 28 : back.cx + seat;
      if (bot.b.bottom > back.y + 2) yield* bot.go(target, { tol: 10, max: 1.8 });
      else { const d = target - bot.b.cx; if (Math.abs(d) > 4) bot.steer(Math.sign(d)); yield; }
    }
    if (place < n - 1) {
      for (let t = 0; t < 80 && onBack(bot.p) && Math.abs(back.cx + seat - bot.b.cx) > 10; t++) {
        bot.steer(Math.sign(back.cx + seat - bot.b.cx));
        yield;
      }
    }
    yield* bot.sync();

    const driveStep = (lean: number) => {
      // Dynamic order-independent seating so dropping off Rafters never causes teammates to fight each other!
      const sorted = w.players.filter((p) => p.present).sort((a, b) => b.body.cx - a.body.cx);
      const curRank = Math.max(0, sorted.findIndex((p) => p.slot === slot));
      const dynSeat = ((sorted.length - 1) / 2 - curRank) * 31;
      const d = back.cx + dynSeat + lean * slack - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (Math.abs(d) < 22 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;
    };

    // --- Leg 1: Drive BigGuy right up to Gate 1 ---
    while (back.right < gate1X - 8) { driveStep(1); yield; }
    for (let t = 0; t < 18; t++) { driveStep(0); yield; }

    // --- Station 1: First `n1` riders float up in MoonZone 1 onto +5.1t Rafter 1 (`g1`)! ---
    if (place < n1) {
      const spot1 = g1X + ((n1 - 1) / 2 - place) * 28;
      yield* bot.idle(place * 0.28);
      while (!bot.on(r('g1'))) {
        if (bot.b.bottom > r1Y + 6) {
          if (bot.p.grounded) {
            const takeX = Math.max(back.x + 20, Math.min(back.right - 20, spot1));
            const blocked = w.players.some((o) => o !== bot.p && o.present && Math.abs(o.body.bottom - bot.b.bottom) <= 4 && Math.abs(o.body.cx - bot.b.cx) < 34 && Math.sign(o.body.cx - bot.b.cx) === Math.sign(takeX - bot.b.cx));
            if (Math.abs(bot.b.cx - takeX) > 42 && !blocked && Math.abs(bot.b.bottom - back.y) <= 4) bot.steer(Math.sign(takeX - bot.b.cx));
            else bot.jump = true;
          } else {
            bot.jump = bot.b.vy < 0;
            const d = spot1 - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
        } else {
          const d = spot1 - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
        yield;
      }
      // Drop cleanly back down onto the open left side of BigGuy's back once Gate 1 opens!
      while (!onBack(bot.p)) {
        const under = w.physics.groundUnder(bot.b);
        if (bot.b.bottom <= r1Y + 6 && bot.b.cx > r1Left - 10) bot.left = true;
        else if (bot.p.grounded && under && under.owner !== guy) {
          bot.steer(under.cx < back.x + 42 ? 1 : -1);
        } else {
          const d = (back.x + 42 + place * 26) - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
        yield;
      }
    } else {
      // Non-climbers stand symmetrically around back.cx (lean = 0) so BigGuy stays 100% parked until every climber lands back on his back!
      const nonIdx = place - n1;
      const nonCount = n - n1;
      while (!bot.on(r('g1')) || !w.players.every((p) => !p.present || onBack(p))) {
        const under = w.physics.groundUnder(bot.b);
        if (bot.p.grounded && under && under.owner !== guy) {
          bot.steer(under.cx < back.x + 42 ? 1 : -1);
        } else {
          const anchor = back.cx + ((nonCount - 1) / 2 - nonIdx) * 28;
          const d = anchor - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        }
        yield;
      }
    }
    while (!(gate1.slab.bottom < backY - 48 && w.players.every((p) => !p.present || onBack(p)))) {
      const under = w.physics.groundUnder(bot.b);
      if (bot.p.grounded && under && under.owner !== guy) bot.steer(under.cx < back.x + 42 ? 1 : -1);
      yield;
    }
    yield* bot.sync();

    // --- Mid-canyon: Drive through Gate 1, group-hop 1.2t Wall, wait for blinking Laser, park at Gate 2 ---
    let air = 0;
    while (back.right < gate2X - 8) {
      const waitLaser = laser.props.x > back.right - 10 && laser.props.x < back.right + 84 && !bot.clear(laser, (back.w + 140) / 115);
      const lean = waitLaser ? 0 : 1;
      const nearWall = wallX >= back.right - 2 && wallX - back.right < 46;
      driveStep(lean);
      if (air > 0) { air -= TICK; bot.jump = bot.b.vy < 0; }
      else if (nearWall && !waitLaser && w.physics.groundUnder(back) && w.players.every((p) => !p.present || p.grounded)) {
        bot.jump = true;
        air = 0.9;
      }
      yield;
    }
    for (let t = 0; t < 18; t++) { driveStep(0); yield; }

    // --- Station 2: Back `n2` riders bounce off floating Neon Bumper in MoonZone 2 onto +7.1t Rafter 2 (`g2`)! ---
    const isClimber2 = place >= n - n2;
    const c2Idx = place - (n - n2);
    const bumpY = floor - 4.8 * TILE;
    if (isClimber2) {
      const spot2 = g2X + ((n2 - 1) / 2 - c2Idx) * 28;
      yield* bot.idle(c2Idx * 0.42);
      while (!bot.on(r('g2'))) {
        if (bot.b.bottom > r2Y + 6) {
          if (bot.p.grounded) {
            const takeX = Math.max(back.x + 20, Math.min(back.right - 20, bumpX - 44));
            if (Math.abs(bot.b.bottom - back.y) <= 4 && Math.abs(bot.b.cx - takeX) > 16) {
              const blocked = w.players.some((o) => o !== bot.p && o.present && Math.abs(o.body.bottom - back.y) <= 4 && Math.abs(o.body.cx - bot.b.cx) < 34 && Math.sign(o.body.cx - bot.b.cx) === Math.sign(takeX - bot.b.cx));
              if (blocked) bot.jump = true;
              bot.steer(Math.sign(takeX - bot.b.cx));
            } else {
              bot.jump = true;
              // Jump slightly away from dead-center under the Bumper so we NEVER hit its dead-bottom!
              bot.steer(bot.b.cx <= bumpX ? -1 : 1);
            }
          } else {
            bot.jump = bot.b.vy < 0;
            // While rising below the Bumper, stay clear to its left (-46px) so we NEVER bump its dead-bottom;
            // once above the Bumper (bottom < bumpY - 12), drop onto its TOP (+2px) to rocket up through Rafter 2!
            let aim: number;
            if (bot.b.bottom < r2Y + 84 || (bot.b.vy < -520 && bot.b.bottom < bumpY)) {
              aim = spot2;
            } else if (bot.b.bottom > bumpY - 12 && bot.b.vy < 0) {
              aim = bumpX - 48;
            } else {
              aim = bumpX + 2;
            }
            const d = aim - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
        } else {
          const d = spot2 - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
        yield;
      }
      // Drop back down onto the open left side of BigGuy's back (never overshooting BigGuy's left edge)!
      while (!onBack(bot.p)) {
        const under = w.physics.groundUnder(bot.b);
        if (bot.b.bottom <= r2Y + 6 && bot.b.cx > r2Left - 10) bot.left = true;
        else if (bot.p.grounded && under && under.owner !== guy) {
          bot.steer(under.cx < back.x + 42 ? 1 : -1);
        } else {
          const d = (back.x + 44 + c2Idx * 24) - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
        yield;
      }
    } else {
      // Non-climbers stand symmetrically around back.cx (lean = 0) so BigGuy stays 100% parked until every climber lands back on his back!
      const nonCount = n - n2;
      while (!bot.on(r('g2')) || !w.players.every((p) => !p.present || onBack(p))) {
        const under = w.physics.groundUnder(bot.b);
        if (bot.p.grounded && under && under.owner !== guy) {
          bot.steer(under.cx < back.x + 42 ? 1 : -1);
        } else {
          const anchor = back.cx + ((nonCount - 1) / 2 - place) * 28;
          const d = anchor - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        }
        yield;
      }
    }
    while (!(gate2.slab.bottom < backY - 48 && w.players.every((p) => !p.present || onBack(p)))) {
      const under = w.physics.groundUnder(bot.b);
      if (bot.p.grounded && under && under.owner !== guy) bot.steer(under.cx < back.x + 42 ? 1 : -1);
      yield;
    }
    yield* bot.sync();

    // --- Final dash to the Shore! ---
    while (back.right < shore - 6) { driveStep(1); yield; }
    yield* bot.idle(place * 0.14);
    yield* bot.go(endX, { through: true });
  },
});

/**
 * 4. Levi Boss Arena ({ crate, ball, hold }):
 * 2-tier fortress (upperY = floor - 5.5t). topNeed = floor(n/2), lowNeed = n - topNeed.
 * Ground: Trampoline Crate (need: max(1, topNeed)) -> Sleeping EvilLevi -> Fetch Ball -> Guard EvilLevi over `dogPad`
 * (need: lowNeed + 1, requires weight-2 boop!) -> Bounce Zone under One-Way Apron (12.6t..15.2t) -> Ground Exit Gate (`win`).
 * Upper (upperY): LeviLauncher (dir: 1, range: 9.2t, speed: 240, lob: 260, every: 1.35) -> Toothed Blast Shield
 * (`dogPad & topPad & !win`) -> Boss RC-Car EvilLevi + `win` latch -> Cracked Vault Wall -> Rampart SinkPad (`topPad`).
 * Open Blast Shield so Launcher boots Boss RC-Levi off-screen & smashes Cracked, step OFF `topPad` to close Shield,
 * and walk safely left onto `win`!
 */
export const leviBoss = (): Room => ({
  lay(b, r) {
    const topNeed = Math.floor(b.n / 2);
    const lowNeed = b.n - topNeed;
    const shieldExpr = `${r('dogPad')} & ${r('topPad')} & !${r('win')}`;

    b.flat(1.6).flatPx(crowd(b.n, 0));
    const x0 = b.x, floor = b.y, upperY = floor - 5.5 * TILE;
    b.mark(r('start'));
    b.sign('FINAL BOSS:\nKING EVIL LEVI!', -1.8, 3.8);

    // --- UPPER TIER (upperY = floor - 5.5t) ---
    // Solid Upper Deck from 0..12.6t (thickness 0.6t)
    b.block(0, 5.5, 12.6, 0.6);
    // One-Way Apron from 12.6t..15.2t (bounce up from Trampoline Crate underneath!)
    b.block(12.6, 5.5, 2.6, 0.45, true);
    // Solid Left Fortress Wall sealing Upper Tier from left
    b.block(-0.5, 30, 0.5, 30 - 3.6);

    // LeviLauncher on Upper Left firing right (range 9.2t -> pops at x0 + 9.5t, safely before topPad at 9.8t!)
    b.sign('Royal Tennis\nCannon!', 0.2, 8.6);
    b.add(LeviLauncher, { x: x0 + 0.3 * TILE, y: upperY, dir: 1, range: 9.2 * TILE, speed: 240, lob: 260, every: 1.35, phase: 0.7 });

    // Toothed Blast Shield at 2.6t (`dogPad & topPad & !win`), sealed to sky
    const shieldH = 2.8 * TILE;
    b.block(2.6, 30, 0.8, 30 - (5.5 + 2.8));
    b.add(Mover, {
      x: x0 + 2.6 * TILE, y: upperY - shieldH, w: 32, h: shieldH, dy: -(shieldH - 6),
      when: shieldExpr, crush: true, look: 'gate', speed: 520, returnSpeed: 580,
    });
    b.mark(r('shield'), 2.6 * TILE + 16);

    // `win` latch (3.6t..4.9t) strictly left of Boss RC-Car Evil Levi's patrol (5.1t..7.6t) so Boss Levi never presses it!
    b.sign('WIN!', 3.6, 7.6);
    b.add(Button, { x: x0 + 3.6 * TILE, y: upperY, w: 52, emits: r('win'), need: 1, latch: true });
    b.mark(r('win'), 3.6 * TILE + 26);
    b.sign('BOSS LEVI (RC)!\nOpen the shield!', 4.8, 9.2);
    b.add(EvilLevi, { x: x0 + 5.1 * TILE, to: x0 + 7.6 * TILE, startX: x0 + 6.3 * TILE, y: upperY, rc: true, speed: 120 });

    // Cracked Vault Wall at 7.8t..8.8t, sealed to sky above!
    b.block(7.8, 30, 1.0, 30 - (5.5 + 3.0));
    b.add(Cracked, { x: x0 + 7.8 * TILE, y: upperY, w: 1.0 * TILE, h: 3.0 * TILE });
    b.mark(r('cracked'), 8.3 * TILE);

    // Rampart SinkPad (`topPad`, need: topNeed, until: win) mounted at 9.8t..12.6t (safely beyond Launcher's 9.5t pop!)
    b.sign('HOLD -> FIRE!\nThen step off!', 9.6, 8.8);
    const topPadW = Math.max(64, topNeed * 34 + 12);
    const topPadX = x0 + Math.round(11.2 * TILE - topPadW / 2);
    placeLedgeSinkPad(b, topPadX, upperY, topPadW, r('topPad'), {
      need: topNeed, depth: 50, linger: 0.45, sinkSpeed: 20, perRider: 5, riseSpeed: 160, until: r('win'),
    });
    b.mark(r('topPad'), topPadX - x0 + topPadW / 2);

    // --- GROUND TIER (y = floor) ---
    // Trampoline Crate at 0.4t (need: max(1, topNeed))
    b.mark(r('crate'), 0.4 * TILE);
    b.add(Box, { x: x0 + 0.4 * TILE, y: floor, w: 76, h: 60, need: Math.max(1, topNeed), bouncy: true });

    // Sleeping Evil Levi at 1.5t..3.1t (tiptoe past quietly while pushing the crate!)
    b.sign('Shhh... Royal Nap!', 1.2, 3.2);
    b.add(EvilLevi, { x: x0 + 1.5 * TILE, to: x0 + 3.1 * TILE, startX: x0 + 2.3 * TILE, y: floor, sleep: true, speed: 74 });

    // Fetch Ball at 8.0t (outside Guard Levi's patrol; kick onto dogPad to lure Guard Evil Levi!)
    b.add(Ball, { x: x0 + 8.0 * TILE, y: floor });
    b.mark(r('ball'), 8.0 * TILE);

    // Guard Evil Levi patrolling 8.6t..11.8t over `dogPad` (need: lowNeed + 2, strictly requires weight-2 boop!)
    b.sign('Boop the Royal Guard\non the pad!', 7.8, 3.6);
    const dogPadW = Math.max(76, lowNeed * 30 + 24);
    const dogPadX = x0 + Math.round(10.2 * TILE - dogPadW / 2);
    b.add(Button, { x: dogPadX, y: floor, w: dogPadW, emits: r('dogPad'), need: lowNeed + 2, linger: 0.65, boxes: false, until: r('win') });
    b.mark(r('dogPad'), dogPadX - x0 + dogPadW / 2);
    b.add(EvilLevi, { x: x0 + 8.6 * TILE, to: x0 + 11.8 * TILE, startX: x0 + 10.2 * TILE, y: floor, speed: 64, lunge: true });

    // Bounce Zone under One-Way Apron (12.6t..15.2t) + 1.2t drop chute (15.2t..16.4t) to Ground Exit Gate!
    b.sign('Bounce up ^', 12.7, 3.2);
    b.mark(r('bounce'), 13.5 * TILE);
    b.flat(16.4);
    gate(b, r('win'), r('gate'), { stay: true });
    b.sign('DEFEATED!\nDiploma ahead ->', 0.3, 3.8);
    b.flat(2.4).mark(r('end'), -24);
  },
  *solve(bot, r) {
    const topNeed = Math.floor(bot.n / 2);
    const lowNeed = bot.n - topNeed;
    const x0 = bot.at(r('start')), crateStart = bot.at(r('crate')), ballX = bot.at(r('ball'));
    const dogPadX = bot.at(r('dogPad')), bounceX = bot.at(r('bounce')), topPadX = bot.at(r('topPad'));
    const winX = bot.at(r('win')), endX = bot.at(r('end'));
    const floor = bot.floorAt(r('start')), upperY = floor - 5.5 * TILE;

    const crate = bot.w.entities.find((e): e is Box => e instanceof Box && Math.abs(e.props.x - crateStart) < 2)!.crate;
    const ball = bot.w.entities.find((e): e is Ball => e instanceof Ball && Math.abs(e.props.x - ballX) < 2)!;
    const guardLevi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.x >= x0 && e.props.x <= endX && Math.abs(e.props.y - floor) < 4 && !e.props.sleep)!;
    const bossLevi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.x >= x0 && e.props.x <= endX && Math.abs(e.props.y - upperY) < 4 && !!e.props.rc)!;
    const cracked = bot.w.entities.find((e): e is Cracked => e instanceof Cracked && e.props.x >= x0 && e.props.x <= endX && Math.abs(e.props.y - upperY) < 4)!;
    const shield = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - bot.at(r('shield'))) < 8)!;
    const topPad = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('topPad'))!;
    const dogPad = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('dogPad'))!;

    const win = () => bot.on(r('win'));
    const vaultOpen = () => bossLevi.state.gone && cracked.state.gone;
    const onUpper = (p: typeof bot.p) => p.body.bottom <= upperY + 8;
    const isTop = bot.role < topNeed;
    const topIdx = bot.role;
    const lowIdx = bot.role - topNeed;

    yield* bot.lineUp(x0 - 20);

    // Phase 1: Quietly tiptoe-push Trampoline Crate past Sleeping Evil Levi (2.4t..4.4t) up to 5.65t (clear of wake zone!),
    // then scout (role 0) hops over the Crate, kicks the Fetch Ball up/right whenever it is in the Crate's way, and boops
    // Guard Evil Levi dizzy so pushers roll the Trampoline Crate straight into the Bounce Zone!
    const crateParked = () => crate.cx >= bounceX - 10;
    const pastSleep = () => crate.x >= x0 + 4.65 * TILE;

    if (bot.role === 0) {
      // Help push quietly past Sleeping Evil Levi (NEVER jump while < 4.65t!).
      while (!pastSleep() && !crateParked()) {
        bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
        yield;
      }
      // Safely past Sleeping Levi's wake zone: hop full-height right over the Trampoline Crate to land clear on its right!
      while ((bot.b.cx < crate.right + 22 || !bot.p.grounded) && !crateParked()) {
        if (bot.b.cx < crate.right + 20) {
          bot.jump = bot.p.grounded ? bot.b.right > crate.x - 16 : bot.b.vy < 0;
          bot.right = true;
        }
        yield;
      }
      // Keep the path clear of Fetch Ball (kick FIRST so Ball never acts as a helmet on Guard Levi!) and boop Guard Evil Levi!
      while (!crateParked()) {
        const ballInWay = !ball.flying && ball.skin.cx > crate.cx && ball.skin.cx < bounceX + 24 && Math.abs(ball.skin.bottom - floor) < 30;
        if (ballInWay && (!guardLevi.awake || Math.abs(guardLevi.x - ball.skin.cx) > 36)) {
          const kickSpot = Math.max(crate.right + 18, ball.skin.x - 12);
          if (Math.abs(bot.b.cx - kickSpot) > 10) {
            bot.steer(Math.sign(kickSpot - bot.b.cx));
            yield;
          } else {
            if (bot.p.facing < 0) { bot.right = true; yield; }
            yield* bot.press();
            yield* bot.idle(0.15);
          }
        } else if (guardLevi.awake) {
          const d = guardLevi.x - bot.b.cx;
          if (bot.p.grounded && Math.abs(d) < 76) {
            bot.jump = true;
            bot.steer(Math.sign(d) || 1);
          } else if (!bot.p.grounded) {
            bot.jump = bot.b.vy < 0;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          } else {
            bot.steer(Math.sign(d));
          }
          yield;
        } else {
          const waitRight = bounceX + 74;
          const d = waitRight - bot.b.cx;
          if (Math.abs(d) > 12) bot.steer(Math.sign(d));
          yield;
        }
      }
    } else {
      // Pushers roll the Trampoline Crate smoothly past Sleeping Levi & into the Bounce Zone!
      while (!crateParked()) {
        // If Guard Levi wakes up right near us (front or back!), jump/boop him cleanly so we never get bitten!
        if (guardLevi.awake && bot.b.cx > x0 + 7.2 * TILE && Math.abs(guardLevi.x - bot.b.cx) < 76) {
          const d = guardLevi.x - bot.b.cx;
          bot.jump = bot.p.grounded || bot.b.vy < 0;
          bot.steer(Math.sign(d) || 1);
          yield;
          continue;
        }
        const ballBlocking = !ball.flying && ball.skin.cx > crate.cx && crate.right > ball.skin.x - 18 && ball.skin.cx < crate.right + 48 && Math.abs(ball.skin.bottom - floor) < 30;
        const guardBlocking = crate.right > x0 + 7.6 * TILE && guardLevi.awake && guardLevi.x > crate.cx && guardLevi.x < crate.right + 90;
        if (ballBlocking || guardBlocking) {
          const waitSpot = crate.x - 24 - (bot.role - 1) * 22;
          const d = waitSpot - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          yield;
          continue;
        }
        bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
        yield;
      }
    }

    // --- Phase 2: `topNeed` players bounce off the Trampoline Crate up through the One-Way Apron onto Upper Rampart! ---
    if (isTop) {
      yield* bot.idle(topIdx * 0.12);
      while (!onUpper(bot.p) && !win()) {
        if (bot.p.grounded && Math.abs(bot.b.bottom - floor) <= 4) {
          // Approach from whichever side of the Trampoline Crate we are already on (left for pushers, right for scout)!
          const fromLeft = bot.b.cx < crate.cx;
          const approach = fromLeft ? crate.x - 22 : crate.right + 22;
          if (guardLevi.awake && Math.abs(guardLevi.x - bot.b.cx) < 68) {
            bot.jump = true;
            bot.steer(Math.sign(crate.cx - bot.b.cx) || 1);
            yield;
            continue;
          }
          if (Math.abs(bot.b.cx - approach) > 16) {
            bot.steer(Math.sign(approach - bot.b.cx));
            yield;
            continue;
          }
          bot.jump = true;
          bot.steer(fromLeft ? 1 : -1);
          yield;
          for (let t = 0; t < 35 && bot.b.vy > -750 && !win(); t++) {
            bot.jump = bot.b.vy < 0;
            bot.steer(Math.sign(crate.cx - bot.b.cx));
            yield;
          }
        }
        while ((!bot.p.grounded || bot.b.vy < 0) && !win()) {
          const aim = x0 + 13.7 * TILE;
          if (Math.abs(bot.b.cx - aim) > 8) bot.steer(Math.sign(aim - bot.b.cx));
          yield;
        }
        yield;
      }

      // Wait on Rampart `topPad` until Boss RC-Levi is booted AND Cracked Vault Wall is smashed!
      const apronSafe = x0 + 13.1 * TILE + topIdx * 24;
      const padSpot = topPadX + ((topNeed - 1) / 2 - topIdx) * 28;
      let resting = false;
      while (!vaultOpen() && !win()) {
        // Step onto topPad once ground team is ready / dogPad is active, or hold topPad so Blast Shield opens immediately when dogPad hits!
        if (topPad.sunk > 0.62) resting = true;
        if (resting && topPad.sunk < 0.14) resting = false;
        const groundReady = bot.on(r('dogPad')) || guardLevi.daze > 0;
        const dest = !resting && groundReady ? padSpot : apronSafe;
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (dest === apronSafe && bot.b.bottom > upperY + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }

      // Boss RC-Levi is GONE and Cracked is SMASHED! Step OFF topPad onto the One-Way Apron so Blast Shield SLAMS SHUT!
      while (!win()) {
        if (topIdx === 0) {
          // First wait until Blast Shield is completely closed (`bottom >= upperY - 4`) and all tennis balls past Shield are gone!
          const launcher = bot.w.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher && e.props.x >= x0 && e.props.x <= endX && Math.abs(e.props.y - upperY) < 4)!;
          const shieldClosed = shield.slab.bottom >= upperY - 4;
          const clearBalls = launcher.balls.every((b) => b.x < shield.slab.x);
          if (!shieldClosed || !clearBalls) {
            const d = apronSafe - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            if (bot.b.bottom > upperY + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
            yield;
            continue;
          }
          // Walk safely LEFT through the smashed Cracked Vault Wall onto `win`!
          const d = winX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          if (bot.b.bottom > upperY + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        } else {
          // Other top players stay off topPad on the One-Way Apron until `win` latches!
          const d = apronSafe - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          if (bot.b.bottom > upperY + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
      }

      // `win` is latched! Walk right off the One-Way Apron down the 1.2t drop chute to the Ground Exit Gate!
      while (bot.b.bottom < floor - 6) {
        bot.right = true;
        yield;
      }
      yield* bot.until(() => bot.p.grounded);
      yield* bot.idle(0.12 + topIdx * 0.1);
      yield* bot.go(endX - topIdx * 20, { through: true });
      return;
    }

    // --- Ground Team (`lowNeed` players): Boop Guard Evil Levi dizzy right on `dogPad` and hold `dogPad` until vault opens! ---
    const topPlayers = Array.from({ length: topNeed }, (_, k) => bot.w.players[bot.n - 1 - k]);
    const myDogSpot = dogPadX + ((lowNeed - 1) / 2 - lowIdx) * 24;

    while (!vaultOpen() && !win()) {
      // Wait cleanly on the left side of dogPad until all top players have bounced onto Upper Rampart!
      if (!topPlayers.every(onUpper)) {
        const waitX = x0 + 6.4 * TILE - lowIdx * 24;
        const d = waitX - bot.b.cx;
        if (Math.abs(d) > 10) bot.steer(Math.sign(d));
        yield;
        continue;
      }

      const leviOnPad = Math.abs(guardLevi.x - dogPadX) < dogPad.width / 2 - 6;
      if (lowIdx === 0) {
        // Lead ground player: if Guard Levi is awake, lure him onto dogPad & boop him dizzy (weight 2)!
        if (guardLevi.awake) {
          if (!leviOnPad) {
            // Stand on the opposite side of dogPad from Guard Levi so he lunges straight onto dogPad!
            const lureX = guardLevi.x < dogPadX ? dogPadX + 18 : dogPadX - 18;
            const d = lureX - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            yield;
          } else {
            // Guard Levi is on dogPad! Jump onto his fluffy head to boop him dizzy right on dogPad!
            const d = guardLevi.x - bot.b.cx;
            if (bot.p.grounded) {
              if (Math.abs(d) < 70) { bot.jump = true; bot.steer(Math.sign(d) || 1); }
              else bot.steer(Math.sign(d));
            } else {
              bot.jump = bot.b.vy < 0;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            }
            yield;
          }
        } else {
          // Guard Levi is sitting dizzy! Stand on dogPad (or re-boop if he's sitting off-pad)!
          const d = myDogSpot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
      } else {
        // Other ground players: step onto dogPad while Guard Levi is dizzy (including daze === 0.1 pin!) or stay safe to the left while lead boops him!
        if (guardLevi.daze > 0) {
          const d = myDogSpot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        } else {
          const safeX = x0 + 7.1 * TILE - lowIdx * 22;
          const d = safeX - bot.b.cx;
          if (Math.abs(d) > 10) bot.steer(Math.sign(d));
          yield;
        }
      }
    }

    // Vault is open! Step completely OFF `dogPad` (to the left at 6.6t) so `dogPad & topPad & !win` stays FALSE
    // even as the top player walks left across `topPad` to latch `win`!
    while (!win()) {
      const waitX = x0 + 6.8 * TILE - lowIdx * 26;
      if (guardLevi.awake && Math.abs(guardLevi.x - bot.b.cx) < 76) {
        bot.jump = bot.p.grounded || bot.b.vy < 0;
        bot.steer(Math.sign(guardLevi.x - bot.b.cx) || 1);
        yield;
        continue;
      }
      const d = waitX - bot.b.cx;
      if (Math.abs(d) > 10) bot.steer(Math.sign(d));
      yield;
    }
    yield* bot.idle(0.25 + lowIdx * 0.32);
    // Walk right, dodging Guard Levi if awake, hop cleanly over the Trampoline Crate, and exit!
    while (bot.b.cx < endX) {
      if (guardLevi.awake && bot.b.cx < x0 + 12.2 * TILE && Math.abs(guardLevi.x - bot.b.cx) < 74) {
        bot.jump = bot.p.grounded || bot.b.vy < 0;
        bot.right = true;
        yield;
        continue;
      }
      if (bot.b.bottom < floor - 6 && bot.b.cx >= crate.x - 10 && bot.b.cx <= crate.right + 16) {
        bot.jump = bot.b.vy < 0;
        bot.right = true;
        yield;
        continue;
      }
      bot.jump = bot.p.grounded ? (bot.b.right > crate.x - 20 && bot.b.x < crate.right) : bot.b.vy < 0;
      bot.right = true;
      yield;
    }
  },
});

/**
 * 5. Grad Fakeout ({ ride }):
 * Flat golden carpet -> FakeExit ('Congratulations, graduates!') launching the leader backward into a harmless
 * elevated MoonZone (g: 0.45, +2.0t above floor) + 2 high Neon Bumpers for slow-mo confetti pinball ->
 * sign 'Just kidding! Photo time ->'!
 */
export const gradFakeout = (): Room => ({
  lay(b, r) {
    b.sign('CLASS OF 2026!\nStep right through!', 1.0, 4.8);
    const startX = b.x, floor = b.y;
    b.flat(6.2);
    // Slick red-carpet Ice runway right into the painted FakeExit so eager leaders slide straight into the prank!
    b.add(Ice, { x: b.x, y: floor, w: 3.3 * TILE, slip: 0.14 });
    b.flat(3.3);
    const fx = b.x;
    b.add(FakeExit, { x: fx, y: floor }).mark(r('fake'), 32);

    // Harmless elevated MoonZone (+2.0t above floor) + 3 high Neon Bumpers + mid-air punchline for slow-mo confetti pinball!
    b.sign('WHOA!! PAINTED ON!!', -6.8, 7.2);
    b.add(MoonZone, {
      x: fx - 8.4 * TILE, y: floor - 8.8 * TILE, w: 8.8 * TILE, h: 6.8 * TILE,
      gravity: 0.45,
    });
    b.add(Bumper, { x: fx - 3.6 * TILE, y: floor - 3.8 * TILE, r: 22, power: 620, color: '#ff2ec4' });
    b.add(Bumper, { x: fx - 6.0 * TILE, y: floor - 4.5 * TILE, r: 22, power: 620, color: '#ffd43b' });
    b.add(Bumper, { x: fx - 7.5 * TILE, y: floor - 3.8 * TILE, r: 20, power: 580, color: '#00e5ff' });

    b.flat(2.8);
    b.sign('Classic Levi.\nReal photo ahead ->', 0.4, 4.6);
    b.flat(4.5).mark(r('end'), -24);
    void startX;
  },
  *solve(bot, r) {
    const fakeX = bot.at(r('fake')), endX = bot.at(r('end'));
    const fake = bot.w.entities.find((e): e is FakeExit => e instanceof FakeExit && Math.abs(e.props.x + 32 - fakeX) < 6)!;
    if (bot.role === 0) {
      yield* bot.go(fakeX, { tol: 6, max: 6 });
      yield* bot.until(() => fake.state.down && bot.p.grounded && bot.p.stun <= 0);
    } else {
      // Walk forward onto the carpet behind the leader so PACK (795px) never leashes the leader!
      yield* bot.go(fakeX - 150 - bot.role * 26, { tol: 16, max: 5 });
      yield* bot.until(() => fake.state.down);
    }
    yield* bot.go(endX - bot.role * 18, { through: true });
  },
});

/**
 * 6. Grad Ceremony ({ dance, together, ride }):
 * DanceFloor({ rounds: 2, secret: true, emits: photo }) -> gate(photo, stay: true) -> Giant Drum (need: n, lift: 8.5t)
 * under Golden Sky MoonZone starting 3.0t ABOVE the Drum (gravity: 0.45, when: photo) -> slow-mo cap-toss up to the
 * widened +14.0t Cloud Graduation Podium straight into exit()!
 */
export const gradCeremony = (): Room => ({
  lay(b, r) {
    const danceW = crowd(b.n, 3);
    const drumW = crowd(b.n, 2.5);
    const floor = b.y;

    b.flat(2.0);
    b.sign('STRIKE A POSE!\nCopy the cam!', -4.8, 3.8);
    b.add(DanceFloor, { x: b.x, y: floor, w: danceW, rounds: 2, emits: r('photo'), secret: true });
    b.mark(r('dance'), danceW / 2).flatPx(danceW).flat(1.0);
    gate(b, r('photo'), r('gate'), { stay: true }).flat(2.2);

    // Giant Drum (need: n, lift: 8.5 * TILE) grounded on a solid base
    const drumX = b.x;
    b.sign('3... 2... 1...\nCAP TOSS TOGETHER!', 0.1, 3.8);
    b.sign('WE MADE IT!!', 0.3, 6.8);
    b.sign('BEST CREW EVER!', 0.1, 11.0);
    b.add(Drum, { x: drumX, y: floor, w: drumW, need: b.n, lift: 8.5 * TILE });
    b.block(0, -0.75, drumW / TILE, 22);
    b.mark(r('drum'), drumW / 2);

    // Golden Sky MoonZone starting 3.0t ABOVE the Drum (normal jumps stay Earth gravity; group bounce floats to +15.8t!)
    b.add(MoonZone, {
      x: drumX - 0.6 * TILE, y: floor - 16.6 * TILE, w: drumW + 1.2 * TILE, h: 13.6 * TILE,
      gravity: 0.45, when: r('photo'),
    });

    // Widened +14.0t Cloud Graduation Podium (one-way over the Drum -> solid deck into exit!)
    b.block(-0.5, 14.0, drumW / TILE + 0.5, 0.45, true);
    b.x += Math.round(drumW);
    b.rise(14.0).mark(r('top'));
    b.sign('CONGRATS, GRADUATES!', 0.2, 3.8);
    // Optional high golden confetti bumper above the Cloud Podium for victory hops!
    b.add(Bumper, { x: b.x + 1.8 * TILE, y: b.y - 4.4 * TILE, r: 20, power: 620, color: '#ffd43b' });
    b.flat(3.0);
  },
  *solve(bot, r) {
    const club = bot.w.entities.find((e): e is DanceFloor => e instanceof DanceFloor && e.props.emits === r('photo'))!;
    const floor = bot.floorAt(r('drum')), topY = floor - 14.0 * TILE;
    const drumCx = bot.at(r('drum'));

    // Phase 1: Secret 2-round Graduation Photo Dance!
    while (!bot.on(r('photo'))) {
      while (!bot.p.grounded || Math.abs(bot.spread(r('dance')) - bot.b.cx) > 60) {
        yield* bot.go(bot.spread(r('dance')), { max: 1.2 });
        yield;
      }
      for (let t = 0; t < 12 + bot.seat * 7; t++) yield;
      if (club.state.done) { yield; continue; }
      const lead = bot.w.players[club.dancer];
      const move = lead === bot.p ? club.wants : lead.emote?.id;
      if (move !== undefined && bot.p.emote?.id !== move) bot.p.react(bot.w, move);
      yield;
    }
    yield* bot.idle(0.45);

    // Phase 2: Giant Drum cap-toss into Golden Sky MoonZone up to the +14.0t Cloud Graduation Podium!
    const there = () => bot.mates.every((p) => p.body.bottom <= topY + 4 && p.grounded);
    yield* bot.lineUp(drumCx + (bot.n - 1) * 16);
    while (!(yield* bot.agree(there))) {
      if (bot.b.bottom < floor - TILE) {
        yield* bot.go(drumCx - crowd(bot.n, 2.5) / 2 - 28, { max: 4 });
      }
      yield* bot.settle();
      yield* bot.sync();
      yield* bot.walk(bot.spread(r('drum')));
      yield* bot.settle();
      yield* bot.sync();
      yield* bot.hop();
      yield* bot.idle(0.28);
      // Wait for slow-mo MoonZone ascent & landing on the +14.0t Cloud Podium!
      while (!bot.p.grounded) {
        const d = bot.spread(r('drum')) - bot.b.cx;
        if (Math.abs(d) > 10) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.settle();
    }
    yield* bot.idle(0.2);
  },
});
