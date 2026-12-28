import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Bramble } from '../entities/bramble.ts';
import { Button } from '../entities/button.ts';
import { Glance } from '../entities/glance.ts';
import { Gong } from '../entities/gong.ts';
import { Key } from '../entities/key.ts';
import { Mover } from '../entities/mover.ts';
import { Spring } from '../entities/spring.ts';
import { crowd } from '../level/scale.ts';
import { bridge, button } from './parts.ts';
import type { LevelBuilder } from '../level/builder.ts';
import type { Ref, Room } from './room.ts';

/** Too far to jump, not too far to be thrown. */
export const THROW_GAP = 6.6;

export interface ThrowProps {
  /** In tiles, how much ground there is on the far side. */
  landing?: number;
  /** switch: they step on it and a bridge comes. gong: everybody jumps together, on both sides. bush: that switch is behind thorns, so it matters who flies. */
  far?: 'switch' | 'gong' | 'bush';
  /** Falling in does no harm: there is a floor down there and a step back out. The switch brings the floor up. */
  soft?: boolean;
  /** Optional painted sign above the launch runway. */
  sign?: string;
}
/** Who has to go: whoever can do something about thorns, and otherwise whoever is in front. */
const crewOrder = (bot: Bot) => {
  const line = bot.w.players.map((p) => p.slot).reverse(), first = line.find((s) => bot.w.players[s].power === 'fire') ?? line[0];
  const rest = line.filter((s) => s !== first), hands = rest.find((s) => !bot.w.players[s].power) ?? rest[0];
  return [first, hands, ...rest.filter((s) => s !== hands)];
};

/**
 * A hole nobody dies in. There are steps on the side people came from, too far from the other side to jump. It is just
 * too deep for jumping off somebody's head while they jump, which two people do by accident before they ever think of
 * throwing. A bridge would shut people in, so the floor comes up instead, with whoever is standing on it.
 */
export function softPit(b: LevelBuilder, when: string, gap = THROW_GAP, sign = '') {
  const wide = 1.2, up = 2, floors = 3;
  for (let i = 1; i <= floors; i++) {
    const x = (i - 1) * wide, dy = -i * up * TILE;
    b.add(Mover, { x: b.x + x * TILE, y: b.y - dy, w: (i < floors ? wide : gap - x) * TILE, h: 1000, dy, when, stay: true, look: 'wall', speed: 130 * i });
  }
  b.add(Glance, { x: b.x, y: b.y + floors * up * TILE, w: gap * TILE, until: when });
  if (sign) b.sign(sign, 1.8, -3.2);
  return b.gap(gap);
}

/** Room to line up, and a hole too wide to jump. */
function launch(b: LevelBuilder, r: Ref, far: ThrowProps['far'] = 'switch', soft = false) {
  b.uses('throw');
  b.flatPx(crowd(b.n)).flat(3).mark(r('edge'));
  if (soft) return softPit(b, r('over'), THROW_GAP, 'Cozy down here');
  return bridge(b, THROW_GAP, far === 'gong' ? r('rung') : r('over'), { stay: true });
}

/** Bots: the two in front do it, and the one nearest the edge flies. */
function* throwOver(bot: Bot, r: Ref, far: ThrowProps['far'] = 'switch'): Script {
  const x = bot.at(r('edge')), order = yield* bot.decide(() => crewOrder(bot)), place = order.indexOf(bot.slot), flyer = bot.w.players[order[0]];
  yield* bot.lineUp(x - 26, order);
  if (place === 1) {
    yield* bot.go(x - 60, { tol: 4 });
    yield* bot.until(() => flyer.grounded && Math.abs(flyer.body.cx - x + 26) < 8 && Math.abs(flyer.body.vx) < 10);
    bot.right = true; yield; yield* bot.idle(0.1);
    while (!bot.p.holding) yield* bot.press();
    while (bot.b.cx < x - 4) { bot.right = true; yield; }
    yield* bot.press();
  } else if (place === 0) {
    yield* bot.go(x - 26, { tol: 4 });
    yield* bot.until(() => bot.p.heldBy !== null);
    yield* bot.until(() => bot.p.heldBy === null);
    while (!bot.p.grounded) { bot.right = true; yield; }
    if (far === 'bush') {
      const at = bot.at(r('bush')), bush = bot.w.entities.find((e): e is Bramble => e instanceof Bramble && Math.abs(e.props.x - at) < 4)!;
      yield* bot.go(at - 40);
      while (!bush.state.lit) { bot.right = true; yield; bot.right = false; yield* bot.press(); yield* bot.idle(0.5); }
      yield* bot.until(() => bush.state.gone);
    }
    yield* bot.go(bot.at(r('over')));
  }
  if (far === 'gong') {
    yield* bot.until(() => flyer.grounded && flyer.body.right > x + THROW_GAP * TILE + 4);
    const spot = place ? x - 30 - place * 34 : bot.at(r('over'));
    while (!(yield* bot.agree(() => bot.on(r('rung'))))) { yield* bot.together(spot); yield; yield; }
    yield* bot.idle(0.9);
    return;
  }
  yield* bot.until(() => bot.on(r('over')));
  yield* bot.idle(0.6);
}

