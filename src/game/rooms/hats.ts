import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import type { Power } from '../core/powers.ts';
import { Ball, BLOW, flight } from '../entities/ball.ts';
import { Blaze } from '../entities/blaze.ts';
import { Bramble } from '../entities/bramble.ts';
import { Cauldron } from '../entities/cauldron.ts';
import { Hat } from '../entities/hat.ts';
import { Hook } from '../entities/hook.ts';
import { Hoop } from '../entities/hoop.ts';
import { Jelly } from '../entities/jelly.ts';
import { Trough } from '../entities/trough.ts';
import { crowd, share } from '../level/scale.ts';
import { bridge, gate } from './parts.ts';
import type { Room } from './room.ts';

// Rooms here never say which hat to bring: they are puzzles that a hat somewhere in the level answers.
// `hat` puts one on a stand, and `take` says which bot goes for it. Hats stay on between rooms.

const wearer = (bot: Bot, kind: Power) => bot.w.players.find((p) => p.power === kind);
const wears = (bot: Bot, kind: Power) => bot.p.power === kind;
/** Bots: look towards x, then use whatever we have. */
function* use(bot: Bot, x: number): Script {
  const s = Math.sign(x - bot.b.cx) || 1;
  while (bot.p.facing !== s) { bot.steer(s); yield; }
  yield* bot.press();
}

/** Which place in line goes for it, perhaps depending on how many there are. */
type Taker = number | ((n: number) => number);
const taker = (by: Taker, n: number) => Math.min(typeof by === 'number' ? by : by(n), n - 1);
/** Is it this bot? Somebody who already has a hat leaves it to somebody who has none. */
const takes = (bot: Bot, by: Taker) => {
  const line = bot.peers.filter((p) => p.p.present).sort((a, b) => a.role - b.role), first = line.find((b) => b.role === taker(by, bot.n));
  return (first?.p.power ? line.find((b) => !b.p.power) ?? first : first) === bot;
};

/** A hat on a stand. `by`: which place in line should take it, for bots. */
export const hat = (kind: Power, by: Taker = 0, o: { sign?: string } = {}): Room => ({
  lay(b, r) { if (o.sign) b.sign(o.sign, 0, 5); b.flat(1.5).mark(r('stand')).add(Hat, { x: b.x, y: b.y, kind }).flat(1.5); },
  *solve(bot, r) {
    const x = bot.at(r('stand'));
    // Gone from the stand will do: a Magpie may have had it off them by now.
    const stand = bot.w.entities.find((e): e is Hat => e instanceof Hat && e.props.x === x)!;
    if (!takes(bot, by)) { yield* bot.until(() => !!wearer(bot, kind) || stand.state.has !== kind); return; }
    yield* bot.idle(0.2);
    while (!wears(bot, kind) && stand.state.has === kind) { yield* bot.go(x - 16, { max: 5 }); yield* use(bot, x); yield* bot.idle(0.25); }
  },
});

/** Hats back on the hook. Put one before a puzzle that needs everybody's hands: with a hat on, action uses the hat. */
export const hatsOff = (): Room => ({ lay(b) { b.flat(3).add(Hook, { x: b.x, y: b.y }).flat(3); } });

/** A thicket right across the path. */
export const thicket = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 5.6);
    b.flat(4).mark(r('bush')).block(0, 30, 1.6, 27); b.add(Bramble, { x: b.x + 2, y: b.y, w: 60, h: 120 }).flat(1.6).flat(1);
  },
  *solve(bot, r) {
    const x = bot.at(r('bush')), bush = bot.w.entities.find((e): e is Bramble => e instanceof Bramble && Math.abs(e.props.x - x) < 4)!;
    if (wears(bot, 'fire')) { yield* bot.go(x - 40, { max: 6 }); while (!bush.state.lit) { yield* use(bot, x); yield* bot.idle(0.5); } }
    yield* bot.until(() => bush.state.gone);
  },
});

