import type { Bot, Script } from '../bots/bot.ts';
import { PLAYER, TILE } from '../core/constants.ts';
import { Ball, flight, HEAD, KICK } from '../entities/ball.ts';
import { Bells } from '../entities/bells.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { Echo } from '../entities/echo.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Hoop } from '../entities/hoop.ts';
import { Mover } from '../entities/mover.ts';
import type { LevelBuilder } from '../level/builder.ts';
import { crowd, lerpN, share } from '../level/scale.ts';
import { heave } from './crates.ts';
import { button, gate } from './parts.ts';
import type { Ref, Room } from './room.ts';

const R = 22, RING = 104, HIGH = 130;
/** From the middle of a ball on the floor to the middle of the ring, for a kick from a standstill. */
const SHOT = flight(KICK, HIGH - R);
/** The same onto somebody's head, from there onto the next one, and from there into the ring. */
const FIRST = flight(KICK, PLAYER.h), NEXT = flight(HEAD, 0), LAST = flight(HEAD, HIGH - PLAYER.h - R);
/** How high a crate lifts somebody, and a kick onto the head of whoever stands on it. */
const CRATE = 76, UPSTAIRS = flight(KICK, CRATE + PLAYER.h);

const ballAt = (bot: Bot, x: number) => bot.w.entities.find((e): e is Ball => e instanceof Ball && Math.abs(e.props.x - x) < 2)!;
const hoopFor = (bot: Bot, emits: string) => bot.w.entities.find((e): e is Hoop => e instanceof Hoop && e.props.emits === emits)!;
/** Stand behind a ball that lies still and kick it to the right once `when` says so. */
function* kick(bot: Bot, x: number, when: () => boolean, done: () => boolean): Script {
  const ball = ballAt(bot, x);
  while (!done()) {
    yield* bot.go(x - R - PLAYER.w / 2 - 6, { tol: 4, max: 2 });
    if (ball.resting && Math.abs(bot.b.cx - (x - R - PLAYER.w / 2 - 6)) < 9 && bot.p.grounded && bot.p.facing > 0 && Math.abs(bot.b.vx) < 5 && when()) { yield* bot.press(); yield* bot.idle(0.5); return; }
    if (bot.p.facing < 0) bot.right = true;
    yield;
  }
}
function ring(b: LevelBuilder, r: Ref, cx: number, o: { need?: number; sway?: { px: number; secs: number } } = {}) {
  b.add(Hoop, { x: cx - RING / 2, y: b.y - HIGH, w: RING, emits: r('in'), floor: o.sway ? undefined : b.y, ...o });
}

/** What keeps the lid of a basket open. held: feet on a pad. crate: a crate on that pad. jump: everybody else in the air. echo: more feet than there are. */
export type Lid = 'held' | 'crate' | 'jump' | 'echo';
/**
 * A ball, a basket and a shut gate. `lid`: the basket has one, and something the group already knows keeps it open.
 * `sway`: the basket will not keep still.
 */
