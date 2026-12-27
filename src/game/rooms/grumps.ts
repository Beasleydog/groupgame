import { TILE } from '../core/constants.ts';
import { Grump } from '../entities/grump.ts';
import { Box } from '../entities/box.ts';
import { Bully } from '../entities/bully.ts';
import { Cracked } from '../entities/cracked.ts';
import { Hat } from '../entities/hat.ts';
import { Magpie } from '../entities/magpie.ts';
import { Mover } from '../entities/mover.ts';
import { Shy } from '../entities/shy.ts';
import { crowd } from '../level/scale.ts';
import { heave } from './crates.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

/** Somewhere that a Grump or two walk up and down. Jump over, or do something about them. */
export const grumps = (o: { count?: number; tiles?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    const tiles = o.tiles ?? 7;
    if (o.sign) b.sign(o.sign, 0, 5);
    b.flat(1.5);
    for (let i = 0; i < (o.count ?? 1); i++) { b.add(Grump, { x: b.x, to: b.x + tiles * TILE, y: b.y }).flat(tiles).flat(1.5); }
    b.mark(r('end')).flat(1);
    // Somewhere for everybody to wait that is not in anybody's way.
    b.flatPx(crowd(b.n, 0));
  },
  *solve(bot, r) { yield* bot.go(bot.at(r('end')) - bot.role * 6, { tol: 14, max: 14 }); },
});

/** A wall that only a Bully can get through. One of you stands in front of it. The rest stay out of his sight. */
export const bully = (o: { tiles?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    const w = (o.tiles ?? 12) * TILE;
    if (o.sign) b.sign(o.sign, 0, 6);
    b.flat(2).flatPx(crowd(b.n, 0)).mark(r('in')).add(Bully, { x: b.x, to: b.x + w, y: b.y }).flatPx(w).mark(r('wall')).block(0, 30, 1.5, 27);
    b.add(Cracked, { x: b.x, y: b.y, w: 1.5 * TILE, h: 3 * TILE }).flat(3.5);
  },
  *solve(bot, r) {
    const wall = bot.at(r('wall')), him = bot.w.entities.find((e): e is Bully => e instanceof Bully && e.props.to === wall)!;
    if (bot.role > 0) { yield* bot.go(bot.at(r('in')) - 24 - bot.role * 31, { max: 5 }); yield* bot.until(() => him.state.out); yield* bot.idle(0.4 + bot.role * 0.1); return; }
    yield* bot.go(bot.at(r('in')) + 70, { max: 5, through: true });
    while (!him.state.out) {
      const d = him.x - bot.b.cx, close = him.mode === 'charge' && him.dir === -Math.sign(d) && Math.abs(d) < 125;
      if (bot.p.stun > 0) { yield; continue; }
      // Over his back when he comes, and otherwise with our own back to the wall.
      if (close && bot.p.grounded) { bot.jump = true; yield; while (!bot.p.grounded || bot.b.vy < 0) { bot.jump = bot.b.vy < 0; bot.steer(Math.sign(d)); yield; } continue; }
      if (bot.b.cx < wall - 34) { bot.right = true; bot.jump = !bot.p.grounded ? bot.b.vy < 0 : d > 0 && d < 78; }
      yield;
    }
    yield* bot.idle(0.5);
  },
});

/** A crate to push, and something behind you that must be stared at the whole time. */
export const shyGhost = (o: { tiles?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 5);
    const x = b.x;
    b.flat(3).flatPx(crowd(b.n)).mark(r('crate')).add(Box, { x: b.x, y: b.y, need: Math.max(1, b.n - 1) }).flat(o.tiles ?? 5.5);
    button(b, r('open'), b.n + 1, { boxes: true, latch: true, w: 90 }).flat(2.5);
    gate(b, r('open'), r('gate'));
    b.add(Shy, { x: x - 330, startAt: x + 60, endAt: b.x, y: b.y, speed: 105 }).flat(2).flatPx(crowd(b.n, 0));
  },
  *solve(bot, r) {
    const open = () => bot.on(r('open')), gone = bot.at(r('gate')) + 40;
    if (bot.role < bot.n - 1) { yield* heave(bot, bot.at(r('crate')), open); yield* bot.idle(0.3); yield* bot.go(gone + 40 + bot.slot * 28, { max: 6 }); return; }
    // Last in line looks back, until it is their turn to run for it.
    yield* bot.go(bot.at(r('crate')) - bot.n * 33 - 16, { max: 4, tol: 14 });
    while (!open()) {
      // Not in the middle of the people pushing, where they would be pushing us.
      const back = Math.min(...bot.w.players.filter((p) => p !== bot.p && p.present).map((p) => p.body.x));
      if (!open() && back < bot.b.cx) yield* bot.go(back - 30, { max: 2, tol: 10 }); else if (bot.p.facing > 0) bot.left = true;
      yield;
    }
    yield* bot.idle(0.5);
    yield* bot.go(gone + 40, { through: true });
  },
});

