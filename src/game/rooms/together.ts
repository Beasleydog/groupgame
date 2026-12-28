import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Bells } from '../entities/bells.ts';
import { Button } from '../entities/button.ts';
import { Drum } from '../entities/drum.ts';
import { FlipBlock, Flipper } from '../entities/flip.ts';
import { Gong } from '../entities/gong.ts';
import { Mover } from '../entities/mover.ts';
import { crowd } from '../level/scale.ts';
import { bridge, button, gate } from './parts.ts';
import type { Room } from './room.ts';

/** The door opens when everybody jumps at the same moment. The first lesson in counting to three. */
export const gong = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    const w = crowd(b.n, 3);
    if (o.sign) b.sign(o.sign, 0, 8.4);
    b.flat(1).add(Gong, { x: b.x + w / 2, y: b.y, w, need: b.n, emits: r('rung') }).mark(r('gong'), w / 2).flatPx(w).flat(0.5);
    gate(b, r('rung'), r('gate'), { stay: true }).flat(1.5);
  },
  *solve(bot, r) {
    while (!(yield* bot.agree(() => bot.on(r('rung'))))) { yield* bot.together(bot.spread(r('gong'))); yield; yield; }
    yield* bot.idle(0.4);
  },
});

/** A drum that throws everybody onto a ledge, if they all land on it together. */
export const drumLedge = (o: { up?: number; sign?: string } = {}): Room => {
  const up = o.up ?? 6;
  return {
    lay(b, r) {
      const w = crowd(b.n, 2.5);
      if (o.sign) b.sign(o.sign, 0, 4.4);
      b.flat(o.sign ? 5 : 2);
      b.add(Drum, { x: b.x, y: b.y, w, need: b.n, lift: up * TILE + 62 }).mark(r('drum'), w / 2);
      // Up through the ledge from below, so it does not matter who stands where.
      b.block(0, up, w / TILE, 0.45, true);
      b.x += Math.round(w);
      b.rise(up).mark(r('top')).flat(2);
    },
    *solve(bot, r) {
      const floor = bot.floorAt(r('drum')), there = () => bot.mates.every((p) => p.body.bottom <= floor - up * TILE + 2);
      yield* bot.lineUp(bot.at(r('drum')) + (bot.n - 1) * 16);
      while (!(yield* bot.agree(there))) {
        // Somebody was left behind: whoever made it comes back down for them.
        if (bot.b.bottom < floor - TILE) yield* bot.go(bot.at(r('drum')) - crowd(bot.n, 2.5) / 2 - 30, { max: 4 });
        yield* bot.settle(); yield* bot.sync();
        yield* bot.walk(bot.spread(r('drum')));
        yield* bot.settle(); yield* bot.sync(); yield* bot.hop();
        yield* bot.idle(0.25); // the drum answers
        yield* bot.settle();
      }
    },
  };
};

const STEP = 72;

/**
 * Floors that swap whenever anyone jumps: pink out, teal in. Everybody jumps together and climbs;
 * anybody who jumps alone drops the lot of them.
 */
export const flipTower = (o: { floors?: number; sign?: string } = {}): Room => {
  const floors = o.floors ?? 4;
  return {
    lay(b, r) {
      const w = crowd(b.n, 3), on = r('flip');
      if (o.sign) b.sign(o.sign, 0, 4.4).flat(5);
      b.flat(1);
      b.add(Flipper, { x: b.x - 20, y: b.y - floors * STEP + 10, w: w + 20, h: floors * STEP - 8, emits: on });
      for (let i = 1; i < floors; i++) {
        b.add(FlipBlock, { x: b.x, y: b.y - i * STEP, w, h: 18, when: i % 2 ? on : `!${on}`, tone: i % 2 ? 1 : 0, oneWay: true });
      }
      b.block(0, (floors * STEP) / TILE, w / TILE, 0.45, true);
      b.mark(r('tower'), w / 2).flatPx(w).risePx(floors * STEP).flat(2);
    },
    *solve(bot, r) {
      const top = bot.floorAt(r('tower')) - floors * STEP;
      yield* bot.lineUp(bot.at(r('tower')) + (bot.n - 1) * 16);
      while (!(yield* bot.agree(() => bot.mates.every((p) => p.body.bottom <= top + 2)))) {
        yield* bot.walk(bot.spread(r('tower')));
        yield* bot.settle(); yield* bot.sync();
        if (bot.b.bottom > top + 2) yield* bot.hop();
        yield* bot.idle(0.15); yield* bot.settle();
      }
    },
  };
};