export const hoop = (o: { lid?: Lid; sway?: boolean; goals?: number } = {}): Room => {
  const { lid } = o, goals = (n: number) => o.goals ?? (lid === 'echo' || lid === 'jump' ? 1 : share(n, 0.5)), hold = (n: number) => (lid === 'held' ? Math.min(1, n - 1) : 0);
  return {
    lay(b, r) {
      const { n } = b, from = b.x;
      b.flat(1.5);
      if (lid === 'held') button(b, r('lid'), hold(n)).flat(1);
      if (lid === 'crate') { b.flatPx(crowd(n)).mark(r('crate')).add(Box, { x: b.x, y: b.y, need: share(n, 0.6) }).flat(5.5); button(b, r('lid'), n + 1, { boxes: true, w: 90 }).flat(1); }
      if (lid === 'echo') { b.flatPx(crowd(n, 0)); button(b, r('rec'), n, { live: true, stop: true }).flat(2.5); button(b, r('lid'), n).flat(1); b.add(Echo, { x: from, y: b.y - 330, w: b.x - from, h: 340, seconds: lerpN(n, 6, 7.5), rec: r('rec') }); }
      const line = b.x;
      b.flatPx(crowd(n - hold(n), 0.5)).flat(1).mark(r('ball')).add(Ball, { x: b.x, y: b.y });
      if (lid === 'jump') b.add(Bells, { x: line, y: b.y, w: b.x - R - 34 - line, need: Math.max(1, n - 1), emits: r('lid') });
      const x = b.x + SHOT.dx;
      ring(b, r, x, { need: goals(n), sway: o.sway ? { px: 62, secs: 3.4 } : undefined });
      if (lid) b.add(Mover, { x: x - RING / 2 - 8, y: b.y - HIGH - 26, w: RING + 10, h: 14, dy: -150, when: `${r('lid')} | ${r('in')}`, look: 'gate', speed: 520, returnSpeed: 420 });
      b.flatPx(SHOT.dx + RING / 2 + (o.sway ? 70 : 0)).flat(1);
      gate(b, r('in'), r('gate'), { stay: true }).flat(3.5);
    },
    *solve(bot, r) {
      const x = bot.at(r('ball')), basket = hoopFor(bot, r('in')), won = () => bot.on(r('in')), k = hold(bot.n), shooters = bot.n - k, { w } = bot;
      const steady = () => Math.abs(basket.at(w.time + SHOT.time) - basket.props.x) < 16, tape = w.entities.find((e): e is Echo => e instanceof Echo && e.props.rec === r('rec'));
      if (lid === 'crate') { yield* heave(bot, bot.at(r('crate')), (c) => c.cx >= bot.at(r('lid')) - 14); yield* bot.idle(0.1 + bot.role * 0.25); }
      if (lid === 'echo') {
        yield* bot.lineUp(bot.at(r('rec')) - 30 - bot.n * 18);
        yield* bot.hold(bot.spread(r('rec')), () => tape!.mode === 'rec');
        yield* bot.hold(bot.spread(r('lid')), () => tape!.mode === 'play');
      }
      // Whoever comes last holds the lid. People take turns; for bots, whoever is in front shoots.
      yield* bot.lineUp(x - 60);
      if (bot.role >= shooters) yield* bot.hold(bot.spread(r('lid'), bot.role - shooters, k), won);
      else if (bot.role) {
        const spot = x - 66 - bot.role * 34, ball = ballAt(bot, x);
        if (lid !== 'jump') yield* bot.hold(spot, won);
        else while (!won()) { yield* bot.hold(spot, () => won() || (ball.flying && ball.skin.vy < 0)); if (!won()) { yield* bot.hop(); yield* bot.until(() => !ball.flying); } }
      } else {
        const others = () => w.players.every((p) => p === bot.p || (p.grounded && Math.abs(p.body.vx) < 9 && p.body.right < x - 60));
        const open = () => !lid || (lid === 'jump' ? others() : bot.on(r('lid')) && (lid !== 'echo' || tape!.left > 1.2));
        while (!won()) yield* kick(bot, x, () => open() && steady(), won);
      }
      yield* bot.idle(0.4 + bot.role * 0.08);
    },
  };
};

/**
 * The basket is far too high for a kick from the floor. A crate, somebody on top of it, and a good header.
 * There is no ball until the crate stands where it should.
 */
