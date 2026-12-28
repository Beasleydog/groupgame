import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { Cord } from '../entities/cord.ts';
import { Cracked } from '../entities/cracked.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { share } from '../level/scale.ts';
import { bridge, button, gate } from './parts.ts';
import type { Room } from './room.ts';

const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/**
 * Sink and Spring: holder(s) ride a hydraulic SinkPad over spikes (hopping in rhythm to reset it within its
 * 0.65s linger) to keep a flush rising bridge lifted under a low ceiling while pushers heave a Trampoline Crate
 * across onto the far BoxLatch flush against a 5.5t sheer Escape Cliff. Latching locks the pad & bridge safe so
 * everyone bounces off the Trampoline Crate up the cliff!
 */
export const sinkAndSpring = (): Room => {
  const holders = (n: number) => (n >= 4 ? 2 : 1);
  return {
    lay(b, r) {
      const h = holders(b.n), pushers = b.n - h;
      const padW = h === 2 ? 96 : 64, depth = 80;
      b.flat(1.5).sign('Totally solid floor', -0.4, 3.6).mark(r('pad'), padW / 2);
      const padX = b.x, padY = b.y;
      b.add(SinkPad, { x: padX, y: padY, w: padW, need: h, depth, sinkSpeed: 22, perRider: 0, riseSpeed: 130, linger: 0.65, emits: r('hold'), until: r('done') });
      b.add(Spikes, { x: padX + 2, y: padY + depth, w: padW - 4, off: r('done') });
      b.block(0, -(depth + 22) / TILE, padW / TILE, 22);
      b.x += padW;
      // Staging bank + Trampoline Crate
      const bank = Math.max(3.2, pushers * 0.8 + 1.4);
      b.flat(bank).sign('Bounce house!', -0.4, 3.8).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 76, h: 60, need: pushers, bouncy: true }).flat(2.1);
      // 4.6t pit under a 2.6t solid ceiling with flush rising bridge
      const pitW = 4.6;
      b.mark(r('bridge'));
      b.block(-1.2, 26, pitW + 1.2, 26 - 2.6);
      b.add(Mover, { x: b.x, y: b.y + 140, w: pitW * TILE, h: 22, dy: -140, when: `${r('hold')} | ${r('done')}`, speed: 680, returnSpeed: 900, slick: true, look: 'platform' });
      b.gap(pitW).flat(0.7);
      // Far BoxLatch flush against a 5.5t (220px) sheer Escape Cliff
      button(b, r('done'), b.n + 1, { w: 90, boxes: true, latch: true });
      b.mark(r('cliff')).sign('Up you go!', -0.6, 7.2).rise(5.5).flat(3.2).mark(r('out'), -24);
    },
    *solve(bot, r) {
      const h = holders(bot.n), pushers = bot.n - h, { w } = bot;
      const pad = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('hold'))!;
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === bot.at(r('crate')))!.crate;
      const bridgeX = bot.at(r('bridge')), floor = bot.floorAt(r('bridge'));
      const cliffX = bot.at(r('cliff')), cliffY = floor - 5.5 * TILE, outX = bot.at(r('out'));
      const slab = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === bridgeX)!.slab;
      const done = () => bot.on(r('done'));
      const seated = () => done() && cliffX - crate.right <= 8;

      const bounceUp = function* (): Script {
        while (bot.b.bottom > cliffY + 4) {
          if (bot.p.grounded && bot.b.bottom >= floor - 4) {
            const approach = crate.x - 20;
            if (Math.abs(bot.b.cx - approach) > 16) yield* bot.go(approach, { tol: 10, max: 2 });
            bot.jump = true; yield;
            for (let t = 0; t < 35 && bot.b.vy > -750 && bot.b.bottom > cliffY + 4; t++) {
              bot.jump = bot.b.vy < 0;
              bot.steer(Math.sign(crate.cx - bot.b.cx));
              yield;
            }
          }
          while ((!bot.p.grounded || bot.b.vy < 0) && bot.b.bottom > cliffY + 4) {
            bot.right = true;
            yield;
          }
          yield;
        }
      };

      yield* bot.lineUp(pad.props.x - 16);
      if (bot.role >= pushers) {
        const hIdx = bot.role - pushers;
        const onX = h === 2 ? (hIdx === 0 ? pad.props.x + 68 : pad.props.x + 28) : pad.pad.cx;
        // Wait until all pushers have crossed the SinkPad so nobody weighs it down early
        yield* bot.hold(pad.props.x - 20 - hIdx * 32, () => done() || Array.from({ length: pushers }, (_, i) => who(bot, i)).every((p) => p.body.x > pad.pad.right + 4));
        if (h === 2 && hIdx === 1) yield* bot.until(() => done() || who(bot, pushers).body.cx > pad.props.x + 42);
        yield* bot.go(onX, { tol: 6, max: 2 });
        while (!seated()) {
          if (pad.sunk > 0.48 && bot.p.grounded) {
            bot.jump = true; yield;
            while (!bot.p.grounded && !seated()) {
              bot.jump = bot.b.vy < 0;
              const d = onX - bot.b.cx;
              if (Math.abs(d) > 6) bot.steer(Math.sign(d));
              yield;
            }
          } else {
            const d = onX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
        }
        if (bot.b.bottom > floor + 2) yield* bot.hopTo(pad.pad.right + 20);
        yield* bot.go(crate.x - 24, { max: 4 });
        yield* bounceUp();
        yield* bot.go(outX - bot.role * 8, { through: true });
      } else {
        yield* bot.idle(bot.role * 0.08);
        while (bot.b.cx <= pad.pad.right + 6) yield* bot.go(crate.x - 22 - bot.role * 26, { max: 3 });
        yield* bot.go(crate.x - 22 - bot.role * 26, { max: 2.5 });
        yield* bot.until(() => slab.y <= floor + 2 || done());
        while (!seated()) {
          if (bot.b.bottom < floor - 4) bot.steer(-1);
          else if (slab.y <= floor + 4 || done()) bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
          else if (bot.b.right > bridgeX - 8) bot.steer(-1);
          yield;
        }
        yield* bot.idle(bot.role * 0.14);
        yield* bounceUp();
        yield* bot.go(outX - bot.role * 8, { through: true });
      }
    },
  };
};

