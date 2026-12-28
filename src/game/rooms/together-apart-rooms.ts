import type { Bot, Script } from '../bots/bot.ts';
import { TICK, TILE } from '../core/constants.ts';
import { BigGuy } from '../entities/big-guy.ts';
import { Box } from '../entities/box.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { CodeLock, RUNE_W } from '../entities/code-lock.ts';
import { Ember } from '../entities/ember.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Gale } from '../entities/gale.ts';
import { Laser } from '../entities/laser.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import type { LevelBuilder } from '../level/builder.ts';
import { share } from '../level/scale.ts';
import { gate } from './parts.ts';
import type { Stretch } from './rifts.ts';

const away = (n: number) => Math.floor(n / 2);
const side = (n: number, d: 0 | 1) => (d ? away(n) : n - away(n));
const SINK_DEPTH = 80;
const GUY_H = 84;

function placeSinkPad(
  b: LevelBuilder,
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

/** Gently step onto a SinkPad, hop off to `safeX` before the spikes, and return once it springs back up. */
function* jugglePadStep(bot: Bot, pad: SinkPad, safeX: number): Script {
  const cx = pad.pad.cx;
  if (pad.sunk > 0.44) {
    while (pad.sunk > 0.14 && !pad.state.locked) {
      const d = safeX - bot.b.cx;
      if (Math.abs(d) > 8) bot.steer(Math.sign(d));
      if (bot.p.grounded && bot.b.right > pad.props.x - 2 && bot.b.x < pad.props.x + pad.width + 2) bot.jump = true;
      yield;
    }
  } else {
    const d = cx - bot.b.cx;
    if (Math.abs(d) > 8) bot.steer(Math.sign(d));
    yield;
  }
}

/** Float up an updraft shaft at `shaftCx` until feet clear `targetY`, then steer onto `landX`. */
function* rideShaft(bot: Bot, shaftCx: number, targetY: number, landX: number, stop: () => boolean): Script {
  while (bot.b.bottom > targetY - 6 && !stop()) {
    const d = shaftCx - bot.b.cx;
    if (Math.abs(d) > 6) bot.steer(Math.sign(d));
    yield;
  }
  while ((!bot.p.grounded || bot.b.bottom > targetY + 4) && !stop()) {
    const d = landX - bot.b.cx;
    if (Math.abs(d) > 5) bot.steer(Math.sign(d));
    yield;
  }
}

/** Walk right to `targetX`, taking a full jump cleanly over the shared Trampoline Crate so nobody shoves it out of the room. */
function* hopOverCrate(bot: Bot, crate: Box['crate'], targetX: number, floor: number): Script {
  while (bot.b.cx < targetX) {
    if (bot.p.grounded && bot.b.bottom >= floor - 4 && bot.b.cx < crate.cx && crate.x - bot.b.right < 48 && crate.x - bot.b.right > -4) {
      bot.right = true; bot.jump = true; yield;
      while (!bot.p.grounded && bot.b.cx < targetX) {
        bot.right = true;
        bot.jump = bot.b.vy < 0;
        yield;
      }
    } else {
      bot.right = true;
      yield;
    }
  }
}
function* tailwindJump(bot: Bot, edgeX: number, farX: number, floor: number): Script {
  while (!bot.p.grounded || bot.b.bottom > floor + 2) {
    if (bot.b.cx > edgeX - 36) bot.left = true;
    yield;
  }
  yield;
  while (bot.b.cx < edgeX - 10) {
    bot.right = true;
    yield;
  }
  bot.right = true;
  bot.jump = true;
  yield;
  while (bot.b.cx < farX + 20 || !bot.p.grounded) {
    bot.right = bot.b.cx < farX + 32;
    bot.jump = bot.b.vy < 0;
    yield;
  }
}

/**
 * 1. Silent Draft (`{ rift, ride, hold, wind }`):
 * Dim 1 rides SinkPad (`lift`, `until: wind | done`) -> powers Dim 0's Updraft (`lift | wind | done`)
 * silently over Sleeping Evil Levi onto a 5.4t Ledge Switch (`wind`) -> powers Dim 1's Tailwind Gale
 * across a 7.2t pit under a 3.8t ceiling past Evil Levi (`rc: n >= 4`) to Latch `done`.
 */
export const silentDraft = (): Stretch => {
  const W = 20.0 * TILE;
  return {
    width: () => W,
    lay(b, d, r) {
      const x0 = b.x, floor = b.y;
      if (d === 1) {
        const until = `${r('wind')} | ${r('done')}`;
        b.sign('HEIST 1: Sink to lift!', 1.0, 3.3);
        b.sign('Glide the draft ->', 5.2, 3.1);
        b.flat(2.0);
        b.mark(r('pad1'), 40);
        placeSinkPad(b, 80, r('lift'), { need: 1, sinkSpeed: 34, perRider: 12, riseSpeed: 120, linger: 0.75, until });
        b.flat(1.5).mark(r('edge'));
        // 7.2t pit under 3.8t ceiling with Tailwind Gale + starry MoonZone powered by Dim 0's `wind`
        b.block(-0.7, 6.8, 8.2, 3.0);
        b.add(Gale, { x: x0 + 4.5 * TILE, y: floor - 3.8 * TILE, w: 8.7 * TILE, h: 3.8 * TILE + 8, need: 1, dir: 1, push: 260, when: until });
        b.add(MoonZone, { x: x0 + 5.2 * TILE, y: floor - 3.6 * TILE, w: 7.8 * TILE, h: 3.6 * TILE, gravity: 0.72, when: r('done') });
        b.gap(7.2).mark(r('far')).flat(7.3);
        b.add(EvilLevi, { x: x0 + 13.8 * TILE, to: x0 + 17.5 * TILE, y: floor, startX: x0 + 16.0 * TILE, rc: b.n >= 4, speed: b.n >= 4 ? 110 : 66 });
        b.add(Button, { x: x0 + 18.1 * TILE, y: floor, w: 48, emits: r('done'), latch: true });
        b.mark(r('done'), (18.1 * TILE + 24) - (b.x - x0));
      } else {
        b.sign('Shhh... Guard napping', 2.2, 3.1);
        b.sign('Hold for tailwind!', 8.0, 7.6);
        b.flat(14.5);
        b.add(EvilLevi, { x: x0 + 2.4 * TILE, to: x0 + 9.2 * TILE, y: floor, startX: x0 + 5.8 * TILE, sleep: true });
        b.add(Updraft, { x: x0 + 4.8 * TILE, y: floor, w: 2.6 * TILE, h: 7.2 * TILE, when: `${r('lift')} | ${r('wind')} | ${r('done')}` });
        b.mark(r('shaft'), 6.1 * TILE - 14.5 * TILE);
        // Solid 5.4t Ledge with hold Switch `wind`
        b.block(7.4 - 14.5, 5.4, 5.6, 0.55, false);
        b.add(Button, { x: x0 + 9.0 * TILE, y: floor - 5.4 * TILE, w: 64, emits: r('wind'), need: 1, linger: 0.6, until: r('done') });
        b.mark(r('wind'), 9.8 * TILE - 14.5 * TILE);
        gate(b, r('done'), r('gate'), { stay: true }).flat(4.7);
      }
    },
    *solve(bot, d, place, r) {
      const done = () => bot.on(r('done'));
      const wind = () => bot.on(r('wind'));
      const padX = bot.at(r('pad1'));
      const edgeX = bot.at(r('edge'));
      const farX = bot.at(r('far'));
      const shaftX = bot.at(r('shaft'));
      const windX = bot.at(r('wind'));
      const doneX = bot.at(r('done'));
      const gateX = bot.at(r('gate'));
      const floor = bot.floorAt(r('edge'));
      const ledgeY = floor - 5.4 * TILE;
      const x0 = edgeX - 5.5 * TILE;

      yield* bot.lineUp(x0 + 36);

      if (d === 1) {
        const pad = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('lift'))!;
        if (place === 0) {
          yield* bot.go(padX, { tol: 10, max: 3 });
          while (!wind() && !done()) yield* jugglePadStep(bot, pad, x0 + 46);
        } else {
          yield* bot.hold(x0 + 40 - place * 30, () => wind() || done());
        }
        yield* bot.idle(place * 0.45);
        yield* tailwindJump(bot, edgeX, farX, floor);
        if (place === 0) {
          yield* bot.go(doneX, { tol: 10, max: 8 });
          yield* bot.until(done);
        } else {
          yield* bot.until(done);
          yield* bot.go(doneX, { tol: 14, max: 8 });
        }
      } else {
        // Dim 0: walk silently (no jumping!) into Updraft once powered, float onto 5.4t Ledge, hold `wind` until `done`.
        const waitX = x0 + 1.6 * TILE - place * 30;
        yield* bot.go(waitX, { tol: 10, max: 3 });
        yield* bot.until(() => bot.on(r('lift')) || wind() || done());
        yield* bot.idle(place * 0.55);
        // Walk gently into Updraft so Sleeping Evil Levi stays asleep!
        while (bot.b.cx < shaftX - 8 && bot.b.bottom > ledgeY + 10 && !done()) {
          bot.right = true;
          yield;
        }
        // Keep extra Dim 0 players on the left edge of the 5.4t Ledge so nobody bumps `place === 0` off `wind`!
        const spotX = place === 0 ? windX + 12 : x0 + 8.0 * TILE + (place - 1) * 28;
        yield* rideShaft(bot, shaftX, ledgeY, spotX, done);
        while (!done()) {
          const dx = spotX - bot.b.cx;
          if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
          yield;
        }
        // Drop off the right side of the 5.4t Ledge (past Sleeping Evil Levi) and walk out through open Gate!
        yield* bot.idle(place * 0.25);
        while (bot.b.bottom < floor - 4) { bot.right = true; yield; }
        yield* bot.go(gateX + 80, { through: true });
      }
    },
  };
};

