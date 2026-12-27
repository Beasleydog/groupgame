// Rooms where the thing to work out and the thing to get away from are the same thing, or come at the same time.
import { TILE } from '../core/constants.ts';
import { Button } from '../entities/button.ts';
import { Cracked } from '../entities/cracked.ts';
import { Grump } from '../entities/grump.ts';
import { Laser } from '../entities/laser.ts';
import { Mover } from '../entities/mover.ts';
import { Spikes } from '../entities/spikes.ts';
import { Spitter } from '../entities/spitter.ts';
import { Stomper } from '../entities/stomper.ts';
import { crowd, share } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import { nest, type Room } from './room.ts';

/**
 * The button is too stiff for people. The thing hanging over it is not. One stays behind to annoy it while the others
 * run for the gate, and it has to be annoyed again for every try.
 */
export const baitDoor = (): Room => {
  const rest = (n: number) => Math.max(1, n - 1);
  return {
    lay(b, r) {
      b.flatPx(crowd(b.n)).flat(1.5).mark(r('trap')).add(Stomper, { x: b.x, y: b.y, emits: r('down'), rest: 2 }).flat(2);
      b.flat(2).flatPx(crowd(rest(b.n)));
      gate(b, `${r('down')} | ${r('far')}`, r('gate')).flat(2);
      button(b, r('far'), rest(b.n), { latch: true }).flat(2);
    },
    *solve(bot, r) {
      const trap = bot.at(r('trap')), gateX = bot.at(r('gate')), it = bot.w.entities.find((e): e is Stomper => e instanceof Stomper && e.props.x === trap)!;
      const over = () => bot.w.players.slice(1).every((p) => p.body.x > trap + 2 * TILE + 50);
      if (bot.role < bot.n - 1) {
        yield* bot.go(gateX - 48 - bot.role * 32);
        yield* bot.until(() => bot.on(`${r('down')} | ${r('far')}`));
        yield* bot.hold(bot.spread(r('far'), bot.slot - 1, bot.n - 1), () => bot.on(r('far')));
        return;
      }
      yield* bot.go(trap - 70);
      yield* bot.until(over);
      // Nose in, and back out.
      while (!bot.on(r('far'))) {
        // Swept along with the others.
        if (bot.b.x > trap - 20) { yield* bot.go(trap - 70); yield; continue; }
        if (it.mode === 'up') { if (bot.b.right < trap - 24) bot.right = true; } else if (bot.b.right > trap - 40) bot.left = true;
        yield;
      }
      yield* bot.go(gateX + 60, { through: true });
    },
  };
};

/**
 * Two paths, one over the other. Those below make the path above safe, those above open the path below, turn and turn
 * about, and both have company.
 */
export const twoLanes = (o: { legs?: number; beams?: boolean } = {}): Room => {
  const legs = o.legs ?? 2, half = (n: number) => Math.max(1, Math.floor(n / 2)), need = (n: number) => Math.max(1, half(n) - 1), H = 4.2;
  // One fewer than half will do, so a group that did not split evenly is not stuck.
  return {
    lay(b, r) {
      b.flat(1).flatPx(crowd(b.n, 0)).mark(r('edge')).rise(-H);
      // Fallen in with the wrong half? There is a step back up.
      b.block(0, H / 2, 1, H / 2).flat(3);
      const from = b.x, wide = Math.max(48, half(b.n) * 36 + 8) / TILE;
      for (let i = 0; i < legs; i++) {
        // Once the door is open the spikes stay in as well, so nobody is left behind up there.
        const spikes = r('safe' + i), off = `${spikes} | ${r('open' + i)}`, up = b.y - H * TILE;
        b.flat(1).add(Grump, { x: b.x, to: b.x + 4 * TILE, y: b.y, speed: 44 + i * 16 }).flat(4).flat(1);
        // Below: hold this down and the spikes above go in.
        button(b, spikes, 1, { linger: 0.6, w: wide * TILE }).flat(0.5);
        const x = b.x;
        if (o.beams) b.add(Laser, { x: x + 20, y: up - 5 * TILE, aim: 'down', off });
        else b.add(Spikes, { x, y: up - 21, w: 5 * TILE, off });
        b.mark(r('spikes' + i));
        // Above: hold this down and the door below opens.
        b.add(Button, { x: x + 5.8 * TILE, y: up, w: wide * TILE, emits: r('open' + i), need: need(b.n), latch: true }).mark(r('open' + i), (5.8 + wide / 2) * TILE);
        const door = r('open' + i);
        b.flat(2.5 + wide).add(Mover, { x: b.x, y: b.y - (H - 0.5) * TILE, w: 30, h: (H - 0.5) * TILE, dy: (H - 0.5) * TILE, when: `${door}`, stay: true, look: 'gate', speed: 420 }).mark(r('door' + i), 15).flat(4.3);
      }
      const w = (b.x - from) / TILE;
      b.block(-w, H, w, 0.5).flat(2).rise(H / 2).flat(2).rise(H / 2).flat(3).mark(r('end'), -40);
    },
    *solve(bot, r) {
      const k = half(bot.n), first = bot.role < k, edge = bot.at(r('edge'));
      const here = (x: number) => () => bot.mates.every((p) => p.present && p.grounded && p.body.cx > x);
      yield* bot.go(edge - 26 - bot.role * 34, { max: 5 }); yield* bot.until(here(edge - 70 - bot.n * 34));
      if (first) { yield* bot.idle(bot.role * 0.45); while (bot.b.right < edge + 4) { bot.right = true; yield; } yield* bot.leap(() => bot.p.grounded && bot.b.x > edge + 80); }
      else { yield* bot.idle(k * 0.45 + (bot.role - k) * 0.25 + 0.4); while (bot.b.x < edge + 60 || !bot.p.grounded) { bot.right = true; yield; } }
      // Not everybody lands where they meant to. Go by where they are.
      yield* bot.go(bot.at(r('spikes0')) - 52 - (first ? bot.role : bot.role - k) * 33, { max: 6 });
      yield* bot.until(here(edge + 40));
      const deep = bot.floorAt(r('spikes0')) - 60, upper = bot.mates.filter((p) => p.body.bottom < deep), lower = bot.mates.filter((p) => p.body.bottom >= deep);
      const above = upper.includes(bot.p), mates = [...(above ? upper : lower)].reverse(), size = mates.length, mine = mates.indexOf(bot.p);
      for (let i = 0; i < legs; i++) {
        const safe = r('safe' + i), open = r('open' + i), door = bot.at(r('door' + i));
        const gate = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === door - 15)!;
        const spot = (m: string) => bot.at(m) + ((size - 1) / 2 - mine) * Math.min(32, (Math.max(48, k * 36 + 8) - 14) / size);
        if (above) {
          yield* bot.go(bot.at(r('spikes' + i)) - 52 - mine * 33);
          yield* bot.until(() => bot.on(`${safe} | ${open}`)); yield* bot.idle(0.35);
          yield* bot.hold(spot(open), () => bot.on(open)); yield* bot.idle(0.3);
        } else {
          yield* bot.hold(spot(safe), () => gate.state.gone); yield* bot.idle(0.35);
          yield* bot.go(door + 50, { through: true });
        }
      }
      yield* bot.go(bot.at(r('end')) - bot.role * 8, { through: true });
    },
  };
};