/** The same idea sideways: walk to where the next floor will be, and jump together to swap them. */
export const flipBridge = (o: { count?: number; sign?: string } = {}): Room => {
  const count = o.count ?? 3, span = (n: number) => n * (PLAYER.w + 7) + 70;
  return {
    lay(b, r) {
      const s = span(b.n), on = r('flip'), all = (count + 1) * s;
      if (o.sign) b.sign(o.sign, -1, 4.4);
      b.flat(4).mark(r('near'));
      b.add(Flipper, { x: b.x - 30, y: b.y - 200, w: all + 30 + crowd(b.n, 1), h: 220, need: b.n, emits: on });
      for (let i = 0; i < count; i++) {
        b.add(FlipBlock, { x: b.x + i * s, y: b.y, w: 2 * s, h: 24, when: i % 2 ? on : `!${on}`, tone: i % 2 ? 1 : 0 });
      }
      b.x += Math.round(all);
      b.flatPx(crowd(b.n, 1));
    },
    *solve(bot, r) {
      const s = span(bot.n), x0 = bot.at(r('near')), mine = (bot.seat - (bot.n - 1) / 2) * 33;
      for (let i = 0; i < count - 1; i++) {
        const want = i % 2 ? r('flip') : `!${r('flip')}`;
        // Somebody hopping on the way here may have left it the wrong way round.
        if (i === 0) { yield* bot.lineUp(x0 - 24); yield* bot.idle(0.5); }
        if (!(yield* bot.agree(() => bot.on(want)))) { yield* bot.hop(); yield* bot.idle(0.5); }
        yield* bot.walk(x0 + (i + 1.5) * s + mine); // walk: a stray hop here flips it
        yield* bot.settle(); yield* bot.sync(); yield* bot.hop(); yield* bot.idle(0.4);
      }
      yield* bot.settle(); yield* bot.sync();
      yield* bot.walk(x0 + (count + 1) * s + 24 + bot.seat * 33);
      yield* bot.sync();
    },
  };
};

/** Used by rooms where the whole group has to be somewhere before anyone does anything. */
export function* gather(bot: Bot, x: number): Script { yield* bot.go(x); yield* bot.settle(); yield* bot.sync(); }

/**
 * Air Traffic: throw a friend across a pit at a closed shutter, and everybody on the near bank jumps together while
 * they are in mid-air so Bells pops the shutter open before they splat.
 */
export const airTraffic = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    const pit = 5.8, h = 140;
    b.uses('throw');
    if (o.sign) b.sign(o.sign, 0.5, 4.2);
    const startX = b.x;
    b.flatPx(crowd(b.n)).flat(2.5).mark(r('edge'));
    bridge(b, pit, r('over'), { stay: true });
    b.add(Bells, { x: startX, y: b.y, w: b.x - startX, need: b.n, emits: r('air') });
    b.block(0, 30, 0.8, 30 - h / TILE);
    b.add(Mover, { x: b.x, y: b.y - h, w: 32, h, dy: -h + 6, when: `${r('air')} | ${r('over')}`, look: 'gate', speed: 1200, returnSpeed: 650 });
    b.mark(r('gate'), 16).flat(0.8).flat(1.2);
    button(b, r('over'), 1, { latch: true }).flat(2);
  },
  *solve(bot, r) {
    const edge = bot.at(r('edge')), over = () => bot.on(r('over'));
    const order = bot.w.players.map((p) => p.slot).reverse(), place = order.indexOf(bot.slot), flyer = bot.w.players[order[0]];
    yield* bot.lineUp(edge - 26, order);
    if (place === 1) {
      yield* bot.go(edge - 60, { tol: 4 });
      yield* bot.until(() => flyer.grounded && Math.abs(flyer.body.cx - edge + 26) < 8 && Math.abs(flyer.body.vx) < 10);
      bot.right = true; yield; yield* bot.idle(0.1);
      while (!bot.p.holding) yield* bot.press();
      while (bot.b.cx < edge - 10) { bot.right = true; yield; }
      yield* bot.press();
      yield* bot.idle(0.14);
      yield* bot.hop();
    } else if (place === 0) {
      yield* bot.go(edge - 26, { tol: 4 });
      yield* bot.until(() => bot.p.heldBy !== null);
      yield* bot.until(() => bot.p.heldBy === null);
      while (!bot.p.grounded) { bot.right = true; yield; }
      yield* bot.go(bot.at(r('over')));
    } else {
      yield* bot.go(edge - 96 - (place - 2) * 34, { tol: 6 });
      yield* bot.until(() => flyer.thrown > 0 || over());
      if (!over()) { yield* bot.idle(0.14); yield* bot.hop(); }
    }
    yield* bot.until(over);
    yield* bot.idle(0.6);
  },
});