/**
 * 2. Ghost Bounce (`{ rift, crate }`):
 * Shared Trampoline Crate in `both` at x = 7.4t. Dim 0 floor is Spikes (`off: done`); Dim 1 floor is safe.
 * Dim 1 pushes crate LEFT to 4.4t -> Dim 0 bounces onto 5.5t Balcony A (`openA` latch) opening Dim 1's Gate A;
 * Dim 1 silently pushes crate RIGHT past Sleeping Evil Levi to 15.8t -> bounces onto 5.5t Balcony B (`done` latch).
 */
export const ghostBounce = (): Stretch => {
  const W = 25.0 * TILE;
  return {
    width: () => W,
    both(b, r) {
      const x0 = b.x, floor = b.y;
      b.mark(r('start'));
      b.add(Box, { x: x0 + 7.4 * TILE, y: floor, w: 92, h: 60, bouncy: true, need: Math.min(2, away(b.n)) });
      b.mark(r('crate'), 7.4 * TILE);
    },
    lay(b, d, r) {
      const x0 = b.x, floor = b.y;
      if (d === 0) {
        b.sign('HEIST 2: Floor is spikes!', 0.3, 3.1);
        b.sign('VIP Balcony', 1.3, 7.8);
        b.sign('Spikes off! Float out!', 10.0, 4.4);
        b.flat(21.2);
        // Dim 0 floor spikes from 2.2t to 21.2t (`off: done`); once retracted, Zero-G celebration zone lights up!
        b.add(Spikes, { x: x0 + 2.2 * TILE, y: floor - 22, w: 19.0 * TILE, off: r('done') });
        b.add(MoonZone, { x: x0 + 2.4 * TILE, y: floor - 5.2 * TILE, w: 18.2 * TILE, h: 5.0 * TILE, gravity: 0.44, when: r('done') });
        // Solid 5.5t Balcony A (1.4t .. 4.2t) with `openA` latch
        b.block(1.4 - 21.2, 5.5, 2.8, 0.55, false);
        b.add(Button, { x: x0 + 2.2 * TILE, y: floor - 5.5 * TILE, w: 48, emits: r('openA'), latch: true });
        b.mark(r('openA'), 2.8 * TILE - 21.2 * TILE);
        gate(b, r('done'), r('gate0'), { stay: true }).flat(3.0);
      } else {
        b.sign('Slide spring LEFT!', 6.0, 3.4);
        b.sign('Shhh... tiptoe past!', 12.0, 3.1);
        b.sign('Bounce to roof ->', 15.2, 7.6);
        b.flat(11.8);
        gate(b, `${r('openA')} | ${r('done')}`, r('gateA'), { stay: true });
        b.flat(8.6);
        // Sleeping Evil Levi sits past Gate A; pushing the crate past him silently keeps him asleep!
        b.add(EvilLevi, { x: x0 + 12.7 * TILE, to: x0 + 13.9 * TILE, y: floor, startX: x0 + 13.3 * TILE, sleep: true });
        // Solid 5.5t Balcony B (17.8t .. 20.0t) with `done` latch, plus clean right drop gap (20.0t .. 21.2t) before Exit Gate B!
        b.block(17.8 - 21.2, 5.5, 2.2, 0.55, false);
        b.add(Button, { x: x0 + 18.3 * TILE, y: floor - 5.5 * TILE, w: 48, emits: r('done'), latch: true });
        b.mark(r('done'), 18.9 * TILE - 21.2 * TILE);
        gate(b, r('done'), r('gate1'), { stay: true }).flat(3.0);
      }
    },
    *solve(bot, d, place, r) {
      const x0 = bot.at(r('start'));
      const crateStart = bot.at(r('crate'));
      const openAX = bot.at(r('openA'));
      const doneX = bot.at(r('done'));
      const gate0X = bot.at(r('gate0'));
      const gate1X = bot.at(r('gate1'));
      const floor = bot.floorAt(r('start'));
      const balcY = floor - 5.5 * TILE;
      const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const openA = () => bot.on(r('openA'));
      const done = () => bot.on(r('done'));
      const pushNeed = Math.min(2, away(bot.w.n));

      yield* bot.lineUp(x0 + 0.5 * TILE, bot.mates.map((p) => p.slot));

      if (d === 1) {
        const isPusher = place < pushNeed;
        if (isPusher) {
          // Bounce over the shared Trampoline Crate to land solidly on the floor in the right pocket (crate.right .. Gate A)
          yield* bot.idle(place * 0.45);
          const landRight = crate.right + 16 + place * 30;
          while ((bot.b.x < crate.right - 2 || !bot.p.grounded || bot.b.bottom < floor - 2) && !openA() && !done()) {
            if (bot.p.grounded && bot.b.bottom < floor - 2 && bot.b.x >= crate.right - 4) {
              // Slide right off a teammate's head onto the pocket floor!
              bot.right = true;
              yield;
              continue;
            }
            if (bot.p.grounded && bot.b.bottom >= floor - 2) {
              const target = crate.x - 16;
              if (bot.b.cx < target - 14) { bot.right = true; yield; continue; }
              bot.right = true; bot.jump = true; yield;
              for (let t = 0; t < 24 && bot.b.vy > -750 && bot.b.x < crate.right; t++) {
                bot.right = bot.b.cx < crate.cx;
                bot.jump = bot.b.vy < 0;
                yield;
              }
            }
            while (!bot.p.grounded && !openA() && !done()) {
              bot.right = bot.b.cx < landRight;
              yield;
            }
            yield;
          }
          // Push crate LEFT to x = 4.45t (clear of Balcony A right edge at 4.2t!)
          while (crate.x > x0 + 4.5 * TILE && !openA() && !done()) {
            bot.left = true;
            yield;
          }
          // Wait cleanly until Dim 0 bounces onto Balcony A and latches `openA`!
          yield* bot.hold(x0 + 8.6 * TILE + place * 32, () => openA() || done());
          // Now bounce back LEFT over the crate (far left of Sleeping Evil Levi!) and land solidly left of it!
          yield* bot.idle(place * 0.45);
          const landLeft = crate.x - 16 - place * 30;
          while ((bot.b.right > crate.x + 2 || !bot.p.grounded || bot.b.bottom < floor - 2) && !done()) {
            if (bot.p.grounded && bot.b.bottom < floor - 2 && bot.b.right <= crate.x + 4) {
              bot.left = true;
              yield;
              continue;
            }
            if (bot.p.grounded && bot.b.bottom >= floor - 2) {
              const target = crate.right + 16;
              if (bot.b.cx > target + 14) { bot.left = true; yield; continue; }
              bot.left = true; bot.jump = true; yield;
              for (let t = 0; t < 24 && bot.b.vy > -750 && bot.b.right > crate.x; t++) {
                bot.left = bot.b.cx > crate.cx;
                bot.jump = bot.b.vy < 0;
                yield;
              }
            }
            while (!bot.p.grounded && !done()) {
              bot.left = bot.b.cx > landLeft;
              yield;
            }
            yield;
          }
          // Push crate silently RIGHT past Sleeping Evil Levi to x = 15.1t (clear of Balcony B at 17.8t!)
          while (crate.x < x0 + 15.1 * TILE && !done()) {
            bot.right = true;
            yield;
          }
          if (place === 0) {
            // Hop onto the crate at 15.1t (outside Sleeping Levi's wake radius!) and bounce onto 5.5t Balcony B!
            while (!done()) {
              if (bot.p.grounded && bot.b.bottom >= floor - 4) {
                const fromRight = bot.b.cx > crate.cx;
                const approach = fromRight ? crate.right + 16 : crate.x - 16;
                if (Math.abs(bot.b.cx - approach) > 10) {
                  bot.steer(Math.sign(approach - bot.b.cx));
                  yield;
                  continue;
                }
                bot.steer(fromRight ? -1 : 1); bot.jump = true; yield;
                for (let t = 0; t < 26 && bot.b.vy > -750 && !done(); t++) {
                  bot.steer(Math.sign(crate.cx - bot.b.cx));
                  bot.jump = bot.b.vy < 0;
                  yield;
                }
              }
              while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
                // Steer right once well airborne so we arc cleanly over Balcony B's lip (17.8t) onto `doneX`!
                if (bot.b.bottom <= balcY + 76) {
                  const dx = doneX - bot.b.cx;
                  if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
                }
                yield;
              }
              if (bot.p.grounded && bot.b.bottom <= balcY + 4) {
                const dx = doneX - bot.b.cx;
                if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
              }
              yield;
            }
            // Drop off right side of Balcony B (20.0t .. 21.2t) and exit through Gate B!
            while (bot.b.bottom < floor - 4) { bot.right = true; yield; }
            yield* bot.go(gate1X + 24, { tol: 16, max: 3 });
          } else {
            // Second pusher waits quietly until `done`, then hops cleanly past crate!
            yield* bot.until(done);
            yield* bot.idle(0.35);
            yield* hopOverCrate(bot, crate, crate.right + 36, floor);
          }
        } else {
          // Extra Dim 1 helper (place >= 2 at 6–7p): stays behind pushers until `done`, then hops cleanly past crate!
          yield* bot.hold(x0 - 0.2 * TILE - (place - 2) * 32, done);
          yield* bot.idle(0.25);
          while (bot.b.cx < x0 + 14.4 * TILE) { bot.right = true; yield; }
          yield* hopOverCrate(bot, crate, crate.right + 36, floor);
        }
      } else {
        // Dim 0: wait on safe entry (left of 2.2t) until Dim 1 pushes crate left to 4.5t
        const safeWait = place === 0 ? x0 + 1.75 * TILE : x0 + 1.0 * TILE - (place - 1) * 32;
        if (place === 0) {
          yield* bot.hold(safeWait, () => crate.x <= x0 + 4.55 * TILE || openA() || done());
          // Jump from 1.9t onto the crate (4.4t .. 6.7t) and bounce LEFT onto 5.5t Balcony A!
          while (!openA() && !done()) {
            if (bot.p.grounded && bot.b.bottom >= floor - 4) {
              if (Math.abs(bot.b.cx - (x0 + 2.0 * TILE)) > 10) {
                bot.steer(Math.sign(x0 + 2.0 * TILE - bot.b.cx));
                yield;
                continue;
              }
              bot.right = true; bot.jump = true; yield;
              for (let t = 0; t < 32 && bot.b.vy > -750 && !openA() && !done(); t++) {
                bot.steer(Math.sign(crate.cx - bot.b.cx));
                bot.jump = bot.b.vy < 0;
                yield;
              }
            }
            while ((!bot.p.grounded || bot.b.vy < 0) && !openA() && !done()) {
              if (bot.b.bottom <= balcY + 64) {
                const dx = openAX - bot.b.cx;
                if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
              }
              yield;
            }
            if (bot.p.grounded && bot.b.bottom <= balcY + 4) {
              const dx = openAX - bot.b.cx;
              if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
            }
            yield;
          }
          // Hold safely on Balcony A until `done` retracts the floor spikes!
          while (!done()) {
            const dx = openAX - bot.b.cx;
            if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
            yield;
          }
          while (bot.b.bottom < floor - 4) { bot.right = true; yield; }
        } else {
          yield* bot.hold(safeWait, done);
        }
        yield* bot.idle(0.2 + place * 0.25);
        // Spikes are retracted! Walk right (hopping cleanly past the shared crate), then let rift.solve line up!
        yield* hopOverCrate(bot, crate, crate.right + 36, floor);
        yield* bot.go(gate0X + 24, { tol: 18, max: 3 });
      }
    },
  };
};