/** Burning ground. Whoever has water holds it down for the rest, and then has to get over as well. */
export const blaze = (o: { sign?: string; tiles?: number } = {}): Room => ({
  lay(b, r) {
    const w = (o.tiles ?? 4) * TILE;
    if (o.sign) b.sign(o.sign, 0, 5);
    b.flat(4).mark(r('fire')).add(Blaze, { x: b.x, y: b.y, w }).flatPx(w).mark(r('past')).flat(2).flatPx(crowd(b.n, 0));
  },
  *solve(bot, r) {
    const x = bot.at(r('fire')), past = bot.at(r('past')), fire = bot.w.entities.find((e): e is Blaze => e instanceof Blaze && e.props.x === x)!;
    const wet = wears(bot, 'water'), safe = () => fire.left > 1.5;
    if (wet) {
      yield* bot.go(x - 34, { max: 6 });
      while (bot.w.players.some((p) => p.present && p !== bot.p && p.body.x < past)) { if (fire.left < 0.7) yield* use(bot, x); yield; }
      yield* bot.idle(0.3); yield* use(bot, x);
    } else { yield* bot.go(x - 74 - bot.role * 33, { max: 6 }); while (!safe()) yield; }
    // Running past somebody who stands still means hopping over them.
    while (bot.b.x < past + 6) {
      const ahead = bot.w.players.some((p) => p !== bot.p && p.present && p.grounded && p.dir === 0 && p.body.x > bot.b.x && p.body.x - bot.b.right < 12);
      if (bot.b.right < x - 4 && !safe() && bot.p.grounded) { yield; continue; }
      bot.right = true; bot.jump = bot.p.grounded ? ahead : bot.b.vy < 0; yield;
    }
    yield* bot.go(past + 30 + bot.slot * 30, { max: 3 });
  },
});

/** Too high for anybody. Fire under the pot, water in it, everybody on the grate. */
export const steamLift = (o: { sign?: string; up?: number } = {}): Room => {
  const up = o.up ?? 7;
  return {
    lay(b, r) {
      const w = crowd(b.n, 3);
      if (o.sign) b.sign(o.sign, 0, 6);
      b.flat(5).mark(r('pot'), w / 2).add(Cauldron, { x: b.x, y: b.y, w, up: up * TILE }).flatPx(w).rise(up).mark(r('top')).flat(2).flatPx(crowd(b.n, 0));
    },
    *solve(bot, r) {
      const x = bot.at(r('pot')), top = bot.floorAt(r('top')), end = bot.at(r('top'));
      const pot = bot.w.entities.find((e): e is Cauldron => e instanceof Cauldron && Math.abs(e.props.x + e.props.w / 2 - x) < 2)!;
      yield* bot.lineUp(x + (bot.n - 1) * 17, undefined, 34);
      const up = (p = bot.p) => p.body.bottom <= top && p.body.x > end, missing = () => bot.w.players.filter((p) => p.present && !up(p));
      const onGrate = (b: Bot['b']) => b.right > pot.props.x + 4 && b.x < pot.props.x + pot.props.w - 4;
      let waited = 0;
      while (missing().length) {
        waited = up() && !pot.steam ? waited + 1 : 0;
        if (up()) {
          // Somebody did not make it. Back down: they need the fire and the water.
          if (waited > 90 && bot.p.power) yield* bot.walk(x + (bot.slot - bot.n / 2) * 20);
          else if (bot.p.grounded && bot.b.x < end + 30 + bot.slot * 30) bot.right = true;
        } else if (pot.steam || !bot.p.grounded) bot.right = bot.b.bottom < top + 14;
        else if (Math.abs(bot.spread(r('pot')) - bot.b.cx) > 8) bot.steer(Math.sign(bot.spread(r('pot')) - bot.b.cx));
        else if (missing().every((p) => p.grounded && onGrate(p.body)) && ((wears(bot, 'fire') && !pot.hot) || (wears(bot, 'water') && pot.hot))) {
          yield* bot.idle(0.5);
          if (!pot.steam) yield* use(bot, x);
        }
        yield;
      }
      yield* bot.go(end + 40 + bot.slot * 30, { max: 4 });
    },
  };
};