export const highHoop = (o: { goals?: number } = {}): Room => ({
  lay(b, r) {
    const { n } = b, W = 100;
    b.flat(1).flatPx(crowd(n, 0.5)).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: W, h: CRATE, need: share(n, 0.6) });
    b.flat(5).mark(r('ball')); const x = b.x, head = x + UPSTAIRS.dx;
    b.add(Ball, { x, y: b.y, when: r('set') });
    b.flatPx(head - W / 2 + 6 - b.x).mark(r('head'), W / 2 - 6);
    button(b, r('set'), n + 1, { boxes: true, w: W - 8, latch: true }).flatPx(2);
    // Something for the crate to stop against.
    b.block(0, 0.7, 0.6, 0.7).flat(0.6);
    const basket = head + LAST.dx;
    b.add(Hoop, { x: basket - RING / 2, y: b.y - HIGH - CRATE, w: RING, emits: r('in'), floor: b.y, need: o.goals ?? 1 });
    b.flatPx(basket + RING / 2 - b.x).flat(1.2);
    gate(b, r('in'), r('gate'), { stay: true }).flat(3.5);
  },
  *solve(bot, r) {
    const x = bot.at(r('ball')), head = bot.at(r('head')), won = () => bot.on(r('in')), { w } = bot, top = bot.floorAt(r('ball')) - CRATE;
    yield* heave(bot, bot.at(r('crate')), (c) => c.cx >= head - 4);
    yield* bot.sync();
    const jumper = () => w.players[bot.n - 1], up = () => jumper().grounded && jumper().body.bottom === top && Math.abs(jumper().body.cx - head) < 8 && Math.abs(jumper().body.vx) < 5;
    if (bot.role === 0) while (!won()) { if (bot.b.bottom > top && bot.p.grounded && bot.b.cx > head - 60) yield* bot.go(head - 90, { max: 2 }); yield* bot.go(head, { tol: 4, max: 3 }); yield* bot.hold(head, () => won() || !up()); yield; }
    else if (bot.role === 1) while (!won()) yield* kick(bot, x, up, won);
    else yield* bot.hold(x - 84 - (bot.role - 1) * 34, won);
    yield* bot.idle(0.3 + bot.role * 0.15);
  },
});

/**
 * Over a pit too wide for one kick. Somebody on every stone, and the ball goes from head to head. A basket
 * brings planks up out of the pits, or whoever runs on first would drag the kicker into them with the edge of the screen.
 */
export const headers = (o: { goals?: number } = {}): Room => {
  const heads = (n: number) => Math.min(n - 1, 3), STONE = 74;
  return {
    lay(b, r) {
      const k = heads(b.n), goals = o.goals ?? 1;
      b.flat(1.5).flatPx(crowd(b.n, 0.5)).flat(1).mark(r('ball')).add(Ball, { x: b.x, y: b.y });
      const x = b.x, stone = (i: number) => x + FIRST.dx + i * NEXT.dx, to = (at: number) => { const w = at - b.x; b.add(Mover, { x: b.x, y: b.y + 480, w, h: 22, dy: -479, when: r('in'), stay: true, look: 'platform', slick: true, speed: 900 }).gap(w / TILE); };
      b.flat(2.8);
      for (let i = 0; i < k; i++) { to(stone(i) - STONE / 2); b.mark(r('stone' + i), STONE / 2).flatPx(STONE); }
      const basket = stone(k - 1) + LAST.dx;
      to(stone(k - 1) + STONE / 2 + 108);
      ring(b, r, basket, { need: goals });
      b.flatPx(Math.max(60, basket + RING / 2 - b.x)).flat(1);
      gate(b, r('in'), r('gate'), { stay: true }).flat(3.5);
    },
    *solve(bot, r) {
      const x = bot.at(r('ball')), k = heads(bot.n), won = () => bot.on(r('in')), { role, w } = bot, spot = (i: number) => bot.at(r('stone' + i));
      const who = (i: number) => w.players[bot.n - 1 - (k - 1 - i)];
      const ready = () => Array.from({ length: k }, (_, i) => i).every((i) => { const p = who(i); return p.present && p.grounded && Math.abs(p.body.cx - spot(i)) < 9 && Math.abs(p.body.vx) < 5; });
      // The first across go furthest. Whoever is next in line kicks.
      yield* bot.lineUp(x - 60);
      if (role < k) {
        // Over the ball first, then one stone at a time, each once whoever is in front has left it.
        for (let i = 0; i < k - role; i++) {
          yield* bot.until(() => Array.from({ length: role }, (_, j) => w.players[bot.n - 1 - j]).every((p) => p.grounded && p.body.cx > spot(i) + 60));
          if (!i) yield* bot.go(x + 62, { tol: 8 });
          yield* bot.go(spot(i), { tol: 4 });
        }
        // A bad landing is put right: a header wants the middle of the stone.
        const mine = spot(k - 1 - role);
        while (!won()) { yield* bot.go(mine, { tol: 4, max: 2 }); yield* bot.until(() => won() || Math.abs(bot.b.cx - mine) > 6); }
      }
      else if (role === k) while (!won()) yield* kick(bot, x, ready, won);
      else yield* bot.hold(x - 84 - (role - k) * 34, won);
      yield* bot.idle(0.3 + role * 0.12);
    },
  };
};