/**
 * 3. Vault Code (`{ rift, code, wind, hold }`):
 * Shared CodeLock (`dims: [0, 1, 0, 1]`, `length: Math.max(4, n)`, `emits: code`).
 * Dim 0 has SinkPad 0 (`open1`) + howling Headwind Gale (`dir: -1, need: Infinity, off: calm | code`) over ▲/■.
 * Dim 1 has SinkPad 1 (`calm`) + Toothed Crusher (`open1 | code`) + Evil Levi (`rc: n >= 4`) over ●/★.
 */
export const vaultCode = (): Stretch => {
  const W = 21.2 * TILE;
  const RUNE_XS = [7.8, 9.9, 12.1, 14.3];
  return {
    width: () => W,
    both(b, r) {
      const x0 = b.x, floor = b.y;
      b.mark(r('start'));
      b.sign('HEIST 3: VAULT CODE', 7.8, 6.4);
      b.add(CodeLock, {
        xs: RUNE_XS.map((t) => x0 + t * TILE),
        y: floor - 86,
        panelY: floor - 166,
        zone: { x: x0 - 40, w: 17.4 * TILE },
        length: Math.max(4, b.n),
        emits: r('code'),
        dims: [0, 1, 0, 1],
      });
      for (let i = 0; i < 4; i++) b.mark(r(`rune${i}`), RUNE_XS[i] * TILE + RUNE_W / 2);
    },
    lay(b, d, r) {
      const x0 = b.x, floor = b.y;
      const code = r('code');
      if (d === 0) {
        b.sign('Lift partner gate!', 1.0, 3.2);
        b.flat(2.0);
        b.mark(r('pad0'), 40);
        placeSinkPad(b, 80, r('open1'), { need: 1, sinkSpeed: 30, perRider: 12, riseSpeed: 120, linger: 0.9, until: code });
        b.flat(12.8);
        b.add(Gale, { x: x0 + 5.4 * TILE, y: floor - 6.0 * TILE, w: 11.4 * TILE, h: 6.2 * TILE, need: Infinity, dir: -1, push: 240, off: `${r('calm')} | ${code}` });
        b.add(MoonZone, { x: x0 + 6.8 * TILE, y: floor - 5.2 * TILE, w: 10.0 * TILE, h: 5.0 * TILE, gravity: 0.45, when: code });
        gate(b, code, r('gate0'), { stay: true }).flat(3.6);
      } else {
        b.sign('Calm partner gale!', 1.0, 3.2);
        b.sign('Guard on patrol!', 10.2, 3.6);
        b.flat(2.0);
        b.mark(r('pad1'), 40);
        placeSinkPad(b, 80, r('calm'), { need: 1, sinkSpeed: 30, perRider: 12, riseSpeed: 120, linger: 0.9, until: code });
        b.flat(1.2);
        // Toothed Crusher Gate at x = 5.2t .. 6.2t (`open1 | code`)
        b.block(0, 30, 1.0, 30 - 3.0);
        b.add(Mover, { x: b.x, y: floor - 120, w: 40, h: 120, dy: -112, when: `${r('open1')} | ${code}`, crush: true, look: 'gate', speed: 420, returnSpeed: 220 });
        b.mark(r('crusher'), 20);
        b.flat(11.6);
        b.add(EvilLevi, { x: x0 + 7.5 * TILE, to: x0 + 15.8 * TILE, y: floor, startX: x0 + 13.5 * TILE, rc: b.n >= 4, speed: b.n >= 4 ? 105 : 64 });
        b.add(MoonZone, { x: x0 + 6.8 * TILE, y: floor - 5.2 * TILE, w: 10.0 * TILE, h: 5.0 * TILE, gravity: 0.45, when: code });
        gate(b, code, r('gate1'), { stay: true }).flat(3.6);
      }
    },
    *solve(bot, d, place, r) {
      const x0 = bot.at(r('start'));
      const pad0X = bot.at(r('pad0'));
      const pad1X = bot.at(r('pad1'));
      const crusherX = bot.at(r('crusher'));
      const gate0X = bot.at(r('gate0'));
      const gate1X = bot.at(r('gate1'));
      const floor = bot.floorAt(r('start'));
      const lock = bot.w.entities.find((e): e is CodeLock => e instanceof CodeLock && e.props.emits === r('code'))!;
      const pad0 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('open1'))!;
      const pad1 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('calm'))!;
      const crusher = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.crush && Math.abs(e.props.x - (crusherX - 20)) < 4)!.slab;
      const done = () => lock.state.done;
      const crusherOpen = () => bot.on(r('open1')) && crusher.bottom <= floor - 68;

      yield* bot.lineUp(x0 + 40);

      if (d === 0) {
        if (bot.n >= 2) {
          const hitter = bot.w.players[bot.squad![0]];
          if (place === 1) {
            // Wait until hitter clears SinkPad 0 so two people never overload it together!
            yield* bot.hold(x0 + 44, () => hitter.body.cx > pad0.props.x + pad0.width + 12 || done());
            yield* bot.go(pad0X, { tol: 10, max: 3 });
            while (!done()) yield* jugglePadStep(bot, pad0, x0 + 44);
          } else if (place === 0) {
            yield* bot.go(x0 + 4.7 * TILE, { tol: 10, max: 3 });
            while (!done()) {
              const next = lock.code[lock.at];
              if (next % 2 === 0 && bot.on(r('calm'))) {
                const tx = bot.at(r(`rune${next}`));
                yield* bot.go(tx, { tol: 8, max: 3 });
                if (!done() && lock.code[lock.at] === next && bot.on(r('calm'))) {
                  yield* bot.until(() => lock.armed || done() || !bot.on(r('calm')));
                  if (lock.armed && !done() && bot.on(r('calm')) && Math.abs(bot.b.cx - tx) < 12) {
                    yield* bot.hop();
                    yield* bot.idle(0.14);
                  }
                }
              } else {
                const waitX = x0 + 4.7 * TILE;
                if (Math.abs(bot.b.cx - waitX) > 12) yield* bot.go(waitX, { tol: 10, max: 2 });
                else yield;
              }
            }
          } else {
            yield* bot.hold(x0 + 40 - (place - 2) * 30, done);
          }
        } else {
          // Solo Dim 0 (2p): hold SinkPad 0 whenever Dim 1 needs the vault or is still inside it!
          const dim1 = bot.w.players.find((p) => p.slot % 2 === 1)!;
          while (!done()) {
            const next = lock.code[lock.at];
            const dim1Inside = dim1.body.cx > crusherX + 8;
            if (next % 2 === 1 || dim1Inside) {
              if (Math.abs(bot.b.cx - pad0X) > 28) yield* bot.go(pad0X, { tol: 10, max: 3 });
              else yield* jugglePadStep(bot, pad0, x0 + 44);
            } else if (bot.on(r('calm'))) {
              const tx = bot.at(r(`rune${next}`));
              yield* bot.go(tx, { tol: 8, max: 3 });
              if (!done() && lock.code[lock.at] === next && bot.on(r('calm'))) {
                yield* bot.until(() => lock.armed || done() || !bot.on(r('calm')));
                if (lock.armed && !done() && bot.on(r('calm')) && Math.abs(bot.b.cx - tx) < 12) {
                  yield* bot.hop();
                  yield* bot.idle(0.14);
                }
              }
            } else {
              const waitX = x0 + 4.7 * TILE;
              if (Math.abs(bot.b.cx - waitX) > 12) yield* bot.go(waitX, { tol: 10, max: 2 });
              else yield;
            }
          }
        }
        yield* bot.idle(0.25 + place * 0.15);
        yield* bot.go(gate0X + 40, { through: true });
      } else {
        if (bot.n >= 2) {
          const hitter = bot.w.players[bot.squad![0]];
          if (place === 1) {
            // Wait until hitter clears SinkPad 1 so two people never overload it together!
            yield* bot.hold(x0 + 44, () => hitter.body.cx > pad1.props.x + pad1.width + 12 || done());
            yield* bot.go(pad1X, { tol: 10, max: 3 });
            while (!done()) yield* jugglePadStep(bot, pad1, x0 + 44);
          } else if (place === 0) {
            // Wait for Crusher to lift, enter safe pocket at 6.8t (left of Evil Levi's patrol!), and hit ●/★!
            yield* bot.hold(x0 + 4.5 * TILE, () => crusherOpen() || done());
            yield* bot.go(x0 + 6.8 * TILE, { tol: 8, max: 3 });
            while (!done()) {
              const next = lock.code[lock.at];
              if (next % 2 === 1) {
                const tx = bot.at(r(`rune${next}`));
                yield* bot.go(tx, { tol: 8, max: 4 });
                if (!done() && lock.code[lock.at] === next) {
                  yield* bot.until(() => lock.armed || done());
                  if (lock.armed && !done() && Math.abs(bot.b.cx - tx) < 12) {
                    yield* bot.hop();
                    yield* bot.idle(0.14);
                  }
                }
              } else {
                const pocket = x0 + 6.8 * TILE;
                if (Math.abs(bot.b.cx - pocket) > 12) yield* bot.go(pocket, { tol: 10, max: 3 });
                else yield;
              }
            }
          } else {
            yield* bot.hold(x0 + 40 - (place - 2) * 30, done);
          }
        } else {
          // Solo Dim 1 (2p–3p): alternate between SinkPad 1 (`calm`) and entering the vault for ●/★!
          while (!done()) {
            const next = lock.code[lock.at];
            if (next % 2 === 0) {
              if (bot.b.cx > crusherX + 6) {
                const pocket = x0 + 6.8 * TILE;
                if (Math.abs(bot.b.cx - pocket) > 16) yield* bot.go(pocket, { tol: 10, max: 3 });
                yield* bot.until(() => crusherOpen() || done());
                if (!done()) yield* bot.go(pad1X, { tol: 12, max: 3 });
              } else if (Math.abs(bot.b.cx - pad1X) > 28) {
                yield* bot.go(pad1X, { tol: 10, max: 3 });
              } else {
                yield* jugglePadStep(bot, pad1, x0 + 44);
              }
            } else {
              if (bot.b.cx < crusherX) {
                yield* bot.hold(x0 + 4.5 * TILE, () => crusherOpen() || done());
                if (!done()) yield* bot.go(x0 + 6.8 * TILE, { tol: 10, max: 2.5 });
              }
              if (!done() && lock.code[lock.at] === next) {
                const tx = bot.at(r(`rune${next}`));
                yield* bot.go(tx, { tol: 8, max: 4 });
                if (!done() && lock.code[lock.at] === next) {
                  yield* bot.until(() => lock.armed || done());
                  if (lock.armed && !done() && Math.abs(bot.b.cx - tx) < 12) {
                    yield* bot.hop();
                    yield* bot.idle(0.14);
                  }
                }
              }
            }
          }
        }
        yield* bot.idle(0.35 + place * 0.2);
        yield* bot.go(gate1X + 40, { through: true });
      }
    },
  };
};

