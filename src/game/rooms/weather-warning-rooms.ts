import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { FlipBlock, Flipper } from '../entities/flip.ts';
import { Gale } from '../entities/gale.ts';
import { Ice } from '../entities/ice.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import { Watcher } from '../entities/watcher.ts';
import { crowd } from '../level/scale.ts';
import { bridge, button, gate } from './parts.ts';
import type { Room } from './room.ts';

const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/**
 * Drop Anchor ("Two-Team Leapfrog"):
 * Always-on Updraft Shaft 1 (`a1` bottom button, need: floor(n/2)) opens Crusher Shutter 1 so Team B rides the
 * High Teal Jetstream across the 3.6t spike chasm and Anvil-Drops into always-on Updraft Shaft 2 (`a2` bottom
 * button, need: ceil(n/2)) on Mid Island (-4.2t). That lifts Crusher Shutter 2 so Team A leaps from Shaft 1 ->
 * Shaft 2 -> High Penthouse (-6.4t) and Stone Anvil-Drops onto `done` before the penthouse spikes, extending
 * permanent bridges and opening the drop chute exit!
 */
export const dropAnchor = (): Room => {
  const n1Of = (n: number) => Math.floor(n / 2);
  const n2Of = (n: number) => n - n1Of(n);
  return {
    lay(b, r) {
      b.uses('stone');
      const n1 = n1Of(b.n), n2 = n2Of(b.n);
      const w1 = Math.max(Math.round(2.6 * TILE), n1 * 34 + 24);
      const w2 = Math.max(Math.round(2.8 * TILE), n2 * 34 + 24);

      b.flatPx(crowd(b.n, 0.35)).mark(r('start'));
      const floor = b.y;
      b.sign('GALE WARNING!\nHOLD ACTION', -0.6, 3.6);

      // Always-on Updraft Shaft 1 + bottom Stone anchor button `a1`
      const s1X = b.x;
      b.add(Updraft, { x: s1X, y: floor, w: w1, h: 9.2 * TILE });
      b.add(Button, { x: s1X + 4, y: floor, w: w1 - 8, emits: r('a1'), need: n1, linger: 0.45, until: r('done') });
      b.mark(r('a1'), w1 / 2);
      b.flatPx(w1);

      // Chasm 1 (3.6t spikes) + permanent -4.2t exit bridge when `done` latches
      const c1X = b.x;
      b.add(Mover, { x: c1X + 3.6 * TILE, y: floor - 4.2 * TILE, w: 3.6 * TILE, h: 20, dx: -3.6 * TILE, when: r('done'), stay: true, look: 'platform', speed: 520 });
      b.spikes(3.6);

      // Mid Island (-4.2t): Crusher Shutter 1 (`a1 | a2 | done`) + always-on Updraft Shaft 2 (`a2` bottom button)
      const midX = b.x;
      const midY = floor - 4.2 * TILE;
      const shut1W = 28, shut1H = Math.round(5.4 * TILE);
      b.block(0, 30, shut1W / TILE, 30 - 9.6);
      b.add(Mover, {
        x: midX, y: midY - shut1H, w: shut1W, h: shut1H, dy: -shut1H + 4,
        when: `${r('a1')} | ${r('a2')} | ${r('done')}`, crush: true, look: 'gate', speed: 460, returnSpeed: 320,
      });
      b.mark(r('shutter1'), shut1W / 2);

      const s2X = midX + shut1W;
      b.sign('DROP ANCHOR!', 0.7, 6.2);
      b.add(Updraft, { x: s2X, y: midY, w: w2, h: 6.8 * TILE });
      b.add(Button, { x: s2X + 4, y: midY, w: w2 - 8, emits: r('a2'), need: n2, linger: 0.45, until: r('done') });
      b.mark(r('a2'), shut1W + w2 / 2);

      // Solid Mid Island column down to floor
      b.rise(4.2).flatPx(shut1W + w2).rise(-4.2);

      // Chasm 2 (3.6t spikes) + permanent -6.4t sky bridge when `done` latches
      const c2X = b.x;
      b.add(Mover, { x: c2X + 3.6 * TILE, y: floor - 6.4 * TILE, w: 3.6 * TILE, h: 20, dx: -3.6 * TILE, when: r('done'), stay: true, look: 'platform', speed: 520 });
      b.spikes(3.6);

      // High Penthouse (-6.4t): Crusher Shutter 2 (`a2 | done`) + `done` latch before retracting spikes + Drop Chute
      const penX = b.x;
      const penY = floor - 6.4 * TILE;
      const shut2W = 28, shut2H = Math.round(4.4 * TILE);
      b.block(0, 30, shut2W / TILE, 30 - 10.8);
      b.add(Mover, {
        x: penX, y: penY - shut2H, w: shut2W, h: shut2H, dy: -shut2H + 4,
        when: `${r('a2')} | ${r('done')}`, crush: true, look: 'gate', speed: 460, returnSpeed: 320,
      });
      b.mark(r('shutter2'), shut2W / 2);

      const doneX = penX + shut2W + Math.round(0.4 * TILE);
      const doneW = Math.round(2.0 * TILE);
      b.sign('CALM BUTTON!', 0.8, 8.8);
      b.add(Button, { x: doneX, y: penY, w: doneW, emits: r('done'), need: 1, latch: true });
      b.mark(r('done'), doneX - penX + doneW / 2);
      const spkX = doneX + doneW + Math.round(0.2 * TILE);
      b.add(Spikes, { x: spkX, y: penY - 22, w: 2.0 * TILE, off: r('done') });

      const penW = shut2W + Math.round(5.2 * TILE);
      b.rise(6.4).flatPx(penW).rise(-6.4);

      // High Teal Jetstream spanning Shaft 1 -> High Penthouse (-11.0t .. -5.4t)
      const jetEnd = penX + penW;
      b.add(Gale, {
        x: s1X, y: floor - 11.0 * TILE, w: jetEnd - s1X, h: 5.6 * TILE,
        dir: 1, need: Infinity, push: 230, tint: '#38c6c0', off: r('done'),
      });

      // Drop Chute right of High Penthouse back down to floor + slick storm-ice runway out!
      b.block(2.6, 12.0, 0.6, 9.0); // Backstop wall so nobody overshoots the chute
      b.add(Ice, { x: b.x + Math.round(0.4 * TILE), y: floor, w: Math.round(2.4 * TILE) });
      b.flat(3.6).mark(r('out'), -24);
    },
    *solve(bot, r) {
      const n1 = n1Of(bot.n), n2 = n2Of(bot.n);
      const startX = bot.at(r('start')), a1Cx = bot.at(r('a1')), a2Cx = bot.at(r('a2'));
      const doneCx = bot.at(r('done')), outX = bot.at(r('out'));
      const floor = bot.floorAt(r('start')), midY = floor - 4.2 * TILE, penY = floor - 6.4 * TILE;
      const btnA1 = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('a1'))!;
      const btnA2 = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('a2'))!;
      const shut1 = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === `${r('a1')} | ${r('a2')} | ${r('done')}`)!.slab;
      const shut2 = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === `${r('a2')} | ${r('done')}`)!.slab;
      const done = () => bot.on(r('done'));
      const slotIn = (btn: Button, idx: number, count: number) =>
        btn.props.x + 18 + (count === 1 ? (btn.width - 36) / 2 : (idx / (count - 1)) * (btn.width - 36));
      const anchoredOnA2 = () => Array.from({ length: n2 }, (_, i) => who(bot, n1 + i))
        .every((p) => p.stone && p.grounded && Math.abs(p.body.bottom - midY) < 4 && p.body.cx >= btnA2.props.x && p.body.cx <= btnA2.props.x + btnA2.width);

      yield* bot.lineUp(startX - 18);

      if (bot.role < n1) {
        // Team A (front n1): anchor Shaft 1 (`a1`) in Stone -> once Team B anchors `a2`, sail through Shaft 2 & Anvil-Drop onto `done`!
        const aIdx = bot.role;
        const myA1 = slotIn(btnA1, n1 - 1 - aIdx, n1);
        while (Math.abs(bot.b.cx - myA1) > 8 && !done()) {
          bot.steer(Math.sign(myA1 - bot.b.cx));
          yield;
        }
        // Anvil-Drop onto a1 and hold Stone until Team B locks a2 + Shutter 2 lifts!
        while (!(bot.on(r('a2')) && anchoredOnA2() && shut2.bottom <= penY - 3.6 * TILE) && !done()) {
          bot.action = true;
          yield;
        }
        // Release Stone! Role 0 flies straight to High Penthouse and Anvil-Drops onto `done`; others stagger slightly behind.
        yield* bot.idle(aIdx * 0.45);
        while (!done()) {
          if (bot.b.cx >= doneCx - 22 && bot.b.cx <= doneCx + 28) {
            bot.action = true;
          } else if (bot.b.cx < btnA1.props.x + btnA1.width + 6) {
            // Rise in Shaft 1 before sailing right (fight Jetstream so we don't blow out early!)
            if (bot.b.bottom > floor - 7.8 * TILE) {
              if (bot.b.cx > a1Cx - 12) bot.left = true;
              else if (bot.b.cx < a1Cx - 22) bot.right = true;
            } else {
              bot.right = true;
            }
          } else if (bot.b.cx < btnA2.props.x + btnA2.width + 8) {
            // Rise in Shaft 2 to launch height (-9.8t) before sailing across Chasm 2!
            if (bot.b.bottom > floor - 9.8 * TILE) {
              if (bot.b.cx > a2Cx - 14) bot.left = true;
              else if (bot.b.cx < a2Cx - 24) bot.right = true;
            } else {
              bot.right = true;
            }
          } else if (bot.b.cx < doneCx - 22) {
            bot.right = true;
          } else {
            bot.action = true;
          }
          yield;
        }
      } else {
        // Team B (rear n2): wait for `a1` + Shutter 1 lifted -> ride Shaft 1 -> Anvil-Drop onto `a2` in Shaft 2 -> hold until `done`!
        const bIdx = bot.role - n1;
        const myA2 = slotIn(btnA2, n2 - 1 - bIdx, n2);
        const holdX = startX - 24 - bIdx * 30;
        yield* bot.hold(holdX, () => (bot.on(r('a1')) && shut1.bottom <= midY - 4.4 * TILE) || done());
        yield* bot.idle(bIdx * 0.25);
        let anchored = false;
        while (!done()) {
          if (anchored) {
            bot.action = true;
            yield;
            continue;
          }
          if (bot.b.cx >= myA2 - 14 && bot.b.cx <= myA2 + 24 && bot.b.bottom <= midY + 4) {
            bot.action = true;
            if (bot.p.grounded && Math.abs(bot.b.bottom - midY) < 4) anchored = true;
          } else if (bot.b.cx < btnA1.props.x + btnA1.width + 6) {
            if (bot.b.bottom > floor - 7.8 * TILE) {
              if (bot.b.cx >= btnA1.props.x - 44 && bot.b.cx < btnA1.props.x + 24 && (bot.p.grounded || (bot.b.vy < 0 && bot.b.bottom > floor - 72))) bot.jump = true;
              if (bot.b.cx > a1Cx - 12) bot.left = true;
              else if (bot.b.cx < a1Cx - 22) bot.right = true;
            } else {
              bot.right = true;
            }
          } else if (bot.b.cx < myA2 - 14) {
            bot.right = true;
          } else {
            bot.left = true;
          }
          yield;
        }
      }

      // `done` is latched! Storm is OFF, bridges extended: float up any shaft and walk down the Drop Chute to `out`!
      yield* bot.idle(0.35 + bot.role * 0.14);
      while (bot.b.cx < outX) {
        if (bot.b.cx < btnA1.props.x + btnA1.width && bot.b.bottom > midY + 4) {
          const d = a1Cx - bot.b.cx;
          if (Math.abs(d) > 10) bot.steer(Math.sign(d));
        } else if (bot.b.cx >= btnA2.props.x - 10 && bot.b.cx <= btnA2.props.x + btnA2.width + 8 && bot.b.bottom > penY + 4) {
          const d = a2Cx - bot.b.cx;
          if (Math.abs(d) > 10) bot.steer(Math.sign(d));
        } else {
          bot.right = true;
        }
        yield;
      }
      yield* bot.go(outX + 20, { through: true });
    },
  };
};