/** Go right to targetX while jumping cleanly over any resting beach balls in the way. */
function* goPastBalls(bot: Bot, targetX: number): Script {
  const balls = bot.w.entities.filter((e): e is Ball => e instanceof Ball && e.state.out);
  while (bot.b.cx < targetX - 8) {
    const near = balls.find((b) => b.skin.cx > bot.b.cx && b.skin.cx - bot.b.right < 54 && Math.abs(b.skin.bottom - bot.b.bottom) < 20);
    if (near && bot.p.grounded) {
      bot.jump = true; bot.right = true; yield;
      while (!bot.p.grounded || bot.b.vy < 0) { bot.jump = bot.b.vy < 0; bot.right = bot.b.cx < targetX; yield; }
      continue;
    }
    bot.right = true;
    yield;
  }
}

/** Dribble a ball gently onto targetX using calibrated short taps (zero overshoot!) and park right beside it. */
function* walkBallTo(bot: Bot, ball: Ball, targetX: number, done: () => boolean, parkSide: -1 | 1 = -1): Script {
  while (!done()) {
    // Wait for a flying or fast-rolling ball to settle before deciding our next tap.
    if (ball.flying || Math.abs(ball.skin.vx) > 22) {
      if (Math.abs(bot.b.cx - ball.skin.cx) > 74 && Math.abs(bot.b.vx) < 120) bot.steer(Math.sign(ball.skin.cx - bot.b.cx));
      yield; continue;
    }
    const d = targetX - ball.skin.cx;
    if (Math.abs(d) <= 22) {
      const stand = ball.skin.cx + parkSide * 42;
      if (Math.abs(bot.b.cx - stand) > 12) {
        if ((stand - bot.b.cx) * (ball.skin.cx - bot.b.cx) > 0 && Math.abs(ball.skin.cx - bot.b.cx) < Math.abs(stand - bot.b.cx)) {
          bot.jump = true; yield;
          while (!bot.p.grounded || bot.b.vy < 0) { bot.jump = bot.b.vy < 0; bot.steer(Math.sign(stand - bot.b.cx)); yield; }
        } else yield* bot.walk(stand);
      }
      yield; continue;
    }
    const s = Math.sign(d);
    const behind = ball.skin.cx - s * (ball.size / 2 + PLAYER.w / 2 + 8);
    if ((ball.skin.cx - bot.b.cx) * s < 14) {
      const land = ball.skin.cx - s * (ball.size / 2 + PLAYER.w / 2 + 24);
      bot.jump = true; yield;
      while (!bot.p.grounded || bot.b.vy < 0) { bot.jump = bot.b.vy < 0; bot.steer(Math.sign(land - bot.b.cx)); yield; }
      yield* bot.idle(0.15);
      continue;
    }
    if ((behind - bot.b.cx) * s > 48) {
      yield* bot.go(behind, { tol: 10, max: 2 });
    } else if ((behind - bot.b.cx) * s > 6) {
      yield* bot.walk(behind);
    }
    yield* bot.until(() => Math.abs(bot.b.vx) < 20 || done());
    if (done()) return;
    const ticks = Math.min(5, Math.max(2, Math.round(Math.abs(d) / 36)));
    for (let k = 0; k < ticks && !done(); k++) { bot.steer(s); yield; }
    yield* bot.idle(0.35);
  }
}

/**
 * Walk the Dog: dribble beach balls over sealed glass kennels so the Evil Levis underneath chase them onto floor
 * buttons and hold a bridge while the rest of the group heaves a heavy crate across to latch it open.
 * At 2-3p: 1 kennel with 2 Evil Levis (normal + RC car). At 4-7p: 2 kennels (RC-Car Levi + Sleeping Levi you must wake by jumping!).
 */
