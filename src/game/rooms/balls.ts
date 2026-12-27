import type { Bot, Script } from '../bots/bot.ts';
import { PLAYER } from '../core/constants.ts';
import { Ball, flight, HEAD, KICK } from '../entities/ball.ts';
import { Bells } from '../entities/bells.ts';
import { Box } from '../entities/box.ts';
import { Echo } from '../entities/echo.ts';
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
  const { lid } = o, goals = (n: number) => o.goals ?? (lid === 'echo' || lid === 'jump' ? 1 : share(n, 0.5)), hold = (n: number) => (lid === 'held' ? share(n, 0.5, 1, n - 1) : 0);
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

/** Over a pit too wide for one kick. Somebody on every stone, and the ball goes from head to head. */
export const headers = (o: { goals?: number } = {}): Room => {
  const heads = (n: number) => Math.min(n - 1, 3), STONE = 74;
  return {
    lay(b, r) {
      const k = heads(b.n), goals = o.goals ?? 1;
      b.flat(1.5).flatPx(crowd(b.n, 0.5)).flat(1).mark(r('ball')).add(Ball, { x: b.x, y: b.y });
      const x = b.x, stone = (i: number) => x + FIRST.dx + i * NEXT.dx, to = (at: number) => { b.gap((at - b.x) / 40); };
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
        yield* bot.hold(spot(k - 1 - role), won);
      }
      else if (role === k) while (!won()) yield* kick(bot, x, ready, won);
      else yield* bot.hold(x - 84 - (role - k) * 34, won);
      yield* bot.idle(0.3 + role * 0.12);
    },
  };
};
