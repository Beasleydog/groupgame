import { PLAYER, TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Arrival } from '../entities/arrival.ts';
import { Ball } from '../entities/ball.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Glance } from '../entities/glance.ts';
import { Hoop } from '../entities/hoop.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { Sign } from '../entities/sign.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { TeamBlock } from '../entities/team-block.ts';
import { Updraft } from '../entities/updraft.ts';
import { gate } from './parts.ts';
import type { Room } from './room.ts';

const SINK_DEPTH = 76;
const RING = 104;
const BALL_R = 22;

const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];
const teamIdx = (bot: Bot) => Math.floor(bot.slot / 2);

/** Place a floor-mounted SinkPad with spikes underneath and a solid pit bottom, advancing cursor by `wPx`. */
function placeFloorSinkPad(
  b: Parameters<Room['lay']>[0],
  wPx: number,
  emits: string,
  o: { need?: number; depth?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const x = b.x, y = b.y, depth = o.depth ?? SINK_DEPTH;
  b.add(SinkPad, { x, y, w: wPx, emits, depth, ...o });
  b.add(Spikes, { x: x + 2, y: y + depth, w: wPx - 4, off: o.until });
  b.block(0, -(depth + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/** Place an elevated SinkPad (with spikes enclosed in a solid pit box), without moving cursor. */
function placeLedgeSinkPad(
  b: Parameters<Room['lay']>[0],
  x: number,
  y: number,
  wPx: number,
  emits: string,
  o: { need?: number; depth?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const depth = o.depth ?? 56;
  b.add(SinkPad, { x, y, w: wPx, emits, depth, ...o });
  b.add(Spikes, { x: x + 2, y: y + depth, w: wPx - 4, off: o.until });
  // Solid pit bottom + thin side cheeks so nobody can fly sideways/upward into spikes from underneath
  b.block((x - b.x) / TILE, (b.y - (y + depth + 22)) / TILE, wPx / TILE, 0.45);
  b.block((x - b.x) / TILE - 0.25, (b.y - y) / TILE, 0.25, (depth + 40) / TILE);
  b.block((x - b.x + wPx) / TILE, (b.y - y) / TILE, 0.25, (depth + 40) / TILE);
}

/**
 * Room 1 (Intro): Pinball Drop.
 * A surprise trapdoor dumps the whole crew 8t down into a zero-spike Neon Pinball Plinko arena.
 * Bounce off the V-triangle of Neon Bumpers to hold Left Sun Alcove (3.8t), Right Moon Alcove (3.8t),
 * and at 4–7p Center One-Way Alcove (4.2t) together to pop the permanent Exit Gate!
 */
export const pinballDrop = (): Room => ({
  lay(b, r) {
    const W = 14, DEPTH = 8, four = b.n >= 4;
    const won = four ? `${r('L')} & ${r('M')} & ${r('R')}` : `${r('L')} & ${r('R')}`;
    b.flat(2.4);
    const x0 = b.x, y0 = b.y, yBot = y0 + DEPTH * TILE;
    b.mark(r('entry'));

    // Glance down into the Plinko pit so the bumpers and alcoves frame cleanly on entry
    b.add(Glance, { x: x0, y: yBot, w: W * TILE });

    // Surprise Arrival + full-width floor trapdoor (triggers once everyone is over the Plinko bumpers!)
    b.add(Sign, { x: x0 + 3.0 * TILE, y: y0 - 2.6 * TILE, text: 'INSERT COIN!' });
    b.add(Sign, { x: x0 + 4.9 * TILE, y: yBot - 6.3 * TILE, text: four ? 'MULTIBALL!' : 'PINBALL DROP!' });
    b.add(Arrival, { x: x0 + Math.round(3.6 * TILE), emits: r('drop') });
    b.add(Mover, { x: x0, y: y0, w: W * TILE, h: 26, dx: -W * TILE, when: r('drop'), stay: true, speed: 1400, slick: true, look: 'floor' });

    // Right shaft wall from sky down to Exit Gate top (yBot - 3t)
    b.block(W, 20, 0.8, 20 + DEPTH - 3);

    // Upper corner neon Plinko bumpers for flashy high-bounce arcade ricochets
    b.add(Bumper, { x: x0 + 1.5 * TILE, y: y0 + 1.75 * TILE, r: 20, power: 680, color: '#39ff14' });
    b.add(Bumper, { x: x0 + 12.5 * TILE, y: y0 + 1.75 * TILE, r: 20, power: 680, color: '#b84dff' });

    // Three Neon Bumpers in a crisp V-triangle (power 730, >=10px walking headroom underneath)
    b.add(Bumper, { x: x0 + 4.4 * TILE, y: yBot - 1.65 * TILE, power: 730, color: '#ff2ec4' });
    b.add(Bumper, { x: x0 + 9.6 * TILE, y: yBot - 1.65 * TILE, power: 730, color: '#00e5ff' });
    b.add(Bumper, { x: x0 + 7.0 * TILE, y: yBot - 1.45 * TILE, power: 730, color: '#ffd43b' });

    // Left Sun Alcove (3.8t, TeamBlock 0, non-latch L)
    b.add(TeamBlock, { x: x0, y: yBot - 3.8 * TILE, w: 3.1 * TILE, h: 26, team: 0 });
    b.add(Button, { x: x0 + Math.round(0.6 * TILE), y: yBot - 3.8 * TILE, w: Math.round(1.8 * TILE), emits: r('L'), need: 1, linger: 0.5, until: won });
    b.mark(r('L'), Math.round(1.5 * TILE));

    // Right Moon Alcove (3.8t, TeamBlock 1, non-latch R)
    b.add(TeamBlock, { x: x0 + 10.9 * TILE, y: yBot - 3.8 * TILE, w: 3.1 * TILE, h: 26, team: 1 });
    b.add(Button, { x: x0 + Math.round(11.6 * TILE), y: yBot - 3.8 * TILE, w: Math.round(1.8 * TILE), emits: r('R'), need: 1, linger: 0.5, until: won });
    b.mark(r('R'), Math.round(12.5 * TILE));

    // Center One-Way Alcove (4.2t, non-latch M) at 4–7p
    if (four) {
      b.block(5.6, -(DEPTH - 4.2), 2.8, 0.45, true);
      b.add(Button, { x: x0 + Math.round(6.1 * TILE), y: yBot - 4.2 * TILE, w: Math.round(1.8 * TILE), emits: r('M'), need: 1, linger: 0.5, until: won });
      b.mark(r('M'), Math.round(7.0 * TILE));
    }

    // Solid zero-spike bottom floor + stay:true Exit Gate
    b.rise(-DEPTH).flat(W);
    gate(b, won, r('gate'), { stay: true }).flat(2.5);
  },
  *solve(bot, r) {
    const four = bot.n >= 4;
    const x0 = bot.at(r('entry')), y0 = bot.floorAt(r('entry')), yBot = y0 + 8 * TILE;
    const gateX = bot.at(r('gate'));
    const gateEnt = bot.w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x + 16 - gateX) < 8)!;
    const done = () => gateEnt.state.gone;

    yield* bot.lineUp(x0 - 30);
    // Walk onto the center of the trapdoor so Arrival('drop') triggers and dumps everyone into the Plinko bumpers!
    const dropSpot = x0 + 4.2 * TILE + bot.seat * 30;
    while (!bot.on(r('drop'))) {
      const d = dropSpot - bot.b.cx;
      if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      yield;
    }
    // Wait until landed inside the pit (whether on the bottom floor or already bounced onto an alcove!)
    yield* bot.until(() => bot.b.bottom >= y0 + 2 * TILE && bot.p.grounded);
    yield* bot.idle(0.15);

    const bounceOnto = function* (bx: number, takeOffX: number, targetY: number, destX: number): Script {
      const side = Math.sign(destX - bx); // -1 for L, +1 for R, 0 for M
      while ((bot.b.bottom > targetY + 6 || Math.abs(bot.b.cx - destX) > 76) && !done()) {
        if (bot.p.grounded && bot.b.bottom <= targetY + 12 && Math.abs(bot.b.cx - destX) > 76) {
          // Landed on the WRONG alcove (e.g. Center alcove when aiming for L or R): leap toward destX!
          bot.jump = true;
          bot.steer(Math.sign(destX - bot.b.cx));
        } else if (bot.p.grounded && bot.b.bottom >= yBot - 20) {
          const d = takeOffX - bot.b.cx;
          if (Math.abs(d) > 10) {
            bot.steer(Math.sign(d));
          } else {
            // Jump from beside the bumper so our arc lands ON TOP of it instead of bonking underneath!
            bot.jump = true;
            bot.steer(Math.sign(bx - bot.b.cx));
          }
        } else {
          bot.jump = bot.b.vy < 0;
          // Once Bumper rockets us high (bottom <= targetY + 20), steer cleanly onto the alcove; otherwise aim for top-outer side!
          const aim = bot.b.bottom <= targetY + 20 ? destX : bx + side * 8;
          const d = aim - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        }
        yield;
      }
    };

    const holdAlcove = function* (bx: number, takeOffX: number, targetY: number, destX: number): Script {
      while (!done()) {
        if (bot.b.bottom > targetY + 12 || Math.abs(bot.b.cx - destX) > 76) {
          yield* bounceOnto(bx, takeOffX, targetY, destX);
          continue;
        }
        const d = destX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
    };

    const idx = teamIdx(bot);
    if (bot.p.team === 0 && idx === 0) {
      // First Sun -> Left Sun Alcove (3.8t) via Left Bumper (jump onto top from right side!)
      yield* holdAlcove(x0 + 4.4 * TILE, x0 + 5.6 * TILE, yBot - 3.8 * TILE, bot.at(r('L')));
    } else if (bot.p.team === 1 && idx === 0) {
      // First Moon -> Right Moon Alcove (3.8t) via Right Bumper (jump onto top from left side!)
      yield* holdAlcove(x0 + 9.6 * TILE, x0 + 8.4 * TILE, yBot - 3.8 * TILE, bot.at(r('R')));
    } else if (four && bot.p.team === 0 && idx === 1) {
      // Second Sun (4–7p) -> Center One-Way Alcove (4.2t) via Center Bumper (jump onto top from side!)
      yield* holdAlcove(x0 + 7.0 * TILE, x0 + 5.9 * TILE, yBot - 4.2 * TILE, bot.at(r('M')));
    } else {
      // Spare teammates wait cleanly on the far left underneath Left Sun Alcove (clear of Center & Right Bumpers!)
      const waitX = x0 + 0.65 * TILE + Math.max(0, bot.slot - 3) * 26;
      while (!done()) {
        if (bot.b.bottom < yBot - 40) {
          bot.steer(Math.sign(waitX - bot.b.cx));
        } else {
          const d = waitX - bot.b.cx;
          if (Math.abs(d) > 10) bot.steer(Math.sign(d));
        }
        yield;
      }
    }

    // Gate is permanently open: drop cleanly to bottom floor and walk right outside the Exit Gate before syncing!
    while (bot.b.bottom < yBot - 6) {
      if (bot.b.cx < x0 + 4.4 * TILE) {
        if (bot.p.grounded && bot.b.cx > x0 + 2.6 * TILE && bot.b.cx < x0 + 3.4 * TILE) bot.jump = true;
        bot.right = true;
      } else if (bot.b.cx > x0 + 9.6 * TILE) {
        if (bot.p.grounded && bot.b.cx > x0 + 10.6 * TILE && bot.b.cx < x0 + 11.4 * TILE) bot.jump = true;
        bot.left = true;
      } else if (bot.p.grounded) {
        bot.right = true;
      } else if (Math.abs(bot.b.cx - (x0 + 7.0 * TILE)) < 36) {
        bot.right = true;
      } else if (bot.b.cx > x0 + 8.7 * TILE) {
        bot.left = true;
      } else if (bot.b.cx < x0 + 5.3 * TILE) {
        bot.right = true;
      }
      yield;
    }
    // Walk cleanly underneath the bumpers until past Right Bumper (12.8t), then spread cleanly outside the Exit Gate!
    while (bot.b.cx < x0 + 12.8 * TILE) {
      if (bot.b.bottom < yBot - 36 && bot.b.cx > x0 + 9.5 * TILE) bot.left = true;
      else bot.right = true;
      yield;
    }
    yield* bot.go(gateX + 48 + bot.seat * 30, { tol: 10, max: 4 });
    yield* bot.sync();
  },
});

/**
 * Room 2 (Develop): Bank Shot.
 * Overhang slab (top -4.0t, bottom -3.0t) + SinkPad at 4–7p. Throw a teammate over a 5.5t spike pit
 * into a Neon Bumper to ricochet UP & BACK onto the 4.0t Balcony and press Latch `open` (need 2 at 4–7p).
 * `open` drops both the Balcony chute and Launch Deck trapdoor 7t down to the exit tunnel below!
 */
export const bankShot = (): Room => ({
  lay(b, r) {
    const four = b.n >= 4, DEPTH = 7, PIT = 5.5, DECK = 4.8;
    const padNeed = four ? Math.max(1, b.n - 3) : 0;
    const padW = four ? Math.max(64, padNeed * 32 + 12) : 0;

    b.uses('throw');
    b.flat(1.4);
    if (four) {
      b.flatPx(Math.max(48, padNeed * 28));
      b.mark(r('pad'), padW / 2);
      placeFloorSinkPad(b, padW, r('pad'), { need: padNeed, linger: 0.85, sinkSpeed: 24, perRider: 7, riseSpeed: 150, until: r('open') });
      b.flat(1.0);
    } else {
      b.flat(1.6);
    }

    const xDrop = b.x, y0 = b.y, xLip = xDrop + DECK * TILE, yBot = y0 + DEPTH * TILE;
    b.mark(r('drop')).mark(r('lip'), DECK * TILE);

    // Glance down into the 7t exit shaft
    b.add(Glance, { x: xDrop, y: yBot, w: (DECK + PIT) * TILE });
    b.add(Sign, { x: xDrop + 1.3 * TILE, y: y0 - 2.3 * TILE, text: 'BANK SHOT!' });
    b.add(Sign, { x: xLip + 3.2 * TILE, y: y0 - 4.4 * TILE, text: 'TILT!' });
    b.add(Sign, { x: xDrop + 5.6 * TILE, y: yBot - 2.6 * TILE, text: 'JACKPOT!' });
    // Slow-motion victory float down the 7t shaft once the bank shot latches `open`!
    b.add(MoonZone, { x: xDrop, y: y0 - 4.5 * TILE, w: DECK * TILE, h: (DEPTH + 4.5) * TILE, gravity: 0.48, when: r('open') });

    // Solid left wall sealing the 4.0t Balcony from the left (-30t..-3.0t) so nobody can climb from behind
    b.block(-0.6, 30, 0.6, 30 - 3.0);

    // 4.0t Balcony: [0..1.8t] Balcony Drop Trapdoor (opens on `open`), [1.8t..DECK] solid overhang slab (-4.0t..-3.0t)
    b.add(Mover, { x: xDrop, y: y0 - 4.0 * TILE, w: 1.8 * TILE, h: TILE, dx: -1.9 * TILE, when: r('open'), stay: true, speed: 1200, slick: true, look: 'floor' });
    b.block(1.8, 4.0, DECK - 1.8, 1.0);

    // Balcony Latch `open` (need 1 at 2–3p, need 2 at 4–7p)
    const latchW = four ? 80 : 52;
    const latchX = xDrop + Math.round(2.4 * TILE);
    b.add(Button, { x: latchX, y: y0 - 4.0 * TILE, w: latchW, emits: r('open'), need: four ? 2 : 1, latch: true });
    b.mark(r('open'), latchX - xDrop + latchW / 2);

    // Main floor Trapdoor beneath the Launch Deck: slides RIGHT over spikes when `open` latches!
    b.add(Mover, { x: xDrop, y: y0, w: DECK * TILE, h: 24, dx: (DECK + 0.1) * TILE, when: r('open'), stay: true, speed: 1400, slick: true, look: 'floor' });

    // 5.5t Spike Pit suspended on a thin shelf (bottom at y0 + 1.6t) leaving a huge 5.4t exit tunnel underneath!
    b.add(Spikes, { x: xLip, y: y0 + 26, w: PIT * TILE, off: r('open') });
    b.block(DECK, -1.2, PIT, 0.6);

    // Neon Pinball Bumper over the spike pit (powered by SinkPad at 4–7p)
    b.add(Bumper, {
      x: xLip + 4.3 * TILE,
      y: y0 - 2.8 * TILE,
      r: 24,
      power: 750,
      when: four ? `${r('pad')} | ${r('open')}` : undefined,
      color: '#ff2ec4',
    });

    // Solid right wall sealing the spike pit from the sky down to the spike shelf (leaves exit tunnel open below!)
    b.block(DECK + PIT, 30, 0.8, 30 + 1.8);

    // Drop cursor 7t to exit tunnel floor running straight underneath the spike pit
    b.rise(-DEPTH).flat(DECK + PIT + 2.8).mark(r('out'));
  },
  *solve(bot, r) {
    const four = bot.n >= 4;
    const xDrop = bot.at(r('drop')), xLip = bot.at(r('lip')), openX = bot.at(r('open')), outX = bot.at(r('out'));
    const y0 = bot.floorAt(r('drop')), balY = y0 - 4.0 * TILE, yBot = y0 + 7 * TILE;
    const open = () => bot.on(r('open'));
    const onBal = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - balY) <= 6 && p.body.cx <= xLip + 4;
    const pad = four ? bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('pad'))! : null;

    const lineX = four ? pad!.props.x - 16 : xDrop - 14;
    yield* bot.lineUp(lineX);

    const doThrow = function* (flyer: typeof bot.p): Script {
      yield* bot.go(xLip - 54, { tol: 6, max: 3 });
      yield* bot.until(() => (flyer.grounded && Math.abs(flyer.body.cx - (xLip - 22)) < 12 && Math.abs(flyer.body.vx) < 12 && (!four || bot.on(r('pad')))) || onBal(flyer) || open());
      if (onBal(flyer) || open()) return;
      bot.right = true; yield; yield* bot.idle(0.05);
      while (!bot.p.holding && !onBal(flyer) && !open()) yield* bot.press();
      while (bot.b.cx < xLip - 16 && !open()) { bot.right = true; yield; }
      if (bot.p.holding) yield* bot.press();
      yield* bot.idle(0.25);
    };

    const doFly = function* (balSpot: number): Script {
      if (bot.b.cx < xDrop + 12) yield* bot.go(xLip - 22, { tol: 8, max: 4 });
      while (!onBal(bot.p) && !open()) {
        if (bot.p.grounded && Math.abs(bot.b.bottom - y0) <= 6) {
          const d = (xLip - 22) - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        } else if (bot.p.heldBy) {
          yield;
        } else {
          // Flying after throw: once Bumper kicks us left (vx < 0), steer firmly left onto the 4.0t Balcony!
          if (bot.b.vx < 0 || bot.b.cx > xLip + 3.2 * TILE) bot.left = true;
          yield;
        }
      }
      while (!open()) {
        const d = balSpot - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        yield;
      }
    };

    if (!four) {
      const flyer = who(bot, 0);
      if (bot.role === 0) {
        yield* doFly(openX);
      } else if (bot.role === 1) {
        yield* doThrow(flyer);
        yield* bot.hold(xDrop + 2.2 * TILE, open);
      } else {
        yield* bot.hold(xDrop + 0.9 * TILE, open);
      }
    } else {
      const flyer1 = who(bot, 0), flyer2 = who(bot, 1);
      const padNeed = Math.max(1, bot.n - 3);
      const frontCrew = [flyer1, flyer2, who(bot, 2)];

      if (bot.role === 0) {
        yield* doFly(openX + 18);
      } else if (bot.role === 1) {
        yield* doThrow(flyer1);
        yield* bot.until(() => onBal(flyer1) || open());
        yield* doFly(openX - 18);
      } else if (bot.role === 2) {
        yield* bot.go(xDrop + 1.0 * TILE, { tol: 10, max: 4 });
        yield* bot.until(() => (onBal(flyer1) && flyer2.grounded && Math.abs(flyer2.body.cx - (xLip - 22)) < 14) || open());
        if (!open()) yield* doThrow(flyer2);
        yield* bot.hold(xDrop + 2.0 * TILE, open);
      } else {
        // SinkPad crew (roles 3..n-1): wait for front 3 to pass SinkPad, then hold/juggle SinkPad until `open`!
        const idx = bot.role - 3;
        const safeX = pad!.props.x - 22 - idx * 28;
        const padSlot = pad!.props.x + 18 + (padNeed === 1 ? (pad!.width - 36) / 2 : ((padNeed - 1 - idx) / (padNeed - 1)) * (pad!.width - 36));
        yield* bot.hold(safeX, () => frontCrew.every((p) => p.body.x > pad!.pad.right + 4) || open());
        let resting = false;
        while (!open()) {
          if (pad!.sunk > 0.62) resting = true;
          if (resting && pad!.sunk < 0.14) resting = false;
          const dest = resting ? safeX : padSlot;
          const d = dest - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (resting && bot.b.bottom > y0 + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
        if (bot.b.bottom > y0 + 2) yield* bot.hopTo(safeX);
      }
    }

    // `open` is latched! Everyone drops down the 7t shaft (Balcony chute + Main trapdoor) and walks out below!
    while (bot.b.bottom < yBot - 12) {
      const targetX = bot.b.bottom <= balY + 12 ? xDrop + 0.9 * TILE : xDrop + 2.0 * TILE;
      const d = targetX - bot.b.cx;
      if (Math.abs(d) > 8) bot.steer(Math.sign(d));
      yield;
    }
    yield* bot.idle(0.15 + bot.role * 0.08);
    yield* bot.go(outX, { through: true });
  },
});

/**
 * Room 3 (Twist): Twin Chutes.
 * Top team sorter (TeamBlock(1) floor + TeamBlock(0) wall) splits Sun Left and Moon Right across a solid divider.
 * 3 alternating vertical tiers (depth 15t):
 *   T1 Left: Sun bounces off Left-wall Bumper onto a 2.8t shelf with SinkPad('m1') -> opens Moon T1 trapdoor.
 *   T2 Right: Moon tiptoes silently past Sleeping Evil Levi to hit Latch `s1` -> opens Sun T1 trapdoor.
 *   T2 Left: Sun pinball-bounces over 2t spikes onto a 3.0t ledge to hit Latch `m2` -> opens Moon T2 trapdoor.
 *   T3 Bottom: Moon hits Latch `free` -> opens Sun T2 trapdoor + permanent Exit Gate!
 */
export const twinChutes = (): Room => ({
  lay(b, r) {
    const L_W = 7.6, DIV = 0.5, R_W = 7.4, W = L_W + DIV + R_W, DEPTH = 15;
    b.flat(2.4);
    const x0 = b.x, y0 = b.y;
    const xDiv = x0 + L_W * TILE, xR = xDiv + DIV * TILE;
    const y1 = y0 + 5 * TILE, y2 = y0 + 10 * TILE, y3 = y0 + DEPTH * TILE;
    b.mark(r('entry'));

    // Glances down both shafts so players read the vertical lockstep
    b.add(Glance, { x: x0, y: y1, w: W * TILE });
    b.add(Glance, { x: x0, y: y2, w: W * TILE });
    b.add(Glance, { x: x0, y: y3, w: W * TILE });
    b.add(Sign, { x: x0 + 1.2 * TILE, y: y0 - 2.6 * TILE, text: 'SPLIT BALL!' });
    b.add(Sign, { x: x0 + 2.8 * TILE, y: y2 - 3.6 * TILE, text: 'BOUNCE!' });
    b.add(Sign, { x: xR + 0.6 * TILE, y: y2 - 2.3 * TILE, text: "SHHH... LEVI'S NAPPING" });
    b.add(Sign, { x: x0 + (L_W - 1.2) * TILE, y: y3 - 2.3 * TILE, text: 'REUNITED!' });
    // Slow-motion reunion float down Sun's final chute once Moon latches `free`!
    b.add(MoonZone, { x: x0, y: y2, w: 3.6 * TILE, h: 4.8 * TILE, gravity: 0.5, when: r('free') });

    // Top team sorter: TeamBlock(1) floor over [0..2.8t] (Moon walks across, Sun falls straight down to Tier 1!)
    // + solid bridge [2.8t..L_W] so Suns can NEVER drop straight onto the 2.75t shelf + TeamBlock(0) wall above divider!
    b.add(TeamBlock, { x: x0, y: y0, w: 2.8 * TILE, h: 24, team: 1 });
    b.block(2.8, 0, L_W - 2.8, 0.6);
    b.add(TeamBlock, { x: xDiv, y: y0 - 6 * TILE, w: DIV * TILE, h: 6 * TILE, team: 0 });

    // Solid Center Divider wall from y0 down to y3 - 3.0t (leaves 3.0t bottom reunion passage!)
    b.block(L_W, 0, DIV, DEPTH - 3.0);
    // Solid Right outer wall from sky down to y3 - 3.0t (Exit Gate seals the bottom 3.0t)
    b.block(W, 20, 0.8, 20 + DEPTH - 3.0);

    // --- TIER 1 (y1 = y0 + 5t) ---
    // Left (Sun): Trapdoor `s1` [0..1.8t] (clear of Bumper!), solid floor [1.8t..L_W], Bumper at 2.15t, 2.75t shelf (one-way entry lip) with SinkPad('m1')
    b.add(Mover, { x: x0, y: y1, w: 1.8 * TILE, h: 24, dx: -1.9 * TILE, when: r('s1'), stay: true, speed: 1400, slick: true, look: 'floor' });
    b.block(1.8, -5.0, L_W - 1.8, 0.6);
    b.add(Bumper, { x: x0 + 2.15 * TILE, y: y1 - 1.6 * TILE, power: 780, color: '#ff2ec4' });
    // 2.75t elevated shelf on right half of Sun Tier 1: [3.2t..4.6t] one-way entry lip + [4.6t..6.8t] SinkPad('m1') + [6.8t..L_W] solid
    const shY = y1 - 2.75 * TILE;
    b.block(3.2, -(5.0 - 2.75), 1.4, 0.45, true);
    placeLedgeSinkPad(b, x0 + 4.6 * TILE, shY, 2.2 * TILE, r('m1'), { need: 1, depth: 50, linger: 0.95, sinkSpeed: 22, riseSpeed: 150, until: r('s1') });
    b.block(6.8, -(5.0 - 2.75), L_W - 6.8, 0.45);
    b.mark(r('m1'), Math.round(5.7 * TILE));

    // Right (Moon): solid landing [xR .. xR + 4.2t], Trapdoor `m1` [xR + 4.2t .. xR + R_W] (slides LEFT cleanly inside Moon's solid floor!)
    b.block(L_W + DIV, -5.0, 4.2, 0.6);
    b.add(Mover, { x: xR + 4.2 * TILE, y: y1, w: (R_W - 4.2) * TILE, h: 24, dx: -(R_W - 4.1) * TILE, when: `${r('m1')} | ${r('s1')}`, speed: 1400, slick: true, look: 'floor' });

    // --- TIER 2 (y2 = y0 + 10t) ---
    // Left (Sun): Trapdoor `free` [0..3.4t], 2.0t Spikes [3.4t..5.4t] (retract once `m2` latched!), Bumper above spikes, 3.0t Ledge [5.5t..L_W] with Latch `m2`
    b.add(Mover, { x: x0, y: y2, w: 3.4 * TILE, h: 24, dx: -3.5 * TILE, when: r('free'), stay: true, speed: 1400, slick: true, look: 'floor' });
    b.block(3.4, -10.0, L_W - 3.4, 0.6);
    b.add(Spikes, { x: x0 + 3.4 * TILE, y: y2 - 22, w: 2.0 * TILE, off: r('m2') });
    b.add(Bumper, { x: x0 + 3.55 * TILE, y: y2 - 1.65 * TILE, power: 720, color: '#00e5ff' });
    b.block(5.5, -(10.0 - 3.0), L_W - 5.5, 0.5);
    b.add(Button, { x: x0 + Math.round(5.8 * TILE), y: y2 - 3.0 * TILE, w: 56, emits: r('m2'), need: 1, latch: true });
    b.mark(r('m2'), Math.round(6.5 * TILE));

    // Right (Moon): solid floor [xR .. xR + 4.4t], Sleeping Evil Levi [xR + 1.5t .. xR + 4.2t], Latch `s1` [xR + 0.15t], Trapdoor `m2` [xR + 4.4t .. xR + R_W]
    b.block(L_W + DIV, -10.0, 4.4, 0.6);
    b.add(Button, { x: xR + 6, y: y2, w: 48, emits: r('s1'), need: 1, latch: true });
    b.mark(r('s1'), Math.round((L_W + DIV) * TILE) + 30);
    b.add(EvilLevi, { x: xR + 1.5 * TILE, to: xR + 4.2 * TILE, y: y2, sleep: true, speed: 68 });
    b.add(Mover, { x: xR + 4.4 * TILE, y: y2, w: (R_W - 4.4) * TILE, h: 24, dx: -(R_W - 4.3) * TILE, when: `${r('m2')} | ${r('free')}`, stay: true, speed: 1400, slick: true, look: 'floor' });

    // --- TIER 3 BOTTOM (y3 = y0 + 15t) ---
    b.rise(-DEPTH).flat(W);
    b.add(Button, { x: xR + Math.round(1.6 * TILE), y: y3, w: 56, emits: r('free'), need: 1, latch: true });
    b.mark(r('free'), xR + Math.round(1.6 * TILE) - b.x + 28);
    gate(b, r('free'), r('gate'), { stay: true }).flat(2.5);
  },
  *solve(bot, r) {
    const L_W = 7.6, DIV = 0.5;
    const x0 = bot.at(r('entry')), y0 = bot.floorAt(r('entry'));
    const xR = x0 + (L_W + DIV) * TILE;
    const y1 = y0 + 5 * TILE, y2 = y0 + 10 * TILE, y3 = y0 + 15 * TILE;
    const shY = y1 - 2.75 * TILE, m2Y = y2 - 3.0 * TILE;
    const gateX = bot.at(r('gate'));
    const sun = bot.p.team === 0;
    // Front-to-back index within our team (0 = frontmost Sun/Moon after lineUp!)
    const teamSlots = bot.w.players.filter((p) => p.team === bot.p.team).map((p) => p.slot).reverse();
    const idx = teamSlots.indexOf(bot.slot);
    const padM1 = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('m1'))!;

    yield* bot.lineUp(x0 - 34);

    if (sun) {
      // Stagger extra Suns behind Lead Sun (idx 0 = frontmost!) so Lead Sun drops alone and bounces cleanly onto the 2.9t shelf!
      if (idx > 0) yield* bot.idle(idx * 0.7);
      // Fall straight through TeamBlock(1) onto Tier 1 Left (staying left of Bumper at 2.15t!)
      while (!bot.p.grounded || bot.b.bottom < shY - 6) {
        if (bot.b.bottom < y0 + 20 && bot.b.cx < x0 + 0.65 * TILE + idx * 10) bot.right = true;
        else if (bot.b.bottom >= y0 + 20 && bot.b.cx > x0 + 1.15 * TILE) bot.left = true;
        yield;
      }

      if (idx === 0) {
        const bounceToShelf = function* (): Script {
          const takeOff = x0 + 3.5 * TILE;
          while (bot.b.bottom > shY + 8 && !bot.on(r('s1'))) {
            if (bot.p.grounded && bot.b.bottom >= y1 - 12) {
              const d = takeOff - bot.b.cx;
              if (Math.abs(d) > 3) bot.steer(Math.sign(d));
              else if (Math.abs(bot.b.vx) > 15) { /* settle before leaping */ }
              else {
                // Leap cleanly from 3.5t onto top-right of Bumper (2.15t) -> rockets straight onto 2.75t shelf!
                for (let t = 0; t < 55 && !(bot.p.grounded && bot.b.bottom <= shY + 8) && !bot.on(r('s1')); t++) {
                  bot.jump = t < 24;
                  if (bot.b.bottom < shY + 18 || bot.b.vx > 50) bot.right = true;
                  else if (t >= 2 && t < 24) bot.left = true;
                  yield;
                  if (t > 12 && bot.p.grounded && bot.b.bottom >= y1 - 12) break;
                }
                continue;
              }
            } else if (bot.p.grounded) {
              // Standing on a teammate's head on Tier 1: step right off toward takeOff!
              bot.right = true;
            }
            yield;
          }
        };
        // Lead Sun: bounce off Left-wall Bumper onto 2.75t shelf -> juggle SinkPad('m1') until `s1` latches!
        yield* bounceToShelf();
        // Hold/juggle SinkPad('m1') until Moon latches `s1`
        const safeLedge = x0 + 3.95 * TILE;
        const padCenter = x0 + 5.7 * TILE;
        let resting = false;
        while (!bot.on(r('s1'))) {
          if (bot.b.bottom > shY + 14) {
            yield* bounceToShelf();
            continue;
          }
          if (padM1.sunk > 0.58) resting = true;
          if (resting && padM1.sunk < 0.14) resting = false;
          const dest = resting ? safeLedge : padCenter;
          const d = dest - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (resting && bot.b.bottom > shY + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
      } else {
        // Other Suns wait safely clear of Bumper (2.15t) & takeOff (3.3t) until `s1` opens!
        const spots = [0.45, 1.15, 3.95];
        const waitX = x0 + spots[Math.min(idx - 1, spots.length - 1)] * TILE;
        while (!bot.on(r('s1'))) {
          if (bot.b.bottom < y1 - 12 && bot.p.grounded) {
            // Landed on a teammate's head: step toward our wait spot to get down cleanly!
            bot.steer(Math.sign(waitX - bot.b.cx) || 1);
          } else {
            const d = waitX - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          }
          yield;
        }
      }

      // Drop through `s1` trapdoor [x0..x0+1.8t] (clear of Bumper at 2.15t!) onto Tier 2 Left (y2)!
      while (bot.b.bottom < y2 - 12) {
        if (bot.b.bottom > y1 + 60 && bot.p.grounded) {
          // Landed on a teammate's head on Tier 2: step right off onto the floor!
          bot.right = true;
        } else if (bot.b.bottom <= shY + 12 && bot.p.grounded && bot.b.cx < x0 + 4.0 * TILE) {
          bot.jump = true;
          bot.left = true;
        } else {
          const dropX = x0 + 0.75 * TILE + Math.min(idx, 2) * 18;
          const d = dropX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        }
        yield;
      }
      yield* bot.until(() => bot.p.grounded);

      if (idx === 0) {
        // Lead Sun: pinball-bounce from 1.8t onto top of Bumper (3.55t) over 2.0t spikes onto 3.0t `m2` ledge!
        while (!bot.on(r('m2'))) {
          if (bot.b.bottom <= m2Y + 8 && bot.b.cx >= x0 + 5.5 * TILE) {
            const d = bot.at(r('m2')) - bot.b.cx;
            if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          } else if (bot.p.grounded && bot.b.bottom >= y2 - 12) {
            const takeOff = x0 + 1.8 * TILE;
            if (Math.abs(bot.b.cx - takeOff) > 6) yield* bot.go(takeOff, { tol: 4, max: 2 });
            else if (Math.abs(bot.b.vx) > 15) { /* settle before jumping */ }
            else {
              for (let t = 0; t < 65 && !bot.on(r('m2')); t++) {
                bot.jump = t < 26;
                bot.right = true;
                yield;
                if (t > 12 && bot.p.grounded) break;
              }
              continue;
            }
          } else if (bot.p.grounded) {
            // Standing on a teammate's head on Tier 2 Left: step straight off toward takeOff!
            bot.steer(Math.sign((x0 + 1.8 * TILE) - bot.b.cx) || 1);
          } else {
            bot.jump = bot.b.vy < 0;
            bot.right = true;
          }
          yield;
        }
        // Jump cleanly left back onto trapdoor `free` [x0..x0+3.4t]!
        while (bot.b.cx > x0 + 2.5 * TILE) {
          if (bot.p.grounded && bot.b.bottom <= m2Y + 12) {
            if (bot.b.cx > x0 + 6.1 * TILE) bot.left = true;
            else { bot.jump = true; bot.left = true; }
          } else {
            bot.jump = bot.b.vy < 0;
            bot.left = true;
          }
          yield;
        }
      }

      // Wait on trapdoor `free` (non-overlapping slots clear of Lead Sun's 1.8t takeOff!) until Moon hits `free`!
      const tier2Spots = [0.4, 2.6, 1.1];
      const freeWait = idx === 0 ? x0 + 2.0 * TILE : x0 + tier2Spots[Math.min(idx - 1, tier2Spots.length - 1)] * TILE;
      while (!bot.on(r('free'))) {
        if (bot.b.bottom < y2 - 12 && bot.p.grounded) {
          bot.steer(Math.sign(freeWait - bot.b.cx) || 1);
        } else {
          const d = freeWait - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        }
        yield;
      }
      while (bot.b.bottom < y3 - 12) {
        if (bot.b.bottom > y2 + 60 && bot.p.grounded) {
          // Landed on a teammate's head on Tier 3: step right off!
          bot.right = true;
        } else {
          const d = (x0 + 1.6 * TILE) - bot.b.cx;
          if (Math.abs(d) > 10) bot.steer(Math.sign(d));
        }
        yield;
      }
      yield* bot.idle(0.15 + idx * 0.1);
      yield* bot.go(gateX + 48 + bot.seat * 30, { tol: 12, max: 5 });
      yield* bot.sync();
      return;
    }

    // --- MOON ---
    // Walk right across TeamBlock(1) through TeamBlock(0) wall into Right Chute (Tier 1 Right)!
    while (bot.b.bottom < y1 - 12) {
      if (bot.b.bottom > y0 + 60 && bot.p.grounded) bot.right = true;
      else if (bot.b.cx < xR + 1.2 * TILE) bot.right = true;
      yield;
    }
    yield* bot.until(() => bot.p.grounded);

    // Move onto Moon Tier 1 trapdoor `m1` [xR + 4.2t .. xR + 7.4t] and drop to Tier 2 Right!
    const t1Drop = xR + 4.7 * TILE + idx * 30;
    while (bot.b.bottom < y2 - 12) {
      if (bot.b.bottom > y1 + 60 && bot.p.grounded) {
        // Landed on a teammate's head on Tier 2 Right: step left gently (NO JUMPING near Sleeping Evil Levi!)
        bot.left = true;
      } else if (bot.b.bottom < y1 + 8) {
        const d = t1Drop - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
      }
      yield;
    }
    yield* bot.until(() => bot.p.grounded);

    // Tier 2 Right: TIPTOE (NEVER JUMP!) past Sleeping Evil Levi to hit Latch `s1`, then tiptoe back to trapdoor `m2`!
    const t2Drop = xR + 4.9 * TILE + idx * 30;
    if (idx === 0) {
      while (!bot.on(r('s1'))) {
        const d = (xR + 0.65 * TILE) - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
    }
    while (bot.b.bottom < y3 - 12) {
      if (bot.b.bottom > y2 + 60 && bot.p.grounded) {
        // Landed on a teammate's head on Tier 3 Right: step left off onto floor!
        bot.left = true;
      } else if (bot.b.bottom < y2 + 8) {
        const d = t2Drop - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      }
      yield;
    }
    yield* bot.until(() => bot.p.grounded);

    // Tier 3 Bottom: Lead Moon hits Latch `free`, then everyone exits together cleanly!
    if (idx === 0) {
      yield* bot.go(bot.at(r('free')), { tol: 6, max: 3 });
    }
    yield* bot.until(() => bot.on(r('free')));
    yield* bot.idle(0.2 + idx * 0.1);
    yield* bot.go(gateX + 48 + bot.seat * 30, { tol: 12, max: 5 });
    yield* bot.sync();
  },
});

/**
 * Room 4 (Combine 1): Pinball Alley.
 * Upper Deck TeamBlock(0, off: 'scored') holds a Beach Ball (+ SinkPad `b1` at 4–7p).
 * A solid horizontal Baffle blocks direct kicks into the Hoop: Sun kicks RIGHT into Wall Bumper 1,
 * banking UP-LEFT over the Baffle onto Wall Bumper 2 (powered by Moon holding `b2` past Evil Levi
 * 9t below!) -> swishes straight down into the Hoop! `scored` dissolves Sun's floor to reunite below!
 */
export const pinballAlley = (): Room => ({
  lay(b, r) {
    const four = b.n >= 4, DEPTH = 9, W = 12.2;
    const moons = Math.floor(b.n / 2);

    b.flat(1.4);
    if (four) {
      b.flatPx(Math.max(64, b.n * 28));
      b.mark(r('b1'), 1.0 * TILE);
      placeFloorSinkPad(b, 2.0 * TILE, r('b1'), { need: 1, linger: 1.0, sinkSpeed: 22, riseSpeed: 150, until: r('scored') });
      b.flat(0.9);
    } else {
      b.flat(1.0);
    }

    const x0 = b.x, y0 = b.y, yBot = y0 + DEPTH * TILE;
    const ballX = x0 + 3.8 * TILE;
    b.mark(r('entry')).mark(r('ball'), 3.8 * TILE);

    // Glance down to Lower Deck
    b.add(Glance, { x: x0, y: yBot, w: W * TILE });
    b.add(Sign, { x: ballX + 0.4 * TILE, y: y0 - 2.6 * TILE, text: 'TRICK SHOT!' });
    b.add(Sign, { x: ballX + 2.1 * TILE, y: y0 - 6.8 * TILE, text: '3X COMBO!' });
    b.add(Sign, { x: x0 + 4.0 * TILE, y: yBot - 2.4 * TILE, text: four ? 'WATCH THE RC!' : 'PIT CREW' });
    // Victory float off the dissolved Upper Deck once the 3-bank shot swishes!
    b.add(MoonZone, { x: x0, y: y0 - 1.5 * TILE, w: W * TILE, h: (DEPTH - 2.8) * TILE, gravity: 0.5, when: r('scored') });

    // Upper Deck TeamBlock(0, off: 'scored') — Suns stand & kick, Moons fall straight through to Lower Deck!
    b.add(TeamBlock, { x: x0, y: y0, w: W * TILE, h: 26, team: 0, off: r('scored') });
    b.add(Ball, { x: ballX, y: y0 });

    // Hanging Left Arena Wall (x0 + 1.0t, bottom at y0 - 3.6t so Suns walk cleanly under it!)
    b.block(1.0, 20, 0.5, 20 - 3.6);
    // Solid Right Outer Wall (from sky down to Exit Gate top at yBot - 3.0t)
    b.block(W, 20, 0.8, 20 + DEPTH - 3.0);

    // Solid Horizontal Baffle directly above Ball/below Hoop (y0 - 4.35t .. y0 - 4.0t) blocking direct kicks/jump-kicks!
    b.block(3.7, 4.35, 1.3, 0.35);

    // Wall-mounted Bumper 1 (right side): banks kicked ball UP-LEFT over the Baffle onto Bumper 2!
    b.add(Bumper, {
      x: ballX + 5.15 * TILE,
      y: y0 - 2.35 * TILE,
      r: 24,
      power: 820,
      when: four ? `${r('b1')} | ${r('scored')}` : undefined,
      color: '#ff2ec4',
    });

    // Wall-mounted Bumper 2 (left hanging wall, powered by Moon's `b2`): banks ball HIGH & RIGHT into Hoop!
    b.add(Bumper, {
      x: x0 + 1.65 * TILE,
      y: y0 - 5.0 * TILE,
      r: 24,
      power: 680,
      when: `${r('b2')} | ${r('scored')}`,
      color: '#00e5ff',
    });

    // Hoop above the Baffle!
    b.add(Hoop, {
      x: ballX + 2.0 * TILE,
      y: y0 - 5.45 * TILE,
      w: RING,
      board: 44,
      emits: r('scored'),
    });

    // Lower Deck (yBot = y0 + 9t): Evil Levi (RC car at 4–7p) guarding Moon's Button `b2`!
    b.rise(-DEPTH).flat(W);
    b.add(EvilLevi, {
      x: x0 + 2.6 * TILE,
      to: x0 + 8.3 * TILE,
      y: yBot,
      startX: x0 + 6.4 * TILE,
      rc: four,
      speed: four ? 104 : 66,
      lunge: false,
    });
    const b2W = Math.max(64, moons * 34 + 14);
    const b2X = x0 + Math.round(W * TILE) - b2W - 18;
    b.add(Button, { x: b2X, y: yBot, w: b2W, emits: r('b2'), need: moons, linger: 1.0, until: r('scored') });
    b.mark(r('b2'), b2X - b.x + b2W / 2);

    gate(b, r('scored'), r('gate'), { stay: true }).flat(2.5);
  },
  *solve(bot, r) {
    const four = bot.n >= 4;
    const x0 = bot.at(r('entry')), ballX = bot.at(r('ball')), b2X = bot.at(r('b2')), gateX = bot.at(r('gate'));
    const y0 = bot.floorAt(r('entry')), yBot = y0 + 9 * TILE;
    const sun = bot.p.team === 0;
    // Front-to-back index within our team (0 = frontmost Sun/Moon after lineUp!)
    const teamSlots = bot.w.players.filter((p) => p.team === bot.p.team).map((p) => p.slot).reverse();
    const idx = teamSlots.indexOf(bot.slot);
    const ball = bot.w.entities.find((e): e is Ball => e instanceof Ball && Math.abs(e.props.x - ballX) < 2)!;
    const padB1 = four ? bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('b1'))! : null;
    const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - yBot) < 4)!;
    const scored = () => bot.on(r('scored'));
    const kickX = ballX - BALL_R - PLAYER.w / 2 - 6;

    const lineX = four ? padB1!.props.x - 16 : x0 - 24;
    yield* bot.lineUp(lineX);

    const passLevi = function* (destX: number): Script {
      let lastLeviX = levi.x;
      while (bot.b.cx < destX - 10) {
        const movingLeft = levi.x < lastLeviX - 0.1;
        lastLeviX = levi.x;
        if (levi.awake && bot.b.cx < levi.props.to + 16) {
          // If safely left of Evil Levi while he's actively driving left toward us, pause until he turns right!
          if (bot.p.grounded && bot.b.cx < levi.props.x - 16 && movingLeft && levi.x < levi.props.x + 110) {
            yield;
            continue;
          }
          const dist = levi.x - bot.b.cx;
          const jumpDist = levi.dir < 0 ? (levi.props.rc ? 104 : 84) : (levi.props.rc ? 56 : 52);
          if (bot.p.grounded) {
            if (dist > -14 && dist < jumpDist) {
              bot.jump = true;
              bot.right = true;
            } else {
              bot.right = true;
            }
          } else {
            bot.jump = bot.b.vy < 0;
            bot.right = true;
          }
        } else {
          bot.right = true;
        }
        yield;
      }
    };

    if (!sun) {
      // Moons: cleanly cross SinkPad `b1` (if 4–7p) using bot.go -> drop through TeamBlock(0) -> cross Evil Levi -> hold `b2`!
      const moons = Math.floor(bot.n / 2);
      const b2Spot = b2X + ((moons - 1) / 2 - idx) * 28;
      yield* bot.idle(idx * 0.25);
      if (four) yield* bot.go(x0 + 0.9 * TILE, { tol: 10, max: 4 });
      while (bot.b.bottom < yBot - 12) {
        if (bot.b.bottom > y0 + 80 && bot.p.grounded) bot.right = true;
        else if (bot.b.cx < x0 + 1.0 * TILE) bot.right = true;
        yield;
      }
      yield* bot.until(() => bot.p.grounded);
      yield* passLevi(b2Spot);
      while (!scored()) {
        const d = b2Spot - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.idle(0.2 + idx * 0.1);
      yield* bot.go(gateX + 48 + bot.seat * 30, { tol: 12, max: 5 });
      yield* bot.sync();
      return;
    }

    // --- SUNS ---
    const kicker = bot.w.players[teamSlots[0]]; // frontmost Sun is always Kicker (idx 0)!
    if (idx === 0) {
      // Kicker Sun: stand at kickX, wait for `b2` (and `b1` at 4–7p), kick cleanly into Bumper 1 -> Bumper 2 -> Hoop!
      yield* bot.go(kickX, { tol: 4, max: 5 });
      while (!scored()) {
        if (Math.abs(bot.b.cx - kickX) > 6) yield* bot.go(kickX, { tol: 4, max: 2 });
        if (bot.p.facing < 0) { bot.right = true; yield; continue; }
        const ready = bot.on(r('b2')) && (!four || bot.on(r('b1'))) && ball.resting && bot.p.grounded && Math.abs(bot.b.vx) < 6;
        if (ready) {
          yield* bot.press();
          yield* bot.idle(2.2);
        }
        yield;
      }
      // TeamBlock(0) dissolved! Drop down, cross Evil Levi cleanly, then spread outside Exit Gate & sync!
      while (bot.b.bottom < yBot - 12) { bot.right = true; yield; }
      yield* bot.until(() => bot.p.grounded);
      yield* passLevi(levi.props.to + 24);
      yield* bot.go(gateX + 48 + bot.seat * 30, { tol: 12, max: 5 });
      yield* bot.sync();
      return;
    }

    if (four && idx === 1) {
      // Second Sun (4–7p): wait for Kicker & all Moons to cross SinkPad `b1`, then juggle `b1` until `scored`!
      const safeX = padB1!.props.x - 22;
      const padSlot = padB1!.props.x + padB1!.width / 2;
      const ahead = bot.w.players.filter((p) => p.team === 1 || p.slot === teamSlots[0]);
      yield* bot.hold(safeX, () => ahead.every((p) => p.body.x > padB1!.pad.right + 4) || scored());
      let resting = false;
      while (!scored()) {
        if (padB1!.sunk > 0.60) resting = true;
        if (resting && padB1!.sunk < 0.14) resting = false;
        const wantOn = !resting && (kicker.body.cx > x0 + 2 * TILE);
        const dest = wantOn ? padSlot : safeX;
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (!wantOn && bot.b.bottom > y0 + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
        yield;
      }
      if (bot.b.bottom > y0 + 2) yield* bot.hopTo(safeX);
    } else {
      // Extra Suns (5–7p): wait cleanly left of SinkPad until `scored`
      const waitX = (four ? padB1!.props.x : x0) - 24 - idx * 28;
      yield* bot.hold(waitX, scored);
    }

    // Scored! Walk right off the dissolved Upper Deck (crossing locked SinkPad cleanly), cross Evil Levi, and exit!
    yield* bot.idle(0.15 + idx * 0.25);
    if (bot.b.cx < x0 + 12) yield* bot.go(x0 + 1.2 * TILE, { tol: 10, max: 4 });
    while (bot.b.bottom < yBot - 12) {
      if (bot.b.bottom > y0 + 80 && bot.p.grounded) bot.right = true;
      else if (bot.b.cx < x0 + 1.4 * TILE) bot.right = true;
      yield;
    }
    yield* bot.until(() => bot.p.grounded);
    yield* passLevi(levi.props.to + 24);
    yield* bot.go(gateX + 48 + bot.seat * 30, { tol: 12, max: 5 });
    yield* bot.sync();
  },
});

/**
 * Room 5 (Finale): Terminal Velocity.
 * Entry trapdoor splits Sun onto a y+4t TeamBlock(0, off: 'done') gantry (with SinkPad('fan') + LeviLauncher,
 * sealed by a solid right wall) and Moon into the y+11t pit below.
 * Moon holds exact:1 Button('bump') (at 4–7p) while another Moon rides Updraft('fan | done') into the Wall Bumper
 * (power 760) to launch across a 4.2t spike chasm onto the 3.8t-high Balcony Latch `done` (need 2 at 6–7p) + Exit Gate!
 * `done` locks Updraft & Bumper ON permanently and drops Sun's gantry so EVERYONE takes the victory flight!
 */
export const terminalVelocity = (): Room => ({
  lay(b, r) {
    const four = b.n >= 4, six = b.n >= 6;
    const DEPTH = 11, BAL_UP = 3.8;
    const DROP_W = 5.4, PAD_W = 1.8, LAUNCH_W = 1.4, WALL_W = 0.4;
    const FAN_X = DROP_W + PAD_W + LAUNCH_W + WALL_W; // 9.0t
    const FAN_W = 2.2, CHASM = 4.2, BAL_W = 3.2;

    b.flat(2.4);
    const x0 = b.x, y0 = b.y;
    const yGan = y0 + 4 * TILE, yBot = y0 + DEPTH * TILE, yBal = yBot - BAL_UP * TILE;
    b.mark(r('entry'));

    // Glances showing Gantry, Pit, Updraft, and 3.8t Balcony
    b.add(Glance, { x: x0, y: yGan, w: (FAN_X + FAN_W) * TILE });
    b.add(Glance, { x: x0, y: yBot, w: (FAN_X + FAN_W + CHASM + BAL_W) * TILE });
    b.add(Sign, { x: x0 + 0.6 * TILE, y: y0 - 2.5 * TILE, text: 'TERMINAL VELOCITY!' });
    b.add(Sign, { x: x0 + 1.4 * TILE, y: yGan - 2.2 * TILE, text: 'FORE! HEADS UP!' });
    b.add(Sign, { x: x0 + (FAN_X - 3.6) * TILE, y: yBot - 2.7 * TILE, text: four ? 'EXACTLY ONE -> LAUNCH!' : 'RIDE THE BLAST!' });

    // Surprise split trapdoor across [0..DROP_W]
    b.add(Arrival, { x: x0 + Math.round(0.35 * TILE), emits: r('split') });
    b.add(Mover, { x: x0, y: y0, w: DROP_W * TILE, h: 24, dx: -DROP_W * TILE, when: r('split'), stay: true, speed: 1400, slick: true, look: 'floor' });
    // Solid ceiling lip above SinkPad + Launcher on entry floor so nobody walks past the trapdoor
    b.block(DROP_W, 20, PAD_W + LAUNCH_W + WALL_W, 20);

    // --- SUN'S GANTRY (yGan = y0 + 4t) ---
    // [0..DROP_W]: TeamBlock(0, off: 'done') — Suns land here, Moons fall straight through to yBot!
    b.add(TeamBlock, { x: x0, y: yGan, w: DROP_W * TILE, h: 24, team: 0, off: r('done') });
    // [DROP_W .. DROP_W + PAD_W]: SinkPad('fan') with elevated spike tray (leaves 4.8t headroom underneath in Moon's pit!)
    placeLedgeSinkPad(b, x0 + DROP_W * TILE, yGan, PAD_W * TILE, r('fan'), { need: 1, depth: 60, linger: 1.0, sinkSpeed: 22, riseSpeed: 150, until: r('done') });
    b.mark(r('fan'), Math.round((DROP_W + PAD_W / 2) * TILE));
    // [DROP_W + PAD_W .. DROP_W + PAD_W + LAUNCH_W]: solid launcher shelf + LeviLauncher firing LEFT!
    b.block(DROP_W + PAD_W, -4.0, LAUNCH_W, 0.5);
    b.add(LeviLauncher, { x: x0 + (DROP_W + PAD_W + 0.1) * TILE, y: yGan, dir: -1, range: (DROP_W + PAD_W) * TILE, every: 3.1, phase: 0.5, speed: 185, lob: 380 });
    // Solid Right Gantry Wall [DROP_W + PAD_W + LAUNCH_W .. FAN_X], stopping at yBot - 4.9t (leaves 4.9t pit headroom!)
    b.block(DROP_W + PAD_W + LAUNCH_W, 0, WALL_W, DEPTH - 4.9);

    // --- MOON'S PIT (yBot = y0 + 11t) ---
    b.rise(-DEPTH).flat(FAN_X + FAN_W);

    // At 4–7p: exact:true need:1 Button('bump') in Moon's pit!
    if (four) {
      b.add(Button, { x: x0 + Math.round(5.4 * TILE), y: yBot, w: Math.round(1.9 * TILE), emits: r('bump'), need: 1, exact: true, linger: 0.75, until: r('done') });
      b.mark(r('bump'), Math.round(6.35 * TILE) - (FAN_X + FAN_W) * TILE);
    }

    // Updraft ('fan | done') + Wall-mounted Neon Bumper (generous arc clearing 4.2t spike chasm onto 3.8t Balcony!)
    b.add(Updraft, { x: x0 + FAN_X * TILE, y: yBot, w: FAN_W * TILE, h: 5.65 * TILE, when: `${r('fan')} | ${r('done')}`, speed: 340 });
    b.mark(r('updraft'), (FAN_X + FAN_W / 2) * TILE - (FAN_X + FAN_W) * TILE);
    b.add(Bumper, {
      x: x0 + FAN_X * TILE,
      y: yBot - 5.3 * TILE,
      r: 24,
      power: 800,
      when: four ? `${r('bump')} | ${r('done')}` : `${r('fan')} | ${r('done')}`,
      color: '#ff2ec4',
    });

    // 4.2t Spike Chasm
    b.spikes(CHASM);

    // 3.8t-high Balcony with Latch `done` (need 1 at 2–5p, need 2 at 6–7p) + Exit Gate!
    b.rise(BAL_UP).mark(r('balcony')).flat(0.9);
    b.add(Sign, { x: b.x - 0.6 * TILE, y: yBal - 2.7 * TILE, text: 'HIGH SCORE!' });
    const doneW = six ? 76 : 52;
    b.add(Button, { x: b.x, y: yBal, w: doneW, emits: r('done'), need: six ? 2 : 1, latch: true });
    b.mark(r('done'), doneW / 2).flatPx(doneW).flat(0.9);
    gate(b, r('done'), r('gate'), { stay: true });
    // Twin celebratory high-altitude "EXTRA BALL!" neon bumpers + low-G victory zone above the exit runway
    b.add(MoonZone, { x: b.x, y: yBal - 4.6 * TILE, w: 2.8 * TILE, h: 4.6 * TILE, gravity: 0.45, when: r('done') });
    b.add(Bumper, { x: b.x + 0.9 * TILE, y: yBal - 3.7 * TILE, r: 20, power: 660, color: '#00e5ff', when: r('done') });
    b.add(Bumper, { x: b.x + 2.1 * TILE, y: yBal - 3.7 * TILE, r: 20, power: 660, color: '#ffd43b', when: r('done') });
    b.flat(2.5);
  },
  *solve(bot, r) {
    const four = bot.n >= 4, six = bot.n >= 6;
    const x0 = bot.at(r('entry')), y0 = bot.floorAt(r('entry'));
    const yGan = y0 + 4 * TILE, yBot = y0 + 11 * TILE, yBal = yBot - 3.8 * TILE;
    const fanX = x0 + 10.1 * TILE, bumpX = x0 + 9.0 * TILE;
    const balX = bot.at(r('balcony')), doneX = bot.at(r('done')), gateX = bot.at(r('gate'));
    const sun = bot.p.team === 0, idx = teamIdx(bot);
    const padFan = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('fan'))!;
    const launcher = bot.w.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher && Math.abs(e.props.y - yGan) < 4)!;
    const done = () => bot.on(r('done'));
    const onBal = () => bot.b.cx >= balX - 4 && bot.b.bottom <= yBal + 12;

    const rideAndLaunch = function* (destX: number, waitReady: () => boolean): Script {
      while (!onBal()) {
        if (bot.b.cx < bumpX + 4 && !waitReady()) {
          const waitSpot = x0 + 8.1 * TILE;
          const d = waitSpot - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          yield;
          continue;
        }
        // Walk into Updraft column
        if (bot.b.cx < bumpX + 8) {
          bot.right = true;
          yield;
          continue;
        }
        // If Bumper already rocketed us rightward (vx > 320), hold right across the 4.2t spike chasm!
        if (bot.b.vx > 320 || bot.b.cx > x0 + 11.2 * TILE) {
          bot.right = true;
          yield;
          continue;
        }
        // Inside Updraft: float up to Bumper level (yBot - 4.75t .. yBot - 5.65t), then nudge LEFT for a clean side-hit!
        if (bot.b.bottom > yBot - 4.75 * TILE) {
          const d = (fanX + 12) - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        } else if (bot.b.bottom < yBot - 5.65 * TILE) {
          // Overshot above Bumper: drift slightly right so gravity drops us back to side-hit band!
          const d = (fanX + 22) - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        } else {
          bot.left = true;
        }
        yield;
      }
      yield* bot.go(destX, { tol: 8, max: 3 });
    };

    // Phase 1: Line up and step onto entry trapdoor [x0 .. x0 + 5.4t] (30px spacing > 28px width so nobody stacks!)
    yield* bot.lineUp(x0 - 24);
    const dropSpot = x0 + 0.65 * TILE + bot.seat * 30;
    while (!bot.on(r('split'))) {
      const d = dropSpot - bot.b.cx;
      if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      yield;
    }

    if (sun) {
      // Land on Sun's Gantry (yGan)
      yield* bot.until(() => bot.b.bottom >= yGan - 10 && bot.p.grounded);
      const jumpBall = () => launcher.balls.some((tb) => tb.x > bot.b.right - 8 && tb.x < bot.b.right + 56 && tb.y > bot.b.y - 20);

      if (idx === 0) {
        // Lead Sun: juggle SinkPad('fan') while hopping over LeviLauncher tennis balls until `done`!
        const safeX = x0 + 4.55 * TILE;
        const padCenter = x0 + 6.3 * TILE;
        let resting = false;
        while (!done()) {
          if (padFan.sunk > 0.48) resting = true;
          if (resting && padFan.sunk < 0.14) resting = false;
          const dest = resting ? safeX : padCenter;
          const d = dest - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (bot.p.grounded && (jumpBall() || (resting && bot.b.bottom > yGan + 2))) bot.jump = true;
          else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
      } else {
        // Extra Suns wait safely on TeamBlock(0) hopping over tennis balls until `done`!
        const waitX = x0 + 1.0 * TILE + (idx - 1) * 32;
        while (!done()) {
          const d = waitX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          if (bot.p.grounded && jumpBall()) bot.jump = true;
          else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
      }

      // `done` is latched! Walk left onto dissolved TeamBlock(0) to drop cleanly into Moon's Pit!
      while (bot.b.bottom < yBot - 12) {
        if (bot.b.cx > x0 + 4.4 * TILE) bot.left = true;
        yield;
      }
      yield* bot.until(() => bot.p.grounded);
      // Take the victory flight across the Updraft + Bumper (wait for clear airspace so nobody collides mid-flight!)
      const airClear = () => !bot.w.players.some((p) => p.slot !== bot.slot && p.body.cx > bumpX - 6 && p.body.cx < balX - 4 && p.slot < bot.slot);
      yield* rideAndLaunch(doneX + 12, airClear);
      yield* bot.sync();
      yield* bot.idle(bot.role * 0.08);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    // --- MOONS ---
    // Fall straight through TeamBlock(0) down to Moon's Pit (yBot)!
    yield* bot.until(() => bot.b.bottom >= yBot - 12 && bot.p.grounded);

    if (four && idx === 0) {
      // Back Moon (slot 1): stand ALONE on exact:1 Button('bump') until `done`, then take the victory flight!
      const bumpSpot = x0 + 6.35 * TILE;
      yield* bot.hold(bumpSpot, done);
      yield* bot.idle(0.15);
      const airClear = () => !bot.w.players.some((p) => p.slot !== bot.slot && p.body.cx > bumpX - 6 && p.body.cx < balX - 4 && p.slot < bot.slot);
      yield* rideAndLaunch(doneX + 12, airClear);
      yield* bot.sync();
      yield* bot.idle(bot.role * 0.08);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    // Flying Moon(s): wait off Button('bump') until fan & bump are live, then launch onto Balcony Latch `done`!
    const flyIdx = four ? idx - 1 : 0;
    const doneSpot = six ? doneX + (flyIdx === 0 ? 16 : -16) : doneX;
    const airClear = () => !bot.w.players.some((p) => p.slot !== bot.slot && p.body.cx > bumpX - 6 && p.body.cx < balX - 4 && p.slot < bot.slot);
    yield* rideAndLaunch(doneSpot, () => airClear() && ((bot.on(r('fan')) && (!four || bot.on(r('bump')))) || done()));
    while (!done()) {
      const d = doneSpot - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      yield;
    }
    // Stay on Balcony until everyone finishes the victory flight (never pull the PACK camera leash early!)
    yield* bot.sync();
    yield* bot.idle(bot.role * 0.08);
    yield* bot.go(gateX + 56, { through: true });
  },
});