/** Something good on a shelf nobody can reach, over a pudding that wants poking. The hat up there is `kind`. */
export const jellyShelf = (kind: Power, by: Taker = 0, o: { sign?: string } = {}): Room => {
  const UP = 6.4;
  return {
    lay(b, r) {
      const w = crowd(b.n, 2.5);
      if (o.sign) b.sign(o.sign, 0, 8.6);
      b.flat(3).mark(r('jelly'), w / 2).add(Jelly, { x: b.x, y: b.y, w, pokes: b.n * 3, lift: UP * TILE });
      b.block(w / TILE / 2 - 2.5, UP, 5, 0.45, true).add(Hat, { x: b.x + w / 2, y: b.y - UP * TILE, kind }).flatPx(w).flat(3);
    },
    *solve(bot, r) {
      const x = bot.at(r('jelly')), floor = bot.floorAt(r('jelly')), got = () => !!wearer(bot, kind), first = takes(bot, by);
      const jelly = bot.w.entities.find((e): e is Jelly => e instanceof Jelly && Math.abs(e.props.x + e.props.w / 2 - x) < 2)!;
      const onTop = () => bot.b.bottom < floor - 5 * TILE;
      while (!got()) {
        if (first && onTop()) { if (bot.p.grounded) { yield* bot.go(x - 15, { max: 2 }); yield* use(bot, x); yield* bot.idle(0.2); } yield; continue; }
        if (Math.abs(bot.b.cx - bot.spread(r('jelly'))) > 14 && bot.p.grounded) yield* bot.go(bot.spread(r('jelly')), { max: 2.5 });
        if (first && jelly.size > 0.93 && bot.p.grounded) { yield* bot.hop(); while (!bot.p.grounded || bot.b.vy < 0) { if (Math.abs(x - bot.b.cx) > 6) bot.steer(Math.sign(x - bot.b.cx)); yield; } }
        // Not up there: that would swap hats.
        else { if (!onTop()) yield* bot.press(); yield* bot.idle(0.13); }
        yield;
      }
      yield* bot.idle(0.2 + bot.role * 0.12);
    },
  };
};

/** A ledge far too high to jump, with a pudding in front of it. Everybody pokes, and everybody bounces. */
export const jellyLedge = (o: { up?: number; sign?: string } = {}): Room => {
  const up = o.up ?? 6;
  return {
    lay(b, r) {
      const w = crowd(b.n, 2.5);
      if (o.sign) b.sign(o.sign, 0, 4.6);
      b.flat(o.sign ? 5 : 2).mark(r('jelly'), w / 2).add(Jelly, { x: b.x, y: b.y, w, pokes: b.n * 3, lift: up * TILE + 40 });
      b.block(0, up, w / TILE, 0.45, true).flatPx(w).rise(up).mark(r('top')).flat(2);
    },
    *solve(bot, r) {
      const x = bot.at(r('jelly')), floor = bot.floorAt(r('jelly')), top = bot.floorAt(r('top'));
      const jelly = bot.w.entities.find((e): e is Jelly => e instanceof Jelly && Math.abs(e.props.x + e.props.w / 2 - x) < 2)!;
      let air = 0;
      while (bot.b.bottom > top + 2 || !bot.p.grounded) {
        const spot = bot.spread(r('jelly'));
        // Off the ground for longer than any jump is hanging from a rope: climb it.
        air = bot.p.grounded ? 0 : air + 1;
        if (!bot.p.grounded || bot.b.bottom < floor - 3 * TILE) {
          bot.jump = air > 90 ? air % 32 < 16 : bot.b.vy < 0;
          // Somebody may be standing right where we want to come up. Swing.
          if (air > 180) bot.steer(air % 180 < 90 ? -1 : 1);
          yield; continue;
        }
        if (Math.abs(bot.b.cx - spot) > 14) yield* bot.go(spot, { max: 2.5 });
        if (jelly.size > 0.93) { bot.jump = true; yield; }
        else { yield* bot.press(); yield* bot.idle(0.13); }
        yield;
      }
      // Running on would drag the screen away from whoever is still on the jelly.
      yield* bot.sync();
      yield* bot.idle(0.2 + bot.role * 0.1);
    },
  };
};