/**
 * Wind Vane ("Two-Way Sky Flip"):
 * A solid 3.6t-headroom roof (top = -4.0t High Penthouse) covers the Flipper bay (need: 1, strictly left of
 * Launch Strip) and 4–7p `hold` pad (need: n - 3). Flip Teal to super-jump right across the 5.2t Chasm onto
 * Mid Loft Tier 1 (-1.2t) and Stone-brake before spikes; then flip Pink to hop up to Return Perch (-2.6t) and
 * super-jump LEFT across the 5.2t Sky Gap back onto High Penthouse (`open` latch behind 4–7p Crusher Shutter).
 */
export const windVane = (): Room => {
  const flyersOf = (n: number) => (n >= 4 ? 2 : 1);
  const holdOf = (n: number) => (n >= 4 ? n - 3 : 0);
  return {
    lay(b, r) {
      b.uses('stone');
      const two = b.n >= 4;
      const flyers = flyersOf(b.n), holdNeed = holdOf(b.n);
      const holdW = two ? Math.max(56, holdNeed * 34 + 12) : 0;
      const roofW = two ? Math.max(6.8, 3.0 + holdW / TILE + 2.0) : 5.0;

      b.flatPx(crowd(b.n, 0.25)).mark(r('start'));
      const x0 = b.x, floor = b.y;
      const pentY = floor - 4.0 * TILE;

      // Solid left backstop wall above High Penthouse (-4.0t..-10.5t)
      b.block(0, 10.5, 0.5, 6.5);
      // Solid 3.6t-headroom roof (slab from -4.0t to -3.6t, top = High Penthouse)
      b.block(0, 4.0, roofW, 0.4, false);

      // Flipper bay strictly left of Launch Strip (0.4t..2.5t, under the roof)
      b.add(Flipper, { x: x0 + 0.4 * TILE, y: floor - 3.6 * TILE, w: 2.1 * TILE, h: 3.6 * TILE, need: 1, emits: r('flip') });
      b.mark(r('flipBay'), 1.45 * TILE);
      b.sign('LIVE RADAR:\nJUMP TO FLIP', 0.2, 2.7);
      b.sign('STORM HQ', 0.7, 6.1);

      // Decorative sky wind-vane flags high above showing Pink vs Teal clearly
      b.add(FlipBlock, { x: x0 + (roofW + 1.8) * TILE, y: floor - 8.4 * TILE, w: 1.6 * TILE, h: 20, when: `!${r('flip')} & !${r('open')}`, tone: 0 });
      b.add(FlipBlock, { x: x0 + (roofW + 1.8) * TILE, y: floor - 7.7 * TILE, w: 1.6 * TILE, h: 20, when: `${r('flip')} & !${r('open')}`, tone: 1 });

      // 4–7p `hold` pad under the roof, right of Flipper bay, left of Launch Strip
      if (two) {
        const holdX = x0 + 2.8 * TILE;
        b.add(Button, { x: holdX, y: floor, w: holdW, emits: r('hold'), need: holdNeed, linger: 0.45, until: r('open') });
        b.mark(r('hold'), 2.8 * TILE + holdW / 2);
      }

      // High Penthouse (-4.0t): `open` latch (need: 2 at 4-7p, 1 at 2-3p) behind 4-7p Crusher Shutter (`hold | open`)
      const openW = two ? 88 : 68;
      const openX = x0 + 0.9 * TILE;
      b.add(Button, { x: openX, y: pentY, w: openW, emits: r('open'), need: flyers, latch: true });
      b.mark(r('open'), 0.9 * TILE + openW / 2);

      if (two) {
        const shX = x0 + 3.6 * TILE;
        const shH = Math.round(4.6 * TILE);
        b.block(3.6, 30, 0.7, 30 - 8.6);
        b.add(Mover, {
          x: shX, y: pentY - shH, w: 28, h: shH, dy: -shH + 4,
          when: `${r('hold')} | ${r('open')}`, crush: true, look: 'gate', speed: 460, returnSpeed: 320,
        });
        b.mark(r('shutter'), 3.95 * TILE);
      }

      // Ground floor under roof up to Launch Strip right edge (`chasmL`)
      b.flat(roofW).mark(r('chasmL'));
      const chasmL = b.x;

      // 5.2t Chasm with permanent ground Bridge when `open` latches + celebratory neon sky-vane bumper!
      b.add(Mover, { x: chasmL + 5.2 * TILE, y: floor, w: 5.2 * TILE, h: 22, dx: -5.2 * TILE, when: r('open'), stay: true, look: 'platform', speed: 560 });
      b.add(Bumper, { x: chasmL + 2.6 * TILE, y: floor - 3.6 * TILE, r: 20, power: 680, color: '#38c6c0', when: r('open') });
      b.gap(5.2).mark(r('chasmR'));
      const chasmR = b.x;

      // Mid Loft Tier 1 (-1.2t): 2.2t safe landing + 2.0t retracting spikes (punishes failing to Stone-brake!)
      const tier1Y = floor - 1.2 * TILE;
      b.sign('BRAKE IN STONE!', 0.4, 4.4);
      b.add(Spikes, { x: chasmR + 2.2 * TILE, y: tier1Y - 22, w: 2.0 * TILE, off: r('open') });
      // Return Perch (-2.6t, one-way shelf right over Tier 1 safe zone so Sky Gap LEFT is exactly 5.2t!)
      b.block(0, 2.6, 2.4, 0.35, true);
      b.mark(r('perch'), 1.2 * TILE);
      b.rise(1.2).flat(4.8).rise(-1.2).flat(2.4).mark(r('out'), -20);

      // Teal Tailwind (`flip & !open`): blows RIGHT across Launch Strip, Chasm, and Mid Loft Tier 1
      b.add(Gale, {
        x: chasmL - 1.8 * TILE, y: floor - 8.8 * TILE, w: 11.4 * TILE, h: 9.0 * TILE,
        dir: 1, need: Infinity, push: 255, tint: '#38c6c0', when: `${r('flip')} & !${r('open')}`,
      });
      // Pink Headwind (`!flip & !open`): blows LEFT across Sky Gap from Return Perch (-2.6t) to High Penthouse (-4.0t)
      b.add(Gale, {
        x: x0 + 0.5 * TILE, y: floor - 9.0 * TILE, w: (roofW + 7.8) * TILE, h: 6.4 * TILE,
        dir: -1, need: Infinity, push: 280, tint: '#ff6f91', when: `!${r('flip')} & !${r('open')}`,
      });
    },
    *solve(bot, r) {
      const two = bot.n >= 4;
      const flyers = flyersOf(bot.n), holdNeed = holdOf(bot.n);
      const flipBayX = bot.at(r('flipBay')), chasmL = bot.at(r('chasmL')), chasmR = bot.at(r('chasmR'));
      const openX = bot.at(r('open')), outX = bot.at(r('out'));
      const floor = bot.floorAt(r('start')), tier1Y = floor - 1.2 * TILE, perchY = floor - 2.6 * TILE, pentY = floor - 4.0 * TILE;
      const holdBtn = two ? bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('hold'))! : null;
      const bridgeSlab = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === r('open') && Math.abs(e.props.y - floor) < 4)!.slab;
      const open = () => bot.on(r('open'));
      const teal = () => bot.on(r('flip'));
      const flyerCrew = Array.from({ length: flyers }, (_, i) => who(bot, i));
      const onTier1 = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - tier1Y) < 4 && p.body.cx >= chasmR - 4 && p.body.cx <= chasmR + 2.35 * TILE;
      const atLaunch = (p: typeof bot.p) => p.grounded && Math.abs(p.body.bottom - floor) < 4 && p.body.cx >= chasmL - 2.2 * TILE && p.body.cx <= chasmL - 10;

      yield* bot.lineUp(chasmL - 28);

      if (bot.role < flyers) {
        // Flyers: wait on Launch Strip for Teal -> super-jump right -> Stone-brake on Tier 1 -> wait for Pink -> hop to Return Perch -> super-jump LEFT to High Penthouse!
        const fIdx = bot.role;
        const waitX = chasmL - 1.4 * TILE - fIdx * 34;
        const landSlot = chasmR + 1.35 * TILE - fIdx * 32;
        const openSlot = openX + (flyers === 1 ? 0 : (fIdx === 0 ? -18 : 18));
        yield* bot.go(waitX, { tol: 8, max: 4 });
        yield* bot.hold(waitX, () => teal() || open());
        yield* bot.idle(fIdx * 0.45);

        // Super-jump RIGHT across 5.2t Chasm in Teal Tailwind + Stone-brake on Tier 1!
        while (!onTier1(bot.p) && !open()) {
          if (bot.b.cx < landSlot - 16) {
            bot.right = true;
            if (bot.b.cx >= chasmL - 26 && bot.b.cx <= chasmL + 4 && bot.p.grounded) bot.jump = true;
            if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          } else {
            bot.action = true;
          }
          yield;
        }
        // Hold Stone safely on Tier 1 until Flipper flips back to Pink (`!teal()`)!
        while (teal() && !open()) {
          bot.action = true;
          yield;
        }

        // Hop UP onto one-way Return Perch (-2.6t), then super-jump LEFT in Pink Headwind onto High Penthouse (-4.0t)!
        // At 4-7p, Flyer 2 waits until Flyer 1 is safely up on High Penthouse so they never bump on Tier 1 or Return Perch!
        const leadFlyer = fIdx > 0 ? who(bot, 0) : null;
        if (leadFlyer) {
          while (!(leadFlyer.body.bottom <= pentY + 4 && leadFlyer.body.cx <= chasmL - 4) && !open()) {
            bot.action = true;
            yield;
          }
        }
        yield* bot.idle(0.15);
        let reachedPerch = false;
        while (!open()) {
          if (bot.b.bottom <= pentY + 4 && bot.b.cx <= chasmL - 4) {
            // Safely on High Penthouse: walk through open shutter onto `open` latch and Stone-brake!
            const d = openSlot - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            else bot.action = true;
          } else if (!reachedPerch) {
            // Hop straight UP from Tier 1 onto Return Perch (-2.6t), counter-steering right against Pink Headwind!
            if (bot.p.grounded && Math.abs(bot.b.bottom - perchY) < 4 && bot.b.cx >= chasmR) {
              reachedPerch = true;
            } else if (bot.p.grounded) {
              const target = chasmR + 1.8 * TILE;
              if (Math.abs(bot.b.cx - target) > 12) bot.steer(Math.sign(target - bot.b.cx));
              else bot.jump = true;
            } else {
              if (bot.b.vy < 0) bot.jump = true;
              if (bot.b.cx < chasmR + 1.8 * TILE) bot.right = true;
            }
          } else if (bot.p.grounded && Math.abs(bot.b.bottom - perchY) < 4 && bot.b.cx >= chasmR - 4) {
            // Sprint LEFT across Return Perch and jump right at the left edge into Pink Headwind!
            bot.left = true;
            if (bot.b.cx <= chasmR + 14) bot.jump = true;
          } else {
            // Airborne in Pink Headwind sailing LEFT onto High Penthouse!
            if (bot.b.cx > openSlot + 10) bot.left = true;
            else bot.action = true;
            if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          }
          yield;
        }
      } else if (bot.role === bot.n - 1) {
        // Flipper operator (rear role): flip Teal when flyers are staged, then flip Pink once all flyers are on Tier 1!
        yield* bot.go(flipBayX, { tol: 8, max: 4 });
        yield* bot.hold(flipBayX, () => (flyerCrew.every(atLaunch) && (!two || bot.on(r('hold')))) || open());
        if (!teal() && !open()) {
          yield* bot.hop();
          yield* bot.until(() => teal() || open());
        }
        yield* bot.hold(flipBayX, () => flyerCrew.every(onTier1) || open());
        if (teal() && !open()) {
          yield* bot.hop();
          yield* bot.until(() => !teal() || open());
        }
        yield* bot.hold(flipBayX, open);
      } else if (two) {
        // 4–7p Hold Crew: hold `hold` pad under the roof until `open` latches!
        const hIdx = bot.role - flyers;
        const spot = holdBtn!.props.x + 18 + (holdNeed === 1 ? (holdBtn!.width - 36) / 2 : ((holdNeed - 1 - hIdx) / (holdNeed - 1)) * (holdBtn!.width - 36));
        yield* bot.go(spot, { tol: 6, max: 4 });
        yield* bot.hold(spot, open);
      } else {
        // 3p spare teammate: wait calmly left of Flipper bay until `open` latches!
        yield* bot.go(flipBayX - 48, { tol: 10, max: 4 });
        yield* bot.hold(flipBayX - 48, open);
      }

      // `open` latched! Wind & spikes OFF, ground bridge extended: everyone crosses to `out`!
      yield* bot.until(() => bridgeSlab.x <= chasmL + 6);
      yield* bot.idle(0.2 + bot.role * 0.12);
      while (bot.b.cx < chasmR + 20) {
        bot.right = true;
        if (bot.p.grounded && bot.b.cx >= chasmR - 36 && bot.b.bottom > tier1Y + 4) bot.jump = true;
        if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        yield;
      }
      yield* bot.go(outX, { through: true });
    },
  };
};