/** Throw somebody across; what they do there gets the rest over. */
export const throwGap = (o: ThrowProps = {}): Room => ({
  lay(b, r) {
    const { far = 'switch' } = o, landing = o.landing ?? 2;
    if (o.sign) b.sign(o.sign, 0.8, 4.2);
    launch(b, r, far, o.soft).flat(far === 'bush' ? 3.6 : landing);
    if (far === 'bush') { b.mark(r('bush')).block(0, 30, 1.6, 27); b.add(Bramble, { x: b.x + 2, y: b.y, w: 60, h: 120 }).flat(1.6).flat(1); }
    if (far !== 'gong') { button(b, r('over'), 1, { latch: true }).flat(landing); return; }
    button(b, r('over'), 1, { linger: 1.3 }).flat(landing);
    // It hangs over the hole, and hears both sides of it.
    const from = b.marks[r('edge')] - crowd(b.n) - 3 * TILE, w = b.x - from;
    b.add(Gong, { x: from + w / 2, y: b.y, w, need: b.n, emits: r('rung'), when: r('over') });
  },
  solve: (bot, r) => throwOver(bot, r, o.far),
});

/** Half the group, but somebody always has to stay behind and throw. */
const flyers = (n: number) => Math.max(1, Math.floor(n / 2));

/**
 * The far pad wants half the group, so it is one throw after another. Nobody can throw themselves:
 * the last one left has to be somebody everyone else trusts to stay behind.
 */
export const airlift = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    b.uses('throw');
    if (o.sign) b.sign(o.sign, 0, 4.2);
    b.flat(2).flatPx(b.n * 34).mark(r('edge'));
    bridge(b, THROW_GAP, r('over'), { stay: true }).flat(1.5);
    button(b, r('over'), flyers(b.n), { latch: true }).flat(1.5);
  },
  *solve(bot, r) {
    const x = bot.at(r('edge')), over = () => bot.on(r('over')), { role, w } = bot, crew = flyers(bot.n);
    // Second in line throws. The first flies, then the third, the fourth...
    const order = [0, ...Array.from({ length: crew - 1 }, (_, i) => i + 2)], turn = order.indexOf(role);
    const who = (k: number) => w.players[bot.n - 1 - k], ready = (k: number) => {
      const p = who(k); return p.grounded && Math.abs(p.body.cx - x + 26) < 9 && Math.abs(p.body.vx) < 10;
    };
    const across = (k: number) => who(k).grounded && who(k).body.cx > x + THROW_GAP * TILE;
    yield* bot.lineUp(x - 26);
    if (role === 1) {
      for (const k of order) {
        while (!across(k)) {
          yield* bot.go(x - 60, { tol: 4 });
          while (!ready(k) && !across(k)) { if (Math.abs(bot.b.cx - x + 60) > 7 && who(k).grounded) yield* bot.go(x - 60, { tol: 4, max: 1 }); yield; }
          if (across(k)) break;
          bot.right = true; yield; yield* bot.idle(0.1);
          while (!bot.p.holding) yield* bot.press();
          while (bot.b.cx < x - 4) { bot.right = true; yield; }
          yield* bot.press();
          yield* bot.until(() => who(k).grounded);
        }
      }
    } else if (turn >= 0) {
      if (turn) {
        const home = () => who(1).grounded && !who(1).holding && Math.abs(who(1).body.cx - x + 60) < 8 && Math.abs(who(1).body.vx) < 10;
        yield* bot.go(x - 96 - (turn - 1) * 34);
        yield* bot.until(() => across(order[turn - 1]) && home());
        yield* bot.go(x - 96, { tol: 5 });
        yield* bot.settle();
        yield* bot.hopTo(x - 26);
      } else yield* bot.go(x - 26, { tol: 4 });
      while (bot.p.heldBy === null) {
        // Came down short, on top of whoever is throwing.
        if (turn && bot.p.grounded && Math.abs(bot.b.cx - x + 26) > 9) { yield* bot.go(x - 100, { tol: 5, max: 2 }); yield* bot.idle(0.6); if (bot.p.heldBy === null) yield* bot.hopTo(x - 26); }
        yield;
      }
      yield* bot.until(() => bot.p.heldBy === null);
      while (!bot.p.grounded) { bot.right = true; yield; }
      yield* bot.hold(bot.spread(r('over'), turn, crew), over);
    } else yield* bot.go(x - 96 - (role - 2) * 34);
    yield* bot.until(over);
    yield* bot.idle(0.6);
  },
});