/**
 * Wraps other rooms: the same puzzle, with a cannon behind you that rolls something along the floor every so often.
 * It stops at the first wall, door or crate, so a crate is cover and a closed door is not a place to queue.
 */
export const shelled = (rooms: Room[], o: { every?: number; tiles?: number } = {}): Room => {
  const inner = nest(rooms);
  return {
    lay(b, r) {
      b.flat(1); const gun = { x: b.x, y: b.y, phase: -1.5 };
      b.flat(3.5).flatPx(crowd(b.n, 0)); inner.lay(b, r);
      b.add(Spitter, { ...gun, dir: 1, range: o.tiles ? o.tiles * TILE : b.x - gun.x, every: o.every ?? 3.4 });
    },
    solve: inner.solve,
  };
};

/** A wall nobody can break, and a cannon behind you that could, if you were not all standing in the way. */
export const cannonDoor = (o: { tiles?: number } = {}): Room => ({
  lay(b, r) {
    const w = Math.max(o.tiles ?? 11, crowd(b.n) / TILE + 5);
    b.flat(1.5).add(Spitter, { x: b.x, y: b.y, dir: 1, range: (w + 5) * TILE, every: 2.6 }).flat(1).mark(r('gun')).flat(w).mark(r('wall')).block(0, 30, 1.2, 27);
    b.add(Cracked, { x: b.x, y: b.y, w: 1.2 * TILE, h: 3 * TILE }).flat(3.5);
  },
  *solve(bot, r) {
    const wall = bot.at(r('wall')), it = bot.w.entities.find((e): e is Cracked => e instanceof Cracked && e.props.x === wall)!;
    // Anywhere will do, as long as it is not right in front of the thing.
    yield* bot.go(wall - 50 - bot.role * 34, { tol: 24, max: 4 }); yield* bot.until(() => it.state.gone);
    yield* bot.idle(0.2 + bot.role * 0.05);
  },
});

/** Some hold the door for the others, on a button that is on somebody else's daily walk. */
export const patrolled = (o: { latch?: boolean } = {}): Room => {
  const holders = (n: number) => share(n, 0.5), rest = (n: number) => Math.max(1, n - holders(n));
  return {
    lay(b, r) {
      const x = b.x;
      b.flat(2.5); button(b, r('near'), holders(b.n), { linger: 0.7, until: r('far') }).flat(1.5);
      b.add(Grump, { x, to: b.x, y: b.y, speed: 60 }).flat(1).flatPx(crowd(rest(b.n))).flat(0.5);
      gate(b, `${r('near')} | ${r('far')}`, r('gate')).flat(2);
      button(b, r('far'), rest(b.n), { latch: true }).flat(2);
    },
    *solve(bot, r) {
      const k = holders(bot.n), gateX = bot.at(r('gate'));
      if (bot.slot < k) {
        yield* bot.hold(bot.spread(r('near'), bot.slot, k), () => bot.on(r('far')));
        yield* bot.idle(0.2); yield* bot.go(gateX + 60 + bot.slot * 20, { through: true });
        return;
      }
      yield* bot.go(gateX - 48 - bot.role * 32);
      yield* bot.until(() => bot.on(`${r('near')} | ${r('far')}`));
      yield* bot.hold(bot.spread(r('far'), bot.slot - k, bot.n - k), () => bot.on(r('far')));
    },
  };
};

/** Everybody on the button at once, with something coming along the floor every couple of seconds. */
export const underFire = (): Room => ({
  lay(b, r) {
    b.flat(2); button(b, r('all'), b.n, { latch: true }).flat(4.5);
    b.add(Spitter, { x: b.x, y: b.y, dir: -1, range: 7 * TILE + crowd(b.n), every: 2.4 }).flat(3);
    gate(b, r('all'), r('gate'), { stay: true }).flat(1.5);
  },
  *solve(bot, r) {
    yield* bot.hold(bot.spread(r('all')), () => bot.on(r('all')));
    yield* bot.idle(0.2 + bot.role * 0.08);
    yield* bot.go(bot.at(r('gate')) + 40 + bot.slot * 24, { through: true });
  },
});
