import type { Bot, Script } from '../bots/bot.ts';
import { PLAYER, TILE } from '../core/constants.ts';
import type { Team } from '../core/player.ts';
import { Ball, BLOW, flight } from '../entities/ball.ts';
import { Box } from '../entities/box.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { Ember } from '../entities/ember.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Gale } from '../entities/gale.ts';
import { Hat } from '../entities/hat.ts';
import { Hoop } from '../entities/hoop.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { TeamBlock } from '../entities/team-block.ts';
import { Updraft } from '../entities/updraft.ts';
import { crowd } from '../level/scale.ts';
import { button, gate } from './parts.ts';
import type { Room } from './room.ts';

const R = 22, RING = 104;
const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];
const teamSlots = (n: number, team: Team) =>
  Array.from({ length: n }, (_, i) => i).filter((s) => (s % 2) === team).reverse();

function placeSinkPad(
  b: Parameters<Room['lay']>[0],
  wPx: number,
  emits: string,
  o: { need?: number; depth?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const x = b.x, y = b.y, depth = o.depth ?? 80;
  b.add(SinkPad, { x, y, w: wPx, emits, depth, ...o });
  b.add(Spikes, { x: x + 2, y: y + depth, w: wPx - 4, off: o.until });
  b.block(0, -(depth + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/**
 * Ghost Mail ("Sun Wall Tailwind Throw"):
 * A Sun-Only Wall blocks Suns from stepping onto the 9.2t Sun-Only Bridge, while Moons fall straight through
 * the bridge! Power the Tailwind Gale (2p linger button; 3-7p hydraulic SinkPad), then Sun throws Moon straight
 * through the Sun Wall into the Tailwind mail-slot so Moon lands 10.2t out on the rescue latch.
 */
export const ghostMail = (): Room => ({
  lay(b, r) {
    const two = b.n === 2;
    const padNeed = Math.max(1, b.n - 2);
    const padW = two ? 56 : Math.max(64, padNeed * 32 + 12);

    b.uses('throw');
    b.flatPx(Math.max(48, crowd(b.n, 0.35)));
    const floor = b.y;
    b.sign('AIR MAIL', -0.4, 3.6);

    // 2p linger button or 3-7p hydraulic SinkPad powering the Tailwind Jetstream
    if (two) {
      b.mark(r('jet'), padW / 2);
      b.add(Button, { x: b.x, y: floor, w: padW, emits: r('jet'), need: 1, linger: 1.35, until: r('open') });
      b.flatPx(padW).flat(1.3);
    } else {
      b.mark(r('jet'), padW / 2);
      placeSinkPad(b, padW, r('jet'), {
        need: padNeed, depth: 96, sinkSpeed: 22, perRider: 3.5, riseSpeed: 160, linger: 1.0, until: r('open'),
      });
      b.flat(1.6);
    }

    const edge = b.x;
    b.mark(r('edge'));
    b.sign('FRAGILE!\nTHROW MOON', -2.7, 4.3);

    // Sun-Only Ceiling overhang (-1.95t..-2.15t, ghost to Moon) + Sun-Only Wall (0..-2.15t) + Solid Wall (4.4t..30t):
    // Suns are sealed below -1.95t and behind the Sun Wall; Moons pass cleanly through into the unsheltered Tailwind slot!
    const ceilW = 2.8;
    b.add(TeamBlock, { x: edge - ceilW * TILE, y: floor - 2.15 * TILE, w: ceilW * TILE + 24, h: 0.2 * TILE, team: 0, off: r('open') });
    b.add(TeamBlock, { x: edge, y: floor - 2.15 * TILE, w: 24, h: 2.15 * TILE, team: 0, off: r('open') });
    b.block(0, 30, 0.6, 30 - 4.4);
    // Playful upper mail-slot pinball post + celebratory neon bridge bumper once delivered!
    b.add(Bumper, { x: edge + 0.3 * TILE, y: floor - 4.7 * TILE, r: 18, power: 620, color: '#ffd43b' });
    b.add(Bumper, { x: edge + 4.6 * TILE, y: floor - 3.6 * TILE, r: 20, power: 700, color: '#ff2ec4', when: r('open') });

    // 9.2t Sun-Only Bridge (ghost to Moon!) + solid rescue bridge sliding out from far bank when `open` latches
    b.add(TeamBlock, { x: edge, y: floor, w: 9.2 * TILE, h: 28, team: 0 });
    b.add(Mover, { x: edge + 9.2 * TILE, y: floor, w: 9.2 * TILE, h: 22, dx: -9.2 * TILE, when: r('open'), stay: true, look: 'platform', speed: 620 });

    // Tailwind Gale through the open-air mail-slot across the 9.2t pit (starts past edge so waiting Moon isn't blown off!)
    b.add(Gale, {
      x: edge + 0.1 * TILE, y: floor - 6.4 * TILE, w: 10.1 * TILE, h: 6.4 * TILE,
      dir: 1, need: Infinity, push: 340, tint: '#7fd8ff', when: `${r('jet')} | ${r('open')}`,
    });

    b.gap(9.2).mark(r('far')).flat(0.4);
    b.sign('DELIVERED!', -0.1, 3.3);
    button(b, r('open'), 1, { latch: true, w: 64 }).flat(2.6).mark(r('out'));
  },
  *solve(bot, r) {
    const two = bot.n === 2;
    const edge = bot.at(r('edge')), farX = bot.at(r('far')), openX = bot.at(r('open')), outX = bot.at(r('out'));
    const floor = bot.floorAt(r('edge'));
    const open = () => bot.on(r('open'));
    const moons = teamSlots(bot.n, 1), suns = teamSlots(bot.n, 0);
    const flyerSlot = moons[0], throwerSlot = suns[0];
    const order = [flyerSlot, throwerSlot, ...Array.from({ length: bot.n }, (_, i) => i).reverse().filter((s) => s !== flyerSlot && s !== throwerSlot)];
    const flyer = bot.w.players[flyerSlot];
    const sPad = two ? null : bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('jet'))!;
    const bridge = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('open'))!.slab;
    const onFar = (p: typeof bot.p) => p.grounded && p.body.cx >= farX + 4;

    const stepOver = function* (targetX: number): Script {
      for (let t = 0; t < 240 && (Math.abs(targetX - bot.b.cx) > 4 || !bot.p.grounded); t++) {
        const d = targetX - bot.b.cx;
        if (Math.abs(d) > 4 && !(Math.abs(d) < 16 && Math.abs(bot.b.vx) > 95)) bot.steer(Math.sign(d));
        // Short tap hop only if sunk in SinkPad (never full-height jump onto the -2.15t Sun Ceiling!)
        if (bot.b.bottom > floor + 2 && Math.abs(targetX - bot.b.cx) > 10 && bot.p.grounded) bot.jump = true;
        yield;
      }
    };

    const lineStart = two ? bot.at(r('jet')) - 24 : Math.min(sPad!.props.x - 18, edge - 2.8 * TILE - 32);
    yield* bot.lineUp(lineStart, order);

    if (bot.slot === flyerSlot) {
      // Moon flyer: step right to edge - 22, wait to be grabbed & thrown straight through Sun Wall into Tailwind!
      yield* stepOver(edge - 22);
      yield* bot.until(() => bot.p.heldBy !== null || open());
      yield* bot.until(() => bot.p.heldBy === null || open());
      while (!onFar(bot.p) && !open()) { bot.right = true; yield; }
      while (!open()) {
        const d = openX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
    } else if (bot.slot === throwerSlot) {
      if (two) {
        // 2p: tap linger Button, grab Moon, sprint right up to Sun Wall and throw!
        yield* stepOver(bot.at(r('jet')));
        yield* bot.until(() => bot.on(r('jet')) && flyer.grounded && Math.abs(flyer.body.cx - (edge - 22)) < 12);
        yield* stepOver(edge - 48);
        bot.right = true; yield; yield* bot.idle(0.05);
        while (!bot.p.holding && !onFar(flyer) && !open()) yield* bot.press();
        while (bot.b.cx < edge - 18 && !open()) { bot.right = true; yield; }
        if (bot.p.holding) yield* bot.press();
        yield* bot.until(open);
      } else {
        // 3-7p: step past SinkPad, wait for pad crew to light jet, grab Moon & throw through Sun Wall!
        yield* stepOver(edge - 48);
        yield* bot.until(() => (bot.on(r('jet')) && flyer.grounded && Math.abs(flyer.body.cx - (edge - 22)) < 12) || open());
        if (!open()) {
          bot.right = true; yield; yield* bot.idle(0.05);
          while (!bot.p.holding && !onFar(flyer) && !open()) yield* bot.press();
          while (bot.b.cx < edge - 18 && !open()) { bot.right = true; yield; }
          if (bot.p.holding) yield* bot.press();
        }
        yield* bot.until(open);
      }
    } else {
      // 3-7p SinkPad crew: hold SinkPad until Moon lands on Far Bank & latches `open`!
      const pIdx = order.indexOf(bot.slot) - 2;
      const padNeed = Math.max(1, bot.n - 2);
      const mySpot = padNeed === 1 ? sPad!.pad.cx : sPad!.props.x + sPad!.width - 18 - (pIdx / (padNeed - 1)) * (sPad!.width - 36);
      yield* stepOver(mySpot);
      while (!open()) {
        const d = mySpot - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (sPad!.sunk > 0.55 && bot.p.grounded) bot.jump = true;
        else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        yield;
      }
    }

    // Rescue bridge is extending & Sun Wall is down: cross cleanly to `out`!
    if (bot.b.cx < farX + 4) {
      yield* bot.until(() => bridge.x <= edge + 6);
      yield* bot.idle(bot.role * 0.08);
    }
    yield* bot.go(outX, { through: true });
  },
});

/**
 * Air Sort ("Team Sky Mailrooms"):
 * Twin Updraft shafts with Sun Grate (West -> Moons only) and Moon Grate (East -> Suns only) lift the teams
 * to 5.6t sky mailrooms! Moons grab the Wind Hat and roll the heavy Beach Ball onto the 6.8t tee; Suns boop
 * Evil Levi onto the East lid button (need: Math.ceil(n/2) + 2) to open the Toothed Crusher Lid over the
 * 17.47t Hoop -> Ground Exit Gate!
 */
export const airSort = (): Room => {
  const SIZE = 52, HIGH = 64, HOOP_W = 130;
  const FAR = flight(BLOW, HIGH - SIZE / 2).dx;
  return {
    lay(b, r) {
      const moons = Math.floor(b.n / 2), suns = Math.ceil(b.n / 2);
      b.uses('hold');
      b.flatPx(Math.max(96, crowd(b.n, 0.6)));
      const x0 = b.x, floor = b.y, deckY = floor - 5.6 * TILE;

      // West Updraft (Moons only: blocked to Suns by Sun Grate!)
      b.add(Updraft, { x: x0 + 0.4 * TILE, y: floor, w: 1.8 * TILE, h: 7.4 * TILE, when: `!${r('in')}` });
      b.add(TeamBlock, { x: x0 + 0.2 * TILE, y: floor - 2.6 * TILE, w: 2.2 * TILE, h: 0.45 * TILE, team: 0 });
      b.mark(r('westShaft'), 1.3 * TILE);
      b.sign('MOON MAIL', 0.1, 4.3);

      // West Moon Deck (TeamBlock(1), 2.0t..7.8t at -5.6t): Wind Hat + Heavy Ball rolling to 6.8t tee
      b.add(TeamBlock, { x: x0 + 2.0 * TILE, y: deckY, w: 5.8 * TILE, h: 0.55 * TILE, team: 1 });
      const hatX = x0 + 3.4 * TILE, ballX = x0 + 5.2 * TILE, teeX = x0 + 6.8 * TILE;
      b.add(Hat, { x: hatX, y: deckY, kind: 'wind' });
      b.add(Ball, { x: ballX, y: deckY, size: SIZE, need: moons, tee: teeX });
      b.mark(r('hat'), hatX - x0);
      b.mark(r('ball'), ballX - x0);
      b.mark(r('tee'), teeX - x0);

      // East Updraft (Suns only: blocked to Moons by Moon Grate!)
      b.add(Updraft, { x: x0 + 8.6 * TILE, y: floor, w: 1.8 * TILE, h: 7.4 * TILE, when: `!${r('in')}` });
      b.add(TeamBlock, { x: x0 + 8.4 * TILE, y: floor - 2.6 * TILE, w: 2.2 * TILE, h: 0.45 * TILE, team: 1 });
      b.mark(r('eastShaft'), 9.5 * TILE);
      b.sign('SUN MAIL', 8.5, 4.3);

      // East Sun Deck (TeamBlock(0), 10.4t..15.6t at -5.6t): Evil Levi patrolling entirely inside Lid Button (need: suns + 2, linger: 0.65)
      b.add(TeamBlock, { x: x0 + 10.4 * TILE, y: deckY, w: 5.2 * TILE, h: 0.55 * TILE, team: 0 });
      b.sign('NO DOGS\nON SCALE!', 11.4, 7.6);
      const lidW = Math.round(4.8 * TILE);
      const lidX = x0 + Math.round(10.6 * TILE);
      b.add(Button, { x: lidX, y: deckY, w: lidW, emits: r('lid'), need: suns + 2, linger: 0.65, until: r('in') });
      b.mark(r('lid'), lidX - x0 + lidW / 2);
      b.add(EvilLevi, { x: x0 + 10.8 * TILE, to: x0 + 15.2 * TILE, y: deckY, speed: 66, lunge: true });

      // Hoop at 6.8t + FAR (~17.47t) with Toothed Crusher Lid!
      const hoopCx = teeX + FAR;
      b.sign('EXPRESS\nCHUTE!', 16.0, 9.5);
      b.add(Hoop, { x: hoopCx - HOOP_W / 2, y: deckY - HIGH, w: HOOP_W, emits: r('in'), board: 0 });
      b.add(Mover, {
        x: hoopCx - HOOP_W / 2 - 8, y: deckY - HIGH - 26, w: HOOP_W + 10, h: 14,
        dy: -150, when: `${r('lid')} | ${r('in')}`, look: 'gate', crush: true, speed: 560, returnSpeed: 420,
      });
      // Twin neon mail-chute bumpers pop on once the hoop scores for a celebratory dive off the sky decks!
      b.add(Bumper, { x: x0 + 6.2 * TILE, y: floor - 2.6 * TILE, r: 20, power: 660, color: '#ff2ec4', when: r('in') });
      b.add(Bumper, { x: x0 + 13.8 * TILE, y: floor - 2.6 * TILE, r: 20, power: 660, color: '#38c6c0', when: r('in') });

      b.flat(19.4);
      gate(b, r('in'), r('gate'), { stay: true }).flat(2.4).mark(r('out'));
    },
    *solve(bot, r) {
      const floor = bot.floorAt(r('westShaft')), deckY = floor - 5.6 * TILE;
      const westShaft = bot.at(r('westShaft')), eastShaft = bot.at(r('eastShaft'));
      const hatX = bot.at(r('hat')), teeX = bot.at(r('tee')), lidX = bot.at(r('lid')), outX = bot.at(r('out'));
      const won = () => bot.on(r('in'));
      const moons = teamSlots(bot.n, 1), suns = teamSlots(bot.n, 0);
      const isMoon = bot.p.team === 1;
      const onDeck = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - deckY) < 4;

      const ball = bot.w.entities.find((e): e is Ball => e instanceof Ball && Math.abs(e.props.tee! - teeX) < 2)!;
      const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && Math.abs(e.props.y - deckY) < 4)!;
      const lidBtn = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('lid'))!;

      // Line up Suns ahead of Moons comfortably left of West Updraft so nobody floats during lineUp!
      yield* bot.lineUp(westShaft - 68, [...suns, ...moons]);

      if (isMoon) {
        const mIdx = moons.indexOf(bot.slot);
        // Float up West Updraft onto West Moon Deck
        yield* bot.idle(mIdx * 0.14);
        while (!onDeck(bot.p) && !won()) {
          if (bot.b.bottom > deckY - 6) {
            const d = westShaft - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          } else {
            bot.right = true;
          }
          yield;
        }
        // Frontmost Moon grabs Wind Hat from either side within reach (never blocked by another Moon!)
        if (mIdx === 0) {
          while (bot.p.power !== 'wind' && !won()) {
            const d = hatX - bot.b.cx;
            if (Math.abs(d) > 22) bot.steer(Math.sign(d));
            else {
              const wantFace = d >= 0 ? 1 : -1;
              if (bot.p.facing !== wantFace) { bot.steer(wantFace); yield; continue; }
              yield* bot.press();
              yield* bot.idle(0.2);
            }
            yield;
          }
        } else {
          // Wait cleanly left of Wind Hat until frontmost Moon grabs Wind Hat
          const waitX = hatX - 38;
          while (bot.w.players[moons[0]].power !== 'wind' && !won()) {
            const d = waitX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
        }
        // All Moons lean continuously right behind the heavy Ball until it settles on the 6.8t tee!
        while (!ball.state.teed && !won()) {
          if (ball.skin.x - bot.b.right > -4) bot.right = true;
          else bot.left = true;
          yield;
        }
        // Wind-hat Moon aims from tee - 72; other Moons step cleanly behind Wind-hat Moon so they don't get gusted!
        if (mIdx === 0) {
          const aimX = teeX - 72;
          while (!won()) {
            const d = aimX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            else if (bot.p.facing < 0) { bot.right = true; yield; continue; }
            else {
              const clear = moons.every((s) => s === bot.slot || bot.w.players[s].body.right < bot.b.cx - 4);
              if (clear && ball.resting && bot.on(r('lid')) && bot.p.grounded) {
                yield* bot.press();
                yield* bot.idle(1.2);
              }
            }
            yield;
          }
        } else {
          // Stay safely inside West Moon Deck (well right of West Updraft!) behind Wind-hat Moon
          const safeX = hatX - 8 + (mIdx - 1) * 26;
          while (!won()) {
            const d = safeX - bot.b.cx;
            if (Math.abs(d) > 6) {
              bot.steer(Math.sign(d));
              // Hop cleanly over another Moon blocking our retreat (never using hopTo which hangs if pushed into Updraft!)
              if (d < -18 && bot.p.grounded && moons.some((s) => s !== bot.slot && Math.abs(bot.w.players[s].body.right - bot.b.x) < 12)) {
                bot.jump = true;
              } else if (!bot.p.grounded && bot.b.vy < 0 && bot.b.cx > hatX - 24) {
                bot.jump = true;
              }
            }
            yield;
          }
        }
      } else {
        // Suns: frontmost Sun (sIdx === 0) rides up East Updraft first and boops Evil Levi onto `lid`;
        // extra Suns hover safely at the top of East Updraft until Evil Levi is dazed, then glide straight onto `lid`!
        const sIdx = suns.indexOf(bot.slot);
        const isBooper = sIdx === 0;
        const padHalf = lidBtn.width / 2;
        const spot = lidX + (suns.length === 1 ? 0 : ((suns.length - 1) / 2 - sIdx) * 26);
        const deckLeft = eastShaft + 1.05 * TILE;

        yield* bot.idle(sIdx * 0.14);
        while (!onDeck(bot.p) && !won()) {
          if (bot.b.bottom > deckY - 6 || (!isBooper && levi.awake)) {
            const d = eastShaft - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          } else {
            bot.right = true;
          }
          yield;
        }
        while (!won()) {
          if (levi.awake) {
            const dist = Math.abs(levi.x - bot.b.cx);
            if (bot.p.grounded) {
              if (dist < 84) {
                bot.jump = true;
              } else {
                const restX = isBooper ? lidX : deckLeft + 14;
                const d = restX - bot.b.cx;
                if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              }
            } else {
              bot.jump = bot.b.vy < 0;
              const onPad = Math.abs(levi.x - lidX) < padHalf - 10;
              const aim = isBooper && onPad
                ? levi.x + levi.dir * 66 * (bot.b.vy < 0 ? 0.25 : 0.08)
                : (dist < 56 ? bot.b.cx + Math.sign(bot.b.cx - levi.x || -1) * 44 : (isBooper ? lidX : deckLeft + 14));
              const d = Math.max(deckLeft + 10, Math.min(lidX + padHalf - 10, aim)) - bot.b.cx;
              if (Math.abs(d) > 5 && !(Math.abs(d) < 26 && Math.sign(bot.b.vx) === Math.sign(d) && Math.abs(bot.b.vx) > 110)) {
                bot.steer(Math.sign(d));
              }
            }
          } else {
            const d = spot - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
      }

      // Hoop scored! Updrafts are OFF and Ground Exit Gate is open: drop off sky deck and head to `out`!
      while (bot.b.bottom < floor - 4) {
        bot.right = true;
        yield;
      }
      yield* bot.idle(0.15 + bot.role * 0.08);
      yield* bot.go(outX, { through: true });
    },
  };
};

/**
 * Return to Sender ("3-Shot Sky Wind Mailroom"):
 * Light Beach Ball + Updraft (always ON at 2p; SinkPad at 3-7p) + elevated (-2.6t) RC-Car Evil Levi Doghouse
 * with `fetch` latch (opens BOTH Hoop Lids!) + Sky Wind band (y: -8.8t..-2.8t) with Cyan Headwind (`head & !tail`)
 * and Gold Tailwind (`tail & !head`)!
 * Shot 1 (no wind) -> Doghouse `fetch`; Shot 2 (Gold) -> East Hoop (+13.7t); Shot 3 (Cyan) -> West Boomerang Hoop (-2.5t).
 */
export const returnToSender = (): Room => ({
  lay(b, r) {
    const two = b.n === 2;
    const fanNeed = two ? 0 : Math.ceil((b.n - 1) / 2);
    const windNeed = Math.max(1, b.n - 1 - fanNeed);
    const won = `${r('inEast')} & ${r('inWest')}`;
    const windW = Math.max(52, windNeed * 32 + 12);
    const fanW = Math.max(56, fanNeed * 32 + 12);

    b.flatPx(Math.max(88, crowd(b.n, 0.55)));
    const floor = b.y;
    b.sign('RETURN TO\nSENDER', -0.4, 3.6);

    // Control console: (at 3-7p) Updraft `SinkPad` (`fan`) FIRST, then Cyan Headwind (`head`), Gold Tailwind (`tail`), then `ball`!
    if (!two) {
      b.mark(r('fan'), fanW / 2);
      placeSinkPad(b, fanW, r('fan'), {
        need: fanNeed, depth: 84, sinkSpeed: 24, perRider: 5, riseSpeed: 150, linger: 0.85, until: won,
      });
      b.flat(Math.max(1.2, windNeed * 0.9 + 0.5));
    }

    b.mark(r('head'), windW / 2);
    b.add(Button, { x: b.x, y: floor, w: windW, emits: r('head'), need: windNeed, linger: 0.9, until: won });
    b.flatPx(windW).flat(0.5);

    b.mark(r('tail'), windW / 2);
    b.add(Button, { x: b.x, y: floor, w: windW, emits: r('tail'), need: windNeed, linger: 0.9, until: won });
    b.flatPx(windW).flat(1.7);

    const ballX = b.x;
    b.mark(r('ball')).add(Ball, { x: ballX, y: floor });

    // Updraft bends kicked ball skyward into Sky Wind band (or into the -2.6t Doghouse with no wind!)
    b.add(Updraft, { x: ballX + 2.0 * TILE, y: floor, w: 2.6 * TILE, h: 6.6 * TILE, when: two ? undefined : r('fan') });

    // Sky Wind band (y: -8.8t..-2.8t): Cyan Headwind & Gold Tailwind (cancel if both pressed!)
    b.add(Gale, {
      x: ballX - 5.2 * TILE, y: floor - 8.8 * TILE, w: 21.5 * TILE, h: 6.0 * TILE,
      dir: -1, need: Infinity, ballPush: 780, tint: '#66d9ff',
      when: `${r('head')} & !${r('tail')}`, off: won,
    });
    b.add(Gale, {
      x: ballX - 1.0 * TILE, y: floor - 8.8 * TILE, w: 18.0 * TILE, h: 6.0 * TILE,
      dir: 1, need: Infinity, ballPush: 750, tint: '#ffd43b',
      when: `${r('tail')} & !${r('head')}`, off: won,
    });

    // West Boomerang Hoop (-2.5t, board: 0) with Lid (`fetch | inWest`) + bank-shot neon bumper
    const westCx = ballX - 2.5 * TILE, westY = floor - 6.3 * TILE;
    b.sign('RETURN!', -3.5, 8.1);
    b.add(Hoop, { x: westCx - RING / 2, y: westY, w: RING, board: 0, emits: r('inWest'), floor });
    b.add(Mover, {
      x: westCx - RING / 2 - 8, y: westY - 26, w: RING + 10, h: 14,
      dy: -140, when: `${r('fetch')} | ${r('inWest')}`, look: 'gate', speed: 540, returnSpeed: 420,
    });
    b.add(Bumper, { x: westCx - RING / 2 - 34, y: westY - 36, r: 18, power: 620, color: '#66d9ff' });

    // Barrier Gate at +6.4t under the elevated (-2.6t) Doghouse (opens permanently when both Hoops score!)
    const dogY = floor - 2.6 * TILE;
    b.add(Mover, { x: ballX + 6.4 * TILE, y: floor - 2.6 * TILE, w: 32, h: 2.6 * TILE, dy: -2.6 * TILE + 6, when: won, stay: true, look: 'gate', speed: 380 });
    b.mark(r('barrier'), 6.8 * TILE);

    // Elevated (-2.6t) RC-Car Evil Levi Doghouse (6.4t..12.0t) with left lip + right backstop + `fetch` latch!
    b.sign('GOOD BOY\nMAILROOM', 7.2, 5.2);
    b.block(6.4, 2.6, 5.6, 0.45);
    b.block(6.4, 4.2, 0.4, 1.6);
    b.block(11.6, 4.2, 0.4, 1.6);
    const fetchW = 4.2 * TILE;
    const fetchX = ballX + 7.2 * TILE;
    // `boxes: true, need: 2`: awake RC-Car Evil Levi alone (weight 1) cannot latch it, but Ball + Levi triggers `fetch`!
    b.add(Button, { x: fetchX, y: dogY, w: fetchW, emits: r('fetch'), need: 2, boxes: true, latch: true });
    b.mark(r('fetch'), fetchX - ballX + fetchW / 2);
    b.add(EvilLevi, { x: ballX + 6.9 * TILE, to: ballX + 11.4 * TILE, y: dogY, rc: true, speed: 120, lunge: false });

    // East Hoop (+13.7t) with Lid (`fetch | inEast`) + bank-shot neon bumper
    const eastCx = ballX + 13.7 * TILE, eastY = floor - 4.5 * TILE;
    b.sign('OVERNIGHT!', 12.2, 6.8);
    b.add(Hoop, { x: eastCx - RING / 2, y: eastY, w: RING, board: 42, emits: r('inEast'), floor });
    b.add(Mover, {
      x: eastCx - RING / 2 - 8, y: eastY - 26, w: RING + 10, h: 14,
      dy: -140, when: `${r('fetch')} | ${r('inEast')}`, look: 'gate', speed: 540, returnSpeed: 420,
    });
    b.add(Bumper, { x: eastCx + RING / 2 + 24, y: eastY - 56, r: 18, power: 620, color: '#ffd43b' });

    b.flat(16.0);
    gate(b, won, r('gate'), { stay: true }).flat(2.4).mark(r('out'));
  },
  *solve(bot, r) {
    const two = bot.n === 2;
    const fanNeed = two ? 0 : Math.ceil((bot.n - 1) / 2);
    const windNeed = Math.max(1, bot.n - 1 - fanNeed);
    const ballX = bot.at(r('ball')), headX = bot.at(r('head')), tailX = bot.at(r('tail')), outX = bot.at(r('out'));
    const floor = bot.floorAt(r('ball'));
    const ball = bot.w.entities.find((e): e is Ball => e instanceof Ball && Math.abs(e.props.x - ballX) < 2)!;
    const fanPad = two ? null : bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('fan'))!;
    const headBtn = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('head'))!;
    const tailBtn = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('tail'))!;

    const fetched = () => bot.on(r('fetch'));
    const inEast = () => bot.on(r('inEast'));
    const inWest = () => bot.on(r('inWest'));
    const won = () => inEast() && inWest();
    const kickX = ballX - R - PLAYER.w / 2 - 6;
    const kicker = who(bot, 0);
    const kickerReady = () => kicker.grounded && Math.abs(kicker.body.cx - kickX) < 10 && Math.abs(kicker.body.vx) < 10 && ball.resting;

    const lineStart = two ? headBtn.props.x - 16 : fanPad!.props.x - 18;
    yield* bot.lineUp(lineStart);

    if (bot.role === 0) {
      // Kicker: walk cleanly to kickX (steer directly near ball so bot.go never tries to hop over the ball!)
      yield* bot.go(tailBtn.props.x + tailBtn.width + 8, { tol: 8, max: 4 });
      while (!won()) {
        const d = kickX - bot.b.cx;
        if (Math.abs(d) > 4) {
          if (!(Math.abs(d) < 16 && Math.abs(bot.b.vx) > 90)) bot.steer(Math.sign(d));
          yield;
          continue;
        }
        if (bot.p.facing < 0) { bot.right = true; yield; continue; }
        const fanOk = two || (fanPad!.have >= fanNeed && bot.on(r('fan')) && fanPad!.sunk < 0.42);
        const windOk = !fetched()
          ? !bot.on(r('head')) && !bot.on(r('tail'))
          : !inEast()
            ? bot.on(r('tail')) && !bot.on(r('head'))
            : bot.on(r('head')) && !bot.on(r('tail'));
        if (ball.resting && bot.p.grounded && Math.abs(bot.b.vx) < 6 && fanOk && windOk) {
          yield* bot.press();
          yield* bot.idle(1.8);
        }
        yield;
      }
      yield* bot.idle(0.3);
      yield* bot.go(outX, { through: true });
      return;
    }

    if (bot.role <= windNeed) {
      // Wind Operators (roles 1..windNeed): wait cleanly between `fan` and `head` for Shot 1, Gold `tail` for Shot 2, Cyan `head` for Shot 3!
      const wIdx = bot.role - 1;
      const slotOn = (cx: number, w: number) =>
        windNeed === 1 ? cx : cx + ((windNeed - 1) / 2 - wIdx) * Math.min(30, (w - 28) / Math.max(1, windNeed - 1));
      const waitX = headBtn.props.x - 20 - wIdx * 28;
      const tailSlot = slotOn(tailX, tailBtn.width);
      const headSlot = slotOn(headX, headBtn.width);
      yield* bot.go(waitX, { tol: 8, max: 4 });
      while (!won()) {
        const dest = !fetched() ? waitX : !inEast() ? tailSlot : headSlot;
        const under = bot.w.physics.groundUnder(bot.b);
        if (under?.owner && 'slot' in (under.owner as object)) {
          bot.steer(bot.b.cx >= under.cx ? 1 : -1);
          yield;
          continue;
        }
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      yield* bot.idle(0.25 + wIdx * 0.08);
      yield* bot.go(outX, { through: true });
      return;
    }

    // Updraft SinkPad crew (remaining `fanNeed` players, roles 1+windNeed .. n-1): wait safely LEFT of `fanPad`!
    const idx = bot.role - 1 - windNeed;
    const safeX = fanPad!.props.x - 22 - idx * 28;
    const padSlot = fanPad!.props.x + 16 + (fanNeed === 1 ? (fanPad!.width - 32) / 2 : ((fanNeed - 1 - idx) / (fanNeed - 1)) * (fanPad!.width - 32));
    const frontClear = () => Array.from({ length: 1 + windNeed }, (_, i) => who(bot, i)).every((p) => p.body.x > fanPad!.pad.right + 4);
    yield* bot.hold(safeX, () => frontClear() || won());
    let resting = false;
    while (!won()) {
      const under = bot.w.physics.groundUnder(bot.b);
      if (under?.owner && 'slot' in (under.owner as object)) {
        bot.steer(bot.b.cx >= under.cx ? 1 : -1);
        yield;
        continue;
      }
      if ((!ball.flying && fanPad!.sunk > 0.45) || fanPad!.sunk > 0.76) resting = true;
      if (resting && fanPad!.sunk < 0.12) resting = false;
      const wantOn = !resting && (kickerReady() || ball.flying);
      const dest = wantOn ? padSlot : safeX;
      const d = dest - bot.b.cx;
      if (Math.abs(d) > 5) bot.steer(Math.sign(d));
      if (!wantOn && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
      yield;
    }
    if (bot.b.bottom > floor + 2) yield* bot.hopTo(safeX);
    yield* bot.idle(0.25 + idx * 0.08);
    yield* bot.go(outX, { through: true });
  },
});

/**
 * Safety Net ("Trampoline Crate Hurdle Escort"):
 * A 12.4t Sun-Only Bridge with a Sun-Only Low Ceiling (-2.35t, ghost to Moon!) and 2 Spiked Moon Hurdles
 * (TeamBlock(1) from -1.65t to -4.2t topped with Spikes). Suns push the h:60 Trampoline Crate underneath
 * both hurdles while Moons pogo-bounce over the spikes back onto the moving trampoline to the Far Bank!
 */
export const safetyNet = (): Room => ({
  lay(b, r) {
    const suns = Math.ceil(b.n / 2);
    const crateW = 144, crateH = 60;

    b.flatPx(Math.max(72, crowd(b.n, 0.5)));
    const floor = b.y;
    b.sign('FRAGILE!\nBOUNCE OVER', -0.2, 3.6);
    b.mark(r('crate')).add(Box, { x: b.x, y: floor, w: crateW, h: crateH, need: suns, bouncy: true });
    b.flat(3.2).mark(r('edge'));
    const edge = b.x;

    // 12.4t Sun-Only Bridge (flush at y = floor for Box!) + Sun-Only Low Ceiling (-2.35t bottom, ghost to Moon!)
    b.add(TeamBlock, { x: edge, y: floor, w: 12.4 * TILE, h: 28, team: 0 });
    b.add(TeamBlock, { x: edge - 0.6 * TILE, y: floor - 2.85 * TILE, w: 13.6 * TILE, h: 0.5 * TILE, team: 0 });
    b.sign('HOLD THE NET!', 5.0, 5.2);

    // 2 Spiked Moon Hurdles (TeamBlock(1) at bottom -1.65t .. top -4.2t, topped with Spikes!)
    for (const [i, off] of [3.8, 8.0].entries()) {
      const hx = edge + off * TILE;
      b.add(TeamBlock, { x: hx, y: floor - 4.2 * TILE, w: 0.8 * TILE, h: 2.55 * TILE, team: 1 });
      b.add(Spikes, { x: hx, y: floor - 4.2 * TILE - 22, w: 0.8 * TILE });
      b.mark(r(`h${i}`), (off + 0.4) * TILE);
    }
    // Dramatic 3-bumper neon victory arch ignites across the dark bridge the instant Safe Landing latches!
    b.add(Bumper, { x: edge + 3.0 * TILE, y: floor - 3.6 * TILE, r: 19, power: 640, color: '#ff2ec4', when: r('open') });
    b.add(Bumper, { x: edge + 6.2 * TILE, y: floor - 4.0 * TILE, r: 19, power: 660, color: '#ffd43b', when: r('open') });
    b.add(Bumper, { x: edge + 9.4 * TILE, y: floor - 3.6 * TILE, r: 19, power: 640, color: '#38c6c0', when: r('open') });

    b.gap(12.4).mark(r('far')).flat(0.9);
    b.sign('SAFE LANDING!', -0.4, 3.4);
    button(b, r('open'), b.n + 1, { boxes: true, latch: true, w: 96 }).flat(0.8);
    gate(b, r('open'), r('gate'), { stay: true }).flat(2.4).mark(r('out'));
  },
  *solve(bot, r) {
    const crateStart = bot.at(r('crate')), farX = bot.at(r('far'));
    const h0 = bot.at(r('h0')), h1 = bot.at(r('h1')), outX = bot.at(r('out'));
    const floor = bot.floorAt(r('edge'));
    const crate = bot.w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
    const moons = teamSlots(bot.n, 1), suns = teamSlots(bot.n, 0);
    const isMoon = bot.p.team === 1;
    const open = () => bot.on(r('open'));
    const moonSafe = (p: typeof bot.p) => p.body.cx >= farX + 16 && p.body.bottom <= floor + 4;
    const onCrateOrAir = (p: typeof bot.p) => p.body.cx >= crate.x - 10 && p.body.bottom <= crate.y + 8;

    yield* bot.lineUp(crateStart - 52, [...moons, ...suns]);

    if (!isMoon) {
      // Suns: wait patiently behind crate without hopping onto it until ALL Moons are bouncing above the crate!
      const sIdx = suns.indexOf(bot.slot);
      const waitX = crateStart - 52 - sIdx * 30;
      while (!moons.every((s) => onCrateOrAir(bot.w.players[s])) && !open()) {
        const d = waitX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      while (!open()) {
        // Hold the 144px Trampoline Crate under Hurdle 1 / Hurdle 2 indexed by how many Moons are still left of `h - 10`,
        // sliding +28px right the instant each Moon vaults across the hurdle to catch them cleanly on the far side!
        const moonPlayers = moons.map((s) => bot.w.players[s]).filter((p) => !moonSafe(p));
        const blockedByH = [h0, h1].find((h) => moonPlayers.some((p) => p.body.cx < h - 10));
        const leftCount = blockedByH === undefined ? 0 : moonPlayers.filter((p) => p.body.cx < blockedByH - 10).length;
        const parkCx = blockedByH === undefined ? Infinity : blockedByH + (leftCount >= 3 ? -48 : leftCount === 2 ? -18 : 10);
        const holdAtH = blockedByH !== undefined && crate.cx >= parkCx;
        if (holdAtH) {
          if (bot.b.right > crate.x - 10) bot.left = true;
        } else {
          bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
        }
        yield;
      }
      yield* bot.idle(0.2 + sIdx * 0.08);
      yield* bot.go(outX, { through: true });
      return;
    }

    // Moons: hop onto the 144px Trampoline Crate in distinct 32px-separated lanes so Moons NEVER stack on each other's heads!
    const mIdx = moons.indexOf(bot.slot);
    const hurdles = [h0, h1];
    const slotOff = moons.length === 1 ? 0 : ((moons.length - 1) / 2 - mIdx) * 32;
    if (mIdx > 0) yield* bot.idle(mIdx * 0.2);

    // Step 1: Mount the Trampoline Crate with a full-height hop (holding jump while rising!)
    while (bot.b.bottom > crate.y + 4 && !moonSafe(bot.p)) {
      if (bot.p.grounded && bot.b.bottom === floor) {
        if (bot.b.cx < crate.x - 28) {
          bot.right = true;
        } else {
          bot.jump = true;
          bot.right = true;
        }
      } else {
        bot.jump = bot.b.vy < 0;
        const d = (crate.cx + slotOff) - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
      }
      yield;
    }

    // Step 2: Ride the automatic -940 trampoline bounces over both spiked Moon Hurdles, one Moon at a time in clean 32px lanes!
    let committing: number | null = null;
    let clearedIdx = 0;
    while (!moonSafe(bot.p)) {
      if (clearedIdx < hurdles.length && bot.b.cx > hurdles[clearedIdx] + 28) {
        clearedIdx++;
        committing = null;
      }
      if (clearedIdx >= hurdles.length && crate.cx >= farX - 2.2 * TILE) {
        bot.right = true;
        yield;
        continue;
      }
      const nextH: number | undefined = committing ?? (clearedIdx < hurdles.length && crate.cx > hurdles[clearedIdx] - 2.8 * TILE ? hurdles[clearedIdx] : undefined);
      let aim = crate.cx + slotOff;
      if (nextH !== undefined) {
        const leftPeers = moons.filter((s) => bot.w.players[s].body.cx <= nextH + 18);
        const leftCount = leftPeers.length;
        const leftRank = leftPeers.indexOf(bot.slot); // 0 = rightmost Moon still left of nextH!
        const parkCx = nextH + (leftCount >= 3 ? -48 : leftCount === 2 ? -18 : 10);
        if (committing === nextH) {
          aim = Math.max(nextH + 46, Math.min(crate.right - 12, nextH + 48 + (moons.length - 1 - mIdx) * 32));
        } else if (
          leftRank === 0 &&
          bot.b.bottom < floor - 4.2 * TILE - 12 &&
          bot.b.vy < -420 &&
          bot.b.cx >= nextH - 50 &&
          bot.b.vx >= -30 &&
          crate.cx >= parkCx - 8
        ) {
          committing = nextH;
          aim = nextH + 52;
        } else {
          // Non-overlapping 32px lanes safely clear of nextH - 30: -46, -78, -110!
          aim = Math.max(crate.x + 12, nextH - 46 - Math.max(0, leftRank) * 32);
        }
      }
      // Permanent ratchet: NEVER steer backward onto a spiked hurdle we already cleared!
      if (clearedIdx > 0 && committing === null) {
        const lastH = hurdles[clearedIdx - 1];
        aim = Math.max(aim, lastH + 46 + (moons.length - 1 - mIdx) * 30);
        aim = Math.min(aim, crate.right - 10);
      }
      // If we ever land on a fellow Moon's head mid-bounce, slide off immediately onto the trampoline!
      const under = bot.w.physics.groundUnder(bot.b);
      if (under?.owner && 'slot' in (under.owner as object)) {
        bot.steer(bot.b.cx >= under.cx ? 1 : -1);
        yield;
        continue;
      }
      const d = aim - bot.b.cx;
      if (nextH !== undefined && committing !== nextH && bot.b.cx < nextH && bot.b.cx + bot.b.vx * 0.14 > nextH - 40) {
        // Predictive air-brake: never overshoot past nextH - 40 into the left edge of the spikes!
        bot.left = true;
      } else if (Math.abs(d) > 4 && !(Math.abs(d) < 28 && Math.abs(bot.b.vx) > 120 && Math.sign(bot.b.vx) === Math.sign(d))) {
        bot.steer(Math.sign(d));
      }
      yield;
    }

    // Safely on Far Bank! Wait for Suns to latch `open`, then walk out!
    const waitFar = farX + 1.2 * TILE + mIdx * 28;
    while (!open()) {
      const d = waitFar - bot.b.cx;
      if (Math.abs(d) > 8) bot.steer(Math.sign(d));
      yield;
    }
    yield* bot.idle(0.2 + mIdx * 0.08);
    yield* bot.go(outX, { through: true });
  },
});

/**
 * Express Post ("Air-Mail Bomb Relay Finale"):
 * 2-3p: Grab the 3.0s Ember off the -2.2t shelf, throw the bomb carrier across the 7.6t pit catching the mid-pit
 * Tailwind (+3.4t, push: 240) + Floating Updraft (+4.8t) onto the +2.4t Sky Mailbox (`boom`)!
 * 4-7p: Double-throw air-mail bomb relay across 5.0t Pit 1 -> 2.0t Relay Island (3.6t anti-stack roof) -> 6.6t Pit 2
 * (mid-pit Tailwind + Floating Updraft powered by SinkPad(need: n - 3)) -> +2.4t Sky Mailbox -> exit!
 */
export const expressPost = (): Room => ({
  lay(b, r) {
    const relay = b.n >= 4;
    const padNeed = relay ? b.n - 3 : b.n === 3 ? 1 : 0;
    const padW = padNeed ? Math.max(58, padNeed * 32 + 16) : 0;

    b.uses('throw');
    b.flatPx(Math.max(48, crowd(b.n, 0.25)));
    const floor = b.y;

    if (padNeed) {
      b.mark(r('jet'), padW / 2);
      placeSinkPad(b, padW, r('jet'), {
        need: padNeed, depth: 96, sinkSpeed: 22, perRider: 3.5, riseSpeed: 160, linger: 1.0, until: r('boom'),
      });
      b.flat(1.9);
    } else {
      b.flat(3.0);
    }

    const edge1 = b.x;
    b.mark(r('edge1'));

    // One-way -2.2t shelf holding the 3.0s Ember on its left half, with safe standing room on its right half!
    // Right edge of shelf ends at edge1 - 1.8t (-72px) so dropping right lands cleanly on the floor at edge1 - 54!
    const shelfW = 2.4;
    const shelfDx = -4.2;
    b.sign('OVERNIGHT!\n3s FUSE', shelfDx, 4.1);
    b.block(shelfDx, 2.2, shelfW, 0.4, true);
    const bombX = edge1 + (shelfDx + 0.55) * TILE;
    const bombY = floor - 2.2 * TILE - 22;
    b.mark(r('bomb'), bombX - edge1);

    const windWhen = padNeed ? `${r('jet')} & !${r('boom')}` : `!${r('boom')}`;

    if (!relay) {
      // 2-3p: 7.6t Pit with mid-pit Tailwind (+3.4t, push: 240) + Floating Updraft (+4.8t) -> +2.4t Sky Mailbox
      b.add(Mover, { x: edge1 + 7.6 * TILE, y: floor, w: 7.6 * TILE, h: 22, dx: -7.6 * TILE, when: r('boom'), stay: true, look: 'platform', speed: 620 });
      b.add(Gale, {
        x: edge1 + 3.4 * TILE, y: floor - 6.8 * TILE, w: 5.2 * TILE, h: 6.4 * TILE,
        dir: 1, need: Infinity, push: 240, tint: '#7fd8ff', when: windWhen,
      });
      b.add(Updraft, {
        x: edge1 + 4.8 * TILE, y: floor - 0.8 * TILE, w: 2.4 * TILE, h: 5.8 * TILE,
        when: windWhen, speed: 340,
      });
      b.gap(7.6).mark(r('far'));

      // +2.4t Sky Mailbox one-way perch above solid far bank + roomy 1.4t drop-down gap before ground Exit Gate
      b.block(0, 2.4, 2.6, 0.45, true);
      b.sign('SPECIAL\nDELIVERY!', 0.2, 5.1);
      const goalX = b.x + 1.3 * TILE, goalY = floor - 2.4 * TILE;
      b.add(Ember, { x: bombX, y: bombY, fuse: 3.0, goalX, goalY, emits: r('boom') });
      b.mark(r('goal'), 1.3 * TILE);
      b.flat(4.0);
      gate(b, r('boom'), r('gate'), { stay: true }).flat(2.4).mark(r('out'));
      return;
    }

    // 4-7p: 5.0t Pit 1 -> 2.0t Relay Island (3.6t anti-stack roof) -> 6.6t Pit 2 -> +2.4t Sky Mailbox!
    b.add(Mover, { x: edge1 + 5.0 * TILE, y: floor, w: 5.0 * TILE, h: 22, dx: -5.0 * TILE, when: r('boom'), stay: true, look: 'platform', speed: 620 });
    b.gap(5.0).mark(r('island'));
    // 2.0t Relay Island with 3.6t anti-stack roof
    b.sign('RELAY HUB', -0.2, 5.4);
    b.block(0, 4.4, 2.0, 0.8);
    b.flat(2.0).mark(r('edge2'));
    const edge2 = b.x;

    // 6.6t Pit 2 with mid-pit Tailwind (+2.8t, push: 240) + Floating Updraft (+4.0t) powered by SinkPad(need: n - 3)
    b.add(Mover, { x: edge2 + 6.6 * TILE, y: floor, w: 6.6 * TILE, h: 22, dx: -6.6 * TILE, when: r('boom'), stay: true, look: 'platform', speed: 620 });
    b.add(Gale, {
      x: edge2 + 2.8 * TILE, y: floor - 6.8 * TILE, w: 4.8 * TILE, h: 6.4 * TILE,
      dir: 1, need: Infinity, push: 240, tint: '#7fd8ff', when: windWhen,
    });
    b.add(Updraft, {
      x: edge2 + 4.0 * TILE, y: floor - 0.8 * TILE, w: 2.4 * TILE, h: 5.8 * TILE,
      when: windWhen, speed: 340,
    });
    b.gap(6.6).mark(r('far'));

    // +2.4t Sky Mailbox one-way perch above solid far bank + roomy 1.4t drop-down gap before ground Exit Gate
    b.block(0, 2.4, 2.6, 0.45, true);
    b.sign('SPECIAL\nDELIVERY!', 0.2, 5.1);
    const goalX = b.x + 1.3 * TILE, goalY = floor - 2.4 * TILE;
    b.add(Ember, { x: bombX, y: bombY, fuse: 3.0, goalX, goalY, emits: r('boom') });
    b.mark(r('goal'), 1.3 * TILE);
    b.flat(4.0);
    gate(b, r('boom'), r('gate'), { stay: true }).flat(2.4).mark(r('out'));
  },
  *solve(bot, r) {
    const relay = bot.n >= 4;
    const padNeed = relay ? bot.n - 3 : bot.n === 3 ? 1 : 0;
    const edge1 = bot.at(r('edge1')), bombX = bot.at(r('bomb')), farX = bot.at(r('far')), goalX = bot.at(r('goal')), outX = bot.at(r('out'));
    const floor = bot.floorAt(r('edge1'));
    const boom = () => bot.on(r('boom'));
    const bomb = bot.w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === r('boom'))!;
    const sPad = padNeed ? bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('jet'))! : null;
    const bridges = bot.w.entities.filter((e): e is Mover => e instanceof Mover && e.props.when === r('boom') && Math.abs(e.props.y - floor) < 4);

    const stepOver = function* (targetX: number): Script {
      for (let t = 0; t < 240 && (Math.abs(targetX - bot.b.cx) > 4 || !bot.p.grounded); t++) {
        const d = targetX - bot.b.cx;
        if (Math.abs(d) > 4 && !(Math.abs(d) < 16 && Math.abs(bot.b.vx) > 95)) bot.steer(Math.sign(d));
        // Short tap hop only if sunk in SinkPad (never full-height jump onto the -2.15t Sun Ceiling!)
        if (bot.b.bottom > floor + 2 && Math.abs(targetX - bot.b.cx) > 10 && bot.p.grounded) bot.jump = true;
        yield;
      }
    };

    const startLine = sPad ? sPad.props.x - 16 : edge1 - 80;
    yield* bot.lineUp(startLine);

    if (!relay) {
      // 2-3p: Thrower (role 1) grabs the Ember off the -2.2t shelf and hands it to Carrier (role 0) at edge1 - 24!
      // Passing gives Carrier a FRESH 3.0s fuse + 0.5s pass immunity so Thrower immediately grabs & throws Carrier!
      const carrier = who(bot, 0);
      if (bot.role === 0) {
        yield* stepOver(edge1 - 24);
        while (bot.p.heldBy === null && !boom()) {
          const d = (edge1 - 24) - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.until(() => bot.p.heldBy === null || boom());
        while (!boom()) {
          const d = goalX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
      } else if (bot.role === 1) {
        if (padNeed) yield* bot.until(() => bot.on(r('jet')) || boom());
        // Hop up onto -2.2t shelf to grab the Ember!
        while (bomb.by === null && !boom()) {
          if (bot.p.grounded && Math.abs(bot.b.cx - bombX) > 12) {
            bot.steer(Math.sign(bombX - bot.b.cx));
          } else if (bot.p.grounded && bot.b.bottom > floor - 2.0 * TILE) {
            bot.jump = true;
          } else if (!bot.p.grounded) {
            bot.jump = bot.b.vy < 0;
            const d = bombX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
        // Wait until Carrier has cleanly crossed to edge1 - 24, then drop LEFT of Carrier, pass & throw!
        yield* bot.until(() => carrier.body.cx >= edge1 - 38 || boom());
        while (bot.b.bottom < floor - 4 && !boom()) {
          const d = (edge1 - 68) - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        yield* stepOver(edge1 - 50);
        while (bomb.by !== carrier.slot && !boom()) {
          const d = (carrier.body.cx - 20) - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          yield;
        }
        if (!boom()) {
          bot.right = true; yield;
          while (!bot.p.holding && !boom()) {
            if (carrier.body.cx - bot.b.cx > 28) bot.right = true;
            yield* bot.press();
          }
          while (bot.b.cx < edge1 - 10 && !boom()) { bot.right = true; yield; }
          if (bot.p.holding) yield* bot.press();
        }
        yield* bot.until(boom);
      } else {
        // 3p role 2: hold SinkPad until `boom`!
        const mySpot = sPad!.pad.cx;
        yield* stepOver(mySpot);
        while (!boom()) {
          const d = mySpot - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          // Single-tick short hop only so Pad Holders never jump up onto the -2.2t Ember shelf!
          if (sPad!.sunk > 0.55 && bot.p.grounded) bot.jump = true;
          yield;
        }
      }
    } else {
      // 4-7p Double-Throw Relay:
      // role 0 = Receiver (thrown across Pit 1 FIRST onto Relay Island, catches bomb from Courier, thrown across Pit 2 to Sky Mailbox!)
      // role 1 = Thrower 1 (throws Receiver across Pit 1, grabs Ember off -2.2t shelf, passes to Courier & throws Courier across Pit 1!)
      // role 2 = Courier (waits left of SinkPad until Receiver lands, steps to edge1 - 24, receives fresh 3.0s bomb & flies to Relay Island, passes & throws Receiver!)
      // roles 3..n-1 = Pad Holders (wait left of SinkPad, step onto SinkPad(need: n - 3) once bomb is picked up!)
      const islandX = bot.at(r('island')), edge2 = bot.at(r('edge2'));
      const receiver = who(bot, 0), courier = who(bot, 2);
      const onIsland = (p: typeof bot.p) => p.grounded && p.body.cx >= islandX + 6 && p.body.cx <= edge2 - 4;

      if (bot.role === 0) {
        // Receiver: get thrown across Pit 1 first, wait at edge2 - 18 on Relay Island!
        yield* stepOver(edge1 - 24);
        while (bot.p.heldBy === null && !boom()) {
          const d = (edge1 - 24) - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.until(() => bot.p.heldBy === null || boom());
        while (!onIsland(bot.p) && !boom()) {
          const d = (edge2 - 18) - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        while (bot.p.heldBy === null && !boom()) {
          const d = (edge2 - 18) - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.until(() => bot.p.heldBy === null || boom());
        while (!boom()) {
          const d = goalX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
      } else if (bot.role === 1) {
        // Thrower 1: wait until Receiver crosses SinkPad first (so they can NEVER swap order!),
        // then throw Receiver across Pit 1, immediately hop UP onto the -2.2t shelf (clearing floor for Courier!),
        // wait until Courier reaches edge1 - 24, grab Ember, drop left of Courier, pass & throw Courier!
        yield* bot.until(() => receiver.body.cx > sPad!.props.x + sPad!.width + 8 || onIsland(receiver) || boom());
        yield* stepOver(edge1 - 50);
        yield* bot.until(() => (receiver.grounded && receiver.body.cx >= edge1 - 36 && receiver.body.cx <= edge1 - 8) || onIsland(receiver) || boom());
        if (!onIsland(receiver) && !boom()) {
          bot.right = true; yield; yield* bot.idle(0.04);
          while (!bot.p.holding && !onIsland(receiver) && !boom()) {
            if (receiver.body.cx - bot.b.cx > 28) bot.right = true;
            yield* bot.press();
          }
          while (bot.b.cx < edge1 - 12 && !boom()) { bot.right = true; yield; }
          if (bot.p.holding) yield* bot.press();
        }
        // Hop up onto the right half of the one-way -2.2t shelf (bombX + 54 > 32px pickup radius so fuse stays unlit!)
        const shelfWaitX = bombX + 54;
        while ((bot.b.bottom > floor - 2.0 * TILE || !bot.p.grounded) && !boom()) {
          if (bot.p.grounded) {
            if (Math.abs(bot.b.cx - shelfWaitX) > 16) bot.steer(Math.sign(shelfWaitX - bot.b.cx));
            else bot.jump = true;
          } else {
            bot.jump = bot.b.vy < 0;
            const d = shelfWaitX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          }
          yield;
        }
        // Wait up on the shelf until Receiver is on Relay Island AND Courier is positioned cleanly underneath at edge1 - 24!
        while (!(onIsland(receiver) && courier.grounded && courier.body.cx >= edge1 - 36 && courier.body.cx <= edge1 - 8) && !boom()) {
          const d = shelfWaitX - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          yield;
        }
        // Touch Ember right here on the shelf!
        while (bomb.by === null && !boom()) {
          bot.steer(Math.sign(bombX - bot.b.cx));
          yield;
        }
        // Drop cleanly off the right edge of the shelf (edge1 - 72) onto solid floor at edge1 - 54 (LEFT of Courier!), pass & throw!
        while (bot.b.bottom < floor - 4 && !boom()) {
          const d = (edge1 - 54) - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          yield;
        }
        yield* stepOver(edge1 - 50);
        while (bomb.by !== courier.slot && !onIsland(courier) && !boom()) {
          const d = (courier.body.cx - 20) - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          yield;
        }
        if (!onIsland(courier) && !boom()) {
          bot.right = true; yield;
          while (!bot.p.holding && !onIsland(courier) && !boom()) {
            if (courier.body.cx - bot.b.cx > 28) bot.right = true;
            yield* bot.press();
          }
          while (bot.b.cx < edge1 - 12 && !boom()) { bot.right = true; yield; }
          if (bot.p.holding) yield* bot.press();
        }
        yield* bot.until(boom);
      } else if (bot.role === 2) {
        // Wait until Receiver is on Relay Island AND Thrower 1 has hopped up onto the -2.2t shelf, then step to edge1 - 24!
        const thrower1 = who(bot, 1);
        yield* stepOver(sPad!.props.x - 18);
        yield* bot.until(() => (onIsland(receiver) && thrower1.body.bottom <= floor - 2.0 * TILE) || boom());
        yield* stepOver(edge1 - 24);
        while (bot.p.heldBy === null && !boom()) {
          const d = (edge1 - 24) - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.until(() => bot.p.heldBy === null || boom());
        while (!onIsland(bot.p) && !boom()) {
          const d = (islandX + 26) - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        // Wait for bomb to pass to Receiver (fresh 3.0s fuse!) and SinkPad to light Pit 2's Tailwind + Updraft!
        while ((bomb.by !== receiver.slot || !bot.on(r('jet'))) && !boom()) {
          const d = (edge2 - 42) - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          yield;
        }
        // Grab Receiver and throw them across Pit 2 into Tailwind + Updraft!
        if (!boom()) {
          bot.right = true; yield;
          while (!bot.p.holding && !boom()) yield* bot.press();
          while (bot.b.cx < edge2 - 12 && !boom()) { bot.right = true; yield; }
          if (bot.p.holding) yield* bot.press();
        }
        yield* bot.until(boom);
      } else {
        // Pad Holders (roles 3..n-1): wait beside SinkPad until Courier is ALREADY flying past edge1 (impossible to steal bomb!), then hold SinkPad!
        const pIdx = bot.role - 3;
        const mySpot = padNeed === 1 ? sPad!.pad.cx : sPad!.props.x + sPad!.width - 20 - (pIdx / (padNeed - 1)) * (sPad!.width - 40);
        const waitX = sPad!.props.x - 42 - pIdx * 30;
        yield* stepOver(waitX);
        yield* bot.until(() => courier.body.cx > edge1 + 10 || bomb.by === receiver.slot || boom());
        yield* stepOver(mySpot);
        while (!boom()) {
          const d = mySpot - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          // Single-tick short hop only so Pad Holders never jump up onto the -2.2t Ember shelf!
          if (sPad!.sunk > 0.55 && bot.p.grounded) bot.jump = true;
          yield;
        }
      }
    }

    // Boom! Rescue bridges extend and Exit Gate opens: drop off Sky Mailbox / cross bridges to `out`!
    if (bot.b.cx < farX + 4) {
      yield* bot.until(() => bridges.every((m) => m.slab.x <= m.props.x + m.props.dx! + 6));
      yield* bot.idle(bot.role * 0.08);
    }
    yield* bot.go(outX, { through: true });
  },
});