/**
 * Ring and Run: throw teammate(s) across a 5.6t spike pit so their throw arc rings a mid-air Cord bell,
 * snapping open the Blast Gate just in time for them to sail through! At 4-7p, holder(s) must also keep
 * the near SafePad pressed so the landing spikes retract until both flyers land and latch the bridge.
 */
export const ringAndRun = (): Room => {
  const flyersOf = (n: number) => (n >= 4 ? 2 : 1);
  const holdersOf = (n: number) => (n >= 6 ? 2 : n >= 4 ? 1 : 0);
  return {
    lay(b, r) {
      b.uses('throw');
      const flyers = flyersOf(b.n), holders = holdersOf(b.n);
      b.flat(1.5);
      if (holders > 0) {
        b.sign('Trust fall!', -0.4, 3.6);
        button(b, r('safe'), holders, { linger: 0.7, until: r('bridge'), w: Math.max(52, holders * 36 + 12) });
      }
      b.flat(3.2).sign('Ring the bell!', -1.8, 4.6).mark(r('edge'));
      const edgeX = b.x, floorY = b.y, pitW = 5.6;
      // 5.6t spike pit with sliding bridge + mid-air Cord bell
      b.add(Spikes, { x: edgeX + 4, y: floorY + 34, w: pitW * TILE - 8, off: r('bridge') });
      b.block(0, -(34 + 22) / TILE, pitW, 22);
      bridge(b, pitW, r('bridge'), { stay: true, speed: 900 });
      b.add(Cord, { x: edgeX + 2.8 * TILE, y: floorY - 148, top: floorY - 340, emits: r('bell'), linger: 4.0 });
      // Blast Gate (140px doorway, solid wall above) snapped open by the mid-air bell
      const gateH = 140;
      b.block(0, 30, 0.8, 30 - gateH / TILE);
      b.add(Mover, { x: b.x, y: b.y - gateH, w: 32, h: gateH, dy: -(gateH - 6), when: `${r('bell')} | ${r('bridge')}`, speed: 1400, returnSpeed: 420, look: 'gate' });
      b.mark(r('gate'), 16).flat(0.8);
      // Far landing (2.8t): at 4-7p covered by retractable spikes until SafePad or bridge latch!
      const farX = b.x;
      b.mark(r('far')).sign('Nailed it!', 0.6, 3.8);
      const btnW = flyers === 2 ? 84 : 56;
      const landW = 3.0;
      if (holders > 0) {
        b.add(Spikes, { x: farX + 2, y: b.y - 21, w: landW * TILE - 4, off: `${r('safe')} | ${r('bridge')}` });
      }
      b.flat(0.6);
      button(b, r('bridge'), flyers, { latch: true, w: btnW });
      b.flat(landW - 0.6 - btnW / TILE).flat(1.2).mark(r('out'), -16);
    },
    *solve(bot, r) {
      const flyers = flyersOf(bot.n), holders = holdersOf(bot.n);
      const edge = bot.at(r('edge')), farX = bot.at(r('far')), outX = bot.at(r('out'));
      const done = () => bot.on(r('bridge'));
      const flyerRoles = flyers === 2 ? [0, 2] : [0];
      const fIdx = flyerRoles.indexOf(bot.role);
      const isHolder = holders > 0 && bot.role >= bot.n - holders;
      const ready = (k: number) => {
        const p = who(bot, k);
        return p.grounded && Math.abs(p.body.cx - (edge - 26)) < 10 && Math.abs(p.body.vx) < 12;
      };
      const across = (k: number) => who(bot, k).grounded && who(bot, k).body.cx > farX + 4;

      yield* bot.lineUp(edge - 26);
      if (isHolder) {
        const hIdx = bot.role - (bot.n - holders);
        yield* bot.hold(bot.spread(r('safe'), hIdx, holders), done);
      } else if (bot.role === 1) {
        for (const k of flyerRoles) {
          while (!across(k) && !done()) {
            yield* bot.go(edge - 60, { tol: 4, max: 2 });
            while ((!ready(k) || (holders > 0 && !bot.on(r('safe')))) && !across(k) && !done()) {
              if (Math.abs(bot.b.cx - (edge - 60)) > 8 && who(bot, k).grounded) yield* bot.go(edge - 60, { tol: 4, max: 1 });
              yield;
            }
            if (across(k) || done()) break;
            bot.right = true; yield; yield* bot.idle(0.08);
            while (!bot.p.holding && !done()) yield* bot.press();
            while (bot.b.cx < edge - 8 && !done()) { bot.right = true; yield; }
            yield* bot.press();
            yield* bot.until(() => who(bot, k).grounded || done());
          }
        }
      } else if (fIdx >= 0) {
        if (fIdx > 0) {
          const throwerHome = () => who(bot, 1).grounded && !who(bot, 1).holding && Math.abs(who(bot, 1).body.cx - (edge - 60)) < 10 && Math.abs(who(bot, 1).body.vx) < 12;
          yield* bot.go(edge - 96, { tol: 6, max: 2 });
          yield* bot.until(() => (across(flyerRoles[fIdx - 1]) && throwerHome()) || done());
          if (!done()) {
            yield* bot.go(edge - 96, { tol: 5, max: 1.5 });
            yield* bot.hopTo(edge - 26);
          }
        } else {
          yield* bot.go(edge - 26, { tol: 4, max: 2 });
        }
        while (bot.p.heldBy === null && !done()) {
          if (fIdx > 0 && bot.p.grounded && Math.abs(bot.b.cx - (edge - 26)) > 10) {
            yield* bot.go(edge - 98, { tol: 5, max: 1.5 });
            yield* bot.idle(0.3);
            if (bot.p.heldBy === null && !done()) yield* bot.hopTo(edge - 26);
          }
          yield;
        }
        yield* bot.until(() => bot.p.heldBy === null || done());
        while (!bot.p.grounded && !done()) { bot.right = true; yield; }
        yield* bot.hold(bot.spread(r('bridge'), fIdx, flyers), done);
      } else {
        yield* bot.hold(edge - 126 - (bot.role - 3) * 32, done);
      }
      yield* bot.until(done);
      yield* bot.idle(0.3);
      yield* bot.go(outX - bot.role * 8, { through: true });
    },
  };
};