/** Roll the ball to its mark together, and blow it over the gap into the basket. Then there is a bridge. */
export const ballShot = (o: { sign?: string } = {}): Room => {
  const GAP = 6.5, SIZE = 52, RING = 130, HIGH = 64, FAR = flight(BLOW, HIGH - SIZE / 2).dx;
  return {
    lay(b, r) {
      if (o.sign) b.sign(o.sign, 0, 5.4);
      b.flat(1).flatPx(crowd(b.n)).mark(r('ball'));
      const ball = b.x, y = b.y;
      b.flat(6).mark(r('tee')); const tee = b.x;
      b.flat(1.6);
      bridge(b, GAP, r('in'), { stay: true });
      b.flat(1);
      b.add(Ball, { x: ball + SIZE / 2, y, size: SIZE, need: share(b.n, 0.5), tee }).add(Hoop, { x: tee + FAR - RING / 2, y: b.y - HIGH, w: RING, emits: r('in'), board: 0 });
      b.flatPx(tee + FAR + RING / 2 - b.x).block(0, 1.7, 0.7, 1.7).flat(0.7);
      b.flat(2);
    },
    *solve(bot, r) {
      const tee = bot.at(r('tee')), ball = bot.w.entities.find((e): e is Ball => e instanceof Ball && e.props.tee === tee)!, scored = () => bot.on(r('in'));
      const d = () => ball.skin.x - bot.b.right;
      yield* bot.go(bot.at(r('ball')) - 20 - bot.role * 31, { max: 8 });
      while (!ball.state.teed) { if (d() > -4) bot.right = true; else { bot.right = false; bot.left = true; } yield; }
      if (wears(bot, 'wind')) {
        while (!scored()) {
          yield* bot.go(tee - 74, { tol: 12, max: 3 });
          // Not with a friend in the way.
          const clear = bot.w.players.every((p) => p === bot.p || p.body.right < bot.b.cx || p.body.x > bot.b.cx + 200);
          if (clear && ball.resting && Math.abs(ball.skin.cx - tee) < 8 && bot.w.physics.groundUnder(ball.skin)) yield* use(bot, tee);
          yield* bot.idle(1.6);
        }
      } else while (!scored()) { yield* bot.go(tee - 130 - bot.role * 33, { max: 2, tol: 16 }); yield; }
      yield* bot.until(scored); yield* bot.idle(1.1);
    },
  };
};

/** The motor is behind bars, and the gutter that runs to it is dry. */
/** `spare`: a hat waiting by the door, in case the one that is needed got left behind somewhere. */
export const liveWire = (o: { sign?: string; spare?: Power } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 6);
    if (o.spare) b.flat(1.5).mark(r('spare')).add(Hat, { x: b.x, y: b.y, kind: o.spare }).flat(1);
    b.flat(2).flatPx(crowd(b.n, 0)).mark(r('gutter')).add(Trough, { x: b.x, y: b.y, w: 9 * TILE, emits: r('on') }).flat(5.6);
    gate(b, r('on'), r('gate'), { stay: true }).flat(3.5);
  },
  *solve(bot, r) {
    const x = bot.at(r('gutter')), on = () => bot.on(r('on')), gutter = bot.w.entities.find((e): e is Trough => e instanceof Trough && e.props.emits === r('on'))!;
    yield* bot.sync();
    const lost = yield* bot.decide(() => !!o.spare && !wearer(bot, o.spare));
    if (lost && takes(bot, 0)) while (!wears(bot, o.spare!)) { yield* bot.go(bot.at(r('spare')) - 16, { max: 5 }); yield* use(bot, bot.at(r('spare'))); yield* bot.idle(0.25); }
    const wet = wears(bot, 'water'), hot = wears(bot, 'spark');
    while (!on()) {
      yield* bot.go(wet ? x + 40 : hot ? x + 84 : x - 30 - bot.role * 30, { max: 4 });
      if (wet && gutter.wet < 2) yield* use(bot, x + 200);
      if (hot && gutter.wet > 0.4) yield* use(bot, x + 200);
      yield* bot.idle(0.3);
    }
    yield* bot.idle(0.7);
  },
});
