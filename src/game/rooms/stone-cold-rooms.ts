import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Gale } from '../entities/gale.ts';
import { Laser } from '../entities/laser.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd } from '../level/scale.ts';
import { arrival, button, gate } from './parts.ts';
import type { Room } from './room.ts';

const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

function placeSinkPad(
  b: Parameters<Room['lay']>[0],
  wPx: number,
  emits: string,
  o: { need?: number; depth?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const x = b.x, y = b.y, depth = o.depth ?? 80;
  b.add(SinkPad, { x, y, w: wPx, emits, depth, ...o });
  b.add(Spikes, { x: x + 2, y: y + depth, w: wPx - 4, off: o.until });
  b.block(0, -(depth + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/** Float straight up an Updraft well and glide right onto a Sky Loft at `loftY`. */
function* floatToLoft(bot: Bot, wellX: number, loftY: number, gateClearX: number, abort: () => boolean): Script {
  while (!abort()) {
    if (bot.p.grounded && bot.b.bottom <= loftY + 4 && bot.b.cx >= gateClearX) return;
    if (bot.b.bottom <= loftY - 6 && bot.b.cx >= wellX - 36) {
      bot.right = true;
    } else if (bot.b.bottom <= loftY + 4 && bot.b.cx >= wellX + 36) {
      bot.right = true;
    } else {
      const d = wellX - bot.b.cx;
      if (Math.abs(d) > 8) bot.steer(Math.sign(d));
    }
    yield;
  }
}

/**
 * Diving Bell ("Stone Through the Updraft"):
 * Turn to stone to sink straight down through an always-on Updraft well onto a bottom hold button,
 * lifting a Toothed Crusher Gate onto the 4.2t Sky Loft; release stone to shoot back up like a cork!
 * At 4-7p, adds Well 2 + Toothed Crusher Gate 2 (`d1 & d2 | done`) + RC-Car Evil Levi (`done` latch `need: 2`).
 */
export const divingBell = (): Room => ({
  lay(b, r) {
    b.uses('stone');
    const two = b.n >= 4;
    const floor = b.y;
    const loftH = 4.2 * TILE;
    const loftY = floor - loftH;
    const gateH = 112;

    b.flatPx(crowd(b.n, 0.5)).mark(r('stage'));
    b.sign('Turn STONE to sink!', -0.4, 3.3);
    const well1X = b.x;

    // Always-on Updraft Well 1 (2.5t = 100px deep, bottom button d1)
    b.rise(-2.5);
    b.add(Updraft, { x: b.x, y: b.y, w: 2.0 * TILE, h: 8.0 * TILE, speed: 350 });
    b.add(Button, { x: b.x + 12, y: b.y, w: 56, emits: r('d1'), need: 1, linger: 0.25, until: r('done') });
    b.mark(r('d1'), 40).flat(2.0).rise(2.5);

    if (two) {
      b.sign('Both bells!', 0.0, 3.3);
      b.mark(r('island'), 0.9 * TILE).flat(1.8);
      // Always-on Updraft Well 2 (2.5t = 100px deep, bottom button d2)
      b.rise(-2.5);
      b.add(Updraft, { x: b.x, y: b.y, w: 2.0 * TILE, h: 8.0 * TILE, speed: 350 });
      b.add(Button, { x: b.x + 12, y: b.y, w: 56, emits: r('d2'), need: 1, linger: 0.25, until: r('done') });
      b.mark(r('d2'), 40).flat(2.0).rise(2.5);
    }

    // Starry Splash Canopy above the Updraft well(s): ignites on `done` so cork-launches soar while Stone divers drop like anvils!
    b.add(MoonZone, { x: well1X - 8, y: floor - 6.6 * TILE, w: (two ? 6.2 : 2.4) * TILE, h: 2.2 * TILE, gravity: 0.56, when: r('done') });

    b.flat(0.4);
    const loftX = b.x;
    b.sign('Release = CORK LAUNCH!', -2.4, 6.4);
    b.sign('Sky Loft ->', 3.2, 6.4);
    b.mark(r('loft'));

    // Permanent Lower Exit Gate sealing the underside of the Sky Loft until `done` latches (sinks into floor!)
    const underH = loftH - 0.6 * TILE; // 144px, flush to Sky Loft underside
    b.add(Mover, { x: loftX, y: floor - underH, w: 32, h: underH, dy: underH, when: r('done'), stay: true, look: 'wall', speed: 380 });
    b.mark(r('exit'), 16);

    const loftW = two ? 11.4 : 9.2;
    // Solid Sky Loft deck (0.6t thick, top at floor - 4.2t)
    b.block(0, 4.2, loftW, 0.6, false);

    // Toothed Crusher Gate 1 on Sky Loft (`d1 | done`) + solid ceiling wall above it
    b.block(0, 30, 0.8, 30 - (4.2 + gateH / TILE));
    b.add(Mover, {
      x: loftX, y: loftY - gateH, w: 32, h: gateH, dy: -gateH + 6,
      when: `${r('d1')} | ${r('done')}`, crush: true, look: 'gate', speed: 380, returnSpeed: 280,
    });

    if (two) {
      // Airlock + Toothed Crusher Gate 2 (`d1 & d2 | done`) + solid ceiling wall above it
      const g2Off = 2.0; // 1.2t airlock between Gate 1 (0..0.8) and Gate 2 (2.0..2.8)
      b.block(g2Off, 30, 0.8, 30 - (4.2 + gateH / TILE));
      b.add(Mover, {
        x: loftX + g2Off * TILE, y: loftY - gateH, w: 32, h: gateH, dy: -gateH + 6,
        when: `${r('d1')} & ${r('d2')} | ${r('done')}`, crush: true, look: 'gate', speed: 380, returnSpeed: 280,
      });
      b.add(EvilLevi, { x: loftX + 3.8 * TILE, to: loftX + 8.8 * TILE, y: loftY, startX: loftX + 7.2 * TILE, rc: true });
      const doneW = 84;
      const doneX = loftX + Math.round(9.1 * TILE);
      b.add(Button, { x: doneX, y: loftY, w: doneW, emits: r('done'), need: 2, latch: true });
      b.mark(r('done'), doneX - loftX + doneW / 2);
    } else {
      b.add(EvilLevi, { x: loftX + 2.0 * TILE, to: loftX + 7.0 * TILE, y: loftY, startX: loftX + 5.6 * TILE });
      const doneW = 60;
      const doneX = loftX + Math.round(7.3 * TILE);
      b.add(Button, { x: doneX, y: loftY, w: doneW, emits: r('done'), need: 1, latch: true });
      b.mark(r('done'), doneX - loftX + doneW / 2);
    }

    b.flat(loftW + 2.4).mark(r('end'), -32);
  },
  *solve(bot, r) {
    const two = bot.n >= 4;
    const k = two ? 2 : 1;
    const runners = two ? 2 : 1;
    const stage = bot.at(r('stage'));
    const d1X = bot.at(r('d1'));
    const d2X = two ? bot.at(r('d2')) : d1X;
    const islandX = two ? bot.at(r('island')) : stage - 24;
    const loftX = bot.at(r('loft'));
    const doneX = bot.at(r('done'));
    const endX = bot.at(r('end'));
    const floor = bot.floorAt(r('stage'));
    const loftY = floor - 4.2 * TILE;
    const done = () => bot.on(r('done'));
    const gatesOpen = () => (two ? bot.on(r('d1')) && bot.on(r('d2')) : bot.on(r('d1')));

    yield* bot.lineUp(stage - 20);

    if (bot.role < k) {
      // Divers: role 0 takes the farther well (d2 at 4-7p, d1 at 2-3p), role 1 takes d1.
      const myWell = two && bot.role === 0 ? d2X : d1X;
      // Walk straight to target well center (never call bot.go near an Updraft or it floats forever waiting to land!)
      while (bot.b.cx < myWell - 8) { bot.right = true; yield; }
      while (!done()) { bot.action = true; yield; }
      // Release Stone -> Updraft shoots us straight up like a cork!
      while (bot.b.bottom > floor - 10) {
        const d = myWell - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        yield;
      }
      for (let t = 0; t < 24; t++) { bot.right = true; yield; }
      yield* bot.go(endX, { through: true });
      return;
    }

    if (bot.role < k + runners) {
      const rIdx = bot.role - k;
      const launchWell = two ? d2X : d1X;
      const waitX = stage - 20 - (bot.role - k) * 32;
      yield* bot.hold(waitX, () => gatesOpen() || done());
      yield* bot.idle(0.35 + rIdx * 0.55);

      if (!done()) {
        if (two) {
          // Sprint straight across Well 1 & middle island into Well 2 without calling bot.go near the updraft!
          while (bot.b.cx < d2X - 24 && !done()) { bot.right = true; yield; }
        }
        const gateClear = loftX + (two ? 3.2 * TILE : 1.2 * TILE);
        yield* floatToLoft(bot, launchWell, loftY, gateClear, done);
        const spot = doneX + (rIdx - (runners - 1) / 2) * 32;
        if (!done()) yield* bot.go(spot, { tol: 8, max: 12 });
        yield* bot.hold(spot, done);
      }
      yield* bot.idle(0.2 + rIdx * 0.1);
      yield* bot.go(endX, { through: true });
      return;
    }

    // Extra Watchers (at 3p, 5-7p): stay close enough for PACK and clear of the Launch Well
    const wIdx = bot.role - (k + runners);
    if (two && wIdx < 2) {
      yield* bot.idle(0.5 + wIdx * 0.35);
      // Cross Well 1 onto the middle island (keeps everyone well within PACK)
      while (bot.b.cx < islandX - 18 + wIdx * 28 && !done()) { bot.right = true; yield; }
      const park = islandX - 16 + wIdx * 32;
      yield* bot.hold(park, done);
    } else {
      const park = stage - 24 - Math.max(0, wIdx - (two ? 2 : 0)) * 30;
      yield* bot.hold(park, done);
    }
    yield* bot.idle(0.25 + wIdx * 0.12);
    yield* bot.go(endX, { through: true });
  },
});

/**
 * Turret Cart ("Armored Spring Tank"):
 * A low bouncy Trampoline Cart (w=92, h=24) under a 3.2t ceiling with a 2.9t Launch Chimney before a 4.6t Sky Loft.
 * An always-on Laser at `floor - 31` (3px above the cart!) fries pushers unless Stone Rider(s) sit on the cart
 * (cancelling its bounce AND blocking the laser!) while pushers heave it into the chimney. Once parked, pushers
 * turn to Stone as the riders release Stone to rocket `-940` up the chimney onto the Sky Loft!
 */
export const turretCart = (): Room => ({
  lay(b, r) {
    b.uses('stone');
    const two = b.n >= 4;
    const pushNeed = Math.max(1, Math.floor(b.n / 2));
    const floor = b.y;
    const loftH = 4.6 * TILE;
    const loftY = floor - loftH;

    b.flatPx(crowd(b.n, 0.5)).mark(r('crate'));
    const crateX = b.x;
    b.sign('Sit STONE on cart!', -0.6, 2.7);
    b.sign('Heave into chimney ->', 2.4, 2.4);
    b.add(Box, { x: crateX, y: floor, w: 92, h: 24, bouncy: true, need: pushNeed });

    // 8.0t corridor to Sky Loft wall: 3.2t ceiling leaves a 2.9t Launch Chimney [5.1t..8.0t]
    const corridorT = 8.0;
    const chimneyT = 2.9;
    b.block(-0.5, 30, corridorT - chimneyT + 0.5, 30 - 3.2, false);
    b.flat(corridorT);

    const loftX = b.x;
    b.sign('Release = BLAST OFF!', -2.8, 5.4);
    b.sign('VIP Tank Roof', 2.4, 6.8);
    b.mark(r('wall'));

    // Permanent Lower Exit Gate sealing the underside of the Sky Loft until `done` latches (sinks into floor!)
    const underH = loftH - 0.6 * TILE; // 160px, flush to Sky Loft underside
    b.add(Mover, { x: loftX, y: floor - underH, w: 32, h: underH, dy: underH, when: r('done'), stay: true, look: 'wall', speed: 380 });
    b.mark(r('exit'), 16);

    // Crate dock pad inside the Launch Chimney: shuts off the laser ONLY once the cart is parked flush against the wall
    // (otherwise releasing Stone on the 24px cart would be fried on Tick 0 before launching -940!)
    b.add(Button, { x: loftX - 44, y: floor, w: 42, emits: r('dock'), need: b.n + 1, boxes: true, until: r('done') });

    // Always-on Laser at floor - 31 (3px above the 24px-tall cart, fries standing pushers!)
    // Mounted at loftX + 2 so a Stone Rider anywhere on the cart (right <= loftX) has d >= +2 >= -4.
    const laserRange = loftX + 2 - (crateX + 94);
    b.add(Laser, { x: loftX + 2, y: floor - 31, aim: 'left', range: laserRange, off: `${r('dock')} | ${r('done')}` });

    // Solid 4.6t Sky Loft with Evil Levi + `done` latch + celebratory Zero-G Hero Dismount!
    const loftW = two ? 8.8 : 8.2;
    b.block(0, 4.6, loftW, 0.6, false);
    b.add(EvilLevi, { x: loftX + 1.8 * TILE, to: loftX + (loftW - 2.2) * TILE, y: loftY, speed: two ? 82 : 66 });
    const doneW = two ? 80 : 58;
    const doneX = loftX + Math.round((loftW - 0.1) * TILE - doneW);
    b.add(Button, { x: doneX, y: loftY, w: doneW, emits: r('done'), need: two ? 2 : 1, latch: true });
    b.add(MoonZone, { x: loftX, y: loftY - 4.4 * TILE, w: loftW * TILE, h: 4.4 * TILE, gravity: 0.45, when: r('done') });
    b.add(Bumper, { x: loftX + 3.8 * TILE, y: loftY - 3.6 * TILE, r: 22, power: 680, when: r('done'), color: '#00f5d4' });
    b.mark(r('done'), doneX - loftX + doneW / 2);

    b.flat(loftW + 2.4).mark(r('end'), -32);
  },
  *solve(bot, r) {
    const two = bot.n >= 4;
    const riders = two ? 2 : 1;
    const crateStart = bot.at(r('crate'));
    const wallX = bot.at(r('wall'));
    const doneX = bot.at(r('done'));
    const endX = bot.at(r('end'));
    const floor = bot.floorAt(r('crate'));
    const loftY = floor - 4.6 * TILE;
    const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
    const done = () => bot.on(r('done'));
    const parked = () => wallX - crate.right <= 6;

    const riderSeated = (role: number) => {
      const p = who(bot, role);
      return p.stone && p.grounded && p.body.bottom === crate.y && p.body.cx >= crate.x + 8 && p.body.cx <= crate.right - 8;
    };
    const allRidersSeated = () => Array.from({ length: riders }, (_, i) => i).every(riderSeated);
    const allPushersStone = () => Array.from({ length: bot.n - riders }, (_, i) => riders + i).every((role) => {
      const p = who(bot, role);
      return p.stone && p.grounded;
    });

    yield* bot.lineUp(crateStart - 26);

    if (bot.role < riders) {
      // Riders: hop onto the bouncy cart and hold Stone BEFORE landing to cancel bounce & block the laser!
      const rIdx = bot.role;
      const offsetOnCart = riders === 1 ? 46 : rIdx === 0 ? 64 : 26;
      yield* bot.until(() => rIdx === 0 || riderSeated(rIdx - 1) || done());

      while (!riderSeated(rIdx) && !done()) {
        const target = crate.x + offsetOnCart;
        if (bot.p.grounded && bot.b.bottom >= floor - 2) {
          const approach = crate.x - 18;
          if (Math.abs(bot.b.cx - approach) > 12) yield* bot.go(approach, { tol: 8, max: 2 });
          bot.jump = true; bot.right = true; yield;
          while (!bot.p.grounded && !done()) {
            const d = target - bot.b.cx;
            if (Math.abs(d) < 12 && bot.b.bottom <= crate.y + 4) {
              bot.action = true;
            } else {
              bot.jump = bot.b.vy < 0 && bot.b.bottom > crate.y - 24;
              if (Math.abs(d) > 4) bot.steer(Math.sign(d));
            }
            yield;
          }
          if (bot.b.bottom === crate.y && bot.b.cx >= crate.x + 8 && bot.b.cx <= crate.right - 8) {
            bot.action = true;
            break;
          }
        }
        yield;
      }

      // Ride the cart as Stone all the way into the chimney, and stay Stone until all Pushers turn Stone!
      while (!done() && !(parked() && allPushersStone())) {
        bot.action = true;
        yield;
      }

      // Release Stone -> cart rockets us -940 straight up the chimney onto the 4.6t Sky Loft!
      const onLoft = () => bot.p.grounded && bot.b.bottom <= loftY + 4 && bot.b.cx >= wallX + 2;
      // First rider (rIdx 0) takes the RIGHT side of the button so Rider 1 never has to climb over Rider 0!
      const spot = doneX + ((riders - 1) / 2 - rIdx) * 30;
      while (!onLoft() && !done()) {
        if (bot.p.grounded && bot.b.bottom <= loftY + 4) {
          bot.right = true;
        } else if (!bot.p.grounded && bot.b.bottom <= loftY + 56) {
          bot.right = true;
        } else if (bot.p.grounded && bot.b.bottom >= floor - 2) {
          // If knocked off, hop back onto cart
          bot.jump = true;
          bot.steer(Math.sign(crate.cx - bot.b.cx));
        }
        yield;
      }
      if (!done()) yield* bot.go(spot, { tol: 8, max: 12 });
      yield* bot.hold(spot, done);
      yield* bot.idle(0.2 + rIdx * 0.1);
      yield* bot.go(endX, { through: true });
      return;
    }

    // Pushers: wait behind cart until all Riders are seated as Stone, heave into chimney, then hold Stone!
    yield* bot.hold(crateStart - 30 - bot.role * 30, () => allRidersSeated() || done());
    while (!parked() && !done()) {
      bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
      yield;
    }
    // Hold Stone so the unblocked laser cannot toast us while the Riders launch!
    while (!done()) {
      bot.action = true;
      yield;
    }
    // Laser is OFF & Lower Exit Gate is OPEN: release Stone and push/cross cleanly to exit
    yield* bot.idle(0.15);
    while (crate.x < wallX + 70 && bot.b.cx < crate.x + 8) {
      bot.right = true;
      yield;
    }
    yield* bot.go(endX, { through: true });
  },
});

/**
 * Totem Kennel ("Stone Totem Pole + RC Levi Boop"):
 * 2.3t drop into a kennel with a cliff-face horizontal Laser at `kennelY - 20` (plus a 2nd Laser at `kennelY - 54`
 * at 4-7p!), a wide `Button(done, need: n + 2, latch: true)` flush at the cliff face, and RC-Car Evil Levi (`lunge: false`).
 * Shield 1 (and Shield 2 stacked as a 2-high Stone Totem Pole on Shield 1's head at 4-7p!) plug the lasers right on the
 * button while teammates boop RC-Car Evil Levi dizzy (`weight: 2`) onto the button!
 */
export const totemKennel = (): Room => ({
  lay(b, r) {
    b.uses('stone');
    if (b.n >= 4) b.uses('stack');
    const two = b.n >= 4;

    b.flatPx(crowd(b.n, 0.5)).mark(r('cliff'));
    const cliffX = b.x;
    b.sign(two ? 'Stack 2 STATUES!' : 'Drop STONE to plug!', -1.6, 3.2);

    // 2.3t (92px) drop into the kennel
    b.rise(-2.3);
    const kennelY = b.y;
    b.sign('Boop RC Levi dizzy!', 2.2, 3.4);
    const btnW = Math.max(200, (b.n + 2) * 34);
    const extraW = 3.2 * TILE;
    const kennelW = btnW + extraW;

    // Cliff-face horizontal Laser(s) shooting right across the kennel
    b.add(Laser, { x: cliffX + 2, y: kennelY - 20, aim: 'right', range: kennelW - 4, off: r('done') });
    if (two) {
      b.add(Laser, { x: cliffX + 2, y: kennelY - 54, aim: 'right', range: kennelW - 4, off: r('done') });
    }

    // Wide Button flush at cliff face requiring ALL n players + dazed Evil Levi (weight 2)
    b.add(Button, { x: cliffX, y: kennelY, w: btnW, emits: r('done'), need: b.n + 2, latch: true });
    b.mark(r('done'), btnW / 2);

    // RC-Car Evil Levi patrolling across the button (`lunge: false` for predictable timing)
    b.add(EvilLevi, { x: cliffX + 1.8 * TILE, to: cliffX + kennelW - 14, y: kennelY, startX: cliffX + btnW + 24, rc: true, lunge: false });
    // Once lasers drop, the kennel turns weightless so the Stone Totem Pole can spring into the air!
    b.add(MoonZone, { x: cliffX, y: kennelY - 4.8 * TILE, w: kennelW, h: 4.8 * TILE, gravity: 0.45, when: r('done') });

    b.flatPx(kennelW);
    gate(b, r('done'), r('exit'), { stay: true });
    b.sign('Good boy, Levi!', 0.2, 3.0);
    b.flat(2.4).mark(r('end'), -32);
  },
  *solve(bot, r) {
    const two = bot.n >= 4;
    const shields = two ? 2 : 1;
    const cliffX = bot.at(r('cliff'));
    const btnW = Math.max(200, (bot.n + 2) * 34);
    const kennelY = bot.floorAt(r('done'));
    const endX = bot.at(r('end'));
    const done = () => bot.on(r('done'));
    const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === kennelY && e.props.x > cliffX)!;

    const s1Ready = () => {
      const p = who(bot, 0);
      return p.stone && p.grounded && p.body.bottom === kennelY && p.body.x <= cliffX + 12;
    };
    const s2Ready = () => {
      if (!two) return true;
      const p = who(bot, 1);
      return p.stone && p.grounded && p.body.bottom <= kennelY - 34 && p.body.x <= cliffX + 14;
    };
    const totemReady = () => s1Ready() && s2Ready();

    yield* bot.lineUp(cliffX - 24);

    if (bot.role === 0) {
      // Shield 1: step just off the cliff lip and drop straight down as Stone to plug Laser 1 on the button!
      while (bot.p.grounded && bot.b.x < cliffX && !done()) { bot.right = true; yield; }
      while (!done()) { bot.action = true; yield; }
      yield* bot.idle(0.15);
      yield* bot.go(endX, { through: true });
      return;
    }

    if (two && bot.role === 1) {
      // Shield 2: wait for Shield 1 to land, then step off directly onto Shield 1's head as a Stone Totem Pole!
      yield* bot.hold(cliffX - 26, () => s1Ready() || done());
      const s1 = who(bot, 0);
      while (bot.p.grounded && bot.b.x < s1.body.x && !done()) { bot.right = true; yield; }
      bot.perched = true;
      while (!done()) { bot.action = true; yield; }
      bot.perched = false;
      yield* bot.idle(0.2);
      yield* bot.go(endX, { through: true });
      return;
    }

    const othersReady = () => Array.from({ length: bot.n - shields - 1 }, (_, i) => shields + 1 + i).every((role) => {
      const p = who(bot, role);
      return p.stone && p.grounded && p.body.bottom >= kennelY - 76 && p.body.bottom <= kennelY + 2 && p.body.cx >= cliffX + 32 && p.body.cx <= cliffX + btnW - 10;
    });

    if (bot.role > shields) {
      // Non-booper teammates: drop strictly one-by-one in FAR-TO-NEAR order so nobody ever lands on an earlier
      // Stone teammate's head, and leap cleanly clear of Shield 2's head at the cliff face!
      const nonBoopers = bot.n - shields - 1;
      const mIdx = bot.role - (shields + 1);
      const mySpot = Math.min(cliffX + btnW - 58, cliffX + 64 + (nonBoopers - 1 - mIdx) * 34);
      const prevReady = () => {
        if (mIdx === 0) return true;
        const p = who(bot, bot.role - 1);
        return p.stone && p.grounded && p.body.bottom >= kennelY - 40 && p.body.cx >= cliffX + 40;
      };
      yield* bot.hold(cliffX - 24 - (bot.role - shields) * 32, () => (totemReady() && prevReady()) || done());
      // Wait for Evil Levi to clear our drop spot before stepping off
      yield* bot.until(() => Math.abs(levi.x - mySpot) > 96 || levi.daze > 0 || done());
      // Hop off the cliff lip so we sail cleanly past the Stone Totem Pole at cliffX
      while (bot.b.cx < cliffX + 44 && !done()) {
        bot.right = true;
        if (bot.p.grounded && bot.b.right >= cliffX - 8) bot.jump = true;
        yield;
      }
      while (!(bot.p.grounded && bot.b.bottom >= kennelY - 40) && !done()) {
        if (Math.abs(bot.b.cx - mySpot) > 6) bot.steer(Math.sign(mySpot - bot.b.cx));
        yield;
      }
      while (!done()) {
        if (Math.abs(bot.b.cx - mySpot) > 12 && Math.abs(levi.x - bot.b.cx) > 74) {
          bot.steer(Math.sign(mySpot - bot.b.cx));
        } else {
          bot.action = true;
        }
        yield;
      }
      yield* bot.idle(0.15 + mIdx * 0.08);
      yield* bot.go(endX, { through: true });
      return;
    }

    // Booper (role === shields): wait for Totem + teammates, drop onto open right side of button, boop Evil Levi dizzy!
    yield* bot.hold(cliffX - 24, () => (totemReady() && othersReady()) || done());
    const safeDrop = cliffX + btnW - 26;
    // Wait until Evil Levi is heading right away from our drop spot (or already dazed)
    yield* bot.until(() => (levi.dir > 0 && levi.x > cliffX + 100) || levi.daze > 0 || done());
    while (bot.b.bottom < kennelY && !done()) {
      if (Math.abs(levi.x - bot.b.cx) < 58 && bot.b.bottom > kennelY - 46) {
        bot.action = true;
      } else {
        if (bot.p.grounded && bot.b.right >= cliffX - 8 && bot.b.cx < cliffX + 36) bot.jump = true;
        if (Math.abs(bot.b.cx - safeDrop) > 8) bot.steer(Math.sign(safeDrop - bot.b.cx));
      }
      yield;
    }

    const waitX = cliffX + btnW - 30;
    while (!done()) {
      if (levi.daze > 0) {
        // Evil Levi is sitting dizzy on the button! Land cleanly inside the button to trigger need: n + 2!
        const target = Math.max(cliffX + 46, Math.min(cliffX + btnW - 20, waitX));
        if (Math.abs(bot.b.cx - target) > 8) bot.steer(Math.sign(target - bot.b.cx));
        yield;
        continue;
      }

      const inButton = levi.x >= cliffX + 54 && levi.x <= cliffX + btnW - 14;
      const dist = levi.x - bot.b.cx;
      const approaching = levi.dir * (bot.b.cx - levi.x) > 0;
      if (bot.p.grounded) {
        if (approaching && levi.x >= cliffX + 58 && levi.x <= cliffX + btnW + 24 && Math.abs(dist) < 84 && Math.abs(dist) > 36) {
          // Jump straight up to drop cleanly onto approaching RC-Car Evil Levi's head over the button!
          bot.jump = true;
        } else if (Math.abs(dist) < 58) {
          // Too close: turn Stone so RC-Car Evil Levi zooms harmlessly past!
          bot.action = true;
        } else {
          // Wait at ambush spot on the button
          if (Math.abs(waitX - bot.b.cx) > 10) bot.steer(Math.sign(waitX - bot.b.cx));
        }
      } else {
        // Airborne: while rising hold full jump; while falling steer straight onto Evil Levi's fluffy head!
        bot.jump = bot.b.vy < 0;
        const target = inButton && bot.b.vy > -120 ? levi.x : waitX;
        if (Math.abs(target - bot.b.cx) > 4) bot.steer(Math.sign(target - bot.b.cx));
      }
      yield;
    }
    yield* bot.idle(0.15);
    yield* bot.go(endX, { through: true });
  },
});

/**
 * Going Under ("Stone Submarine"):
 * 1 (2-3p) or 2 (4-7p) fast SinkPads over Spikes turn off a 6.0t (240px) unbeatable steady Gale.
 * Divers hold Stone straight down into the spikes while Runners cross, dodge Evil Levi (`rc: n >= 4`),
 * and latch `hoist` (retracting spikes & lifting Divers safely back up — WITHOUT turning off the Gale!).
 * Then 1 Runner holds Stone at `mouth` (sheltering all 240px <= LEE 280px!) so Divers walk calmly across to `arrival` + `gate`.
 */
export const goingUnder = (): Room => ({
  lay(b, r) {
    b.uses('stone');
    const two = b.n >= 4;
    const floor = b.y;
    const calm = two ? `${r('s1')} & ${r('s2')}` : r('s1');

    b.flatPx(crowd(b.n, 0.35)).mark(r('stage'));
    b.sign('Sink as STONE!', -0.2, 3.2);

    // SinkPad 1 (and SinkPad 2 at 4-7p): fast sinkSpeed=64 & tiny linger=0.08 require Stone diving into Spikes!
    b.mark(r('s1'), 32);
    placeSinkPad(b, 64, r('s1'), { linger: 0.08, sinkSpeed: 64, perRider: 12, riseSpeed: 110, until: r('hoist') });
    if (two) {
      b.flat(0.6);
      b.mark(r('s2'), 32);
      placeSinkPad(b, 64, r('s2'), { linger: 0.08, sinkSpeed: 64, perRider: 12, riseSpeed: 110, until: r('hoist') });
    }
    b.flat(0.6);

    // 6.0t (240px) unbeatable steady Gale — does NOT turn off on `hoist`!
    const galeStart = b.x;
    const galeW = 6.0 * TILE;
    b.mark(r('galeStart'));
    b.add(Gale, { x: galeStart, y: floor - 260, w: galeW, h: 270, need: Infinity, dir: -1, off: calm });
    b.flat(6.0).mark(r('galeEnd'));

    // Mouth safe zone: Stone statue at `galeEnd + 46` (`shield.x = galeEnd + 32`) shelters entire 240px Gale
    // (240 + 32 = 272px <= LEE 280px!) AND lets Divers clear `galeEnd` completely before hopping over the statue!
    b.sign('Hold STONE here ->', 0.2, 3.2);
    b.mark(r('mouth'), 46).flat(2.4);

    // Evil Levi arena guarding `hoist` latch (`lunge: false` keeps RC-Car crisp and fair in the tight corridor)
    const leviX = b.x;
    b.add(EvilLevi, { x: leviX, to: leviX + 4.4 * TILE, y: floor, rc: two, speed: two ? 108 : 66, lunge: false });
    b.flat(4.4);

    b.sign('Hoist divers!', -0.8, 3.2);
    button(b, r('hoist'), 1, { latch: true }).flat(1.0);
    arrival(b, r('arr')).flat(0.6);
    gate(b, r('arr'), r('exit'), { stay: true });
    b.add(MoonZone, { x: b.x, y: floor - 4.6 * TILE, w: 2.6 * TILE, h: 4.4 * TILE, gravity: 0.45, when: r('arr') });
    b.flat(2.4).mark(r('end'), -32);
  },
  *solve(bot, r) {
    const two = bot.n >= 4;
    const k = two ? 2 : 1;
    const stage = bot.at(r('stage'));
    const s1X = bot.at(r('s1'));
    const s2X = two ? bot.at(r('s2')) : s1X;
    const galeEnd = bot.at(r('galeEnd'));
    const mouthX = bot.at(r('mouth'));
    const hoistX = bot.at(r('hoist'));
    const endX = bot.at(r('end'));
    const floor = bot.floorAt(r('stage'));
    const hoist = () => bot.on(r('hoist'));
    const arr = () => bot.on(r('arr'));
    const calm = () => (two ? bot.on(r('s1')) && bot.on(r('s2')) : bot.on(r('s1')));
    const pads = bot.w.entities.filter((e): e is SinkPad => e instanceof SinkPad && e.props.x >= stage && e.props.x < galeEnd);
    const windbreakRole = bot.n - k >= 2 ? k + 1 : k;
    const shelterReady = () => {
      const p = who(bot, windbreakRole);
      return p.stone && p.grounded && Math.abs(p.body.cx - mouthX) < 8;
    };
    const everyoneAcross = () => {
      const crossers = [
        ...Array.from({ length: k }, (_, i) => i),
        ...Array.from({ length: Math.max(0, bot.n - (k + 2)) }, (_, i) => k + 2 + i),
      ];
      return crossers.every((role) => who(bot, role).body.cx > mouthX + 26);
    };

    yield* bot.lineUp(stage - 20);

    if (bot.role < k) {
      // Divers: role 0 takes farther pad (s2 at 4-7p), role 1 takes s1.
      const padIdx = two ? 1 - bot.role : 0;
      const myPadX = two && bot.role === 0 ? s2X : s1X;
      const myPad = pads[padIdx];
      yield* bot.go(myPadX, { tol: 6, max: 4 });
      // Hold Stone straight down into the spikes until hoisted flush AND Windbreak Runner is Stone at `mouth`!
      while (!(hoist() && myPad.pad.y <= floor + 2 && shelterReady())) {
        bot.action = true;
        yield;
      }
      // Release Stone and walk calmly across the 240px Gale in the Runner's LEE shadow!
      yield* bot.idle(bot.role * 0.35);
      const shield = who(bot, windbreakRole);
      while (bot.b.cx < mouthX + 28) {
        bot.right = true;
        // Hop cleanly over the Stone Windbreak once our leading edge reaches them (already out of the Gale!)
        if (bot.p.grounded && bot.b.right >= shield.body.x - 1 && bot.b.cx < shield.body.right) {
          bot.jump = true;
        } else if (!bot.p.grounded && bot.b.vy < 0) {
          bot.jump = true;
        }
        yield;
      }
      yield* bot.go(bot.spread(r('arr')), { max: 12 });
      yield* bot.hold(bot.spread(r('arr')), arr);
      yield* bot.go(endX, { through: true });
      return;
    }

    // Extra Runners (5-7p): wait safely left of the Gale until hoisted + Stone Windbreak is up, then cross in the wind shadow!
    if (bot.role >= k + 2) {
      const eIdx = bot.role - (k + 2);
      yield* bot.hold(stage - 20 - eIdx * 30, () => hoist() && pads.every((p) => p.pad.y <= floor + 2) && shelterReady());
      yield* bot.idle(0.7 + eIdx * 0.45);
      const shield = who(bot, windbreakRole);
      while (bot.b.cx < mouthX + 28) {
        bot.right = true;
        if (bot.p.grounded && bot.b.right >= shield.body.x - 1 && bot.b.cx < shield.body.right) {
          bot.jump = true;
        } else if (!bot.p.grounded && bot.b.vy < 0) {
          bot.jump = true;
        }
        yield;
      }
      yield* bot.go(bot.spread(r('arr')), { max: 14 });
      yield* bot.hold(bot.spread(r('arr')), arr);
      yield* bot.go(endX, { through: true });
      return;
    }

    // Active Runners (role k and, at 3-7p, role k + 1): wait until Gale is calm, jump over SinkPad pit(s) and sprint across!
    const rIdx = bot.role - k;
    yield* bot.hold(stage - 20 - rIdx * 32, () => calm() || hoist());
    yield* bot.idle(0.1 + rIdx * 0.3);
    yield* bot.go(mouthX - 6, { tol: 12, max: 10 });

    if (bot.n - k === 1) {
      // 2p: sole Runner dodges Evil Levi, latches `hoist`, returns to `mouth`, and holds Stone as Windbreak!
      yield* bot.go(hoistX, { tol: 8, max: 10 });
      yield* bot.until(hoist);
      yield* bot.go(mouthX, { tol: 3, max: 10 });
      while (Math.abs(mouthX - bot.b.cx) > 3 || !bot.p.grounded) {
        if (Math.abs(mouthX - bot.b.cx) > 2) bot.steer(Math.sign(mouthX - bot.b.cx));
        yield;
      }
      while (!everyoneAcross()) { bot.action = true; yield; }
    } else if (bot.role === windbreakRole) {
      // 3-7p designated Windbreak: stand precisely at `mouth` and hold Stone once `hoist` latches!
      yield* bot.go(mouthX, { tol: 3, max: 6 });
      while (!hoist() || Math.abs(mouthX - bot.b.cx) > 3 || !bot.p.grounded) {
        const d = mouthX - bot.b.cx;
        if (Math.abs(d) > 2) bot.steer(Math.sign(d));
        yield;
      }
      while (!everyoneAcross()) { bot.action = true; yield; }
    } else if (bot.role === k) {
      // 3-7p lead Runner: dodge Evil Levi and latch `hoist`, then wait at `hoist` (within PACK!) until everyone crosses!
      yield* bot.go(hoistX, { tol: 8, max: 10 });
      yield* bot.hold(hoistX, () => hoist() && everyoneAcross());
    }

    yield* bot.go(bot.spread(r('arr')), { max: 12 });
    yield* bot.hold(bot.spread(r('arr')), arr);
    yield* bot.go(endX, { through: true });
  },
});

/**
 * Last Stand ("Three-Stage Stone Relay Under Chase"):
 * Stage 1: 6.4t spikes (`off: s1`) + `s1` latch (`need: n >= 4 ? 2 : 1`).
 * Stage 2: -1.5t drop + cliff-face Laser(`y - 20`, `off: s2`) + `s2` latch.
 * Stage 3: always-on Updraft Well (2.2t deep, `s3` latch) -> +4.0t Sky Exit Deck + `gate(s3, stay: true)`.
 */
export const lastStand = (): Room => ({
  lay(b, r) {
    b.uses('stone');
    const two = b.n >= 4;

    // Stage 1: 6.4t spikes with Stone stepping-stone midpoint
    b.flat(2.0).mark(r('s1Edge'));
    b.sign('1. Be the bridge!', -0.6, 3.2);
    b.spikes(6.4, r('s1')).mark(r('s1Far')).flat(1.0);
    button(b, r('s1'), two ? 2 : 1, { latch: true }).flat(1.4);

    // Stage 2: -1.5t drop + cliff-face horizontal Laser + s2 latch
    b.mark(r('s2Lip'));
    b.sign('2. Plug the beam!', -0.6, 3.2);
    b.rise(-1.5);
    const s2Cliff = b.x;
    const s2Y = b.y;
    b.add(Laser, { x: s2Cliff + 2, y: s2Y - 20, aim: 'right', range: 9.2 * TILE, off: r('s2') });
    b.flat(6.2);
    button(b, r('s2'), 1, { latch: true }).flat(1.6);

    // Stage 3: always-on Updraft Well (2.2t deep, s3 latch) -> +4.0t Sky Exit Deck + permanent gate
    b.mark(r('s3Lip'));
    b.sign('3. Sink & SOAR!', -0.6, 3.4);
    const s3StartX = b.x;
    b.rise(-2.2);
    b.add(Updraft, { x: b.x, y: b.y, w: 2.0 * TILE, h: 7.6 * TILE, speed: 360 });
    b.add(Button, { x: b.x + 12, y: b.y, w: 56, emits: r('s3'), need: 1, latch: true });
    b.mark(r('s3'), 40).flat(2.0).rise(2.2);

    b.flat(0.4).rise(4.0).mark(r('skyDeck'));
    const skyDeckX = b.x, skyY = b.y;
    b.sign('ROCK SOLID!', 0.4, 3.4);
    b.add(MoonZone, { x: s3StartX - 12, y: skyY - 4.2 * TILE, w: 7.4 * TILE, h: 4.6 * TILE, gravity: 0.5, when: r('s3') });
    b.add(Bumper, { x: skyDeckX + 2.6 * TILE, y: skyY - 3.6 * TILE, r: 22, power: 680, when: r('s3'), color: '#ff2ec4' });
    b.flat(1.6);
    gate(b, r('s3'), r('exit'), { stay: true }).flat(2.6).mark(r('end'), -28);
  },
  *solve(bot, r) {
    const two = bot.n >= 4;
    const s1Edge = bot.at(r('s1Edge'));
    const s1Mid = s1Edge + 3.2 * TILE;
    const s1Far = bot.at(r('s1Far'));
    const s1Btn = bot.at(r('s1'));
    const s1Y = bot.floorAt(r('s1Edge'));
    const s2Lip = bot.at(r('s2Lip'));
    const s2Btn = bot.at(r('s2'));
    const s2Y = bot.floorAt(r('s2'));
    const s3X = bot.at(r('s3'));
    const skyX = bot.at(r('skyDeck'));
    const skyY = bot.floorAt(r('skyDeck'));
    const endX = bot.at(r('end'));

    const s1 = () => bot.on(r('s1'));
    const s2 = () => bot.on(r('s2'));
    const s3 = () => bot.on(r('s3'));

    const s1Stone = () => {
      const p = who(bot, 0);
      return p.stone && p.grounded && Math.abs(p.body.cx - s1Mid) < 36;
    };
    const s2Stone = () => {
      const p = who(bot, 1);
      return p.stone && p.grounded && p.body.bottom === s2Y && p.body.x <= s2Lip + 14;
    };

    // --- Stage 1: Stone stepping-stone across 6.4t spikes ---
    // Quick lineUp guarantees role 0 is cleanly at the front after the preceding run()!
    yield* bot.lineUp(s1Edge - 32);

    if (bot.role === 0) {
      yield* bot.walk(s1Edge - 4);
      bot.jump = true; bot.right = true; yield;
      while (bot.b.cx < s1Mid - 6 && !(bot.b.vy > 0 && bot.b.bottom >= s1Y - 4) && !s1()) {
        bot.jump = bot.b.vy < 0;
        bot.right = true;
        yield;
      }
      while (!s1()) { bot.action = true; yield; }
      yield* bot.idle(0.1);
    } else {
      yield* bot.until(() => s1Stone() || s1());
      // Wait for whoever is immediately ahead in line to clear s1Far so hoppers never collide mid-air
      yield* bot.until(() => s1() || bot.role === 1 || who(bot, bot.role - 1).body.cx > s1Far + 4);
      if (!s1()) {
        yield* bot.go(s1Edge - 6, { tol: 6, max: 3 });
        if (!s1()) yield* bot.hopTo(who(bot, 0).body.cx);
        if (!s1()) yield* bot.hopTo(s1Far + 22);
      }
      if (!s1()) {
        const s1Need = two ? 2 : 1;
        // First hopper (role 1) takes the RIGHT side of the button so role 2 never has to climb past them!
        const spot = s1Btn + ((s1Need - 1) / 2 - Math.min(bot.role - 1, s1Need - 1)) * 28;
        yield* bot.go(spot, { tol: 8, max: 4 });
        yield* bot.hold(spot, s1);
      }
    }

    // --- Stage 2: Cliff-face Laser plug ---
    if (bot.role === 1) {
      if (!s2()) {
        yield* bot.go(s2Lip - 8, { tol: 8, max: 5 });
        while (bot.p.grounded && bot.b.x < s2Lip && !s2()) { bot.right = true; yield; }
        while (!s2()) { bot.action = true; yield; }
      }
    } else {
      yield* bot.go(s2Lip - 24 - bot.role * 24, { tol: 10, max: 5 });
      yield* bot.until(() => s2Stone() || s2());
      if (!s2()) {
        // Drop past Shield 2 and sprint to latch s2
        while (bot.b.cx < s2Lip + 36 && !s2()) { bot.right = true; yield; }
        yield* bot.go(s2Btn, { tol: 8, max: 6 });
      }
    }

    // --- Stage 3: Updraft Diving Bell -> +4.0t Sky Exit Deck ---
    const diverRole = bot.n >= 3 ? 2 : 0;
    if (bot.role === diverRole && !s3()) {
      yield* bot.go(s3X - 46, { tol: 10, max: 6 });
      while (Math.abs(bot.b.cx - s3X) > 10 && !s3()) { bot.steer(Math.sign(s3X - bot.b.cx)); yield; }
      while (!s3()) { bot.action = true; yield; }
      // Release Stone -> Updraft rockets us straight up to the +4.0t Sky Exit Deck!
    } else {
      yield* bot.go(s3X - 46, { tol: 12, max: 6 });
    }

    yield* floatToLoft(bot, s3X, skyY, skyX + 8, () => bot.b.cx >= endX);
    yield* bot.go(endX, { through: true });
  },
});