/**
 * Quiet Push: two Sleeping Evil Levis doze along the crate corridor. Jumping wakes them furious!
 * Holders hold the near button to lift the Orange Crusher Gate while pushers silently walk-push the heavy crate
 * past both sleeping dogs onto the far BoxLatch flush against the Exit Gate.
 */
export const quietPush = (): Room => {
  const holdersOf = (n: number) => Math.max(1, Math.floor(n / 2));
  return {
    lay(b, r) {
      const h = holdersOf(b.n), pushers = b.n - h;
      b.flat(1.5).sign("Shhh! Don't jump!", -0.2, 3.6).mark(r('entry'));
      const btnW = Math.max(54, h * 34 + 10);
      button(b, r('hold'), h, { linger: 0.45, until: r('done'), w: btnW });
      const btnRight = b.x;
      // Crate runway + crate
      const runway = Math.max(2.6, pushers * 0.8 + 0.8);
      b.flat(runway).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 76, h: 60, need: pushers });
      const crateRight = b.x + 76;
      // Kennel 1 + Sleeping Evil Levi #1 (patrol starts safely right of HoldBtn)
      b.flatPx(76).flat(3.4);
      const gateX = b.x;
      b.add(EvilLevi, { x: btnRight + 48, to: gateX - 6, y: b.y, startX: crateRight + 1.7 * TILE, speed: 88, sleep: true, lunge: true });
      // Orange Crusher Gate
      gate(b, `${r('hold')} | ${r('done')}`, r('gate'), { crush: true, speed: 520, returnSpeed: 820 });
      const gateRight = b.x;
      // Kennel 2 + Sleeping Evil Levi #2
      b.sign('Still asleep...', 1.0, 3.4).flat(3.6);
      const latchX = b.x;
      // BoxLatch flush against ExitGate
      button(b, r('done'), b.n + 1, { boxes: true, latch: true, w: 90 });
      const exitX = b.x;
      b.add(EvilLevi, { x: gateRight + 6, to: exitX - 6, y: b.y, startX: gateRight + 1.8 * TILE, speed: 92, sleep: true, lunge: true });
      gate(b, r('done'), r('exit'), { stay: true });
      b.flat(2.0).mark(r('out'), -16);
      // Keep unused ref check happy if needed
      void latchX;
    },
    *solve(bot, r) {
      const h = holdersOf(bot.n), pushers = bot.n - h, { w } = bot;
      const entryX = bot.at(r('entry')), gateX = bot.at(r('gate')), exitX = bot.at(r('exit')), outX = bot.at(r('out'));
      const floor = bot.floorAt(r('entry'));
      const holdBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('hold'))!;
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === bot.at(r('crate')))!.crate;
      const crusher = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 6)!.slab;
      const exitSlab = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - exitX) < 6)!.slab;
      const done = () => bot.on(r('done'));

      // Line up safely left of Sleeping Evil Levi #1's hearing range!
      yield* bot.lineUp(entryX - 16);
      if (bot.role >= pushers) {
        const hIdx = bot.role - pushers;
        const slotX = h === 1
          ? holdBtn.props.x + holdBtn.width / 2
          : holdBtn.props.x + holdBtn.width - 18 - hIdx * ((holdBtn.width - 36) / (h - 1));
        // Walk gently (NEVER jump!) onto HoldBtn and keep it pressed until BoxLatch locks
        while (!done()) {
          const d = slotX - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.until(() => exitSlab.bottom < floor - 44);
        while (bot.b.cx < outX) { bot.steer(1); yield; }
      } else {
        // Walk gently right past HoldBtn & Sleeping Levi #1 behind the crate (NEVER jump!)
        const waitBehind = crate.x - 18 - bot.role * 26;
        while (bot.b.cx < waitBehind) { bot.steer(1); yield; }
        // Wait for crusher to lift, then silently heave the crate straight across both kennels onto BoxLatch!
        while (!done()) {
          if (crusher.bottom < floor - 64 || crate.right < gateX - 24) {
            bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
          }
          yield;
        }
        yield* bot.until(() => exitSlab.bottom < floor - 44);
        while (bot.b.cx < outX) { bot.steer(1); yield; }
      }
    },
  };
};

