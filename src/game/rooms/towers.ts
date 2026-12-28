import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Button } from '../entities/button.ts';
import { Key } from '../entities/key.ts';
import { Mover } from '../entities/mover.ts';
import { crowd, towerFor, towerWall } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

/**
 * Bots: build a tower of k against the wall at `wallX`. The one nearest is the bottom, the last in
 * line climbs, and big towers need one more person beside them as a step.
 */
function* climbTower(bot: Bot, k: number, wallX: number, reward: () => Script, done: () => boolean): Script {
  const who = (role: number) => bot.n - 1 - role, P = (role: number) => bot.w.players[who(role)];
  yield* bot.lineUp(wallX - 70);
  const role = bot.role, foot = wallX - 20, climber = bot.n - 1, step = k >= 3 ? k : -1;
  const up = (i: number) => P(i).grounded && Math.abs(P(i).body.cx - foot) < 14 && P(i).body.y === P(0).body.y - i * PLAYER.h;
  if (role === climber) {
    yield* bot.go(wallX - 226 - (climber - k) * 34);
    yield* bot.until(() => k === 0 || up(k - 1)); yield* bot.idle(0.3);
    if (step >= 0) {
      yield* bot.until(() => P(step).grounded && Math.abs(P(step).body.cx - (foot - 34)) < 6);
      yield* bot.mount(who(step));
    }
    if (k > 0) yield* bot.mount(who(k - 1));
    yield* bot.leap(() => bot.b.cx >= wallX + 20);
    yield* reward();
  } else if (role === 0 && k > 0) {
    yield* bot.go(foot, { tol: 3 });
    yield* bot.until(done);
  } else if (role < k) {
    yield* bot.go(wallX - 80 - role * 34);
    while (!done()) {
      yield* bot.until(() => up(role - 1) || done()); yield* bot.idle(0.2);
      if (!done()) yield* bot.mount(who(role - 1));
      // Somebody else may have climbed up first: get off and let them sort it out.
      while (up(role) && !done()) yield;
      if (!done()) yield* bot.go(wallX - 80 - role * 34);
    }
  } else if (role === step) {
    yield* bot.go(wallX - 190); yield* bot.until(() => up(k - 1));
    yield* bot.go(foot - 34, { tol: 3 });
    yield* bot.until(done);
  } else {
    yield* bot.go(wallX - 226 - (role - k) * 34);
    yield* bot.until(done);
  }
}

const height = (n: number, max = 9) => Math.min(max, towerFor(n));

/**
 * A wall only the top of a human tower can get over. On the far side a button opens the door at
 * its foot for everyone who was a step. `max` caps the tower.
 */
export const towerWallRoom = (o: { max?: number; sign?: string } = {}): Room => ({
  lay(b, r) {
    b.uses('stack');
    const wall = towerWall(height(b.n, o.max)), door = 60;
    if (o.sign) b.sign(o.sign, 0, 5.5);
    b.flatPx(240 + b.n * 34).mark(r('wall'));
    b.block(0, wall / TILE, 2, (wall - door) / TILE);
    b.add(Mover, { x: b.x + 4, y: b.y - door, w: 24, h: door, dy: -door + 4, when: r('open'), stay: true, look: 'gate', speed: 300 });
    b.flat(4);
    button(b, r('open'), 1, { latch: true }).flat(2);
  },
  *solve(bot, r) {
    const open = () => bot.on(r('open'));
    yield* climbTower(bot, height(bot.n, o.max), bot.at(r('wall')), () => bot.go(bot.at(r('open'))), open);
  },
});

/** A key on a shelf as high as the whole tower. Goes before a locked exit. */
export const keyShelf = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    b.uses('stack');
    const up = towerWall(height(b.n)) / TILE;
    if (o.sign) b.sign(o.sign, 0, 6.4);
    b.flatPx(Math.max(280, 140 + b.n * 34)).block(0, up, 4, 0.5).mark(r('shelf'));
    b.add(Key, { x: b.x + 110, y: b.y - up * TILE - 30 }).flat(8);
  },
  *solve(bot, r) {
    const shelf = bot.at(r('shelf')), taken = () => bot.keyTaken();
    yield* climbTower(bot, height(bot.n), shelf, function* () { yield* bot.go(shelf + 100); yield* bot.until(taken); }, taken);
    // Whoever has the key goes first, or the others steal it back and forth all day.
    if (!bot.hasKey()) yield* bot.until(() => bot.doorOpen());
  },
});