/**
 * Storm Cellar ("Bunker & Storm"):
 * `C = floor(n/2)` Cellar Crew rides the spike-free SinkPad Foxhole Elevator (`depth: 76` -> `92px`, jumpable
 * back out!) down through the Cellar Crusher (`sPad | calm`) into the Vaulted Arena (`y + 180px`, Normal/RC-Car
 * Evil Levi, `calm` latch `need: C + 2`). `S = n - C` Surface Crew holds `sPad` as Stone anchors against Gusting
 * Pink Headwind + popping `LeviLauncher` tennis balls -> `calm` seals the launcher & opens Calm Gate -> Surface
 * Crew hits `done`, powering the underground Escape Updraft!
 */
export const stormCellar = (): Room => {
  const cOf = (n: number) => Math.floor(n / 2);
  const sOf = (n: number) => n - cOf(n);
  return {
    lay(b, r) {
      b.uses('stone');
      const C = cOf(b.n), S = sOf(b.n);
      const two = b.n >= 4;
      const foxW = Math.max(Math.round(2.2 * TILE), C * 34 + 14);
      const sPadW = Math.max(56, S * 34 + 12);

      b.flatPx(crowd(b.n, 0.35)).mark(r('start'));
      const floor = b.y;
      const cellarY = floor + 180; // 4.5t deep -> 140px (3.5t) full-jump headroom under 40px surface slab!
      b.sign('TORNADO SHELTER\nGOING DOWN!', -0.5, 3.6);

      // Spike-free SinkPad Foxhole Elevator (`depth: 76` -> sinks to floor + 92px, jumpable straight back out!)
      const foxX = b.x;
      b.add(SinkPad, {
        x: foxX, y: floor, w: foxW, emits: r('elev'), need: 1,
        depth: 76, sinkSpeed: 54, perRider: 12, riseSpeed: 110, linger: 0.2, until: r('done'),
      });
      b.mark(r('fox'), foxW / 2);
      // Solid floor under the Foxhole shaft (flush with Vaulted Arena at cellarY!)
      b.block(0, -(cellarY - floor) / TILE, foxW / TILE, 22);
      b.x += foxW;

      const surfX = b.x;
      // Surface roof slab (`h = 1.0t = 40px`) over Vaulted Arena, stopping before Escape Updraft shaft (`10.4t` wide)
      const slabTiles = 10.4;
      b.block(0, 0, slabTiles, 1.0, false);

      // Cellar Crusher at entrance of Vaulted Arena (`floor + 40 .. cellarY`, slides DOWN into cellar floor when `sPad | calm`)
      const crushH = cellarY - (floor + TILE);
      b.add(Mover, {
        x: surfX, y: floor + TILE, w: 28, h: crushH, dy: crushH - 4,
        when: `${r('sPad')} | ${r('calm')}`, crush: true, look: 'gate', speed: 460, returnSpeed: 380,
      });
      b.mark(r('crusher'), 14);

      // Vaulted Arena floor (`cellarY`) spanning `10.4t` + Escape Shaft (`2.2t`) = `12.6t`
      b.block(0, -(cellarY - floor) / TILE, slabTiles + 2.2, 22);
      // Solid right wall of the underground cellar below the Escape Shaft
      b.block(slabTiles + 2.2, 0, 0.8, 22);

      // Underground Vaulted Arena: Evil Levi (RC at 4–7p) + `calm` latch (`need: C + 2`)
      const arenaL = surfX + 1.2 * TILE, arenaR = surfX + 8.2 * TILE;
      const calmW = Math.max(Math.round(3.6 * TILE), (C + 1) * 36 + 20);
      const calmX = Math.round((arenaL + arenaR) / 2 - calmW / 2);
      b.sign('DOG IN\nTHE BUNKER!', 3.4, -1.6);
      b.add(Button, { x: calmX, y: cellarY, w: calmW, emits: r('calm'), need: C + 2, latch: true, linger: 0.45 });
      b.mark(r('calm'), (calmX + calmW / 2) - surfX);
      b.add(EvilLevi, {
        x: arenaL + 8, to: arenaR - 8, y: cellarY,
        rc: two, speed: two ? 104 : 68, lunge: true,
      });

      // Surface Crew station: `sPad` (`need: S`) in Gusting Pink Headwind + `LeviLauncher`
      const sPadX = surfX + Math.round(0.6 * TILE);
      b.sign('LIVE REPORT:\nVERY WINDY!', 0.4, 3.6);
      b.add(Button, { x: sPadX, y: floor, w: sPadW, emits: r('sPad'), need: S, linger: 0.5, until: r('calm') });
      b.mark(r('sPad'), (sPadX + sPadW / 2) - surfX);

      // LeviLauncher positioned strictly > 80px right of `sPad` even at n=7 (so nose check never stalls it!)
      const launchX = surfX + Math.round(6.6 * TILE);
      b.add(LeviLauncher, { x: launchX, y: floor, dir: -1, range: 7.4 * TILE, every: 2.35, speed: 195, lob: 385 });
      b.mark(r('launcher'), launchX - surfX + 24);
      // Launcher Seal Shutter: hangs high above balls while calm is OFF, drops onto barrel (`stay: true`) when `calm` latches!
      b.add(Mover, {
        x: launchX - 22, y: floor - 168, w: 20, h: 48, dy: 120,
        when: r('calm'), stay: true, look: 'gate', speed: 520,
      });

      // Gusting Pink Headwind across surface (`off: r('calm')`)
      b.add(Gale, {
        x: surfX, y: floor - 6.6 * TILE, w: 8.4 * TILE, h: 6.8 * TILE,
        dir: -1, need: Infinity, on: 1.8, pause: 2.0, tint: '#ff6f91', off: r('calm'),
      });

      // Surface Calm Gate (`stay: true`, right behind LeviLauncher) -> `done` latch -> Escape Updraft shaft!
      const gateX = surfX + Math.round(8.2 * TILE);
      b.block(8.2, 30, 0.8, 30 - 3.0);
      b.add(Mover, { x: gateX, y: floor - 120, w: 32, h: 120, dy: -114, when: r('calm'), stay: true, look: 'gate', speed: 420 });
      b.mark(r('sGate'), 8.6 * TILE);

      const doneX = surfX + Math.round(9.1 * TILE);
      b.add(Button, { x: doneX, y: floor, w: 50, emits: r('done'), need: 1, latch: true });
      b.mark(r('done'), 9.1 * TILE + 25);

      // Underground Escape Updraft (`when: r('done')`) lifting Cellar Crew straight up to the surface!
      const escX = surfX + Math.round(slabTiles * TILE);
      b.sign('ALL CLEAR!', slabTiles + 0.2, 3.6);
      b.add(Updraft, { x: escX, y: cellarY, w: 2.2 * TILE, h: 6.4 * TILE, when: r('done') });
      b.mark(r('escape'), (slabTiles + 1.1) * TILE);

      // Advance cursor past surface slab + Escape shaft to icy exit ground
      b.x = escX + Math.round(2.2 * TILE);
      b.add(Ice, { x: b.x + Math.round(0.2 * TILE), y: floor, w: Math.round(2.2 * TILE) });
      b.flat(3.0).mark(r('out'), -24);
    },
    *solve(bot, r) {
      const C = cOf(bot.n), S = sOf(bot.n);
      const startX = bot.at(r('start')), foxX = bot.at(r('fox')), calmCx = bot.at(r('calm'));
      const launchX = bot.at(r('launcher')), doneX = bot.at(r('done')), escX = bot.at(r('escape')), outX = bot.at(r('out'));
      const floor = bot.floorAt(r('start')), cellarY = floor + 180;
      const sPad = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('sPad'))!;
      const fox = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('elev'))!;
      const crusher = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === `${r('sPad')} | ${r('calm')}`)!.slab;
      const gale = bot.w.entities.find((e): e is Gale => e instanceof Gale && e.props.off === r('calm'))!;
      const launcher = bot.w.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher && Math.abs(e.props.x - (launchX - 24)) < 8)!;
      const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === cellarY && e.props.x > startX && e.props.x < outX)!;
      const calm = () => bot.on(r('calm'));
      const done = () => bot.on(r('done'));
      const ballNear = () => launcher.balls.some((b) => Math.abs(b.x - bot.b.cx) < 58 && b.y > bot.b.y - 34);
      const sSlot = (idx: number) =>
        sPad.props.x + 18 + (S === 1 ? (sPad.width - 36) / 2 : ((S - 1 - idx) / (S - 1)) * (sPad.width - 36));

      yield* bot.lineUp(startX - 18);

      if (bot.role < S) {
        // Surface Crew: cross Foxhole Elevator onto `sPad`, anchor in Stone until `calm`, then hop sealed launcher to hit `done`!
        const sIdx = bot.role;
        const spot = sSlot(sIdx);
        while ((Math.abs(bot.b.cx - spot) > 6 || !bot.p.grounded) && !calm()) {
          if (bot.b.cx >= sPad.props.x - 24 && (gale.calmFor(bot.w) < 0.25 || ballNear())) {
            bot.action = true;
            yield;
            continue;
          }
          const d = spot - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (bot.b.bottom > floor + 1 && bot.b.cx < sPad.props.x) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
        // Hold Stone on sPad until Cellar Crew latches `calm`!
        while (!calm()) {
          if (Math.abs(bot.b.cx - spot) > 8 && gale.calmFor(bot.w) > 0.4 && !ballNear()) bot.steer(Math.sign(spot - bot.b.cx));
          else bot.action = true;
          yield;
        }
        // `calm` latched! Wait briefly for seal shutter + Calm Gate, then role 0 hits `done` and everyone crosses Escape Updraft!
        yield* bot.idle(0.35 + sIdx * 0.14);
        while (!done()) {
          if (sIdx === 0) {
            if (bot.b.cx < doneX) bot.right = true;
            if (bot.p.grounded && bot.b.cx > launchX - 72 && bot.b.cx < launchX + 12) bot.jump = true;
            if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          }
          yield;
        }
        yield* bot.idle(0.15 + sIdx * 0.12);
        while (bot.b.cx < outX) {
          bot.right = true;
          if (bot.p.grounded && bot.b.cx > launchX - 72 && bot.b.cx < launchX + 12) bot.jump = true;
          if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
      } else {
        // Cellar Crew: wait for `sPad` + Cellar Crusher open -> ride SinkPad down into Vaulted Arena -> boop Levi onto `calm` -> Escape Updraft!
        const cIdx = bot.role - S;
        const holdX = startX - 24 - cIdx * 30;
        const inCellar = () => bot.b.cx >= fox.pad.right + 16 && bot.b.bottom >= cellarY - 8;
        yield* bot.hold(holdX, () => (bot.on(r('sPad')) && crusher.y >= floor + 120) || calm());
        yield* bot.idle(cIdx * 0.22);

        // Ride Foxhole Elevator down below surface slab and enter Vaulted Arena
        while (!inCellar() && !calm()) {
          if (bot.b.bottom < floor + 84) {
            const d = foxX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          } else {
            bot.right = true;
          }
          yield;
        }

        // Inside Vaulted Arena: cIdx === 0 is Booper, others anchor as Stone statues on `calm` latch!
        const calmBtn = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('calm'))!;
        const myCalm = calmBtn.props.x + 20 + (C === 1 ? (calmBtn.width - 40) / 2 : (cIdx / (C - 1)) * (calmBtn.width - 40));
        const margin = levi.props.rc ? 94 : 68;
        const speed = levi.props.speed ?? (levi.props.rc ? 104 : 68);
        const padHalf = calmBtn.width / 2;

        while (!calm()) {
          if (cIdx > 0) {
            // Non-booper Cellar Crew: get onto `calm` latch safely (jumping over Levi if needed), then hold Stone!
            if (Math.abs(bot.b.cx - myCalm) <= 10 && bot.p.grounded) {
              bot.action = true;
            } else {
              const dist = Math.abs(levi.x - bot.b.cx);
              if (levi.awake && dist < margin && bot.p.grounded) bot.jump = true;
              else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
              bot.steer(Math.sign(myCalm - bot.b.cx));
            }
            yield;
            continue;
          }
          // Booper (cIdx === 0): boop Evil Levi over `calm` latch and hold on `calm`!
          if (levi.awake) {
            const dist = Math.abs(levi.x - bot.b.cx);
            if (bot.p.grounded) {
              if (dist < margin) bot.jump = true;
              else {
                const d = calmCx - bot.b.cx;
                if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              }
            } else {
              bot.jump = bot.b.vy < 0;
              const onPad = Math.abs(levi.x - calmCx) < padHalf - 10;
              const aim = onPad
                ? levi.x + levi.dir * speed * (bot.b.vy < 0 ? 0.24 : 0.08)
                : (dist < 44 ? bot.b.cx + Math.sign(bot.b.cx - levi.x || 1) * 40 : calmCx);
              const d = aim - bot.b.cx;
              if (Math.abs(d) > 5 && !(Math.abs(d) < 28 && Math.sign(bot.b.vx) === Math.sign(d) && Math.abs(bot.b.vx) > 110)) {
                bot.steer(Math.sign(d));
              }
            }
          } else {
            const leviOnPad = Math.abs(levi.x - calmCx) < padHalf - 2;
            const dest = leviOnPad ? myCalm : calmCx + (levi.x < calmCx ? Math.min(padHalf, 66) : -Math.min(padHalf, 66));
            const d = dest - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            else if (bot.p.grounded && leviOnPad) bot.action = true;
          }
          yield;
        }

        // `calm` latched! Move into Escape Updraft shaft (hopping past Levi if awake) and ride out once `done` fires!
        while (bot.b.cx < escX - 10) {
          bot.right = true;
          const d = levi.x - bot.b.cx;
          if (levi.awake && bot.p.grounded && d > -12 && d < 82) bot.jump = true;
          if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
        while (!done() || bot.b.bottom > floor - 14) {
          const d = escX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          yield;
        }
        yield* bot.idle(cIdx * 0.12);
        while (bot.b.cx < outX) { bot.right = true; yield; }
      }
      yield* bot.go(outX + 20, { through: true });
    },
  };
};