export const walkTheDog = (): Room => ({
  lay(b, r) {
    const two = b.n >= 4, deep = 2.2, deepPx = deep * TILE;
    const kennel = (tiles: number, build: (kx: number, ky: number) => void) => {
      const kx = b.x, ky = b.y + deepPx;
      // Thin solid floor strip overhead, hollow kennel chamber below, sealed ends and floor.
      b.block(0, 0, tiles, 0.35);
      b.block(0, -deep, tiles, 10);
      b.block(-0.4, 0, 0.4, deep);
      b.block(tiles, 0, 0.4, deep);
      build(kx, ky);
      b.gap(tiles);
    };
    const flushBridge = (tiles: number, when: string) => {
      const w = tiles * TILE;
      b.add(Mover, { x: b.x - w, y: b.y, w, h: 22, dx: w, when, speed: 420, returnSpeed: 900, slick: true, look: 'platform' });
      return b.gap(tiles);
    };
    b.flat(1.5);
    if (!two) {
      b.mark(r('ball0')).add(Ball, { x: b.x, y: b.y }).flat(1.8);
      kennel(6.0, (kx, ky) => {
        const padX = kx + 3.0 * TILE;
        b.add(Button, { x: padX - 36, y: ky, w: 72, emits: r('dogs'), need: 2, linger: 0.6, until: r('open') });
        b.mark(r('pad0'), padX - b.x);
        b.add(EvilLevi, { x: kx + 12, to: kx + 6.0 * TILE - 12, y: ky, speed: 66, lunge: false });
        b.add(EvilLevi, { x: kx + 12, to: kx + 6.0 * TILE - 12, y: ky, rc: true, speed: 120, lunge: false });
      });
      b.flat(2.4).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 76, h: 76, need: Math.max(1, b.n - 1) }).flat(3.2);
      flushBridge(7.5, `${r('dogs')} | ${r('open')}`).flat(1.4);
      button(b, r('open'), b.n + 1, { boxes: true, latch: true, w: 96 }).flat(3);
      return;
    }
    b.mark(r('ball0')).add(Ball, { x: b.x, y: b.y }).flat(1.0);
    kennel(3.4, (kx, ky) => {
      const padX = kx + 2.1 * TILE;
      b.add(Button, { x: padX - 32, y: ky, w: 64, emits: r('d0'), need: 1, linger: 0.6, until: r('open') });
      b.mark(r('pad0'), padX - b.x);
      b.add(EvilLevi, { x: kx + 12, to: kx + 3.4 * TILE - 12, y: ky, rc: true, speed: 120, lunge: false });
    });
    b.flat(0.6).mark(r('ball1')).add(Ball, { x: b.x, y: b.y }).flat(0.6);
    kennel(3.4, (kx, ky) => {
      const padX = kx + 2.3 * TILE;
      b.add(Button, { x: padX - 32, y: ky, w: 64, emits: r('d1'), need: 1, linger: 0.6, until: r('open') });
      b.mark(r('pad1'), padX - b.x);
      b.add(EvilLevi, { x: kx + 12, to: kx + 3.4 * TILE - 12, y: ky, sleep: true, speed: 74, lunge: false });
    });
    b.flat(b.n >= 6 ? 2.8 : 1.8).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: 76, h: 76, need: Math.max(1, b.n - 2) }).flat(2.2);
    flushBridge(6.0, `${r('d0')} & ${r('d1')} | ${r('open')}`).flat(0.8);
    button(b, r('open'), b.n + 1, { boxes: true, latch: true, w: 96 }).flat(2.5);
  },
  *solve(bot, r) {
    const two = bot.n >= 4, walkers = two ? 2 : 1, done = () => bot.on(r('open'));
    const ball0 = ballAt(bot, bot.at(r('ball0'))), pad0 = bot.at(r('pad0'));
    const ball1 = two ? ballAt(bot, bot.at(r('ball1'))) : null, pad1 = two ? bot.at(r('pad1')) : 0;
    const parked = () => Math.abs(ball0.skin.cx - pad0) < 24 && Math.abs(ball0.skin.vx) < 25 && (!two || (Math.abs(ball1!.skin.cx - pad1) < 24 && Math.abs(ball1!.skin.vx) < 25));
    const readyBridge = () => (parked() && (two ? bot.on(`${r('d0')} & ${r('d1')}`) : bot.on(r('dogs')))) || done();
    const crateX = bot.at(r('crate'));
    yield* bot.lineUp(bot.at(r('ball0')) - 48);
    if (bot.seat >= walkers) {
      const orderFromFront = bot.n - 1 - bot.seat;
      yield* goPastBalls(bot, crateX - 24 - orderFromFront * 30);
      yield* bot.sync();
      yield* bot.until(readyBridge);
      yield* bot.idle(0.75);
      yield* heave(bot, crateX, () => done());
      yield* bot.idle(0.3);
      return;
    }
    yield* bot.go(bot.at(r('ball0')) - 54 - (walkers - 1 - bot.seat) * 34, { tol: 10 });
    yield* bot.sync();
    if (bot.seat === 0) {
      // Park on the right side of Ball 0 at 4-7p so the camera leash gives crate pushers plenty of room!
      yield* walkBallTo(bot, ball0, pad0, done, two ? 1 : -1);
      yield* bot.idle(0.3);
      return;
    }
    const sleeper = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && !!e.props.sleep && Math.abs(e.props.to - pad1) < 120)!;
    yield* goPastBalls(bot, pad1 - 24);
    if (sleeper.asleep) yield* bot.hop();
    yield* walkBallTo(bot, ball1!, pad1, done, -1);
    yield* bot.idle(0.3);
  },
});