/**
 * 4. Ghost Relay (`{ rift, bomb, wind, ride, hold }`):
 * Shared Ember (`fuse: n <= 3 ? 3.4 : 3.2`, `goalX: 16.0t`, `goalY: floor - 5.5t`, `emits: boom`).
 * Dim 0 lights Ember under a low tunnel, steps on `go1` opening Dim 1's Starter Gate, and passes Ember
 * straight THROUGH solid Blast Gate 0 into Dim 1 (who hopped over a 1.8t stone block encapsulating Ember spawn).
 * Dim 1 hops Evil Levi (`rc: n >= 4`), latches `open0`, holds Pad 1 (`lift`) against Dim 1's Blast Gate 1.
 * Dim 0 rides Tailwind over a 5.4t pit under a 3.8t ceiling, catches Ember back through Gate 1, and floats
 * up the Updraft (`lift | boom`) onto the 5.5t Goal Shelf -> BOOM!
 */
export const ghostRelay = (): Stretch => {
  const W = 22.3 * TILE;
  return {
    width: () => W,
    both(b, r) {
      const x0 = b.x, floor = b.y;
      b.mark(r('start'));
      b.add(Ember, {
        x: x0 + 2.0 * TILE,
        y: floor - 24,
        fuse: b.n <= 3 ? 3.4 : 3.2,
        goalX: x0 + 16.0 * TILE,
        goalY: floor - 5.5 * TILE,
        emits: r('boom'),
      });
    },
    lay(b, d, r) {
      const x0 = b.x, floor = b.y;
      const boom = r('boom');
      const open0 = `${r('open0')} | ${boom}`;
      if (d === 0) {
        b.sign('HEIST 4: Pass thru wall!', 0.4, 3.2);
        b.sign('DUNK IT!', 14.8, 7.6);
        // `go1` sits directly under Ember spawn (`2.0t`) so stepping on `go1` ALWAYS lights Ember (zero wall sheltering Tailwind!)
        b.flat(3.6);
        b.add(Button, { x: x0 + 2.0 * TILE - 16, y: floor, w: 32, emits: r('go1'), latch: true });
        b.mark(r('go1'), 2.0 * TILE - 3.6 * TILE);
        // Solid Blast Gate 0 at x = 3.6t (`open0 | boom`), tall 4.0t frame so upper wall never shelters Tailwind!
        b.block(0, 30, 0.8, 30 - 4.0);
        b.add(Mover, { x: b.x, y: floor - 160, w: 32, h: 160, dy: -152, when: open0, stay: true, look: 'gate', speed: 520 });
        b.mark(r('gate0'), 16).flat(0.8);
        b.flat(1.2).mark(r('edge'));
        // 5.4t pit under 3.8t ceiling with Tailwind Gale
        b.block(-0.5, 6.8, 6.4, 3.0);
        b.add(Gale, { x: x0 + 4.4 * TILE, y: floor - 3.8 * TILE, w: 7.2 * TILE, h: 3.8 * TILE + 8, need: 1, dir: 1, push: 260, when: open0 });
        b.gap(5.4).mark(r('far')).flat(7.0);
        // Updraft (`lift & !boom`) + slow-mo MoonZone dunk halo shut off after BOOM so teammates walk cleanly underneath!
        b.add(Updraft, { x: x0 + 13.4 * TILE, y: floor, w: 2.0 * TILE, h: 7.2 * TILE, when: `${r('lift')} & !${boom}` });
        b.add(MoonZone, { x: x0 + 13.0 * TILE, y: floor - 7.4 * TILE, w: 4.0 * TILE, h: 3.4 * TILE, gravity: 0.65, when: `${r('lift')} & !${boom}` });
        b.mark(r('shaft'), 14.4 * TILE - (b.x - x0));
        b.block(15.3 - (b.x - x0) / TILE, 5.5, 1.5, 0.55, false);
        b.mark(r('goal'), 16.0 * TILE - (b.x - x0));
        gate(b, boom, r('exit0'), { stay: true }).flat(3.5);
      } else {
        b.sign('Catch thru wall!', 3.0, 3.4);
        b.sign('Hold lift for dunk!', 9.8, 3.2);
        // 1.8t solid stone block encapsulating Ember spawn (1.2t .. 2.8t)
        b.block(1.2, 1.8, 1.6, 1.8, false);
        b.flat(4.2);
        // Starter Gate opens the instant Dim 0 lights Ember & steps on `go1`
        gate(b, `${r('go1')} | ${boom}`, r('startGate'), { stay: true, speed: 520 });
        b.flat(4.4);
        b.add(EvilLevi, { x: x0 + 5.0 * TILE, to: x0 + 8.2 * TILE, y: floor, startX: x0 + 6.8 * TILE, rc: b.n >= 4, speed: b.n >= 4 ? 96 : 66 });
        b.add(Button, { x: b.x, y: floor, w: 64, emits: r('open0'), latch: true });
        b.mark(r('open0'), 32).flat(2.0);
        // Hold Pad 1 (`lift`) flush against Blast Gate 1 (12.6t)
        b.add(Button, { x: b.x, y: floor, w: 48, emits: r('lift'), need: 1, latch: false, linger: 0.85, until: boom });
        b.mark(r('lift'), 24).flat(1.2);
        // Solid Blast Gate 1 at x = 12.6t (`boom`)
        gate(b, boom, r('gate1'), { stay: true }).flat(8.9);
      }
    },
    *solve(bot, d, place, r) {
      const x0 = bot.at(r('start'));
      const edgeX = bot.at(r('edge'));
      const farX = bot.at(r('far'));
      const shaftX = bot.at(r('shaft'));
      const goalX = bot.at(r('goal'));
      const liftX = bot.at(r('lift'));
      const exit0X = bot.at(r('exit0'));
      const gate1X = bot.at(r('gate1'));
      const floor = bot.floorAt(r('start'));
      const shelfY = floor - 5.5 * TILE;
      const ember = bot.w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === r('boom'))!;
      const boom = () => bot.on(r('boom'));
      const dim1Runner = bot.w.players.find((p) => p.slot % 2 === 1)!;
      const catcherPlace = bot.n >= 2 ? 1 : 0;

      yield* bot.lineUp(x0 + 20, bot.mates.map((p) => p.slot));

      if (d === 1) {
        const open0X = bot.at(r('open0'));
        if (place === 0) {
          // Hop cleanly over the 1.8t stone block and wait right at x = 3.55t (through Dim 0's Gate 0!)
          yield* bot.go(x0 + 3.55 * TILE, { tol: 10, max: 4 });
          yield* bot.until(() => ember.by === bot.slot || boom());
          // Sprint through open Starter Gate, hop Evil Levi, hit `open0`, and hold Pad 1 (`lift`) flush at Gate 1!
          if (!bot.on(r('open0'))) {
            yield* bot.go(open0X, { tol: 10, max: 5 });
            yield* bot.until(() => bot.on(r('open0')) || boom());
          }
          yield* bot.go(liftX + 8, { tol: 8, max: 4 });
          yield* bot.hold(liftX + 8, boom);
          yield* bot.idle(0.25);
          yield* bot.go(gate1X + 240, { through: true });
        } else {
          // Extra Dim 1 players wait well behind Ember spawn until BOOM, then stagger-cross past Evil Levi!
          yield* bot.hold(x0 - 1.5 * TILE - (place - 1) * 32, boom);
          yield* bot.idle(0.35 + place * 0.55);
          yield* bot.go(gate1X + 240, { through: true });
        }
      } else {
        // Dim 0: wait until Dim 1 runner is poised at 3.5t behind Gate 0 BEFORE lighting Ember!
        if (place === 0) {
          yield* bot.hold(x0 + 1.3 * TILE, () => dim1Runner.body.cx >= x0 + 3.3 * TILE || boom());
          // Walk through Ember (2.0t), press `go1` (2.0t), and press flush against Gate 0 (3.4t) to pass through!
          while (ember.by === null && !boom()) { bot.right = true; yield; }
          yield* bot.go(x0 + 3.35 * TILE, { tol: 6, max: 2 });
          yield* bot.until(() => ember.by !== bot.slot || boom());
          if (catcherPlace === 0) {
            // 2p: same Dim 0 player rides Tailwind once `open0` latches, catches Ember back, floats up to Goal Shelf!
            yield* bot.until(() => bot.on(r('open0')) || boom());
            yield* bot.idle(0.18);
            yield* tailwindJump(bot, edgeX, farX, floor);
            yield* bot.go(x0 + 12.7 * TILE, { tol: 8, max: 3 });
            yield* bot.until(() => ember.by === bot.slot || boom());
            while (bot.b.cx < shaftX - 8 && bot.b.bottom > shelfY + 10 && !boom()) {
              bot.right = true;
              yield;
            }
            yield* rideShaft(bot, shaftX, shelfY, goalX, boom);
            while (!boom()) {
              const dx = goalX - bot.b.cx;
              if (Math.abs(dx) > 5) bot.steer(Math.sign(dx));
              yield;
            }
            while (bot.b.bottom < floor - 4) { bot.right = true; yield; }
            yield* bot.go(exit0X + 40, { through: true });
          } else {
            // 3–7p: step back left immediately so Catcher (`place === 1`) has a wide-open sprint lane to Gate 0!
            yield* bot.hold(x0 - 24, boom);
            yield* bot.idle(0.15);
            yield* tailwindJump(bot, edgeX, farX, floor);
            yield* bot.go(exit0X + 40, { through: true });
          }
        } else if (place === 1) {
          // 3–7p Catcher: wait cleanly BEHIND `place === 0` until Ember passes to Dim 1, then move right up to Gate 0!
          yield* bot.hold(x0 + 0.5 * TILE, () => ember.by === dim1Runner.slot || boom());
          if (!boom()) {
            yield* bot.hold(x0 + 3.25 * TILE, () => bot.on(r('open0')) || boom());
            yield* bot.idle(0.05);
            yield* tailwindJump(bot, edgeX, farX, floor);
            yield* bot.go(x0 + 12.7 * TILE, { tol: 8, max: 3 });
            yield* bot.until(() => ember.by === bot.slot || boom());
            while (bot.b.cx < shaftX - 8 && bot.b.bottom > shelfY + 10 && !boom()) {
              bot.right = true;
              yield;
            }
            yield* rideShaft(bot, shaftX, shelfY, goalX, boom);
            while (!boom()) {
              const dx = goalX - bot.b.cx;
              if (Math.abs(dx) > 5) bot.steer(Math.sign(dx));
              yield;
            }
            while (bot.b.bottom < floor - 4) { bot.right = true; yield; }
          } else {
            yield* tailwindJump(bot, edgeX, farX, floor);
          }
          yield* bot.go(exit0X + 40, { through: true });
        } else {
          // Extra Dim 0 players wait well behind Ember until BOOM, then ride Tailwind out!
          yield* bot.hold(x0 - 1.5 * TILE - (place - 2) * 32, boom);
          yield* bot.idle(0.35 + (place - 2) * 0.35);
          yield* tailwindJump(bot, edgeX, farX, floor);
          yield* bot.go(exit0X + 40, { through: true });
        }
      }
    },
  };
};