/** Someone up there likes hats. Getting one back takes a friend to stand on. */
export const magpie = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    b.uses('stack');
    if (o.sign) b.sign(o.sign, 0, 6.6);
    b.flat(6).mark(r('nest')).block(-1.6, 3.15, 3.2, 0.45, true);
    b.add(Hat, { x: b.x, y: b.y - 3.15 * TILE, kind: 'fire', bare: true }).add(Magpie, { x: b.x, y: b.y - 3.15 * TILE, reach: 170 }).flat(3).flatPx(crowd(b.n, 0));
  },
  *solve(bot, r) {
    const x = bot.at(r('nest')), top = bot.floorAt(r('nest')) - 3 * TILE, nest = bot.w.entities.find((e): e is Hat => e instanceof Hat && e.props.x === x)!, bird = bot.w.entities.find((e): e is Magpie => e instanceof Magpie && e.props.x === x)!;
    // Nobody wearing one, nobody robbed.
    if (!bot.w.players.some((p) => p.power) && !bird.state.full && !bird.busy) return;
    const back = () => bird.state.full && !nest.state.has, first = bot.role === 0;
    if (bot.p.power) yield* bot.go(x - 60, { max: 4 });
    while (!bird.state.full) { if (bot.p.power && Math.abs(bot.b.cx - x) > 90) bot.steer(Math.sign(x - bot.b.cx)); yield; }
    if (bot.role > 1) { yield* bot.go(x - 120 - bot.role * 32, { max: 4 }); yield* bot.until(back); return; }
    if (!first) { yield* bot.hold(x - 26, back); yield* bot.idle(0.6); return; }
    while (!back()) {
      const step = bot.w.players[bot.n - 2];
      if (bot.b.bottom <= top + 2 && bot.p.grounded) { yield* bot.walk(x - 14); while (bot.p.facing < 0) { bot.right = true; yield; } yield* bot.press(); yield* bot.idle(0.3); continue; }
      if (Math.abs(step.body.cx - x + 26) > 16 || !step.grounded) { yield; continue; }
      yield* bot.mount(step.slot, 1); yield* bot.hopTo(x - 14);
      yield;
    }
    yield* bot.idle(0.3); if (bot.b.bottom <= top + 2) while (bot.b.bottom <= top + 2) { bot.right = true; yield; }
  },
});

/**
 * A door that takes its time, and a button in the middle of a Grump's walk. It works the door every time it goes by, but it
 * never stays long enough. So make it stay.
 */
export const pinGrump = (o: { tiles?: number } = {}): Room => ({
  lay(b, r) {
    const tiles = o.tiles ?? 8, w = 48;
    b.flatPx(crowd(b.n, 0)).flat(1); const x = b.x;
    b.flatPx((tiles * TILE - w) / 2); button(b, r('open'), 1, { w }).flatPx((tiles * TILE - w) / 2);
    b.add(Grump, { x, to: b.x, y: b.y }).flat(1).flatPx(crowd(b.n));
    gate(b, r('open'), r('gate'), { speed: 36 }).flat(2).flatPx(crowd(b.n, 0));
  },
  *solve(bot, r) {
    const at = bot.at(r('open')), door = bot.at(r('gate')), { w } = bot, it = w.entities.find((e): e is Grump => e instanceof Grump && Math.abs((e.props.x + e.props.to) / 2 - at) < 2)!;
    const slab = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === door - 16)!.slab, high = () => slab.bottom < bot.floorAt(r('gate')) - 40;
    const through = () => w.players.every((p) => p === bot.p || p.body.x > door);
    if (bot.slot) { yield* bot.go(door - 42 - bot.role * 32); yield* bot.until(high); yield* bot.go(door + 50 + bot.slot * 28, { max: 6 }); return; }
    yield* bot.go(at + 48, { max: 8 });
    while (bot.b.cx < door) {
      // On our way out before it wakes up.
      if (it.daze && bot.on(r('open'))) { yield* bot.go(door - 40, { max: 2.5 }); yield* bot.until(() => high() || !it.daze); if (high()) yield* bot.go(door + 50, { max: 3 }); yield; continue; }
      // Dazed in the wrong place. It will not wake up with somebody standing over it.
      if (it.daze) { const x = it.x + 85; if (Math.abs(bot.b.cx - x) > 14) yield* bot.go(x, { max: 2 }); yield; continue; }
      if (Math.abs(bot.b.cx - at - 48) > 12 && bot.p.grounded) yield* bot.go(at + 48, { max: 3 });
      const ready = through() || w.players.every((p) => p === bot.p || p.body.cx > at + 130);
      if (ready && !it.daze && it.dir > 0 && it.x > at - 30 && it.x < at - 18) yield* bot.hopTo(at + 4);
      yield;
    }
  },
});