/**
 * Sky Hook: push a Trampoline Crate onto a Red Carpet, scramble back off the red so the sky-high hoop lid(s) snap
 * open, and kick the beach ball onto the Trampoline Crate so it rockets 8 tiles high into 6.5t hoops!
 * At 4-7p a second sky-high hoop also has a Bells lid requiring all teammates to jump while the ball sails overhead.
 */
export const skyHook = (): Room => ({
  lay(b, r) {
    const twoHoops = b.n >= 4, high = 260, crateW = 96, crateH = 60, redW = 6.5 * TILE;
    const leftPad = Math.max(3.5 * TILE, crowd(b.n, 0.5));
    const startX = b.x;
    b.flatPx(leftPad).mark(r('ball')).add(Ball, { x: b.x, y: b.y });
    const ballX = b.x;
    b.flat(2.4).mark(r('crate')).add(Box, { x: b.x, y: b.y, w: crateW, h: crateH, need: share(Math.max(1, b.n - 1), 0.6), bouncy: true }).flat(2.0);
    const redStart = b.x;
    if (twoHoops) b.add(Bells, { x: startX, y: b.y, w: redStart - startX - 8, need: Math.max(1, b.n - 1), emits: r('air') });
    b.mark(r('redStart')).add(Button, { x: redStart, y: b.y, w: redW, emits: r('red'), need: 1, evil: true, linger: 0.4 }).flatPx(redW);
    const h1X = ballX + 11.18 * TILE;
    b.add(Hoop, { x: h1X - RING / 2, y: b.y - 248, w: RING, board: 36, emits: r('in1'), floor: b.y, need: 1 });
    b.add(Mover, { x: h1X - RING / 2 - 8, y: b.y - 248 - 26 - 140, w: RING + 10, h: 14, dy: 140, when: `${r('red')} & !${r('in1')}`, look: 'gate', speed: 640, returnSpeed: 520 });
    if (twoHoops) {
      const h2X = ballX + 14.58 * TILE;
      b.add(Hoop, { x: h2X - RING / 2, y: b.y - high, w: RING, emits: r('in2'), floor: b.y, need: 1 });
      b.add(Mover, { x: h2X - RING / 2 - 8, y: b.y - high - 26, w: RING + 10, h: 14, dy: -140, when: `${r('air')} & !${r('red')} | ${r('in2')}`, look: 'gate', speed: 640, returnSpeed: 420 });
      b.flatPx(Math.max(80, h2X + RING / 2 + 24 - b.x));
    } else {
      b.flatPx(Math.max(80, h1X + RING / 2 + 24 - b.x));
    }
    gate(b, twoHoops ? `${r('in1')} & ${r('in2')}` : r('in1'), r('gate'), { stay: true }).flat(3);
  },
  *solve(bot, r) {
    const twoHoops = bot.n >= 4, ballHome = bot.at(r('ball')), crateStart = bot.at(r('crate')), redStart = bot.at(r('redStart'));
    const ball = ballAt(bot, ballHome), crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
    const pushers = share(Math.max(1, bot.n - 1), 0.6);
    const in1 = () => bot.on(r('in1')), won = () => (twoHoops ? bot.on(`${r('in1')} & ${r('in2')}`) : in1());
    const target1 = ballHome + 5.6 * TILE, target2 = ballHome + 9.0 * TILE;
    const safeX = (role: number) => ballHome - 48 - role * 32;
    const everyoneOffRed = () => !bot.on(r('red')) && bot.w.players.every((p) => p.body.right < redStart - 10);
    const retreatLeft = function* (destX: number, stop: () => boolean): Script {
      while (bot.b.cx > destX + 10 && !stop()) {
        if (bot.b.cx > ball.skin.cx && bot.b.x - ball.skin.right < 26 && bot.p.grounded) {
          bot.jump = true; bot.left = true; yield;
          while (!bot.p.grounded || bot.b.vy < 0) { bot.jump = bot.b.vy < 0; bot.left = bot.b.cx > destX; yield; }
          continue;
        }
        bot.left = true; yield;
      }
    };
    const isPusher = bot.role < pushers;
    yield* bot.lineUp(ballHome - 48);
    // Stage 1: Only the required pushers hop past the ball and push the Trampoline Crate to 5.6t past ball home.
    if (isPusher) {
      yield* goPastBalls(bot, crateStart - 20 - bot.role * 28);
      yield* heave(bot, crateStart, (c) => c.cx >= target1 - 8 || in1());
    } else {
      yield* bot.go(safeX(bot.role), { tol: 8 });
    }
    yield* bot.sync();
    if (isPusher) yield* retreatLeft(bot.role === 0 ? ballHome - R - PLAYER.w / 2 - 6 : safeX(bot.role), in1);
    yield* bot.sync();
    if (bot.role === 0) {
      while (!in1()) {
        yield* kick(bot, ballHome, () => everyoneOffRed() && Math.abs(crate.cx - target1) < 28, in1);
        yield* bot.idle(1.8);
      }
    } else {
      yield* bot.go(safeX(bot.role), { tol: 8 });
      yield* bot.until(in1);
    }
    if (!twoHoops) { yield* bot.idle(0.3); return; }
    // Stage 2 (4-7p): Pushers shove Trampoline Crate to 8.1t past ball home, retreat onto Bells line, kick + jump!
    yield* bot.sync();
    if (isPusher) {
      yield* goPastBalls(bot, crate.x - 20 - bot.role * 28);
      yield* heave(bot, crateStart, (c) => c.cx >= target2 - 8 || won());
    }
    yield* bot.sync();
    if (isPusher) yield* retreatLeft(bot.role === 0 ? ballHome - R - PLAYER.w / 2 - 6 : safeX(bot.role), won);
    yield* bot.sync();
    const kick2 = ballHome + 3.4 * TILE;
    if (bot.role === 0) {
      while (!won()) {
        if (ball.skin.cx > kick2 + 28) {
          yield* bot.go(ballHome - 44, { tol: 8, max: 2 });
          yield* bot.until(() => ball.resting || won());
          continue;
        }
        yield* walkBallTo(bot, ball, kick2, () => (Math.abs(ball.skin.cx - kick2) <= 20 && Math.abs(ball.skin.vx) < 15) || ball.skin.cx > kick2 + 28 || won());
        if (won() || ball.skin.cx > kick2 + 28) continue;
        yield* bot.go(ball.skin.cx - R - PLAYER.w / 2 - 5, { tol: 5, max: 2 });
        yield* bot.until(() => Math.abs(bot.b.vx) < 10 || won());
        if (!won() && everyoneOffRed() && bot.p.grounded) {
          if (bot.p.facing < 0) { bot.right = true; yield; }
          yield* bot.press();
          yield* bot.idle(2.2);
        }
        yield;
      }
    } else {
      const spot = safeX(bot.role);
      while (!won()) {
        yield* bot.hold(spot, () => won() || (ball.flying && ball.skin.cx > crate.cx + 24));
        if (!won()) {
          yield* bot.hop();
          yield* bot.until(() => !ball.flying || won());
        }
      }
    }
    yield* bot.idle(0.3);
  },
});