/** Board BigGuy with only our own dimension's squad (`bot.mates`). */
function* boardBigGuySquad(bot: Bot, guy: BigGuy, lineX: number, spacing = 30): Generator<void, { place: number; seat: number; slack: number }, void> {
  const { n, slot, w } = bot, back = guy.back;
  const order = bot.mates.map((p) => p.slot).reverse();
  const place = order.indexOf(slot);
  const seat = ((n - 1) / 2 - place) * spacing;
  const slack = Math.max(20, (back.w - (n - 1) * spacing - 28) / 2 - 8);
  const seated = (s: number) => {
    const p = w.players[s], k = order.indexOf(s);
    return p.grounded && p.body.bottom === back.y && Math.abs(p.body.cx - (back.cx + ((n - 1) / 2 - k) * spacing)) < 18;
  };
  yield* bot.lineUp(lineX, order);
  yield* bot.go(lineX - place * 32, { max: 3 });
  yield* bot.settle();
  if (place) yield* bot.until(() => seated(order[place - 1]));
  while (!(bot.p.grounded && bot.b.bottom === back.y && bot.b.x >= back.x + 2 && bot.b.right <= back.right - 2)) {
    const target = place === n - 1 ? back.x + 26 : back.cx + seat;
    if (bot.b.bottom > back.y + 2) {
      yield* bot.go(target, { tol: 12, max: 1.8 });
    } else {
      const d = target - bot.b.cx;
      if (Math.abs(d) > 4) bot.steer(Math.sign(d));
      yield;
    }
  }
  if (place < n - 1) {
    for (let t = 0; t < 80 && bot.b.bottom === back.y && Math.abs(back.cx + seat - bot.b.cx) > 10; t++) {
      bot.steer(Math.sign(back.cx + seat - bot.b.cx));
      yield;
    }
  }
  yield* bot.sync();
  return { place, seat, slack };
}