/**
 * Pop the Lid: stand on a friend's head under a closed split ceiling hatch, and EVERYBODY — including the base — jumps
 * on three so Bells pops the lid open right as the climber shoots into the attic.
 */
export const popTheLid = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    b.uses('stack');
    const leftW = Math.max(2.6, (crowd(b.n, 0) + 52) / TILE), hole = 1.6, rightW = 3.8, total = leftW + hole + rightW;
    const floorUp = 126 / TILE, slabH = 16 / TILE;
    if (o.sign) b.sign(o.sign, 0.5, 4.8);
    b.flat(1.2);
    const startX = b.x, holeX = startX + leftW * TILE, holeW = hole * TILE, half = holeW / 2;
    b.block(0, 30, 0.8, 30 - floorUp);
    b.block(total - 0.8, 30, 0.8, 30 - floorUp);
    b.block(0, floorUp, leftW, slabH);
    b.block(leftW + hole, floorUp, rightW, slabH);
    // Split sliding hatch: both halves snap open fast when everyone leaves the floor.
    b.add(Mover, { x: holeX, y: b.y - 126, w: half, h: 16, dx: -half, when: `${r('air')} | ${r('open')}`, look: 'gate', speed: 900, returnSpeed: 700 });
    b.add(Mover, { x: holeX + half, y: b.y - 126, w: half, h: 16, dx: half, when: `${r('air')} | ${r('open')}`, look: 'gate', speed: 900, returnSpeed: 700 });
    b.add(Bells, { x: startX, y: b.y, w: total * TILE, need: b.n, emits: r('air') });
    b.mark(r('start'));
    b.mark(r('hole'), leftW * TILE + half);
    const openX = holeX + holeW + 1.2 * TILE;
    b.add(Button, { x: openX, y: b.y - 126, w: 48, emits: r('open'), need: 1, latch: true });
    b.mark(r('open'), openX - startX + 24);
    b.flat(total);
    gate(b, r('open'), r('gate'), { stay: true }).flat(2);
  },
  *solve(bot, r) {
    const startX = bot.at(r('start')), holeX = bot.at(r('hole')), openX = bot.at(r('open')), floor = bot.floorAt(r('hole'));
    const order = bot.w.players.map((p) => p.slot).reverse(), place = order.indexOf(bot.slot), who = (i: number) => bot.w.players[order[i]];
    const open = () => bot.on(r('open'));
    const base = who(0);
    while (!(yield* bot.agree(open))) {
      if (place === 0) {
        yield* bot.go(holeX, { tol: 3 });
        yield* bot.sync();
        yield* bot.hop();
        yield* bot.idle(0.5);
      } else if (place === 1) {
        yield* bot.go(holeX - 44, { tol: 6 });
        yield* bot.until(() => base.grounded && Math.abs(base.body.cx - holeX) < 8 && Math.abs(base.body.vx) < 10);
        if (bot.b.bottom > floor - 20) yield* bot.mount(base.slot);
        bot.perched = true;
        yield* bot.sync();
        bot.jump = true; yield;
        for (let t = 0; t < 45 && !open(); t++) {
          bot.jump = bot.b.vy < 0;
          if (bot.b.bottom <= floor - 120) bot.right = true;
          else if (Math.abs(bot.b.cx - holeX) > 4) bot.steer(Math.sign(holeX - bot.b.cx));
          yield;
          if (bot.p.grounded && bot.b.bottom <= floor - 124) break;
        }
        if (bot.b.bottom <= floor - 120) {
          yield* bot.go(openX);
          yield* bot.until(open);
        }
        yield* bot.idle(0.3);
      } else {
        yield* bot.go(startX + 46 + (place - 2) * 32, { tol: 6 });
        yield* bot.sync();
        yield* bot.hop();
        yield* bot.idle(0.5);
      }
      yield* bot.settle();
    }
    if (place === 1) {
      while (bot.b.bottom < floor - 4) {
        if (Math.abs(bot.b.cx - holeX) > 4) bot.steer(Math.sign(holeX - bot.b.cx));
        yield;
      }
    }
    yield* bot.idle(0.25);
  },
});

