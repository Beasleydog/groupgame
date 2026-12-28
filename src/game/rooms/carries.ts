// Reasons to pick somebody up that have nothing to do with throwing them over a hole.
import { TILE } from '../core/constants.ts';
import { Arrival } from '../entities/arrival.ts';
import { Cracked } from '../entities/cracked.ts';
import { PairDoor } from '../entities/pair-door.ts';
import { Shy } from '../entities/shy.ts';
import { Plate } from '../entities/snack.ts';
import { Watcher } from '../entities/watcher.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { crowd } from '../level/scale.ts';
import { arrival, button, gate } from './parts.ts';
import type { Room } from './room.ts';

/** Bots: up to the plate at x and have what is on it. */
export function* eatAt(bot: Bot, x: number): Script {
  while (!bot.p.snack) {
    yield* bot.go(x - 17, { tol: 5, max: 4 });
    while (bot.p.facing < 0) { bot.right = true; yield; }
    yield* bot.press(); yield;
  }
}

/**
 * The far door is only open for as long as it takes to run there, and something that hates being looked at is right behind
 * you. Nobody can run one way and look the other. Somebody being carried can.
 */
export const rearView = (o: { tiles?: number } = {}): Room => {
  const tiles = o.tiles ?? 16;
  return {
    lay(b, r) {
      b.uses('throw');
      b.flatPx(crowd(b.n, 0)).flat(1); const from = b.x + b.n * 36 + 8, end = from + tiles * TILE;
      button(b, r('go'), b.n, { linger: 3.4 + b.n * 0.17, across: end }).flat(tiles);
      gate(b, r('go'), r('gate'), { returnSpeed: 380 });
      b.add(Shy, { x: from - 330, startAt: from, endAt: b.x + 6, y: b.y, speed: 440, sight: 330 }).flat(2).flatPx(crowd(b.n));
    },
    *solve(bot, r) {
      const past = bot.at(r('gate')) + 40, { players } = bot.w, carrier = players[0], looker = players[1];
      yield* bot.lineUp(bot.at(r('go')) + (bot.n - 1) * 18.5, undefined, 37);
      if (bot.p === looker) { while (bot.p.facing > 0) { bot.left = true; yield; } }
      yield* bot.sync();
      if (bot.p === carrier) {
        yield* bot.idle(0.2); while (bot.p.facing < 0) { bot.right = true; yield; }
        while (!bot.p.holding) { yield* bot.press(); if (!bot.p.holding && looker.body.x - bot.b.right > 8) { bot.right = true; yield; } }
        yield* bot.idle(0.2);
        while (bot.b.x < past + 20) { bot.right = true; yield; }
        yield* bot.until(() => !bot.p.holding);
      } else if (bot.p === looker) {
        yield* bot.until(() => bot.p.heldBy !== null); yield* bot.until(() => bot.b.x > past + 20 || !bot.p.heldBy);
        // Thank you, that will do.
        while (bot.p.heldBy) { bot.jump = bot.w.ticks % 6 < 3; yield; }
        while (!bot.p.grounded) { bot.right = true; yield; }
      } else {
        yield* bot.until(() => !!carrier.holding); yield* bot.idle(0.1);
        yield* bot.go(past + 60 + bot.slot * 30, { max: 6 });
      }
      yield* bot.until(() => players.every((p) => p.body.x > past)); yield* bot.idle(0.3);
    },
  };
};

/**
 * Only somebody with a mouth on fire gets through the wall, and nobody with a mouth on fire can stand still for the eye.
 * They can be carried, though, and thrown at it.
 */