/**
 * Sit, Levi, Sit!: a giant floor pad patrolled by RC-Car Evil Levi (plus Normal Evil Levi at 5-7p).
 * Boop Evil Levi(s) squarely onto the pad so they sit dizzy (weight 2 each!) while the whole team piles onto
 * the pad to latch the Exit Gate open!
 */
export const sitLeviSit = (): Room => ({
  lay(b, r) {
    const twoDogs = b.n >= 5;
    const need = twoDogs ? b.n + 4 : b.n + 2;
    const padW = Math.max(128, b.n * 34 + (twoDogs ? 76 : 56));
    b.flat(2.4).sign(twoDogs ? 'Double boop!' : 'Good boy! Sit!', -1.8, 3.8).mark(r('entry'));
    const padX = b.x, padRight = padX + padW;
    b.sign('Group photo!', 0.6, 4.6);
    button(b, r('sat'), need, { w: padW, latch: true });
    b.flat(2.2);
    b.add(EvilLevi, { x: padX - 56, to: padRight + 56, y: b.y, startX: padX + padW * 0.72, rc: true, speed: 112, lunge: false });
    if (twoDogs) {
      b.add(EvilLevi, { x: padX - 56, to: padRight + 56, y: b.y, startX: padX + padW * 0.25, speed: 78, lunge: false });
    }
    gate(b, r('sat'), r('gate'), { stay: true });
    b.flat(2.2).mark(r('out'), -16);
  },
  *solve(bot, r) {
    const twoDogs = bot.n >= 5, { w } = bot;
    const entryX = bot.at(r('entry')), floor = bot.floorAt(r('entry')), outX = bot.at(r('out'));
    const pad = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('sat'))!;
    const padX = pad.props.x, padRight = padX + pad.width, padMid = padX + pad.width / 2;
    const dogs = w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && e.props.x < padX && e.props.to > padRight);
    const rcDog = dogs.find((d) => d.props.rc) ?? dogs[0];
    const normDog = dogs.find((d) => !d.props.rc);
    const done = () => bot.on(r('sat'));
    const satOnPad = (d: EvilLevi) => d.daze > 0 && d.x > padX + 4 && d.x < padRight - 4;
    const allSat = () => dogs.every(satOnPad);
    const mySlot = padX + 20 + ((bot.n - 1 - bot.role) / Math.max(1, bot.n - 1)) * Math.max(0, pad.width - 40);

    // Helper: edge-to-edge gap to an EvilLevi, jump well before colliding, never steer into a dog while rising
    const edgeGap = (d: EvilLevi) => Math.abs(d.x - bot.b.cx) - (d.w / 2 + bot.b.w / 2);
    // Never stomp a dog when another awake dog is overlapping it (booping dog 1 launches vy=-580 into dog 2!)
    const safeToStomp = (d: EvilLevi) => d.awake && d.x > padX + 14 && d.x < padRight - 14
      && !dogs.some((o) => o !== d && o.awake && Math.abs(o.x - d.x) < 82);
    const dogInWay = (dir: number) => dogs.some((d) => {
      if (!d.awake) return false;
      const dx = d.x - bot.b.cx;
      return Math.sign(dx) === dir && edgeGap(d) < (d.dir === -dir ? 96 : 56);
    });
    const avoidAwake = () => {
      for (const d of dogs) {
        if (!d.awake) continue;
        const dx = d.x - bot.b.cx;
        const closing = Math.sign(dx) === -d.dir || Math.sign(dx) === Math.sign(bot.b.vx);
        if (edgeGap(d) < (closing ? 82 : 44) && bot.p.grounded) {
          bot.jump = true;
          bot.steer(dx >= 0 ? -1 : 1);
          return true;
        }
      }
      return false;
    };

    yield* bot.lineUp(padX - 96);
    const booperCount = twoDogs ? 2 : 1;
    if (bot.role < booperCount) {
      const target = bot.role === 0 ? rcDog : normDog!;
      const holdSpot = twoDogs ? (bot.role === 0 ? padMid + 54 : padMid - 54) : padMid;
      while (!done()) {
        if (allSat()) {
          const d = mySlot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
          continue;
        }
        // If airborne, steer onto a non-overlapping awake dog on the pad once falling or safely above dog height
        if (!bot.p.grounded) {
          bot.jump = bot.b.vy < 0;
          if (bot.b.vy > 60 || bot.b.bottom <= floor - 44) {
            const prey = safeToStomp(target)
              ? target
              : dogs.find((d) => safeToStomp(d) && Math.abs(d.x - bot.b.cx) < 88);
            if (prey) {
              const d = prey.x - bot.b.cx;
              if (Math.abs(d) > 3) bot.steer(Math.sign(d));
            } else {
              const near = dogs.find((d) => d.awake && edgeGap(d) < 42);
              if (near) bot.steer(bot.b.cx >= near.x ? 1 : -1);
            }
          } else {
            // Still low and rising: actively steer away from any nearby awake dog!
            const near = dogs.find((d) => d.awake && edgeGap(d) < 56);
            if (near) bot.steer(bot.b.cx >= near.x ? 1 : -1);
          }
          yield;
          continue;
        }
        if (satOnPad(target) && target.daze > 0.9) {
          if (!avoidAwake()) {
            const d = mySlot - bot.b.cx;
            const dir = Math.sign(d);
            if (Math.abs(d) > 8 && !dogInWay(dir)) bot.steer(dir);
          }
          yield;
          continue;
        }
        if (target.daze > 0 && !satOnPad(target)) {
          if (!avoidAwake()) {
            const away = target.x >= padMid ? padX - 96 : padRight + 14;
            const dir = Math.sign(away - bot.b.cx);
            if (Math.abs(bot.b.cx - away) > 12 && !dogInWay(dir)) bot.steer(dir);
          }
          yield;
          continue;
        }
        // Track & intercept our target dog squarely over the pad (only when the other dog isn't overlapping it)!
        const lead = target.props.rc ? 50 : 34;
        const predX = target.x + target.dir * lead;
        const onPadTarget = predX > padX + 20 && predX < padRight - 20;
        if (avoidAwake()) {
          // Jumping clear of an immediate dog threat first
        } else if (safeToStomp(target) && onPadTarget && Math.abs(predX - bot.b.cx) < 76) {
          bot.jump = true;
        } else {
          const d = holdSpot - bot.b.cx;
          const dir = Math.sign(d);
          if (Math.abs(d) > 10) {
            if (dogInWay(dir)) bot.jump = true;
            else bot.steer(dir);
          }
        }
        yield;
      }
    } else {
      // Non-boopers wait cleanly left of patrol zone, then pile onto the giant pad once dogs are sitting!
      const waitX = padX - 90 - (bot.role - booperCount) * 30;
      while (!done()) {
        if (!bot.p.grounded) {
          bot.jump = bot.b.vy < 0;
          if (allSat()) {
            const d = mySlot - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          }
        } else if (allSat()) {
          const d = mySlot - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        } else {
          const d = waitX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          avoidAwake();
        }
        yield;
      }
    }
    yield* bot.idle(0.28 + bot.role * 0.06);
    yield* bot.go(outX - bot.role * 8, { through: true });
    void entryX;
  },
});