/**
 * Split the Sky: a Drum with no ceiling above it and two opposite 7.3t balconies with non-latched buttons.
 * Land on the Drum together and peel BOTH left and right in mid-air so both balconies are pressed on the same bounce!
 * Scales from 1+1 wing riders (2-3p) to 2+2 wing riders (4-7p).
 */
export const splitTheSky = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    const wingNeed = b.n >= 4 ? 2 : 1, balW = wingNeed >= 2 ? 3.2 : 2.6, gap = 2.4, up = 7.3, lift = 362;
    const drumW = crowd(b.n, 1.5), padW = wingNeed >= 2 ? 84 : 52;
    b.flat(1);
    // Left balcony + outer backstop
    b.block(0, up + 2.5, 0.5, 2.5);
    b.block(0, up, balW, 0.45);
    const leftBtnX = b.x + (balW * TILE - padW) / 2;
    b.add(Button, { x: leftBtnX, y: b.y - up * TILE, w: padW, emits: r('left'), need: wingNeed });
    b.mark(r('left'), leftBtnX - b.x + padW / 2);
    b.flat(balW + gap);
    // Center Drum
    if (o.sign) b.sign(o.sign, 0.2, 5.2);
    b.add(Drum, { x: b.x, y: b.y, w: drumW, need: b.n, lift }).mark(r('drum'), drumW / 2).flatPx(drumW).flat(gap);
    // Right balcony + button
    b.block(0, up, balW, 0.45);
    const rightBtnX = b.x + (balW * TILE - padW) / 2;
    b.add(Button, { x: rightBtnX, y: b.y - up * TILE, w: padW, emits: r('right'), need: wingNeed });
    b.mark(r('right'), rightBtnX - b.x + padW / 2);
    b.flat(balW);
    gate(b, `${r('left')} & ${r('right')}`, r('gate'), { stay: true }).flat(2);
  },
  *solve(bot, r) {
    const wingNeed = bot.n >= 4 ? 2 : 1, drumX = bot.at(r('drum')), gateX = bot.at(r('gate'));
    const leftX = bot.at(r('left')), rightX = bot.at(r('right')), floor = bot.floorAt(r('drum')), balY = floor - 7.3 * TILE;
    const opened = () => {
      const m = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 8);
      return !!m?.state.gone;
    };
    const isLeft = bot.seat < wingNeed, isRight = bot.seat >= bot.n - wingNeed;
    yield* bot.lineUp(drumX + (bot.n - 1) * 16);
    while (!(yield* bot.agree(opened))) {
      // Anyone stuck up on a balcony drops back down to the drum for the next unified bounce.
      if (bot.b.bottom < floor - TILE) {
        while (bot.b.bottom < floor - TILE && !opened()) {
          bot.steer(Math.sign(drumX - bot.b.cx));
          yield;
        }
      }
      yield* bot.settle(); yield* bot.sync();
      yield* bot.walk(bot.spread(r('drum')));
      yield* bot.settle(); yield* bot.sync();
      yield* bot.hop();
      // Wait up to 0.35s for the drum launch!
      for (let t = 0; t < 24 && bot.b.vy > -700 && !opened(); t++) yield;
      if (bot.b.vy <= -700) {
        // Launched! Wing riders peel left and right onto their balconies.
        const target = isLeft ? leftX + (bot.seat - (wingNeed - 1) / 2) * 32 : isRight ? rightX + ((bot.seat - (bot.n - wingNeed)) - (wingNeed - 1) / 2) * 32 : drumX;
        while ((!bot.p.grounded || bot.b.vy < 0) && !opened()) {
          if (isLeft || isRight) {
            const d = target - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
        // Hold the balcony button briefly while the other wing lands!
        if ((isLeft || isRight) && bot.b.bottom <= balY + 4) {
          for (let t = 0; t < 60 && !opened(); t++) {
            const d = target - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
        }
      }
      yield* bot.settle();
    }
    // Gate is latched! Drop off the balcony and head out.
    while (bot.b.bottom < floor - TILE) {
      bot.steer(Math.sign(drumX - bot.b.cx));
      yield;
    }
    yield* bot.idle(0.25);
  },
});