export const express = (o: { tiles?: number } = {}): Room => ({
  lay(b, r) {
    const tiles = o.tiles ?? 20;
    b.uses('throw');
    b.flatPx(crowd(b.n)).flat(1).mark(r('chili')).add(Plate, { x: b.x, y: b.y, kind: 'chili', seconds: 11 }).flat(3);
    const x = b.x, y = b.y - 700;
    b.mark(r('zone')).flat(tiles).mark(r('wall')).block(0, 30, 1.2, 27);
    b.add(Cracked, { x: b.x, y: b.y, w: 1.2 * TILE, h: 3 * TILE }).flat(1.2);
    b.add(Watcher, { x, y, w: b.x - x, h: 700, shut: 1.7, open: 1.1, off: r('safe') }).flat(1.5);
    arrival(b, r('safe')).flat(3);
  },
  *solve(bot, r) {
    const chili = bot.at(r('chili')), zone = bot.at(r('zone')), wall = bot.at(r('wall')), { players } = bot.w, runner = players[bot.n - 2], carrier = players[bot.n - 1];
    const eye = bot.w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.x === zone)!, it = bot.w.entities.find((e): e is Cracked => e instanceof Cracked && e.props.x === wall)!;
    const calm = () => bot.b.right < zone - 8 || bot.b.x > wall + 1.2 * TILE || (!eye.active && eye.left > 0.12);
    const stride = function* (x: number): Script { while (bot.b.cx < x) { if (calm()) bot.right = true; yield; } };
    yield* bot.lineUp(chili - 20);
    if (bot.p === carrier) {
      yield* bot.go(chili + 66, { tol: 4 }); while (bot.p.facing > 0) { bot.left = true; yield; }
      yield* bot.until(() => !!runner.snack && runner.body.right > bot.b.x - 18);
      while (!bot.p.holding) yield* bot.press();
      yield* stride(wall - 32);
      yield* bot.until(() => !eye.active && eye.left > 0.4 && Math.abs(bot.b.vx) < 9); yield* bot.press();
    } else if (bot.p === runner) {
      yield* bot.until(() => Math.abs(carrier.body.cx - chili - 66) < 8 && carrier.facing < 0 && carrier.grounded);
      yield* eatAt(bot, chili);
      yield* bot.until(() => bot.on(r('safe')));
      return;
    }
    // The rest keep up, or the edge of the screen holds everybody back.
    if (bot.p !== carrier) { yield* bot.until(() => !!carrier.holding); yield* bot.idle(0.6 + bot.role * 0.1); yield* stride(wall - 60 - bot.role * 34); }
    yield* bot.until(() => it.state.gone); yield* bot.idle(0.2);
    yield* stride(wall + 2 * TILE);
    yield* bot.hold(bot.at(r('safe')) - 12 - (bot.n - 1) * 17 + (bot.p === carrier ? bot.n - 2 : bot.slot) * 34, () => bot.on(r('safe')));
    yield* bot.idle(0.2);
  },
});

/**
 * A door that only opens for somebody carrying a friend, though anybody can walk back through it. With an odd number of
 * you there is one left over, and somebody who has made it has to go back. Its flag is on the far side, and the way on
 * stays shut until everybody is through, or the others could leave without the last one.
 */
export const lastPassenger = (): Room => ({
  checkpoint: true,
  lay(b, r) {
    b.uses('throw');
    const h = 84, w = 32;
    b.flatPx(crowd(b.n)).flat(3).block(0, 30, w / TILE, 30 - h / TILE);
    b.add(PairDoor, { x: b.x, y: b.y, w, h }).mark(r('door')).flatPx(w);
    b.add(Arrival, { x: b.x + 14, emits: r('all') }).flat(2.5).checkpoint(r('flag')).flat(1);
    gate(b, r('all'), r('gate')).flat(1);
  },
  *solve(bot, r) {
    const x = bot.at(r('door')), past = x + 32, { n, w } = bot, flag = bot.at(r('flag'));
    const order = w.players.map((p) => p.slot).reverse(), place = order.indexOf(bot.slot), who = (i: number) => w.players[order[i]];
    const over = (i: number) => who(i).body.x > past && !who(i).heldBy && !who(i).holding && who(i).grounded;
    // First over goes furthest, so there is always room behind the door.
    const spot = (i: number) => flag + ((n - 1) / 2 - i) * 34;
    const carry = function* (i: number): Script {
      while (!bot.p.holding) {
        yield* bot.go(x - 62, { tol: 4 });
        yield* bot.until(() => who(i).grounded && Math.abs(who(i).body.cx - x + 28) < 9 && Math.abs(who(i).body.vx) < 10);
        // May have come down on somebody's head on the way.
        yield* bot.until(() => bot.p.grounded && bot.b.bottom === bot.floorAt(r('door')));
        while (bot.p.facing < 0) { bot.right = true; yield; }
        yield* bot.press(); yield* bot.idle(0.1);
      }
      while (bot.b.x < past + 30) { bot.right = true; yield; }
      yield* bot.until(() => !bot.p.holding);
    };
    const ride = function* (): Script {
      yield* bot.go(x - 28, { tol: 4 });
      yield* bot.until(() => !!bot.p.heldBy); yield* bot.until(() => bot.b.x > past + 26);
      while (bot.p.heldBy) { bot.jump = w.ticks % 6 < 3; yield; }
      while (!bot.p.grounded) { bot.right = true; yield; }
    };
    yield* bot.lineUp(x - 28, order, undefined, true);
    const odd = n % 2 === 1, last = n - 1;
    if (odd && place === last) {
      yield* bot.until(() => who(last - 1).body.right < x && who(last - 1).grounded && over(last - 2));
      yield* carry(last - 1);
    } else {
      const pair = place - (place % 2);
      yield* bot.until(() => !pair || (over(pair - 1) && over(pair - 2)));
      if (place % 2) yield* carry(place - 1); else yield* ride();
      if (odd && place === last - 1) {
        // Somebody is missing.
        yield* bot.until(() => over(place - 1) && who(place - 1).body.x > past + 70); yield* bot.idle(0.6);
        yield* bot.walk(x - 28);
        yield* ride();
      }
    }
    yield* bot.go(spot(place));
    yield* bot.until(() => bot.on(r('all')));
    yield* bot.idle(0.3);
  },
});