/**
 * Eye of the Storm ("Windbreak Red-Light"):
 * A Watcher stares across a continuous Teal Tailwind (`dir: 1, push: 230`). At 2–3p, 1 Stone Windbreak shelters
 * the Booper on Pad 0 (`need: n + 2, latch: true`) with Normal Evil Levi. At 4–7p, 2 pads separated by 3.4t
 * sit strictly outside Windbreak 0's 7.0t shadow — so BOTH teams need a Stone Windbreak to shelter their Booper
 * (Normal Levi on Pad 0, RC-Car Levi on Pad 1; non-latched `linger: 1.3`) until `p0 & p1` permanently extends
 * the exit bridge and gate to the `done` latch!
 */
export const eyeOfTheStorm = (): Room => {
  const lOf = (n: number) => (n >= 4 ? Math.floor(n / 2) : n);
  const rOf = (n: number) => (n >= 4 ? n - lOf(n) : 0);
  return {
    lay(b, r) {
      b.uses('stone');
      b.uses('hold');
      const two = b.n >= 4;
      const L = lOf(b.n), R = rOf(b.n);

      b.flatPx(crowd(b.n, 0.3)).mark(r('start')).flat(0.6);
      const floor = b.y;
      const zoneStart = b.x;
      b.sign('EYE OF THE STORM\nFREEZE ON RED!', -0.4, 4.2);

      // Arena 0 (4.8t): Normal Evil Levi + Pad 0 (`need: L + 2`)
      const a0 = b.x;
      const p0W = Math.round(4.2 * TILE);
      b.add(Button, {
        x: a0 + Math.round(0.3 * TILE), y: floor, w: p0W,
        emits: two ? r('p0') : r('done'), need: L + 2,
        latch: !two, linger: two ? 1.3 : 0.45, until: two ? r('done') : undefined,
      });
      b.mark(r('p0'), 2.4 * TILE);
      b.add(EvilLevi, { x: a0 + 6, to: a0 + 4.8 * TILE - 6, y: floor, speed: 70, lunge: true });
      b.flat(4.8);

      if (two) {
        // 3.4t separation so Arena 1 is strictly outside Windbreak 0's 7.0t (280px) shadow!
        b.sign('NO SHELTER!', 0.4, 3.8);
        b.flat(3.4);
        const a1 = b.x;
        const p1W = Math.round(5.0 * TILE);
        b.add(Button, {
          x: a1 + Math.round(0.3 * TILE), y: floor, w: p1W,
          emits: r('p1'), need: R + 2, linger: 1.3, until: r('done'),
        });
        b.mark(r('p1'), 2.8 * TILE);
        b.add(EvilLevi, { x: a1 + 6, to: a1 + 5.6 * TILE - 6, y: floor, rc: true, speed: 104, lunge: true });
        b.flat(5.6);
      }

      const openExpr = two ? `${r('p0')} & ${r('p1')}` : r('done');
      b.flat(0.6).mark(r('bridgeL'));
      b.sign('SKIES CLEARING', 0.2, 3.6);
      bridge(b, 3.0, openExpr, { stay: true });
      gate(b, openExpr, r('gate'), { stay: true });
      b.flat(0.8);
      if (two) {
        button(b, r('done'), 1, { latch: true });
      }
      const zoneEnd = b.x + Math.round(0.6 * TILE);

      // Continuous Teal Tailwind (`dir: 1, push: 230`) + Watcher over the entire arena!
      b.add(Gale, {
        x: zoneStart, y: floor - 7.0 * TILE, w: zoneEnd - zoneStart, h: 7.2 * TILE,
        dir: 1, need: Infinity, push: 230, tint: '#38c6c0', off: r('done'),
      });
      b.add(Watcher, {
        x: zoneStart, y: floor - 7.5 * TILE, w: zoneEnd - zoneStart, h: 7.7 * TILE,
        shut: 3.6, open: 1.6, off: r('done'),
      });

      b.add(Ice, { x: b.x + Math.round(0.2 * TILE), y: floor, w: Math.round(1.9 * TILE) });
      b.flat(2.4).mark(r('out'), -20);
    },
    *solve(bot, r) {
      const two = bot.n >= 4;
      const L = lOf(bot.n), R = rOf(bot.n);
      const startX = bot.at(r('start')), p0Cx = bot.at(r('p0')), bridgeL = bot.at(r('bridgeL')), outX = bot.at(r('out'));
      const p1Cx = two ? bot.at(r('p1')) : 0;
      const doneX = two ? bot.at(r('done')) : outX;
      const floor = bot.floorAt(r('start'));
      const p0Btn = bot.w.entities.find((e): e is Button => e instanceof Button && Math.abs(e.props.x + e.width / 2 - p0Cx) < 6)!;
      const p1Btn = two ? bot.w.entities.find((e): e is Button => e instanceof Button && Math.abs(e.props.x + e.width / 2 - p1Cx) < 6)! : null;
      const openExpr = two ? `${r('p0')} & ${r('p1')}` : r('done');
      const levis = bot.w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && e.props.x >= startX && e.props.x <= outX).sort((a, b) => a.props.x - b.props.x);
      const levi0 = levis[0], levi1 = two ? levis[1] : null;
      const watcher = bot.w.entities.find((e): e is Watcher => e instanceof Watcher && e.props.off === r('done'))!;
      const bridgeMover = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === openExpr && Math.abs(e.props.y - (floor + 1)) < 4)!;
      const done = () => bot.on(r('done'));
      const unlocked = () => bridgeMover.state.gone;
      const redLight = () => !done() && (watcher.active || watcher.left < 0.55);

      /** Walk/hop safely across a floor with Levis & Watcher, freezing in Stone on red light! */
      const advanceSafe = function* (targetX: number, stopWhen: () => boolean): Script {
        while (!stopWhen() && (Math.abs(bot.b.cx - targetX) > 10 || !bot.p.grounded)) {
          if (redLight()) {
            if (bot.p.grounded) { bot.action = true; yield; continue; }
            // Finish falling fast in Stone!
            bot.action = true; yield; continue;
          }
          const d = targetX - bot.b.cx, s = Math.sign(d);
          for (const lv of levis) {
            if (!lv || !lv.awake) continue;
            const gap = (lv.x - bot.b.cx) * s;
            if (bot.p.grounded && gap > -14 && gap < (lv.props.rc ? 86 : 64) && watcher.left > 0.82) bot.jump = true;
          }
          if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          if (Math.abs(d) > 6) bot.steer(s);
          yield;
        }
      };

      /** Boop a specific Evil Levi onto its pad in our Windbreak's calm lee, respecting Watcher! */
      const boopUnderEye = function* (lv: EvilLevi, pad: Button, windbreakPlayer: typeof bot.p, standX: number, stopWhen: () => boolean): Script {
        const padCx = pad.props.x + pad.width / 2, padHalf = pad.width / 2;
        const margin = lv.props.rc ? 92 : 68;
        const speed = lv.props.speed ?? (lv.props.rc ? 104 : 70);
        while (!stopWhen()) {
          if (redLight()) {
            bot.action = true;
            yield;
            continue;
          }
          if (!windbreakPlayer.stone) {
            bot.action = true;
            yield;
            continue;
          }
          if (lv.awake) {
            const dist = Math.abs(lv.x - bot.b.cx);
            if (bot.p.grounded) {
              if (dist < margin) {
                if (watcher.left > 0.85) bot.jump = true;
                else bot.action = true; // Stone lets Levi pass harmlessly when Watcher is about to open!
              } else {
                const d = standX - bot.b.cx;
                if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              }
            } else {
              bot.jump = bot.b.vy < 0;
              const onPad = Math.abs(lv.x - padCx) < padHalf - 10;
              const aim = onPad
                ? lv.x + lv.dir * speed * (bot.b.vy < 0 ? 0.24 : 0.08)
                : (dist < 44 ? bot.b.cx + Math.sign(bot.b.cx - lv.x || 1) * 40 : standX);
              const d = aim - bot.b.cx;
              if (Math.abs(d) > 5 && !(Math.abs(d) < 28 && Math.sign(bot.b.vx) === Math.sign(d) && Math.abs(bot.b.vx) > 110)) {
                bot.steer(Math.sign(d));
              }
            }
          } else {
            const lvOnPad = Math.abs(lv.x - padCx) < padHalf - 2;
            const dest = lvOnPad ? standX : padCx + (lv.x < padCx ? Math.min(padHalf, 66) : -Math.min(padHalf, 66));
            const d = dest - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            else bot.action = true;
          }
          yield;
        }
      };

      yield* bot.lineUp(startX - 18);

      // Assign team & sub-role!
      const onTeam1 = two && bot.role < R;
      const myPad = onTeam1 ? p1Btn! : p0Btn;
      const myLevi = onTeam1 ? levi1! : levi0;
      const teamSize = onTeam1 ? R : L;
      const idxInTeam = onTeam1 ? bot.role : bot.role - R; // 0 = Booper, teamSize - 1 = Windbreak!
      const isWindbreak = idxInTeam === teamSize - 1;
      const isBooper = idxInTeam === 0;
      const windbreakRole = onTeam1 ? R - 1 : bot.n - 1;
      const windbreakPlayer = who(bot, windbreakRole);

      const mySpot = isWindbreak
        ? myPad.props.x + 20
        : isBooper
          ? myPad.props.x + myPad.width * 0.56
          : myPad.props.x + myPad.width - 20 - (idxInTeam - 1) * 30;

      // Move to our pad station safely under Watcher + Tailwind
      yield* advanceSafe(mySpot, unlocked);

      if (isWindbreak || !isBooper) {
        // Windbreak & Pad Holders: hold Stone steadily on our pad until bridge + gate unlock!
        while (!unlocked()) {
          if (Math.abs(bot.b.cx - mySpot) > 12 && !redLight()) bot.steer(Math.sign(mySpot - bot.b.cx));
          else bot.action = true;
          yield;
        }
      } else {
        // Booper: boop our Evil Levi onto our pad while Windbreak shelters us!
        yield* boopUnderEye(myLevi, myPad, windbreakPlayer, mySpot, unlocked);
      }

      // Bridge & Gate are permanently unlocked! Advance across bridge to `done` (freezing in Stone on red light!)
      yield* bot.until(() => bridgeMover.slab.x >= bridgeL - 6 || done());
      yield* bot.idle(bot.role * 0.08);
      yield* advanceSafe(two ? doneX : outX, done);
      yield* bot.idle(0.15 + bot.role * 0.08);
      while (bot.b.cx < outX) {
        bot.right = true;
        for (const lv of levis) {
          if (!lv || !lv.awake) continue;
          const gap = lv.x - bot.b.cx;
          if (bot.p.grounded && gap > -12 && gap < 80) bot.jump = true;
        }
        if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        yield;
      }
      yield* bot.go(outX + 20, { through: true });
    },
  };
};