/**
 * Court Clearance (Finale): an elevated LeviLauncher fires bouncy tennis balls at y = floor - 52 (16px safely
 * above standing players!). Push the Tall Trampoline Crate (h = 96) into the 56px-deep sunken pocket so its top
 * drops to floor - 40 and tennis balls sail overhead; bounce up to the 5.0t Overhead Loft to latch the Blast Gate
 * open; let a tennis ball fly across RC-Car Evil Levi's pen to shatter the Cracked Exit Wall!
 */
export const courtClearance = (): Room => ({
  lay(b, r) {
    const pushNeed = share(b.n, 0.6), loftNeed = share(b.n, 0.4);
    b.flat(1.5).mark(r('entry'));
    // Small 0.8t step flush against the left face of the 1.2t x 1.3t (52px) solid launcher pedestal
    b.block(0, 0.95, 0.8, 0.95).flat(0.8);
    const launcherX = b.x, floorY = b.y;
    b.mark(r('launcher')).sign('Duck! (Seriously)', -0.6, 4.6);
    b.block(0, 1.3, 1.2, 1.3);
    b.flat(1.2);
    // Crate runway + Tall Trampoline Crate (w: 84, h: 96)
    const runway = Math.max(2.6, pushNeed * 0.72 + 0.4);
    b.flat(runway).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 84, h: 96, need: pushNeed, bouncy: true }).flat(2.4);
    // 56px-deep (1.4t), 104px-wide (2.6t) sunken pocket
    const pocketX = b.x, pocketW = 2.6, pocketDeep = 1.4;
    b.mark(r('pocket')).sign('Pocket the crate!', -0.4, 3.2);
    b.block(0, -pocketDeep, pocketW, 22);
    // One-way 5.0t (200px) Overhead Loft centered over the sunken pocket
    const loftBtnW = Math.max(52, loftNeed * 34 + 10);
    const loftW = Math.max(3.4, (loftBtnW + 32) / TILE);
    const loftLeftDx = Math.min(-0.4, (pocketW - loftW) / 2);
    b.block(loftLeftDx, 5.0, loftW, 0.4, true);
    b.sign('VIP Seating', 0.4, 7.6);
    const loftBtnX = pocketX + loftLeftDx * TILE + Math.round((loftW * TILE - loftBtnW) / 2);
    b.add(Button, { x: loftBtnX, y: floorY - 5.0 * TILE, w: loftBtnW, need: loftNeed, latch: true, emits: r('loft') });
    b.mark(r('loft'), loftBtnX - pocketX + loftBtnW / 2);
    b.mark(r('loftRight'), Math.round((loftLeftDx + loftW) * TILE));
    b.gap(pocketW);
    // 1.4t landing in front of the Blast Gate (clean drop zone from Overhead Loft)
    b.flat(1.4);
    gate(b, r('loft'), r('gate'), { stay: true, speed: 460 });
    // 5.5t RC-Car Evil Levi pen
    const penX = b.x, penW = 5.5;
    b.mark(r('pen'));
    b.add(EvilLevi, { x: penX + 10, to: penX + penW * TILE - 10, y: b.y, startX: penX + penW * TILE * 0.55, rc: true, speed: 108, lunge: false });
    b.flat(penW);
    // Cracked Exit Wall (48x120) with solid upper wall above 120px — shattered by the tennis balls!
    const crackedX = b.x;
    b.mark(r('cracked')).sign('Serve it!', -1.2, 4.2);
    b.block(0, 30, 1.2, 30 - 3.0);
    b.add(Cracked, { x: crackedX, y: b.y, w: 48, h: 120 });
    b.flat(3.2).mark(r('out'), -16);
    // Elevated LeviLauncher (fires across the entire court through the Cracked Exit Wall!)
    const range = Math.max(19 * TILE, crackedX - launcherX + 2.5 * TILE);
    b.add(LeviLauncher, { x: launcherX, y: floorY - 52, dir: 1, range, every: 2.0, speed: 250, lob: 200 });
  },
  *solve(bot, r) {
    const pushNeed = share(bot.n, 0.6), loftNeed = share(bot.n, 0.4), { w } = bot;
    const launcherX = bot.at(r('launcher')), pocketX = bot.at(r('pocket'));
    const loftX = bot.at(r('loft')), loftRight = bot.at(r('loftRight'));
    const gateX = bot.at(r('gate')), crackedX = bot.at(r('cracked')), outX = bot.at(r('out'));
    const floor = bot.floorAt(r('launcher')), loftY = floor - 5.0 * TILE;
    const launcher = w.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher && e.props.x === launcherX)!;
    const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === bot.at(r('crate')))!.crate;
    const cracked = w.entities.find((e): e is Cracked => e instanceof Cracked && e.props.x === crackedX)!;
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && e.props.x > gateX)!;
    const inPocket = () => crate.bottom >= floor + 50;
    const loftOpen = () => bot.on(r('loft'));
    const wallGone = () => cracked.state.gone;

    // Check if an overhead tennis ball is close enough to bean us if we jump right now
    const ballNear = (x: number, back = 100, front = 45) =>
      launcher.balls.some((b) => b.x > x - back && b.x < x + front);

    // Step 1: Cross the launcher pedestal cleanly into the crate runway
    while (bot.b.cx < launcherX + 64) {
      bot.right = true;
      if (bot.p.grounded && bot.b.right > launcherX - 50 && bot.b.right < launcherX + 20) bot.jump = true;
      else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
      yield;
    }
    // Wait until feet touch floor in runway
    while (!bot.p.grounded && bot.b.bottom < floor - 2) { bot.right = true; yield; }

    // Step 2: Everyone heaves the Tall Trampoline Crate into the sunken pocket (standing on floor = 16px under all balls!)
    while (!inPocket()) {
      if (bot.b.bottom < floor - 4) bot.steer(-1);
      else bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
      yield;
    }
    void pushNeed;

    // Step 3: Assign loft jumpers by actual front-to-back order so nobody ever crosses or blocks!
    const order = yield* bot.decide(() => [...w.players].sort((a, b) => b.body.cx - a.body.cx).map((p) => p.slot));
    const rank = order.indexOf(bot.slot);
    if (rank < loftNeed) {
      const spot = bot.spread(r('loft'), rank, loftNeed);
      // Wait for front loft teammates to bounce up first so nobody tangles at the pocket edge!
      yield* bot.until(() => loftOpen() || order.slice(0, rank).every((s) => w.players[s].body.bottom <= loftY + 12));
      while (!loftOpen()) {
        if (bot.b.bottom <= loftY + 4 && bot.p.grounded) {
          const d = spot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
          continue;
        }
        if (bot.p.grounded && bot.b.bottom >= floor - 4) {
          if (bot.b.cx < pocketX - 38) {
            bot.right = true;
            yield;
            continue;
          }
          if (bot.b.cx > pocketX + 8) {
            bot.left = true;
            yield;
            continue;
          }
          // Wait for a clear window between overhead tennis balls before jumping onto the Trampoline Crate!
          if (ballNear(crate.cx, 175, 55)) { yield; continue; }
          bot.jump = true; yield;
          for (let t = 0; t < 30 && bot.b.vy > -750 && bot.b.bottom > loftY + 4; t++) {
            bot.jump = bot.b.vy < 0;
            bot.steer(Math.sign(crate.cx - bot.b.cx));
            yield;
          }
        }
        while ((!bot.p.grounded || bot.b.vy < 0) && bot.b.bottom > loftY + 4) {
          const d = spot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        yield;
      }
      // Wait for Cracked Wall to shatter, then drop off the right edge of the Overhead Loft cleanly staggered!
      yield* bot.until(wallGone);
      yield* bot.idle(rank * 0.22);
      // Wait on the loft until a ball has just passed gateX so the pen is ball-free when we land!
      yield* bot.until(() => !launcher.balls.some((b) => b.x > gateX - 280 && b.x < gateX + 40));
      while (bot.b.bottom < floor - 4) {
        const dropX = loftRight + 16;
        if (bot.b.cx < dropX) bot.right = true;
        else if (bot.b.cx > gateX - 8) bot.left = true;
        yield;
      }
    } else {
      // Floor players wait safely well left of the sunken pocket until the Cracked Wall shatters AND loft/prev players clear the pocket!
      const waitX = pocketX - 76 - (rank - loftNeed) * 30;
      const aheadClear = () => order.slice(0, loftNeed).every((s) => w.players[s].body.cx > gateX + 16)
        && (rank === loftNeed || w.players[order[rank - 1]].body.cx > pocketX + 135);
      while (!wallGone() || !aheadClear()) {
        const d = waitX - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        yield;
      }
      // Hop cleanly over the sunken Trampoline Crate (timed so the crate AND pen are ball-free!)
      while (bot.b.cx < pocketX + 108) {
        if (bot.p.grounded && bot.b.cx > pocketX - 34 && bot.b.cx < pocketX + 18) {
          if (launcher.balls.some((b) => b.x > pocketX - 180 && b.x < gateX + 40)) { yield; continue; }
          bot.jump = true;
        }
        if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        bot.right = true;
        yield;
      }
      // If we bounced onto the Overhead Loft by accident, drop off its right edge cleanly
      while (bot.b.bottom < floor - 4) {
        if (bot.b.cx < loftRight + 16) bot.right = true;
        else if (bot.b.cx > gateX - 8) bot.left = true;
        yield;
      }
    }

    // Step 4: Sprint non-stop through the Blast Gate and across RC-Car Evil Levi's pen!
    while (bot.b.cx < outX + 20) {
      const leviDx = levi.x - bot.b.cx;
      const leviThreat = levi.awake && leviDx > -12 && leviDx < (levi.dir < 0 ? 115 : 68);
      if (bot.p.grounded && bot.b.bottom >= floor - 4 && leviThreat) {
        if (ballNear(bot.b.cx + 30, 90, 30) && leviDx > 78) {
          bot.left = true;
          yield;
          continue;
        }
        bot.jump = true;
      } else if (!bot.p.grounded && bot.b.vy < 0) {
        bot.jump = true;
      }
      bot.right = true;
      yield;
    }
    // Wait just past the shattered wall until everyone clears the sunken pocket so nobody gets camera-pinned!
    yield* bot.hold(outX + 24 + (bot.n - 1 - rank) * 20, () => w.players.every((p) => p.body.cx > gateX + 10));
    void loftX;
  },
});