const skylitCount = (n: number) => (n <= 3 ? 1 : n <= 5 ? 2 : 3);

/**
 * Low ceiling (2.35t) with narrow vertical chimneys (1.6t) up to 3.15t attics. Too tall to jump solo and too narrow to
 * throw into: stand on a friend's head and hop straight up. Every attic switch must be held at the same time to latch
 * the ground gate open.
 */
export const skylight = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    b.uses('stack');
    const count = skylitCount(b.n), floorUp = 126 / TILE, slabH = 32 / TILE, hole = 1.6, cell = 5.0;
    const total = count * cell + 1.5;
    if (o.sign) b.sign(o.sign, 0.5, 4.2);
    b.flatPx(crowd(b.n)).flat(1.5);
    const startX = b.x;
    // Left closing wall above the ceiling so nobody can jump onto the attic from outside.
    b.block(0, 30, 0.8, 30 - floorUp);
    for (let i = 0; i < count; i++) {
      const cx = i * cell + 1.0; // hole left edge relative to startX
      // Ceiling slab left of hole
      const leftW = i === 0 ? cx : cx - ((i - 1) * cell + 1.0 + hole);
      const leftX = i === 0 ? 0 : (i - 1) * cell + 1.0 + hole;
      b.block(leftX, floorUp, leftW, slabH);
      b.mark(r(`hole${i}`), (cx + hole / 2) * TILE);
      // Attic button to the right of the chimney
      const btnX = startX + (cx + hole + 0.5) * TILE;
      b.add(Button, { x: btnX, y: b.y - 126, w: 48, emits: r(`a${i}`), need: 1, until: r('open') });
      b.mark(r(`a${i}`), btnX - startX + 24);
      // Solid divider wall after this attic
      const divX = (i + 1) * cell;
      b.block(divX, 30, 0.8, 30 - floorUp);
    }
    // Final ceiling slab from last chimney to the gate
    const lastHoleEnd = (count - 1) * cell + 1.0 + hole;
    b.block(lastHoleEnd, floorUp, total - lastHoleEnd, slabH);
    const expr = Array.from({ length: count }, (_, i) => r(`a${i}`)).join(' & ');
    b.flat(total);
    gate(b, expr, r('gate'), { stay: true }).flat(2);
  },
  *solve(bot, r) {
    const count = skylitCount(bot.n), gateX = bot.at(r('gate'));
    const expr = Array.from({ length: count }, (_, i) => r(`a${i}`)).join(' & ');
    const order = bot.w.players.map((p) => p.slot).reverse(), place = order.indexOf(bot.slot), who = (i: number) => bot.w.players[order[i]];
    const floor = bot.floorAt(r('gate')), opened = () => {
      const m = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 8);
      return !!m?.state.gone || bot.on(expr);
    };
    const pairIdx = Math.floor(place / 2), isBase = place % 2 === 0;
    if (pairIdx >= count) {
      yield* bot.go(bot.at(r('hole0')) - 80 - (place - count * 2) * 34);
      yield* bot.until(opened);
      yield* bot.idle(0.4);
      return;
    }
    // Frontmost pair takes rightmost chimney so pairs never cross paths.
    const pair = count - 1 - pairIdx;
    const holeX = bot.at(r(`hole${pair}`)), btnX = bot.at(r(`a${pair}`));
    if (isBase) {
      yield* bot.go(holeX, { tol: 4 });
      yield* bot.until(opened);
      yield* bot.idle(0.3);
      return;
    }
    const base = who(pairIdx * 2);
    yield* bot.go(holeX - 48, { tol: 8 });
    yield* bot.until(() => base.grounded && Math.abs(base.body.cx - holeX) < 10 && Math.abs(base.body.vx) < 10);
    while (!opened() && bot.b.bottom > floor - 120) {
      if (bot.p.grounded && bot.b.bottom === floor) yield* bot.mount(base.slot);
      if (bot.p.grounded && bot.b.bottom <= floor - 32 && bot.b.bottom > floor - 120) {
        // Jump straight up through the chimney, then steer right onto the attic floor once clear.
        bot.jump = true; yield;
        for (let t = 0; t < 45 && !opened(); t++) {
          bot.jump = bot.b.vy < 0;
          if (bot.b.bottom <= floor - 126) bot.right = true;
          else if (Math.abs(bot.b.cx - holeX) > 4) bot.steer(Math.sign(holeX - bot.b.cx));
          yield;
          if (bot.p.grounded && bot.b.bottom <= floor - 124) break;
        }
      }
      yield;
    }
    if (!opened()) yield* bot.hold(btnX, opened);
    yield* bot.idle(0.2);
    // Drop back down through the chimney.
    while (bot.b.bottom < floor - 4) {
      if (Math.abs(bot.b.cx - holeX) > 4) bot.steer(Math.sign(holeX - bot.b.cx));
      yield;
    }
    yield* bot.idle(0.2);
  },
});