/**
 * Blackout Gale (Level 35 Finale, wrapped in `dark([...])`):
 * In pitch darkness, Anchor Crew (`floor(n/2)`) drops into the Left Updraft (`!open`) in Stone to hold the `teal`
 * bottom button — flipping the Spike Sea wind from Pink Headwind to Teal Tailwind AND lifting Far Pen Crusher!
 * At 2p, the Booper super-jumps the 6.0t Spike Sea straight into Dark Pen; at 3–7p, the 9.2t Spike Sea requires
 * 1 Stone Stepping Stone Anvil-Drop at 4.6t so the Boopers bounce across to boop Normal/RC-Car Evil Levi onto the
 * `open` latch (`need: boopers + 2`), calming the storm and retracting the spikes!
 */
export const blackoutGale = (): Room => {
  const anchorOf = (n: number) => Math.floor(n / 2);
  const stoneOf = (n: number) => (n >= 3 ? 1 : 0);
  const boopersOf = (n: number) => n - anchorOf(n) - stoneOf(n);
  return {
    lay(b, r) {
      b.uses('stone');
      const A = anchorOf(b.n), hasStone = stoneOf(b.n) > 0, boopers = boopersOf(b.n);
      const rc = b.n >= 4;
      const uW = Math.max(Math.round(2.6 * TILE), A * 34 + 24);
      const seaTiles = hasStone ? 9.2 : 6.0;

      b.flatPx(crowd(b.n, 0.25)).mark(r('start'));
      const floor = b.y;
      b.sign('POWER OUTAGE!\nANCHOR LEFT', -0.4, 3.6);

      // Left Updraft (`!open`) recessed 1.2t below floor so Stone anchors never cast a LEE wind shadow over Launch Lip!
      const uX = b.x;
      const pitY = floor + Math.round(1.2 * TILE);
      b.add(Updraft, { x: uX, y: pitY, w: uW, h: 7.2 * TILE, when: `!${r('open')}` });
      b.add(Button, { x: uX + 4, y: pitY, w: uW - 8, emits: r('teal'), need: A, linger: 0.45, until: r('open') });
      b.mark(r('teal'), uW / 2);
      b.rise(-1.2).flatPx(uW).rise(1.2);

      // 3.6t-headroom ceiling cap over Launch Lip so nobody rides Updraft or stacks a tower over the 9.2t Spike Sea!
      b.block(0, 10.0, 1.1, 6.4);
      b.flat(1.2).mark(r('edge'));
      const edge = b.x;

      // Spike Sea: 6.0t (2p) or 9.2t (3–7p, requires 1 Stone Stepping Stone Anvil-Drop at 4.6t!)
      b.mark(r('midStone'), 4.6 * TILE);
      b.sign(hasStone ? 'STEPPING STONE!' : 'SUPER JUMP!', hasStone ? 2.8 : 1.4, 4.2);
      // Neon lightning-rod bumpers ignite over the retracted Spike Sea once the blackout storm clears!
      b.add(Bumper, { x: edge + seaTiles * 0.35 * TILE, y: floor - 3.6 * TILE, r: 20, power: 680, color: '#38c6c0', when: r('open') });
      b.add(Bumper, { x: edge + seaTiles * 0.68 * TILE, y: floor - 3.6 * TILE, r: 20, power: 680, color: '#ffd43b', when: r('open') });
      b.spikes(seaTiles, r('open'));
      const farX = b.x;
      b.mark(r('far'));

      // Pink Headwind (`!teal & !open`) vs Teal Tailwind (`teal & !open`) over Launch Lip & Spike Sea
      const galeX = edge - Math.round(1.0 * TILE);
      const galeW = (farX + Math.round(0.4 * TILE)) - galeX;
      b.add(Gale, {
        x: galeX, y: floor - 7.5 * TILE, w: galeW, h: 7.7 * TILE,
        dir: -1, need: Infinity, push: 240, tint: '#ff6f91', when: `!${r('teal')} & !${r('open')}`,
      });
      b.add(Gale, {
        x: galeX, y: floor - 7.5 * TILE, w: galeW, h: 7.7 * TILE,
        dir: 1, need: Infinity, push: 225, tint: '#38c6c0', when: `${r('teal')} & !${r('open')}`,
      });

      // Far Pen Crusher (`teal | open`, crush: true) right at edge of Dark Pen
      gate(b, `${r('teal')} | ${r('open')}`, r('crusher'), { crush: true, speed: 460, returnSpeed: 360 });
      const penX = b.x;
      const penTiles = 4.6;
      const openW = Math.max(Math.round(3.0 * TILE), Math.min(Math.round(4.0 * TILE), (boopers + 1) * 34 + 18));
      const openX = penX + Math.round((penTiles * TILE - openW) / 2);

      // Dark Pen: Normal (2-3p) or RC-Car (4-7p) Evil Levi + `open` latch (`need: boopers + 2`)
      b.sign('CALM THE STORM!', 0.6, 3.8);
      b.add(Button, { x: openX, y: floor, w: openW, emits: r('open'), need: boopers + 2, latch: true, linger: 0.45 });
      b.mark(r('open'), (openX + openW / 2) - penX);
      b.add(EvilLevi, {
        x: penX + 8, to: penX + penTiles * TILE - 8, y: floor,
        rc, speed: rc ? 104 : 68, lunge: true,
      });
      b.flat(penTiles + 1.8).mark(r('out'), -20);
    },
    *solve(bot, r) {
      const A = anchorOf(bot.n), hasStone = stoneOf(bot.n) > 0, boopers = boopersOf(bot.n);
      const edge = bot.at(r('edge')), midStoneX = bot.at(r('midStone')), farX = bot.at(r('far'));
      const openCx = bot.at(r('open')), outX = bot.at(r('out'));
      const floor = bot.floorAt(r('edge'));
      const tealBtn = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('teal'))!;
      const openBtn = bot.w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('open'))!;
      const crusher = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.props.when === `${r('teal')} | ${r('open')}`)!.slab;
      const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && e.props.x > farX && e.props.x < outX)!;
      const open = () => bot.on(r('open'));
      const teal = () => bot.on(r('teal'));
      const stonePlayer = hasStone ? who(bot, A) : null;
      const stoneSet = () => !hasStone || (stonePlayer!.stone && stonePlayer!.grounded && Math.abs(stonePlayer!.body.cx - midStoneX) < 34);
      const inPen = (p: typeof bot.p) => p.grounded && p.body.cx >= farX + 34 && Math.abs(p.body.bottom - floor) < 4;
      const startX = bot.at(r('start'));

      yield* bot.lineUp(startX - 20);

      // Helper: cross the active Left Updraft (staying under the 3.6t ceiling cap with Stone!) and land grounded on Launch Lip (`edge - 40 .. edge`)!
      const crossToLip = function* (): Script {
        while (bot.b.cx < edge - 44 && !open()) {
          if (bot.b.bottom < floor - 40) bot.action = true;
          else bot.right = true;
          yield;
        }
        while (!bot.p.grounded && bot.b.cx < edge && !open()) {
          if (bot.b.cx < edge - 44) {
            if (bot.b.bottom < floor - 40) bot.action = true;
            else bot.right = true;
          } else bot.action = true;
          yield;
        }
      };

      if (bot.role < A) {
        // Anchor Crew (front A players): enter recessed Left Updraft pit FIRST so the sidewalk behind them is completely clear!
        const aIdx = bot.role;
        const mySpot = tealBtn.props.x + 20 + (A === 1 ? (tealBtn.width - 40) / 2 : ((A - 1 - aIdx) / (A - 1)) * (tealBtn.width - 40));
        while ((Math.abs(bot.b.cx - mySpot) > 8 || bot.b.x < tealBtn.props.x) && !open()) {
          bot.steer(Math.sign(mySpot - bot.b.cx));
          yield;
        }
        while (!open()) {
          bot.action = true;
          yield;
        }
      } else if (hasStone && bot.role === A) {
        // Stone Stepping Stone (3–7p, role A): wait for Anchor Crew to lock `teal`, cross Left Updraft -> Anvil-Drop at `midStoneX` (`4.6t`)!
        yield* bot.hold(startX - 24, () => teal() || open());
        yield* crossToLip();
        while (!open()) {
          if (bot.b.cx < midStoneX - 8) {
            bot.right = true;
            if (bot.p.grounded && bot.b.cx >= edge - 18 && bot.b.cx <= edge + 4) bot.jump = true;
            if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          } else {
            bot.action = true;
          }
          yield;
        }
      } else {
        // Dark Pen Boopers (rear `boopers` players): wait at start until Anchor Crew + Stepping Stone are set, then cross Left Updraft -> Spike Sea -> Dark Pen!
        const bIdx = bot.role - A - (hasStone ? 1 : 0);
        const holdX = startX - 24 - (bIdx + (hasStone ? 1 : 0)) * 30;
        yield* bot.hold(holdX, () => (teal() && stoneSet() && crusher.bottom <= floor - 96) || open());
        yield* bot.idle(bIdx * 0.65);
        yield* crossToLip();

        // Cross the Spike Sea into Dark Pen!
        let hoppedStone = false;
        while (!inPen(bot.p) && !open()) {
          if (!hasStone) {
            // 2p: single Teal super-jump across 6.0t Spike Sea!
            bot.right = true;
            if (bot.p.grounded && bot.b.cx >= edge - 16 && bot.b.cx <= edge + 4) bot.jump = true;
            if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          } else {
            // 3–7p: Anvil-Drop onto Stepping Stone's head at `midStoneX`, then super-jump into Dark Pen!
            const sx = stonePlayer!.body.cx;
            if (!hoppedStone) {
              if (bot.p.grounded && Math.abs(bot.b.cx - sx) <= 26 && bot.b.bottom <= floor + 8) {
                hoppedStone = true;
                bot.right = true;
                bot.jump = true;
              } else if (bot.b.cx < sx - 10) {
                bot.right = true;
                if (bot.p.grounded && bot.b.cx >= edge - 16 && bot.b.cx <= edge + 4) bot.jump = true;
                if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
              } else {
                // Directly over Stepping Stone's head -> Stone Anvil-Drop cleanly onto their head!
                bot.action = true;
              }
            } else {
              // Inside/entering Dark Pen: if RC-Car Evil Levi is right under us as we descend, Anvil-Drop in Stone so he passes harmlessly!
              if (bot.b.cx >= farX + 34 && levi.awake && Math.abs(levi.x - bot.b.cx) < 64 && bot.b.vy > 0 && bot.b.bottom > floor - 64) {
                bot.action = true;
              } else {
                bot.right = true;
                if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
              }
            }
          }
          yield;
        }

        // Inside Dark Pen: bIdx === 0 boops Evil Levi onto `open`, others hold Stone on `open`!
        const myOpen = openBtn.props.x + 18 + (boopers === 1 ? (openBtn.width - 36) / 2 : (bIdx / (boopers - 1)) * (openBtn.width - 36));
        const margin = levi.props.rc ? 92 : 68;
        const speed = levi.props.speed ?? (levi.props.rc ? 104 : 68);
        const padHalf = openBtn.width / 2;

        while (!open()) {
          if (bIdx > 0) {
            if (Math.abs(bot.b.cx - myOpen) <= 10 && bot.p.grounded) {
              bot.action = true;
            } else {
              const dist = Math.abs(levi.x - bot.b.cx);
              if (levi.awake && dist < 76) bot.action = true; // Stone lets RC-Car Evil Levi pass harmlessly!
              else bot.steer(Math.sign(myOpen - bot.b.cx));
            }
            yield;
            continue;
          }
          if (levi.awake) {
            const dist = Math.abs(levi.x - bot.b.cx);
            if (bot.p.grounded) {
              if (dist < margin) bot.jump = true;
              else {
                const d = openCx - bot.b.cx;
                if (Math.abs(d) > 8) bot.steer(Math.sign(d));
              }
            } else if (dist < 48 && bot.b.vy > 0 && bot.b.bottom > floor - 28 && Math.abs(levi.x - bot.b.cx) > 18) {
              // About to clip Levi's bumper on descent: hold Stone briefly so he passes harmlessly!
              bot.action = true;
            } else {
              bot.jump = bot.b.vy < 0;
              const onPad = Math.abs(levi.x - openCx) < padHalf - 10;
              const aim = onPad
                ? levi.x + levi.dir * speed * (bot.b.vy < 0 ? 0.24 : 0.08)
                : (dist < 44 ? bot.b.cx + Math.sign(bot.b.cx - levi.x || 1) * 40 : openCx);
              const d = aim - bot.b.cx;
              if (Math.abs(d) > 5 && !(Math.abs(d) < 28 && Math.sign(bot.b.vx) === Math.sign(d) && Math.abs(bot.b.vx) > 110)) {
                bot.steer(Math.sign(d));
              }
            }
          } else {
            const leviOnPad = Math.abs(levi.x - openCx) < padHalf - 2;
            const dest = leviOnPad ? myOpen : openCx + (levi.x < openCx ? Math.min(padHalf, 66) : -Math.min(padHalf, 66));
            const d = dest - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            else if (bot.p.grounded && leviOnPad) bot.action = true;
          }
          yield;
        }
      }

      // `open` latched! Spikes retracted, wind & Updraft OFF, Crusher stays open: everyone walks out!
      yield* bot.idle(0.2 + bot.role * 0.12);
      while (bot.b.cx < outX) {
        bot.right = true;
        if (bot.p.grounded && bot.b.bottom > floor + 2 && (bot.b.cx >= tealBtn.props.x + tealBtn.width - 30 && bot.b.cx < edge - 20 || bot.b.cx >= farX - 36 && bot.b.cx <= farX + 8)) bot.jump = true;
        const gap = levi.x - bot.b.cx;
        if (levi.awake && bot.p.grounded && Math.abs(bot.b.bottom - floor) < 4 && gap > -12 && gap < 80) bot.jump = true;
        if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        yield;
      }
      yield* bot.go(outX + 20, { through: true });
    },
  };
};