/**
 * 5. Heist Convoy (`{ rift, giant, ride, wind, hold }`):
 * Dim 0 drives BigGuy (`inDim(0)`) onto recessed Giant Plate 1 (`fan1`) -> powers Dim 1's silent Updraft
 * over Sleeping Evil Levi to 5.5t Deck Latch `g1` (opens Dim 0 Blast Gate 1) -> Dim 0 hops Spike Wall 1
 * (+ blinking Laser at 4–7p) onto Giant Plate 2 (`wind2`) -> powers Dim 1's Tailwind over a 7.2t chasm
 * past Evil Levi (`rc: n >= 4`) to SinkPad (`hold2`) lifting Dim 0's Toothed Crusher Gate 2 so BigGuy reaches Shore (`there`).
 */
export const heistConvoy = (): Stretch => {
  const layout = (n: number) => {
    const d0 = side(n, 0);
    const gw = 80 + d0 * 32; // 112..208px (2.8..5.2t)
    const gwT = gw / TILE;
    const p1T = 2.4 + gwT + 1.0; // Giant Plate 1 left edge (tiles)
    const gate1T = p1T + 2.8;
    const wallT = gate1T + gwT + 1.4; // BigGuy clears Gate 1 completely before jumping Spike Wall 1!
    const wallRightT = wallT + 1.0;
    const p2T = wallRightT + Math.max(1.0, gwT - 1.2);
    const gate2T = p2T + 2.8;
    const shoreT = gate2T + 3.0;
    const pitT = Math.max(13.4, wallT + 0.6);
    const farT = pitT + 7.2;
    const pad2T = farT + 5.0;
    const dim1GateT = pad2T + 2.4;
    const widthT = Math.max(shoreT + 4.0, dim1GateT + 4.0);
    return { d0, gw, gwT, p1T, gate1T, wallT, wallRightT, p2T, gate2T, shoreT, pitT, farT, pad2T, dim1GateT, widthT };
  };

  return {
    width: (n) => Math.round(layout(n).widthT * TILE),
    lay(b, d, r) {
      const x0 = b.x, shoreY = b.y, trenchY = shoreY + TILE;
      const L = layout(b.n);
      const there = r('there');

      if (d === 0) {
        b.sign('GETAWAY RIG: All aboard!', 0.4, 4.4);
        b.sign('Park on Plate 1!', L.p1T - 0.6, 4.6);
        b.sign('Park on Plate 2!', L.p2T - 0.6, 4.6);
        b.sign('HOME FREE!', L.shoreT + 0.6, 3.6);
        b.mark(r('board'), 2.2 * TILE);
        b.flat(2.2);
        // Spiked trench from 2.2t to shoreT
        const trenchT = L.shoreT - 2.2;
        b.add(Spikes, { x: b.x, y: trenchY - 22, w: Math.round(trenchT * TILE) });
        b.block(0, -1, trenchT, 900 / TILE);

        // BigGuy in Dim 0 only!
        b.add(BigGuy, {
          x: x0 + 2.4 * TILE,
          y: trenchY,
          w: L.gw,
          h: GUY_H,
          hop: share(L.d0, 0.6),
          endX: x0 + L.shoreT * TILE,
          emits: there,
        });

        // Recessed Giant Plate 1 (`fan1`)
        b.add(Button, { x: x0 + L.p1T * TILE, y: trenchY, w: 96, emits: r('fan1'), need: b.n + 1, boxes: true, linger: 0.6, until: r('g1') });
        b.mark(r('p1'), (L.p1T - 2.2) * TILE + 48);

        // Blast Gate 1 (`g1 | there`), tall clearance (164px) for BigGuy + riders!
        b.block(L.gate1T - 2.2, 30, 0.8, 30 - 3.3);
        b.add(Mover, { x: x0 + L.gate1T * TILE, y: trenchY - 172, w: 32, h: 172, dy: -164, when: `${r('g1')} | ${there}`, stay: true, look: 'gate', speed: 420 });
        b.mark(r('gate1'), (L.gate1T - 2.2) * TILE);

        // Spike Wall 1 (1.0t wide, 1.6t tall = 64px < 85px BigGuy jump peak) + blinking Laser at 4–7p!
        b.block(L.wallT - 2.2, 0.6, 1.0, 1.6);
        b.add(Spikes, { x: x0 + L.wallT * TILE, y: trenchY - 64 - 22, w: TILE });
        b.mark(r('wall'), (L.wallT - 2.2) * TILE);
        if (b.n >= 4) {
          b.add(Laser, { x: x0 + L.wallT * TILE + 20, y: trenchY - 9.0 * TILE, aim: 'down', on: 0.9, pause: 2.8, phase: 0.4, off: there });
        }

        // Recessed Giant Plate 2 (`wind2`)
        b.add(Button, { x: x0 + L.p2T * TILE, y: trenchY, w: 96, emits: r('wind2'), need: b.n + 1, boxes: true, linger: 4.0, until: there });
        b.mark(r('p2'), (L.p2T - 2.2) * TILE + 48);

        // Toothed Crusher Gate 2 (`hold2 | there`), tall clearance (164px) for BigGuy + riders!
        b.block(L.gate2T - 2.2, 30, 1.0, 30 - 3.3);
        b.add(Mover, { x: x0 + L.gate2T * TILE, y: trenchY - 172, w: 40, h: 172, dy: -164, when: `${r('hold2')} | ${there}`, crush: true, look: 'gate', speed: 420, returnSpeed: 220 });
        b.mark(r('gate2'), (L.gate2T - 2.2) * TILE);

        // Exit shore rising back to `shoreY` + Zero-G Getaway Arch!
        b.x = x0 + Math.round(L.shoreT * TILE);
        b.add(MoonZone, { x: b.x + 8, y: shoreY - 5.0 * TILE, w: 3.6 * TILE, h: 4.8 * TILE, gravity: 0.44, when: there });
        b.add(Bumper, { x: b.x + 2.0 * TILE, y: shoreY - 3.8 * TILE, r: 22, power: 680, when: there, color: '#00f5d4' });
        b.mark(r('shore'));
        b.flatPx(Math.round((L.widthT - L.shoreT) * TILE));
      } else {
        b.sign('Shhh... float past!', 2.2, 3.1);
        b.sign('Catch the getaway gust!', L.pitT - 1.2, 3.1);
        b.sign('Lift the crusher!', L.pad2T - 1.0, 3.2);
        b.flat(11.0);
        // Sleeping Evil Levi + Silent Updraft onto 5.5t Deck Latch `g1`
        b.add(EvilLevi, { x: x0 + 2.0 * TILE, to: x0 + 7.6 * TILE, y: shoreY, startX: x0 + 4.8 * TILE, sleep: true });
        b.add(Updraft, { x: x0 + 3.8 * TILE, y: shoreY, w: 2.4 * TILE, h: 7.2 * TILE, when: `${r('fan1')} | ${r('g1')} | ${there}` });
        b.mark(r('shaft1'), 5.0 * TILE - 11.0 * TILE);
        b.block(6.2 - 11.0, 5.5, 3.4, 0.55, false);
        b.add(Button, { x: x0 + 7.4 * TILE, y: shoreY - 5.5 * TILE, w: 48, emits: r('g1'), latch: true });
        b.mark(r('g1'), 8.0 * TILE - 11.0 * TILE);
        // Dim 1 Gate 1 (`g1 | there`), tall 4.0t frame so upper wall never shelters Tailwind!
        b.block(0, 30, 0.8, 30 - 4.0);
        b.add(Mover, { x: b.x, y: shoreY - 160, w: 32, h: 160, dy: -152, when: `${r('g1')} | ${there}`, stay: true, look: 'gate', speed: 460 });
        b.mark(r('dim1Gate1'), 16).flat(0.8);

        // Takeoff apron to 7.2t chasm under 3.8t ceiling with Tailwind Gale + Getaway MoonZone (`wind2 | there`)
        const apronPx = Math.round(L.pitT * TILE) - (b.x - x0);
        b.flatPx(apronPx).mark(r('pitEdge'));
        b.block(-0.5, 6.8, 8.2, 3.0);
        b.add(Gale, { x: b.x - 1.0 * TILE, y: shoreY - 3.8 * TILE, w: 8.8 * TILE, h: 3.8 * TILE + 8, need: 1, dir: 1, push: 260, when: `${r('wind2')} | ${there}` });
        b.add(MoonZone, { x: b.x - 0.4 * TILE, y: shoreY - 3.6 * TILE, w: 7.8 * TILE, h: 3.6 * TILE, gravity: 0.72, when: there });
        b.gap(7.2).mark(r('pitFar'));

        // Far side with Evil Levi (`rc: n >= 4`) + SinkPad (`hold2`, `until: there`) + Exit Gate (`there`)
        const prePadPx = Math.round(L.pad2T * TILE) - (b.x - x0);
        b.flatPx(prePadPx);
        b.add(EvilLevi, { x: x0 + (L.farT + 1.3) * TILE, to: x0 + (L.farT + 4.1) * TILE, y: shoreY, startX: x0 + (L.farT + 3.0) * TILE, rc: b.n >= 4, speed: b.n >= 4 ? 96 : 66 });
        b.mark(r('pad2'), 40);
        placeSinkPad(b, 80, r('hold2'), { need: 1, sinkSpeed: 30, perRider: 12, riseSpeed: 120, linger: 0.9, until: there });
        b.flat(0.4);
        gate(b, there, r('dim1Exit'), { stay: true });
        const rem = Math.round(L.widthT * TILE) - (b.x - x0);
        if (rem > 0) b.flatPx(rem);
      }
    },
    *solve(bot, d, place, r) {
      const boardX = bot.at(r('board'));
      const x0 = boardX - 2.2 * TILE;
      const shoreY = bot.floorAt(r('board'));
      const trenchY = shoreY + TILE;
      const there = () => bot.on(r('there'));

      if (d === 0) {
        const p1X = bot.at(r('p1'));
        const gate1X = bot.at(r('gate1'));
        const wallX = bot.at(r('wall'));
        const p2X = bot.at(r('p2'));
        const gate2X = bot.at(r('gate2'));
        const shoreX = bot.at(r('shore'));
        const guy = bot.w.entities.find((e): e is BigGuy => e instanceof BigGuy && Math.abs(e.props.x - (x0 + 2.4 * TILE)) < 2)!;
        const back = guy.back;
        const gate1 = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - gate1X) < 4)!.slab;
        const gate2 = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.crush && Math.abs(e.props.x - gate2X) < 4)!.slab;
        const hasLaser = bot.w.n >= 4;

        const { place: bPlace, seat, slack } = yield* boardBigGuySquad(bot, guy, boardX - 42);
        let air = 0;

        while (!there()) {
          const grounded = bot.w.physics.groundUnder(back) !== null;
          const allGrounded = bot.mates.every((p) => !p.present || (p.grounded && p.body.bottom === back.y));
          let lean = 0;
          let wantJump = false;

          if (!bot.on(r('g1')) || gate1.bottom > trenchY - 125) {
            // Beat 1: park squarely on Giant Plate 1 (`fan1`) until Dim 1 latches `g1` & Gate 1 lifts!
            const targetCx = p1X;
            if (back.cx < targetCx - 16) lean = 1;
            else if (back.cx > targetCx + 16) lean = -1;
          } else if (back.x < wallX + TILE - 4) {
            // Hop Spike Wall 1 (+ wait for blinking Laser OFF window at 4–7p!)
            const onWall = back.bottom <= trenchY - 58;
            if (onWall) {
              lean = 1;
            } else {
              const t = (bot.w.time + 0.4) % 3.7;
              const laserSafe = !hasLaser || (t >= 0.95 && t <= 1.65);
              if (back.right < wallX - 24) {
                lean = 1;
              } else if (!laserSafe) {
                lean = back.right > wallX - 10 ? -1 : 0;
              } else {
                lean = 1;
                wantJump = grounded && allGrounded;
              }
            }
          } else if (!bot.on(r('hold2')) || gate2.bottom > trenchY - 125) {
            // Beat 2: park on Giant Plate 2 (`wind2`) until Dim 1 holds SinkPad (`hold2`) & Crusher Gate 2 lifts!
            const targetCx = Math.min(gate2X - back.w / 2 - 14, p2X);
            if (back.cx < targetCx - 14) lean = 1;
            else if (back.cx > targetCx + 14) lean = -1;
          } else {
            // Crusher Gate 2 is lifted! Drive straight to Shore (`there`)!
            lean = 1;
          }

          const dx = back.cx + seat + lean * slack - bot.b.cx;
          if (Math.abs(dx) > 5) bot.steer(Math.sign(dx));
          if (Math.abs(dx) < 22 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;

          if (air > 0) {
            air -= TICK;
            bot.jump = bot.b.vy < 0;
          } else if (wantJump) {
            bot.jump = true;
            air = 0.72;
          }
          yield;
        }

        // BigGuy reached Shore (`there`)! Dismount onto exit shore!
        yield* bot.idle(0.15 + bPlace * 0.14);
        yield* bot.go(shoreX + 80, { through: true });
      } else {
        const shaft1X = bot.at(r('shaft1'));
        const g1X = bot.at(r('g1'));
        const pitEdgeX = bot.at(r('pitEdge'));
        const pitFarX = bot.at(r('pitFar'));
        const pad2X = bot.at(r('pad2'));
        const dim1ExitX = bot.at(r('dim1Exit'));
        const deckY = shoreY - 5.5 * TILE;
        const pad2 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('hold2'))!;

        yield* bot.lineUp(x0 + 36);
        const waitX = x0 + 1.4 * TILE - place * 30;
        yield* bot.go(waitX, { tol: 10, max: 3 });
        yield* bot.until(() => bot.on(r('fan1')) || bot.on(r('g1')) || there());
        yield* bot.idle(place * 0.55);

        // Walk silently into Updraft (no jumping!) so Sleeping Evil Levi stays asleep!
        while (bot.b.cx < shaft1X - 8 && bot.b.bottom > deckY + 10 && !there()) {
          bot.right = true;
          yield;
        }
        yield* rideShaft(bot, shaft1X, deckY, g1X, () => bot.on(r('g1')) && bot.b.bottom <= deckY + 6);
        // Latch `g1` and drop cleanly off right side of 5.5t Deck (9.6t) without running into the chasm!
        yield* bot.until(() => bot.on(r('g1')) || there());
        while (bot.b.bottom < shoreY - 4) {
          bot.right = bot.b.cx < x0 + 10.1 * TILE;
          yield;
        }

        // Wait on takeoff apron (outside Gale!) until Dim 0 presses Giant Plate 2 (`wind2`)!
        yield* bot.hold(pitEdgeX - 58 - place * 30, () => bot.on(r('wind2')) || there());
        yield* bot.idle(place * 0.45);
        yield* tailwindJump(bot, pitEdgeX, pitFarX, shoreY);

        if (place === 0) {
          yield* bot.go(pad2X, { tol: 10, max: 8 });
          while (!there()) yield* jugglePadStep(bot, pad2, pad2X - 60);
        } else {
          // Stay right on the safe far landing pad until BigGuy reaches Shore (`there`), then sprint out!
          yield* bot.until(there);
          yield* bot.idle(0.2 + place * 0.2);
          while (bot.b.cx < pad2X - 10) {
            bot.right = true;
            yield;
          }
        }
        yield* bot.idle(0.15 + place * 0.12);
        yield* bot.go(dim1ExitX + 40, { through: true });
      }
    },
  };
};