/**
 * The airlock: n-1 people must hold the near button to lift the far gate, which leaves one spare person who cannot pass
 * the PairDoor alone. Somebody has to abandon the button to carry them into the chamber, walk back left through the
 * return flap to re-open the gate, and let them latch the far side. With an even group, the remaining n-1 holders are
 * odd, so one last friend gets stranded behind the PairDoor and has to be fetched.
 */
export const airlock = (o: { crush?: boolean } = {}): Room => ({
  checkpoint: true,
  lay(b, r) {
    b.uses('throw');
    const h = 84, w = 32;
    b.flat(1.5);
    button(b, r('hold'), Math.max(1, b.n - 1), { until: r('open') }).flat(1.5);
    b.block(0, 30, w / TILE, 30 - h / TILE);
    b.add(PairDoor, { x: b.x, y: b.y, w, h }).mark(r('door')).flatPx(w).flat(3);
    gate(b, `${r('hold')} | ${r('open')}`, r('mid'), { returnSpeed: 500, crush: o.crush }).flat(1.5);
    button(b, r('open'), 1, { latch: true }).flat(1.5);
    b.add(Arrival, { x: b.x + 14, emits: r('all') }).flat(2.5).checkpoint(r('flag')).flat(1);
    gate(b, r('all'), r('gate')).flat(1);
  },
  *solve(bot, r) {
    const x = bot.at(r('door')), past = x + 32, mid = bot.at(r('mid')), { n, w } = bot, flag = bot.at(r('flag'));
    const order = w.players.map((p) => p.slot).reverse(), place = order.indexOf(bot.slot), who = (i: number) => w.players[order[i]];
    const spot = (i: number) => flag + ((n - 1) / 2 - i) * 34;
    const over = (i: number) => who(i).body.x > mid + 24 && !who(i).heldBy && !who(i).holding && who(i).grounded;
    const carry = function* (i: number, toX: number): Script {
      while (!bot.p.holding) {
        yield* bot.go(x - 62, { tol: 4 });
        yield* bot.until(() => who(i).grounded && Math.abs(who(i).body.cx - x + 28) < 9 && Math.abs(who(i).body.vx) < 10);
        yield* bot.until(() => bot.p.grounded && bot.b.bottom === bot.floorAt(r('door')));
        while (bot.p.facing < 0) { bot.right = true; yield; }
        yield* bot.press(); yield* bot.idle(0.1);
      }
      while (bot.b.x < toX) { bot.right = true; yield; }
      yield* bot.until(() => !bot.p.holding);
    };
    const ride = function* (toX: number): Script {
      yield* bot.go(x - 28, { tol: 4 });
      yield* bot.until(() => !!bot.p.heldBy); yield* bot.until(() => bot.b.x > toX);
      while (bot.p.heldBy) { bot.jump = w.ticks % 6 < 3; yield; }
      while (!bot.p.grounded) { bot.right = true; yield; }
    };
    // Phase 1: place 1 carries place 0 into the airlock, then returns to hold with places 2..n-1.
    if (place === 0) {
      yield* ride(past + 24);
      yield* bot.go(past + 60, { tol: 8 });
      yield* bot.until(() => bot.on(r('hold')));
      yield* bot.idle(0.35);
      yield* bot.hold(bot.at(r('open')), () => bot.on(r('open')));
      yield* bot.go(spot(0));
      if (n === 2) {
        yield* bot.idle(0.4);
        yield* bot.walk(x - 28);
        yield* ride(past + 26);
        yield* bot.go(spot(0));
      }
      yield* bot.until(() => bot.on(r('all')));
      yield* bot.idle(0.3);
      return;
    }
    if (place === 1) {
      yield* carry(0, past + 28);
      yield* bot.walk(bot.spread(r('hold'), n - 2, n - 1));
    }
    yield* bot.hold(bot.spread(r('hold'), n - 1 - place, n - 1), () => bot.on(r('open')));
    yield* bot.idle(0.25);
    // Phase 2: remaining n-1 holders (places 1..n-1) pair through the PairDoor.
    const idx = place - 1, left = n - 1, odd = left % 2 === 1, last = left - 1;
    if (odd && idx === last) {
      const rescuer = n === 2 ? 0 : place - 1;
      yield* bot.until(() => who(rescuer).body.right < x && who(rescuer).grounded && (n === 2 || over(place - 2)));
      yield* carry(rescuer, past + 30);
    } else {
      const pair = idx - (idx % 2);
      yield* bot.until(() => !pair || (over(pair) && over(pair - 1)));
      if (idx % 2) yield* carry(place - 1, past + 30); else yield* ride(past + 26);
      if (odd && idx === last - 1) {
        yield* bot.go(spot(place));
        yield* bot.until(() => over(place - 1) && who(place - 1).body.x > mid + 60); yield* bot.idle(0.5);
        yield* bot.walk(x - 28);
        yield* ride(past + 26);
      }
    }
    yield* bot.go(spot(place));
    yield* bot.until(() => bot.on(r('all')));
    yield* bot.idle(0.3);
  },
});