const standingCols = (n: number) => (n <= 3 ? 1 : n <= 5 ? 2 : 3);
const standingPadW = (cols: number) => (cols === 1 ? 48 : cols === 2 ? 72 : 100);

/**
 * Standing Room Only: a narrow white button framed on both sides by red carpet directly beneath a sliding ceiling hatch.
 * The counter asks for n - 1 people, which cannot fit side-by-side without stepping on the red — so players stack on
 * each other's heads on the white strip to open the hatch for the last friend to leap into the attic.
 */
export const standingRoom = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    b.uses('stack');
    const cols = standingCols(b.n), padW = standingPadW(cols), holeW = Math.max(64, padW);
    const floorUp = 126 / TILE, slabH = 16 / TILE, redW = 2.5 * TILE;
    if (o.sign) b.sign(o.sign, 0.5, 4.2);
    b.flatPx(crowd(b.n)).flat(1.5);
    const startX = b.x;
    const padX = startX + redW;
    const holeX = padX + (padW - holeW) / 2;
    const rightSlabX = holeX + holeW;
    const roomEnd = padX + padW + redW + 3.2 * TILE;
    // Enclosing attic walls
    b.block(0, 30, 0.8, 30 - floorUp);
    b.block((roomEnd - startX) / TILE - 0.8, 30, 0.8, 30 - floorUp);
    // Left and right fixed ceiling slabs (16px thick: leaves 110px headroom so a climber can mount a 2-stack cleanly)
    b.block(0, floorUp, (holeX - startX) / TILE, slabH);
    b.block((rightSlabX - startX) / TILE, floorUp, (roomEnd - rightSlabX) / TILE, slabH);
    // Sliding ceiling hatch
    b.add(Mover, { x: holeX, y: b.y - 126, w: holeW, h: 16, dx: holeW, when: `${r('pad')} & !${r('red')} | ${r('open')}`, look: 'gate', speed: 500, returnSpeed: 900 });
    // Red carpets flanking the white button
    b.add(Button, { x: startX, y: b.y, w: redW, emits: r('red'), need: 1, evil: true, linger: 0.5 });
    b.add(Button, { x: padX, y: b.y, w: padW, emits: r('pad'), need: Math.max(1, b.n - 1), until: r('open') });
    b.add(Button, { x: padX + padW, y: b.y, w: redW, emits: r('red'), need: 1, evil: true, linger: 0.5 });
    b.mark(r('pad'), padX - startX + padW / 2);
    b.mark(r('hole'), holeX - startX + holeW / 2);
    // Attic latch switch
    const openX = rightSlabX + 1.2 * TILE;
    b.add(Button, { x: openX, y: b.y - 126, w: 48, emits: r('open'), need: 1, latch: true });
    b.mark(r('open'), openX - startX + 24);
    b.flatPx(roomEnd - startX);
    gate(b, r('open'), r('gate'), { stay: true }).flat(2);
  },
  *solve(bot, r) {
    const cols = standingCols(bot.n), padW = standingPadW(cols), padMid = bot.at(r('pad')), padX = padMid - padW / 2;
    const holeX = bot.at(r('hole')), openX = bot.at(r('open')), floor = bot.floorAt(r('pad'));
    const colXs = cols === 1 ? [padX + 24] : cols === 2 ? [padX + 20, padX + 52] : [padX + 18, padX + 50, padX + 82];
    const order = bot.w.players.map((p) => p.slot).reverse(), place = order.indexOf(bot.slot), who = (i: number) => bot.w.players[order[i]];
    const open = () => bot.on(r('open'));
    const readyBase = (c: number) => who(c).grounded && who(c).body.bottom === floor && Math.abs(who(c).body.cx - colXs[cols - 1 - c]) < 5 && Math.abs(who(c).body.vx) < 10;
    const readyRider = (i: number) => who(i).grounded && who(i).body.bottom === floor - PLAYER.h && Math.abs(who(i).body.cx - colXs[cols - 1 - (i - cols)]) < 8;
    const walkTo = function* (x: number): Script {
      while ((Math.abs(bot.b.cx - x) > 2 || Math.abs(bot.b.vx) > 20) && !open()) {
        const d = x - bot.b.cx;
        if (Math.abs(d) <= 2) { if (Math.abs(bot.b.vx) > 20) bot.steer(-Math.sign(bot.b.vx)); }
        else if (Math.abs(d) < 16 && Math.sign(bot.b.vx) === Math.sign(d) && Math.abs(bot.b.vx) > 80) bot.steer(-Math.sign(d));
        else bot.steer(Math.sign(d));
        yield;
      }
    };
    const leftBase = who(cols - 1);
    // Frontmost bases take rightmost columns first (col = cols - 1 - place).
    if (place < cols) {
      const target = colXs[cols - 1 - place];
      yield* bot.go(padX - 130 - place * 34);
      yield* bot.until(() => {
        for (let c = 0; c < place; c++) if (!readyBase(c)) return false;
        return true;
      });
      yield* walkTo(target);
      yield* bot.until(open);
      yield* bot.idle(0.3);
      return;
    }
    if (place < bot.n - 1) {
      // Second row: mount the leftmost base, then walk across the flat heads to our column (rightmost first).
      const target = colXs[cols - 1 - (place - cols)];
      yield* bot.go(padX - 130 - place * 34);
      yield* bot.until(() => {
        for (let c = 0; c < cols; c++) if (!readyBase(c)) return false;
        for (let rIdx = cols; rIdx < place; rIdx++) if (!readyRider(rIdx)) return false;
        return true;
      });
      while (!open() && !readyRider(place)) {
        if (bot.b.bottom === floor) yield* bot.mount(leftBase.slot);
        bot.perched = true;
        if (bot.b.bottom === floor - PLAYER.h) yield* walkTo(target);
        yield;
      }
      yield* bot.until(open);
      yield* bot.idle(0.3);
      return;
    }
    // Climber (last player): wait off the red carpet until every holder is stacked and the hatch opens.
    const riders = bot.n - 1 - cols;
    const stepTarget = riders >= cols ? who(cols + cols - 1) : leftBase;
    yield* bot.go(padX - 140 - (bot.n - 1) * 34, { tol: 12 });
    yield* bot.until(() => {
      for (let c = 0; c < cols; c++) if (!readyBase(c)) return false;
      for (let rIdx = cols; rIdx < bot.n - 1; rIdx++) if (!readyRider(rIdx)) return false;
      return bot.on(r('pad')) && !bot.on(r('red'));
    });
    yield* bot.idle(0.35);
    while (!open() && bot.b.bottom > floor - 120) {
      if (bot.p.grounded && bot.b.bottom === floor) {
        yield* bot.mount(stepTarget.slot);
      }
      bot.perched = true;
      if (bot.p.grounded && bot.b.bottom < floor - 20 && bot.b.bottom > floor - 120) {
        yield* bot.until(() => (bot.on(r('pad')) && !bot.on(r('red'))) || open() || bot.b.bottom === floor);
        if (bot.b.bottom === floor) continue;
        yield* bot.idle(0.25);
        bot.jump = true; yield;
        for (let t = 0; t < 45 && !open(); t++) {
          bot.jump = bot.b.vy < 0;
          if (bot.b.bottom <= floor - 110 || bot.b.cx < holeX) bot.right = true;
          else if (Math.abs(bot.b.cx - holeX) > 4) bot.steer(Math.sign(holeX - bot.b.cx));
          yield;
          if (bot.p.grounded && bot.b.bottom <= floor - 124) break;
        }
      }
      yield;
    }
    yield* bot.go(openX);
    yield* bot.until(open);
    yield* bot.idle(0.2);
    // Drop back down through the open hatch.
    while (bot.b.bottom < floor - 4) {
      if (Math.abs(bot.b.cx - holeX) > 4) bot.steer(Math.sign(holeX - bot.b.cx));
      yield;
    }
    yield* bot.idle(0.2);
  },
});