/** As throwGap, but the key is over there too, and a spring sends its hero back up. */
export const throwForKey = (o: { sign?: string } = {}): Room => ({
  lay(b, r) {
    if (o.sign) b.sign(o.sign, 0, 4.2);
    launch(b, r);
    b.add(Key, { x: b.x + 2 * TILE + 10, y: b.y - 40 }).flat(3);
    button(b, r('over'), 1, { latch: true }).flat(1);
    b.add(Spring, { x: b.x, y: b.y, power: 900 }).flat(2);
  },
  *solve(bot, r) {
    yield* throwOver(bot, r);
    if (bot.role > 0) yield* bot.idle(0.8 + bot.role * 0.1);
  },
});

/**
 * The door ahead is already open, until anybody steps on the red carpet in front of it. No pit, no spikes:
 * throw a friend clean over the red floor and through the open doorway so they can hold the far pad for the rest.
 */
export const redCarpet = (o: { tiles?: number; crush?: boolean; sign?: string } = {}): Room => ({
  lay(b, r) {
    const tiles = o.tiles ?? 5.4, w = tiles * TILE, h = 140;
    b.uses('throw');
    if (o.sign) b.sign(o.sign, 0.5, 3.6);
    b.flatPx(crowd(b.n)).flat(2).mark(r('edge'));
    // A low roof over the approach and carpet fits a full throw arc (4.2 tiles) while stopping high head-towers.
    b.block(-2.5, 30, tiles + 2.5, 30 - 4.4);
    b.add(Button, { x: b.x, y: b.y, w, emits: r('red'), need: 1, evil: true, linger: 0.7 }).flatPx(w);
    b.block(0, 30, 0.8, 30 - h / TILE);
    b.add(Mover, { x: b.x, y: b.y - 2 * h + 6, w: 32, h, dy: h - 6, when: `${r('red')} & !${r('open')}`, look: 'gate', speed: 1200, returnSpeed: 420, crush: o.crush });
    b.mark(r('gate'), 16).flat(0.8).flat(1.5);
    button(b, r('open'), 1).flat(2.5);
  },
  *solve(bot, r) {
    const edge = bot.at(r('edge')), gateX = bot.at(r('gate')), open = bot.at(r('open'));
    const order = bot.w.players.map((p) => p.slot).reverse(), place = order.indexOf(bot.slot), flyer = bot.w.players[order[0]];
    yield* bot.lineUp(edge - 26, order);
    if (place === 1) {
      yield* bot.go(edge - 60, { tol: 4 });
      yield* bot.until(() => flyer.grounded && Math.abs(flyer.body.cx - edge + 26) < 8 && Math.abs(flyer.body.vx) < 10);
      bot.right = true; yield; yield* bot.idle(0.1);
      while (!bot.p.holding) yield* bot.press();
      yield* bot.go(edge - 18, { tol: 3 });
      yield* bot.until(() => Math.abs(bot.b.vx) < 15);
      while (bot.p.facing < 0) { bot.right = true; yield; }
      yield* bot.press();
    } else if (place === 0) {
      yield* bot.go(edge - 26, { tol: 4 });
      yield* bot.until(() => bot.p.heldBy !== null);
      yield* bot.until(() => bot.p.heldBy === null);
      while (!bot.p.grounded) { bot.right = true; yield; }
      yield* bot.hold(open, () => bot.w.players.every((p) => p.body.x > gateX + 24));
      return;
    }
    yield* bot.until(() => bot.on(r('open')));
    yield* bot.idle(0.25);
    yield* bot.go(open + 36 + (bot.n - 1 - place) * 36, { through: true });
  },
});