/**
 * Curb Service: Level 1's PairDoor atop a 1.25-tile (50px) curb with a single-player-wide (28px) doorstep.
 * Carrying a friend cuts jump height to 29px, so you cannot hop the curb while carrying, and two players cannot stand
 * side-by-side on the doorstep. One jumps up alone, the partner hops onto their head, and the stander scoops them off
 * their own head and walks through. With an odd group, somebody returns onto the tiny doorstep to scoop the last friend.
 */
export const curbService = (): Room => ({
  checkpoint: true,
  lay(b, r) {
    b.uses('throw');
    b.uses('stack');
    const h = 84, w = 32;
    b.flatPx(crowd(b.n)).flat(3).mark(r('curb'));
    b.risePx(50).flatPx(28);
    b.block(0, 30, w / TILE, 30 - h / TILE);
    b.add(PairDoor, { x: b.x, y: b.y, w, h }).mark(r('door')).flatPx(w);
    b.add(Arrival, { x: b.x + 14, emits: r('all') }).flat(2.5).checkpoint(r('flag')).flat(1);
    gate(b, r('all'), r('gate')).flat(1);
  },
  *solve(bot, r) {
    const curb = bot.at(r('curb')), x = bot.at(r('door')), past = x + 32, { n, w } = bot, flag = bot.at(r('flag'));
    const lowFloor = bot.floorAt(r('curb')), highFloor = bot.floorAt(r('door'));
    const order = w.players.map((p) => p.slot).reverse(), place = order.indexOf(bot.slot), who = (i: number) => w.players[order[i]];
    const over = (i: number) => who(i).body.x > past && !who(i).heldBy && !who(i).holding && who(i).grounded;
    const spot = (i: number) => flag + ((n - 1) / 2 - i) * 34;
    const onStep = (i: number) => who(i).grounded && who(i).body.bottom === highFloor && who(i).body.cx >= curb && who(i).body.right <= x + 1;
    const mountStep = function* (): Script {
      while (!(bot.p.grounded && bot.b.bottom === highFloor && bot.b.cx >= curb && bot.b.right <= x + 1)) {
        if (bot.b.bottom === lowFloor) {
          yield* bot.go(curb - 34, { tol: 5, max: 2 });
          bot.jump = true; bot.right = true; yield;
          for (let t = 0; t < 35; t++) {
            bot.jump = bot.b.vy < 0;
            bot.right = bot.b.cx < x - 14;
            yield;
            if (bot.p.grounded && bot.b.bottom === highFloor) break;
          }
        } else {
          yield* bot.walk(x - 14);
        }
        yield;
      }
      while (bot.p.facing < 0) { bot.right = true; yield; }
    };
    const scoop = function* (riderIdx: number): Script {
      yield* mountStep();
      while (!bot.p.holding) {
        if (!(bot.p.grounded && bot.b.bottom === highFloor && bot.b.cx >= curb)) yield* mountStep();
        if (bot.p.facing < 0) { bot.right = true; yield; continue; }
        const rBody = who(riderIdx).body;
        if (who(riderIdx).grounded && Math.abs(rBody.bottom - bot.b.y) <= 2 && Math.abs(rBody.cx - bot.b.cx) < 10) {
          yield* bot.press();
        }
        yield;
      }
      while (bot.b.x < past + 30) { bot.right = true; yield; }
      yield* bot.until(() => !bot.p.holding);
    };
    const hopOn = function* (carrierIdx: number): Script {
      yield* bot.go(curb - 74, { tol: 6 });
      yield* bot.until(() => onStep(carrierIdx));
      while (!bot.p.heldBy) {
        if (bot.p.grounded && bot.b.bottom === highFloor) {
          // Accidentally landed on the doorstep instead of the carrier's head: step back down.
          while (bot.b.bottom === highFloor) { bot.left = true; yield; }
          yield* bot.until(() => bot.p.grounded);
          continue;
        }
        if (bot.p.grounded && bot.b.bottom === lowFloor) {
          if (!onStep(carrierIdx)) { yield* bot.go(curb - 74, { tol: 6, max: 1 }); yield* bot.until(() => onStep(carrierIdx)); }
          yield* bot.go(curb - 34, { tol: 5, max: 2 });
          bot.jump = true; yield;
          for (let t = 0; t < 40 && !bot.p.heldBy; t++) {
            bot.jump = bot.b.vy < 0;
            const d = who(carrierIdx).body.cx - bot.b.cx;
            if (Math.abs(d) > 2) bot.steer(Math.sign(d - bot.b.vx * 0.04));
            yield;
            if (bot.p.grounded && bot.b.bottom <= highFloor - 30) break;
          }
        }
        yield;
      }
      yield* bot.until(() => bot.b.x > past + 26);
      while (bot.p.heldBy) { bot.jump = w.ticks % 6 < 3; yield; }
      while (!bot.p.grounded) { bot.right = true; yield; }
    };
    yield* bot.lineUp(curb - 36, order);
    const odd = n % 2 === 1, last = n - 1;
    if (odd && place === last) {
      // Stranded on the floor: wait for rescuer to return onto the doorstep, then hop onto their head!
      yield* bot.until(() => over(last - 2) && onStep(last - 1));
      yield* hopOn(last - 1);
    } else {
      const pair = place - (place % 2);
      yield* bot.until(() => !pair || (over(pair - 1) && over(pair - 2)));
      if (place % 2 === 0) yield* scoop(place + 1);
      else yield* hopOn(place - 1);
      if (odd && place === last - 1) {
        // Walk back left through the PairDoor onto the tiny doorstep to scoop the stranded friend!
        yield* bot.go(past + 40, { tol: 8 });
        yield* bot.until(() => over(place - 1) && who(place - 1).body.x > bot.b.right + 12); yield* bot.idle(0.4);
        while (bot.b.cx > x - 14) { bot.left = true; yield; }
        yield* bot.until(() => Math.abs(bot.b.vx) < 15);
        yield* scoop(last);
      }
    }
    yield* bot.go(spot(place));
    yield* bot.until(() => bot.on(r('all')));
    yield* bot.idle(0.3);
  },
});
