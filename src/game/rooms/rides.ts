import { TILE, TICK } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { BigGuy } from '../entities/big-guy.ts';
import { Laser } from '../entities/laser.ts';
import { crowd, share } from '../level/scale.ts';
import type { Ref, Room } from './room.ts';

const TALL = 84, WALL = 1.2;
const width = (n: number) => Math.round(crowd(n, 3) + 24);

/**
 * Across a field of spikes on the big guy's back. Everybody leans to steer and jumps together to
 * make him jump. `walls` to hop over and blinking `beams` to wait for, in tiles from the start.
 * `escort`: a sun beam blows in their faces all the way, so sun rides in front.
 */
export const bigGuy = (o: { tiles?: number; walls?: number[]; beams?: number[]; escort?: boolean; sign?: string } = {}): Room => {
  const extra = (n: number) => width(n) / TILE + 1;
  return {
    lay(b, r) {
      const w = width(b.n), lead = extra(b.n), tiles = (o.tiles ?? 16) + lead;
      if (o.sign) b.sign(o.sign, 0, 5.4);
      b.flat(o.escort ? 9 : 3.5).flatPx(crowd(b.n) * (o.escort ? 1 : 0.4)).mark(r('board'));
      b.add(BigGuy, { x: b.x + 10, y: b.y + TILE, w, h: TALL, hop: share(b.n, 0.6), endX: b.x + tiles * TILE, emits: r('there') });
      for (const x of o.walls ?? []) b.block(lead + x, WALL - 1, 1, WALL);
      for (const x of o.beams ?? []) b.add(Laser, { x: b.x + (lead + x) * TILE, y: b.y - 7 * TILE, aim: 'down', on: 1.3, pause: (w + 90) / 150 + 2.1, phase: x });
      b.spikes(tiles).mark(r('shore'));
      if (o.escort) {
        b.block(1.5, 32, 1, 29.6);
        b.add(Laser, { x: b.x + 1.5 * TILE - 6, y: b.y - (TALL - TILE) - 20 - 8, aim: 'left', team: 0, range: (tiles + 1.5) * TILE - w - 60, off: r('there') });
        b.block(1.5, 2.4, 1, 0.9);
      }
      b.flat(4);
    },
    solve: (bot, r) => ride(bot, r, !!o.escort, (o.walls ?? []).map((x) => bot.at(r('board')) + (extra(bot.n) + x) * TILE)),
  };
};

function* ride(bot: Bot, r: Ref, escort: boolean, walls: number[]): Script {
  const { n, slot, w } = bot, board = bot.at(r('board')), shore = bot.at(r('shore'));
  const guy = w.entities.find((e): e is BigGuy => e instanceof BigGuy && Math.abs(e.props.x - board - 10) < 2)!, back = guy.back;
  const lead = escort && n % 2 === 0 ? n - 2 : n - 1;
  const order = [lead, ...w.players.map((p) => p.slot).filter((s) => s !== lead).reverse()], place = order.indexOf(slot);
  const seat = ((n - 1) / 2 - place) * 31, slack = Math.max(24, (back.w - (n - 1) * 31 - 28) / 2 - 10);
  // Front row first, or they end up climbing over each other.
  const seated = (s: number) => { const p = w.players[s], k = order.indexOf(s); return p.grounded && p.body.bottom === back.y && Math.abs(p.body.cx - back.cx - ((n - 1) / 2 - k) * 31) < 12; };
  yield* bot.lineUp(board - 60, order);
  if (!place || !escort) yield* bot.go(board - 60 - place * 33);
  yield* bot.settle();
  if (place) { yield* bot.until(() => seated(order[place - 1])); }
  yield* bot.go(back.cx + seat, { tol: 8 });
  yield* bot.sync(); yield* bot.idle(0.2);

  const beams = w.entities.filter((e): e is Laser => e instanceof Laser && e.props.aim === 'down' && e.props.x > board && e.props.x < shore);
  let air = 0;
  while (back.right < shore - 6) {
    const wait = beams.some((l) => l.props.x > back.right - 10 && l.props.x < back.right + 80 && !bot.clear(l, (back.w + 80) / 125));
    const lean = wait ? 0 : 1;
    const wall = walls.find((x) => x >= back.right - 2 && x - back.right < 44);
    const d = back.cx + seat + lean * slack - bot.b.cx;
    if (Math.abs(d) > 5) bot.steer(Math.sign(d));
    if (Math.abs(d) < 24 && Math.abs(bot.b.vx) > 90) bot.left = bot.right = false;
    if (air > 0) { air -= TICK; bot.jump = bot.b.vy < 0; }
    else if (wall !== undefined && !wait && w.physics.groundUnder(back) && w.players.every((p) => !p.present || p.grounded)) { bot.jump = true; air = 0.9; }
    yield;
  }
  yield* bot.idle(place * 0.15);
}
