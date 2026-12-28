import { PLAYER, TILE } from '../core/constants.ts';
import type { Dim } from '../core/body.ts';
import type { Script } from '../bots/bot.ts';
import { Bumper } from '../entities/bumper.ts';
import { Button } from '../entities/button.ts';
import { CodeLock, RUNE_W } from '../entities/code-lock.ts';
import { Echo } from '../entities/echo.ts';
import { Ember } from '../entities/ember.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { FlipBlock, Flipper } from '../entities/flip.ts';
import { Ice } from '../entities/ice.ts';
import { Laser } from '../entities/laser.ts';
import { LeviLauncher } from '../entities/levi-launcher.ts';
import { MoonZone } from '../entities/moon-zone.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Updraft } from '../entities/updraft.ts';
import type { LevelBuilder } from '../level/builder.ts';
import { lerpN } from '../level/scale.ts';
import { bridge, button, gate } from './parts.ts';
import type { Stretch } from './rifts.ts';
import type { Room } from './room.ts';

const away = (n: number) => Math.floor(n / 2);
const sideCount = (n: number, d: Dim) => (d ? away(n) : n - away(n));

const SINK_DEPTH = 76;

/** Place a floor-mounted SinkPad over spikes with a solid pit floor below, advancing cursor by `wPx`. */
function placeFloorSinkPad(
  b: LevelBuilder,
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

/**
 * Room 1 (Stone Anvil):
 * k = n >= 4 ? 2 : 1 players turn to Stone as stepping stones over 6.4t (2-3p) / 9.6t (4-7p) spikes (off: safe).
 * The remaining n - k players hop across onto an Ice bank inside an always-on Updraft (!safe) — plus a
 * LeviLauncher at 4-7p — and turn to STONE mid-air to anvil-drop simultaneously onto Button(safe, need: n - k, latch: true)!
 */
export const stoneAnvil = (): Room => {
  const HOP = 3.2;
  const stones = (n: number) => (n >= 4 ? 2 : 1);
  return {
    lay(b, r) {
      b.uses('stone');
      const k = Math.min(stones(b.n), b.n - 1);
      const need = b.n - k;
      const four = b.n >= 4;
      const btnW = Math.max(60, need * (PLAYER.w + 8) + 16);
      const padL = Math.round(0.9 * TILE), padR = Math.round(0.9 * TILE);
      const iceW = padL + btnW + padR;

      b.flat(5.5).mark(r('edge'));
      b.sign('Be the bridge!', -3.6, 3.8);
      b.spikes(HOP * (k + 1), r('safe'));
      const far = b.x, floor = b.y;
      b.mark(r('far'));
      b.sign('Float up...\nthen DROP ROCK!', 0.2, 6.2);

      // Far Ice bank bathed in an Updraft(!safe): non-stone players float skyward and cannot touch Button(safe)!
      b.add(Ice, { x: far, y: floor, w: iceW });
      b.add(Updraft, { x: far - 8, y: floor, w: iceW + 16, h: 5.2 * TILE, speed: 330, when: `!${r('safe')}` });
      b.add(Button, { x: far + padL, y: floor, w: btnW, emits: r('safe'), need, latch: true });
      b.mark(r('safe'), padL + btnW / 2);
      b.flatPx(iceW);

      if (four) {
        b.flat(1.8);
        b.sign('Bonus tennis!', -0.4, 3.6);
        b.add(LeviLauncher, { x: b.x, y: floor, dir: -1, range: iceW + 0.8 * TILE, every: 3.1, speed: 175, lob: 350 });
        b.flat(3.0);
      } else {
        b.flat(3.0);
      }
      b.mark(r('end'), -32);
    },
    *solve(bot, r) {
      const k = Math.min(stones(bot.n), bot.n - 1);
      const need = bot.n - k;
      const edge = bot.at(r('edge')), far = bot.at(r('far')), safeX = bot.at(r('safe')), endX = bot.at(r('end'));
      const floor = bot.floorAt(r('edge'));
      const launcher = bot.w.entities.find((e): e is LeviLauncher => e instanceof LeviLauncher && e.props.x > far && e.props.x < endX + 200) ?? null;
      const ballNear = () => !!launcher && launcher.balls.some((ball) => Math.abs(ball.x - bot.b.cx) < 56 && ball.y > bot.b.y - 18);
      const safe = () => bot.on(r('safe'));
      const at = (i: number) => edge + (i + 1) * HOP * TILE;
      const set = (i: number) => {
        const p = bot.w.players[bot.n - 1 - i];
        return p.stone && p.grounded && Math.abs(p.body.cx - at(i)) < 18;
      };

      yield* bot.lineUp(edge - 70);

      if (bot.role < k) {
        yield* bot.until(() => bot.role === 0 || set(bot.role - 1));
        yield* bot.idle(0.18);
        yield* bot.walk(edge - 6);
        if (bot.role > 0) yield* bot.go(at(bot.role - 1), { tol: 8 });
        bot.jump = true; bot.right = true; yield;
        while (bot.b.cx < at(bot.role) - 3) {
          bot.jump = bot.b.vy < 0;
          bot.right = true;
          yield;
        }
        while (!safe()) { bot.action = true; yield; }
        for (let t = 0; t < 45; t++) { bot.action = true; yield; }
        yield* bot.idle(0.12);
        while (bot.b.cx < endX) {
          if (ballNear()) {
            bot.action = true;
          } else {
            bot.right = true;
            const hitBox = !!launcher && bot.b.right > launcher.props.x - 28 && bot.b.x < launcher.props.x + 56;
            if ((bot.b.bottom > floor + 2 && bot.b.cx > far - 40) || hitBox) {
              bot.jump = bot.p.grounded || bot.b.vy < 0;
            }
          }
          yield;
        }
        return;
      }

      // Crossers: wait cleanly back left of edge until all k stones set, then hop across into Updraft & STONE anvil-drop!
      const idx = bot.role - k; // 0 .. need - 1
      const mySpot = safeX + ((need - 1) / 2 - idx) * 32;
      yield* bot.hold(edge - 70 - bot.role * 32, () => set(k - 1));
      yield* bot.idle(0.25 + idx * 0.95);
      yield* bot.go(edge - 6);
      for (let i = 0; i < k; i++) yield* bot.hopTo(at(i));
      // Jump off the final stone into the far Updraft!
      bot.jump = true; bot.right = true; yield;
      while (bot.b.cx < far + 20 && !safe()) {
        bot.jump = bot.b.vy < 0;
        bot.right = true;
        yield;
      }
      // Float horizontally inside the Updraft to our exact slot over Button(safe), then hold STONE to anvil-drop!
      while (!safe()) {
        const d = mySpot - bot.b.cx;
        if (ballNear() && bot.b.bottom > floor - 86) {
          // Shield against incoming tennis balls with Stone (pops them harmlessly!)
          bot.action = true;
        } else if (Math.abs(d) > 8 && !(bot.p.stone && Math.abs(d) < 14)) {
          if (Math.abs(d) > 10) bot.steer(Math.sign(d));
        } else {
          // Right over our slot: anvil-drop straight down as STONE and hold until all n - k latch `safe`!
          bot.action = true;
        }
        yield;
      }
      // `safe` is latched! Hold Stone through stagger wait so tennis balls pop harmlessly, then walk out shielding balls!
      for (let t = 0; t < Math.round((0.15 + idx * 0.1) * 60); t++) {
        bot.action = true;
        yield;
      }
      while (bot.b.cx < endX) {
        if (ballNear()) {
          bot.action = true;
        } else {
          bot.right = true;
          const hitBox = !!launcher && bot.b.right > launcher.props.x - 28 && bot.b.x < launcher.props.x + 56;
          if (hitBox) bot.jump = bot.p.grounded || bot.b.vy < 0;
        }
        yield;
      }
    },
  };
};

/**
 * Room 2 (Hot Rift — Stretch):
 * Shared Ember (fuse: 3.4s at 2-3p, 3.0s at 4-7p).
 * Dim 0 lights Ember -> Ice -> Pass Window 1 (6.8t) before Bulkhead Gate 0 (b1 | boom) -> passes to Dim 1
 * (who vaulted 4.2t MoonZone spikes!) -> Dim 1 hits b1, vaults 5.2t MoonZone + Neon Bumper spikes to Pass Window 2
 * (14.6t) before Bulkhead Gate 1 (b2 | boom) -> passes back to Dim 0 (who crossed Ice + EvilLevi) -> Dim 0 hits b2,
 * tiptoes silently past Sleeping EvilLevi to GOAL (boom)!
 */
export const hotRift = (): Stretch => {
  const TOTAL = 24.4;
  return {
    width: () => TOTAL * TILE,
    both(b, r) {
      const x0 = b.x, floor = b.y;
      const fuse = b.n <= 3 ? 3.4 : 3.0;
      b.mark(r('start'));
      b.mark(r('bomb'), 2.0 * TILE);
      b.mark(r('pass1'), 6.8 * TILE);
      b.mark(r('pass2'), 14.6 * TILE);
      b.mark(r('goal'), 20.8 * TILE);
      b.add(Ember, { x: x0 + 2.0 * TILE, y: floor - 22, fuse, goalX: x0 + 20.8 * TILE, goalY: floor, emits: r('boom') });
    },
    lay(b, d, r) {
      const x0 = b.x, floor = b.y;
      if (d === 0) {
        // 0.0 .. 1.5: solid staging
        b.sign('Hot potato!\nSlide to the Rift!', 0.4, 3.8);
        b.flat(1.5);
        // 1.5 .. 6.8: Ice runway (Ember sits at 2.0t, Pass Window 1 at 6.8t)
        b.add(Ice, { x: b.x, y: floor, w: 5.3 * TILE }).flat(5.3);
        // 6.8 .. 7.4: Pass Window 1 pad
        b.sign('Pass across ->', -0.9, 3.2);
        b.flat(0.6);
        // 7.4 .. 8.2: Bulkhead Gate 0 (b1 | boom)
        gate(b, `${r('b1')} | ${r('boom')}`, r('gate0'), { stay: true });
        // 8.2 .. 14.0: Ice + patrolling EvilLevi
        b.sign('Watch the paws!', 1.2, 3.4);
        b.add(Ice, { x: b.x, y: floor, w: 5.8 * TILE });
        b.add(EvilLevi, { x: x0 + 9.2 * TILE, to: x0 + 13.0 * TILE, y: floor, startX: x0 + 11.4 * TILE, speed: 58, lunge: false });
        b.flat(5.8);
        // 14.0 .. 15.2: Pass Window 2 pad (14.6t)
        b.flat(1.2);
        // 15.2 .. 16.4: Button b2 (latch)
        button(b, r('b2'), 1, { latch: true, w: 48 });
        // 16.4 .. 22.8: Sleeping EvilLevi (17.0..20.0t) -> GOAL at 20.8t
        b.sign("Shhh... Levi's napping!", 0.3, 3.6);
        b.sign('DUNK IT!', 4.0, 3.6);
        b.add(EvilLevi, { x: x0 + 17.0 * TILE, to: x0 + 20.0 * TILE, y: floor, startX: x0 + 18.5 * TILE, sleep: true, speed: 68 });
        b.flat(6.4);
        // 22.8 .. 23.6: Final Gate 0 (boom)
        gate(b, r('boom'), r('end0'), { stay: true, speed: 900 });
        // 23.6 .. 24.4: exit bank
        b.flat(0.8);
      } else {
        // 0.0 .. 0.8: Launch pad
        b.sign('Low-G vault!\nCatch across the Rift!', 0.2, 5.2);
        b.flat(0.8);
        // 0.8 .. 5.0: 4.2t MoonZone Spikes (off: boom)
        b.add(MoonZone, { x: x0 + 0.1 * TILE, y: floor - 6.0 * TILE, w: 5.6 * TILE, h: 6.2 * TILE, gravity: 0.38 });
        b.spikes(4.2, r('boom'));
        // 5.0 .. 8.2: Pass Window 1 landing pad (6.8t) + Button b1 (7.0t)
        b.sign('Catch & hit the pad!', 0.4, 3.4);
        b.flat(2.0);
        button(b, r('b1'), 1, { latch: true, w: 48 });
        // 8.2 .. 13.4: 5.2t MoonZone + Neon Bumper Spikes (off: boom)
        b.sign('Pinball express!', 1.2, 5.4);
        b.add(MoonZone, { x: x0 + 7.6 * TILE, y: floor - 6.6 * TILE, w: 6.6 * TILE, h: 6.8 * TILE, gravity: 0.38 });
        b.add(Bumper, { x: x0 + 10.8 * TILE, y: floor - 0.65 * TILE, r: 20, power: 680, color: '#ff2ec4' });
        b.spikes(5.2, r('boom'));
        // 13.4 .. 15.2: Pass Window 2 pad (14.6t)
        b.sign('Toss it back!', 0.1, 3.4);
        b.flat(1.8);
        // 15.2 .. 16.0: Bulkhead Gate 1 (b2 | boom)
        gate(b, `${r('b2')} | ${r('boom')}`, r('gate1'), { stay: true });
        // 16.0 .. 22.8: Solid runway + optional high celebration bumper while cheering Dim A!
        b.sign('Cheering for Dim A!', 1.4, 3.4);
        b.add(Bumper, { x: x0 + 19.6 * TILE, y: floor - 3.6 * TILE, r: 18, power: 580, color: '#ffd43b' });
        b.flat(6.8);
        // 22.8 .. 23.6: Final Gate 1 (boom)
        gate(b, r('boom'), r('end1'), { stay: true, speed: 900 });
        // 23.6 .. 24.4: exit bank
        b.flat(0.8);
      }
    },
    *solve(bot, d, place, r) {
      const n = bot.w.n;
      const s0 = sideCount(n, 0), s1 = sideCount(n, 1);
      const x0 = bot.at(r('start')), pass1 = bot.at(r('pass1')), pass2 = bot.at(r('pass2')), goalX = bot.at(r('goal'));
      const b1X = bot.at(r('b1')), b2X = bot.at(r('b2'));
      const bomb = bot.w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === r('boom'))!;
      const boom = () => bomb.state.done;
      const rank = (d === 0 ? s0 : s1) - 1 - place; // 0 = front-most on this side

      // Assign relay roles cleanly across all player counts 2..7!
      // At n >= 5 (s0 >= 3), Dim 0 does an extra handoff on Ice before Pass 1; at n >= 4 (s1 >= 2), Dim 1 does a handoff after b1;
      // at n >= 7 (s0 === 4), Dim 0 also does a handoff after b2 — giving 5 crisp passes at n = 7!
      const d0Light = (s0 - 1) * 2; // highest even slot (Dim 0 rank 0)
      const d0Pass1 = s0 >= 3 ? (s0 - 2) * 2 : d0Light; // hands off at Pass Window 1
      const d1Recv1 = (s1 - 1) * 2 + 1; // highest odd slot (Dim 1 rank 0)
      const d1Vault = s1 >= 2 ? (s1 - 2) * 2 + 1 : d1Recv1; // vaults 5.2t spikes to Pass Window 2
      const d0Recv2 = s0 >= 4 ? 2 : 0; // catches at Pass Window 2 (fresh unused Dim 0!)
      const d0Goal = 0; // lowest even slot carries past Sleeping EvilLevi to GOAL!

      const jumpMoonSpikes = function* (edgeX: number, farX: number): Script {
        while (bot.b.cx < farX + 18) {
          if (bot.p.grounded) {
            if (bot.b.cx < edgeX - 8) {
              bot.right = true;
            } else {
              bot.jump = true;
              bot.right = true;
            }
          } else {
            bot.jump = bot.b.vy < 0;
            bot.right = bot.b.cx < farX + 34;
          }
          yield;
        }
      };

      const walkTo = function* (dest: number, tol = 10): Script {
        while (Math.abs(bot.b.cx - dest) > tol) {
          const dX = dest - bot.b.cx;
          if (!(Math.abs(dX) < 28 && Math.abs(bot.b.vx) > 95 && Math.sign(bot.b.vx) === Math.sign(dX))) {
            bot.steer(Math.sign(dX));
          }
          yield;
        }
      };

      const crossLeviOnIce = function* (dest: number): Script {
        const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.dim === 0 && !e.props.sleep && e.props.x >= x0 && e.props.x <= x0 + TOTAL * TILE)!;
        while (bot.b.cx < dest - 10) {
          if (levi.awake && bot.b.cx < levi.props.to + 10) {
            const dist = levi.x - bot.b.cx;
            if (bot.p.grounded && dist > 12 && dist < 92) {
              // Crisp running leap straight over (or booping!) EvilLevi without losing forward momentum!
              bot.jump = true;
              bot.right = true;
            } else if (bot.p.grounded && dist <= 12 && dist > -42) {
              bot.action = true;
            } else {
              bot.jump = !bot.p.grounded && bot.b.vy < 0;
              bot.right = true;
            }
          } else {
            bot.jump = !bot.p.grounded && bot.b.vy < 0;
            bot.right = true;
          }
          yield;
        }
      };

      if (d === 1) {
        // Phase 1: Dim 1 pre-vaults 4.2t MoonZone spikes to Pass Window 1 BEFORE Dim 0 lights Ember!
        yield* bot.idle(rank * 0.45);
        yield* jumpMoonSpikes(x0 + 0.72 * TILE, x0 + 5.1 * TILE);

        if (bot.slot === d1Recv1) {
          // Wait right at Pass Window 1 (6.8t) for Dim 0 to pass Ember across the rift!
          while (bomb.by !== bot.slot && !boom()) {
            const dX = pass1 - bot.b.cx;
            if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
            yield;
          }
          // Step onto b1 (7.0t) to open Bulkhead Gate 0 for Dim 0!
          while (!bot.on(r('b1')) && !boom()) {
            const dX = b1X - bot.b.cx;
            if (Math.abs(dX) > 5) bot.steer(Math.sign(dX));
            yield;
          }
          if (d1Vault !== d1Recv1) {
            // Hand off to Dim 1's fresh vaulter waiting at 7.35t (if they are still eligible)!
            const handX = x0 + 7.25 * TILE;
            while (bomb.by === bot.slot && bomb.ready(d1Vault, bot.w) && !boom()) {
              const dX = handX - bot.b.cx;
              if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
              yield;
            }
          }
        } else if (bot.slot === d1Vault) {
          // Wait at 7.35t (clear of Pass Window 1 so Dim 0 ALWAYS passes to d1Recv1 first, with clean runup to 8.2t!)
          const waitX = x0 + 7.35 * TILE;
          while (bomb.by !== bot.slot && !boom()) {
            const dX = waitX - bot.b.cx;
            if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
            yield;
          }
        } else {
          // Extra Dim 1 (6-7p): wait at 5.5t (clear of Pass Window 1) until d1Vault & d1Recv1 clear 8.2t!
          const safeX = x0 + 5.5 * TILE;
          while (!bot.on(r('b1')) && !boom()) {
            const dX = safeX - bot.b.cx;
            if (Math.abs(dX) > 8) bot.steer(Math.sign(dX));
            yield;
          }
          yield* bot.idle(1.1);
        }

        // Phase 2: Vault 5.2t MoonZone + Neon Bumper spikes to Pass Window 2 (14.6t)!
        if (bomb.by !== bot.slot) yield* bot.idle(0.5 + rank * 0.3);
        yield* jumpMoonSpikes(x0 + 8.08 * TILE, x0 + 13.5 * TILE);

        if (bomb.by === bot.slot) {
          // Hold at Pass Window 2 (14.6t) until Dim 0 catches the bomb!
          while (bomb.by === bot.slot && !boom()) {
            const dX = pass2 - bot.b.cx;
            if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
            yield;
          }
        }

        // Phase 3: Wait for Bulkhead Gate 1 (b2 | boom), advance near Final Gate 1, then exit on boom!
        // Never step left into the 5.2t spikes (13.4t) if landing on a teammate's head!
        const waitGate1 = Math.max(x0 + 13.85 * TILE, x0 + 14.65 * TILE - rank * 22);
        while (!bot.on(`${r('b2')} | ${r('boom')}`)) {
          if (bot.b.bottom < bot.floorAt(r('start')) - 4) {
            bot.right = true; // Step RIGHT off a teammate's head, never left toward spikes!
          } else {
            const dX = waitGate1 - bot.b.cx;
            if (Math.abs(dX) > 10 && !(dX < 0 && bot.b.cx < x0 + 13.95 * TILE)) bot.steer(Math.sign(dX));
          }
          yield;
        }
        yield* bot.idle(0.25 + rank * 0.12);
        const holdEnd = x0 + 22.0 * TILE - rank * 28;
        while (!boom()) {
          const dX = holdEnd - bot.b.cx;
          if (Math.abs(dX) > 12) bot.steer(Math.sign(dX));
          yield;
        }
        yield* bot.idle(0.15);
        yield* bot.go(x0 + (TOTAL - 0.5) * TILE - rank * 34, { through: true });
        return;
      }

      // --- DIM 0 ---
      // Wait for Dim 1's catcher (d1Recv1) to finish pre-vaulting onto Pass Window 1 before lighting Ember!
      const catcher1 = bot.w.players[d1Recv1];
      const stageX = x0 + 0.9 * TILE - rank * 24;
      while (catcher1.body.cx < x0 + 6.0 * TILE && !boom()) {
        const dX = stageX - bot.b.cx;
        if (Math.abs(dX) > 8) bot.steer(Math.sign(dX));
        yield;
      }

      // Phase 1: Light Ember (2.0t) and relay across Ice to Pass Window 1 (6.8t)!
      if (bot.slot === d0Light) {
        if (d0Pass1 !== d0Light) {
          // Light Ember at 2.0t, slide right to 4.6t to pass to d0Pass1!
          while (bomb.by === null && !boom()) { bot.right = true; yield; }
          while (bomb.by === bot.slot && !boom()) {
            const dX = (x0 + 4.6 * TILE) - bot.b.cx;
            if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
            yield;
          }
        } else {
          // Light Ember and sprint straight to Pass Window 1 (6.8t)!
          while ((bomb.by === null || bomb.by === bot.slot) && !boom()) {
            const dX = pass1 - bot.b.cx;
            if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
            yield;
          }
        }
      } else if (bot.slot === d0Pass1) {
        // Wait at 4.6t until d0Light passes Ember to us, then dash to Pass Window 1 (6.8t)!
        yield* walkTo(x0 + 4.6 * TILE, 10);
        while (bomb.by !== bot.slot && !boom()) {
          const dX = (x0 + 4.6 * TILE) - bot.b.cx;
          if (Math.abs(dX) > 8) bot.steer(Math.sign(dX));
          yield;
        }
        while (bomb.by === bot.slot && !boom()) {
          const dX = pass1 - bot.b.cx;
          if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
          yield;
        }
      } else {
        // Other Dim 0 players wait left of Ember until bomb is lit and moving!
        while ((bomb.by === null || bomb.by === d0Light) && !boom()) {
          const dX = (x0 + 0.8 * TILE - rank * 22) - bot.b.cx;
          if (Math.abs(dX) > 8) bot.steer(Math.sign(dX));
          yield;
        }
      }

      // Phase 2: Wait for Bulkhead Gate 0 (b1 | boom) AND for Dim 1's vaulter to clear 8.3t so Dim 1 never accidentally hands the bomb back!
      const vaulter1 = bot.w.players[d1Vault];
      while (!bot.on(`${r('b1')} | ${r('boom')}`) || (vaulter1.body.cx < x0 + 8.35 * TILE && !boom())) {
        const waitX = Math.min(x0 + 5.9 * TILE, x0 + 5.9 * TILE - rank * 24);
        const dX = waitX - bot.b.cx;
        if (Math.abs(dX) > 10) bot.steer(Math.sign(dX));
        yield;
      }
      const gate0 = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.dim === 0 && Math.abs(e.props.x + 16 - bot.at(r('gate0'))) < 8)!;
      yield* bot.until(() => gate0.slab.bottom < bot.floorAt(r('start')) - 44 || boom());

      // Runner(s) for Pass Window 2 go right across Ice + EvilLevi FIRST so already-used teammates never block them!
      if (bot.slot === d0Recv2) {
        yield* crossLeviOnIce(pass2);
        // Catch Ember from Dim 1 at Pass Window 2 (14.6t)!
        while (bomb.by !== bot.slot && !boom()) {
          const dX = pass2 - bot.b.cx;
          if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
          yield;
        }
        // Hit b2 (15.8t) to open Bulkhead Gate 1 for Dim 1!
        while (!bot.on(r('b2')) && !boom()) {
          const dX = b2X - bot.b.cx;
          if (Math.abs(dX) > 5) bot.steer(Math.sign(dX));
          yield;
        }
        if (d0Goal !== d0Recv2) {
          // Hand off to fresh d0Goal right past b2 (16.4t), NEVER jumping near Sleeping EvilLevi!
          const handX = x0 + 16.4 * TILE;
          while (bomb.by === bot.slot && !boom()) {
            const dX = handX - bot.b.cx;
            if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
            yield;
          }
        } else {
          // Tiptoe silently (NO JUMP!) past Sleeping EvilLevi straight to GOAL (22.0t)!
          while (!boom()) {
            const dX = goalX - bot.b.cx;
            if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
            yield;
          }
        }
      } else if (bot.slot === d0Goal) {
        yield* crossLeviOnIce(x0 + 16.5 * TILE);
        // Wait at 16.5t for handoff from d0Recv2, then tiptoe (NO JUMP!) past Sleeping EvilLevi to GOAL!
        while (bomb.by !== bot.slot && !boom()) {
          const dX = (x0 + 16.5 * TILE) - bot.b.cx;
          if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
          yield;
        }
        while (!boom()) {
          const dX = goalX - bot.b.cx;
          if (Math.abs(dX) > 6) bot.steer(Math.sign(dX));
          yield;
        }
      } else {
        // Already-used Dim 0 players are at the front of Dim 0: run straight through Gate 0, hit b2, and tiptoe cleanly
        // all the way to Final Gate 0 (22.2t), leaving Pass Window 2 (14.6t) completely unobstructed for d0Recv2!
        yield* crossLeviOnIce(x0 + 16.0 * TILE);
        const holdEnd = x0 + 22.3 * TILE - rank * 26;
        while (!boom()) {
          const dX = holdEnd - bot.b.cx;
          if (Math.abs(dX) > 10) bot.steer(Math.sign(dX));
          yield;
        }
      }

      // `boom` is done! Tiptoe (no jump) past Sleeping EvilLevi through Final Gate 0, staggered cleanly!
      yield* bot.idle(0.15 + rank * 0.08);
      const exitGoal = x0 + (TOTAL - 0.5) * TILE - rank * 34;
      while (bot.b.cx < exitGoal) {
        bot.right = true;
        yield;
      }
    },
  };
};

/**
 * Room 3 (Rift Code Vault — Stretch):
 * Shared CodeLock (dims: [0, 1, 0, 1], length: Math.max(4, n), emits: code).
 * Dim 0 has SinkPad D0 (safe1) + Ice under two downward Lasers (off: safe0 | code) guarding ▲/■;
 * Dim 1 has SinkPad D1 (safe0) + retractable Spikes (off: safe1 | code) + EvilLevi (rc at 4-7p) under ●/★!
 */
export const riftCodeVault = (): Stretch => {
  const TOTAL = 16.5;
  const RUNE_T = [5.4, 7.4, 9.8, 11.8];
  return {
    width: () => TOTAL * TILE,
    both(b, r) {
      const x0 = b.x, floor = b.y;
      b.mark(r('start'));
      b.add(CodeLock, {
        xs: RUNE_T.map((t) => x0 + t * TILE),
        y: floor - 86,
        zone: { x: x0 - 40, w: 14.5 * TILE },
        length: Math.max(4, b.n),
        emits: r('code'),
        dims: [0, 1, 0, 1],
      });
      for (let i = 0; i < 4; i++) b.mark(r(`rune${i}`), RUNE_T[i] * TILE + RUNE_W / 2);
    },
    lay(b, d, r) {
      const x0 = b.x, floor = b.y;
      // 0.0 .. 1.0: left resting curb
      b.flat(1.0);
      // 1.0 .. 2.8: SinkPad (Dim 0 emits safe1; Dim 1 emits safe0)
      const emits = d === 0 ? r('safe1') : r('safe0');
      b.mark(d === 0 ? r('pad0') : r('pad1'), 0.9 * TILE);
      placeFloorSinkPad(b, 1.8 * TILE, emits, {
        need: 1,
        depth: SINK_DEPTH,
        linger: 1.6,
        sinkSpeed: 14,
        perRider: 5,
        riseSpeed: 220,
        until: r('code'),
      });
      // 2.8 .. 4.0: right resting curb
      b.flat(1.2);

      if (d === 0) {
        // 4.0 .. 14.0: Ice + two downward Lasers (off: safe0 | code) guarding ▲ (5.4t) and ■ (9.8t)
        b.sign('Stand to disarm\nDim B spikes!', -3.4, 3.8);
        b.sign('Wait for Dim B...', 1.4, 4.8);
        b.flat(0.2);
        b.add(Ice, { x: b.x, y: floor, w: 9.2 * TILE });
        b.add(Laser, { x: x0 + 4.6 * TILE, y: floor - 6.0 * TILE, aim: 'down', off: `${r('safe0')} | ${r('code')}` });
        b.add(Laser, { x: x0 + 8.4 * TILE, y: floor - 6.0 * TILE, aim: 'down', off: `${r('safe0')} | ${r('code')}` });
        b.flat(9.8);
      } else {
        // 4.0 .. 14.0: Retractable flush Spikes (off: safe1 | code) + EvilLevi (rc at 4-7p) under ● (7.4t) and ★ (11.8t)
        b.sign('Stand to kill\nDim A lasers!', -3.4, 3.8);
        b.sign(b.n >= 4 ? 'RC Levi on patrol!' : 'Mind the floor!', 3.2, 4.8);
        b.add(Spikes, { x: x0 + 6.6 * TILE, y: floor - 22, w: 7.0 * TILE, off: `${r('safe1')} | ${r('code')}` });
        b.add(EvilLevi, {
          x: x0 + 6.6 * TILE,
          to: x0 + 13.5 * TILE,
          y: floor,
          startX: x0 + 10.2 * TILE,
          rc: b.n >= 4,
          speed: b.n >= 4 ? 100 : 62,
          lunge: false,
        });
        b.flat(10.0);
      }

      // 14.0 .. 14.8: Exit Gate (code, stay: true)
      gate(b, r('code'), d === 0 ? r('gate0') : r('gate1'), { stay: true });
      // 14.8 .. 16.5: exit bank
      b.flat(1.7);
    },
    *solve(bot, d, place, r) {
      const n = bot.w.n;
      const myCount = sideCount(n, d);
      const rank = myCount - 1 - place; // 0 = runner, 1 = pad operator (or rank 0 does both when myCount === 1)
      const x0 = bot.at(r('start')), floor = bot.floorAt(r('start'));
      const lock = bot.w.entities.find((e): e is CodeLock => e instanceof CodeLock && e.props.emits === r('code'))!;
      const myPad = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.dim === d && e.props.x >= x0 && e.props.x <= x0 + TOTAL * TILE)!;
      const otherPad = bot.w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.dim === (d ? 0 : 1) && e.props.x >= x0 && e.props.x <= x0 + TOTAL * TILE)!;
      const levi = d === 1 ? bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.dim === 1 && e.props.x >= x0 && e.props.x <= x0 + TOTAL * TILE)! : null;
      const done = () => lock.state.done;
      const mySafe = () => bot.on(d === 0 ? r('safe0') : r('safe1'));
      const padCenter = myPad.props.x + myPad.width / 2;
      const curbR = x0 + 3.4 * TILE;
      const curbL = x0 + 0.5 * TILE;
      const runnerSlot = (myCount - 1) * 2 + d;
      const runnerPlayer = bot.w.players[runnerSlot];

      // Helper to juggle SinkPad safely without ever sinking into pit spikes.
      let padResting = false;
      const tickPad = (wantOn: boolean) => {
        if (myPad.sunk > 0.52) padResting = true;
        if (padResting && myPad.sunk < 0.12) padResting = false;
        const dest = wantOn && !padResting ? padCenter : curbL;
        const dx = dest - bot.b.cx;
        if (Math.abs(dx) > 5) bot.steer(Math.sign(dx));
        if ((!wantOn || padResting) && bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
      };

      // Spare players (rank >= 2): stay safely on the left curb until code unlocks!
      const exitX = x0 + (TOTAL - 0.5) * TILE - rank * 34;
      if (rank >= 2) {
        const waitX = x0 + 0.45 * TILE - (rank - 2) * 26;
        while (!done()) {
          const dx = waitX - bot.b.cx;
          if (Math.abs(dx) > 8) bot.steer(Math.sign(dx));
          yield;
        }
        yield* bot.idle(0.2 + rank * 0.1);
        while (bot.b.cx < exitX) {
          if (d === 1 && levi && levi.awake && Math.abs(levi.x - bot.b.cx) < 48 && bot.b.cx < x0 + 13.8 * TILE) bot.action = true;
          else bot.right = true;
          yield;
        }
        return;
      }

      // Dedicated SinkPad operator when this side has >= 2 players (rank === 1):
      if (myCount >= 2 && rank === 1) {
        // Wait for our runner (rank 0) to walk cleanly past the SinkPad onto curbR first!
        while (runnerPlayer.body.x < myPad.pad.right + 6 && !done()) {
          const dx = curbL - bot.b.cx;
          if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
          yield;
        }
        while (!done()) {
          const next = lock.code[lock.at];
          const otherNeedsSafe = next % 2 !== d;
          tickPad(otherNeedsSafe);
          yield;
        }
        if (bot.b.bottom > floor + 2) yield* bot.hopTo(curbL);
        yield* bot.idle(0.2);
        while (bot.b.cx < exitX) {
          if (d === 1 && levi && levi.awake && Math.abs(levi.x - bot.b.cx) < 48 && bot.b.cx < x0 + 13.8 * TILE) bot.action = true;
          else bot.right = true;
          yield;
        }
        return;
      }

      // Runner (rank === 0): headbutts our side's runes — and if myCount === 1 (2-3p), also operates our SinkPad!
      if (myCount >= 2) {
        // Hop cleanly over any teammates at curbL and straight across the 1.8t SinkPad onto curbR!
        while (bot.b.cx < curbR - 6 && !done()) {
          const blocked = bot.w.players.some((o) => o.present && o.body.dim === d && o.slot !== bot.slot && o.body.cx > bot.b.cx && o.body.cx - bot.b.cx < 40);
          bot.right = true;
          if (bot.p.grounded) {
            if (blocked || bot.b.cx > x0 + 0.72 * TILE || bot.b.bottom > floor + 1) bot.jump = true;
          } else {
            bot.jump = bot.b.vy < 0;
          }
          yield;
        }
      }
      while (!done()) {
        const next = lock.code[lock.at];
        if (next % 2 !== d) {
          if (myCount === 1) {
            tickPad(true);
            yield;
          } else {
            // Return cleanly to curbR while the other dimension takes its turn.
            if (d === 1 && levi && levi.awake && Math.abs(levi.x - bot.b.cx) < 52 && bot.b.cx > x0 + 6.0 * TILE) {
              if (bot.w.caller !== bot.slot) bot.action = true;
              else bot.jump = bot.p.grounded;
              yield;
              continue;
            }
            if (bot.b.cx > curbR + 10) {
              if (!mySafe() && bot.b.cx > x0 + 4.2 * TILE) {
                if (bot.w.caller !== bot.slot) bot.action = true;
              } else {
                bot.left = true;
              }
            } else if (bot.b.cx < curbR - 10) {
              bot.right = true;
            }
            yield;
          }
          continue;
        }

        // It's our side's rune! If we were in the SinkPad pit, hop back up to the right curb first.
        if (bot.b.bottom > floor + 2) {
          bot.right = true;
          bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
          continue;
        }

        const targetX = bot.at(r(`rune${next}`));
        // Wait at curbR until our hazard is cleanly disabled AND otherPad has plenty of sink margin before resting!
        const safeEnoughToEnter = mySafe() && (bot.b.cx > x0 + 4.3 * TILE || otherPad.sunk < 0.25);
        if (!safeEnoughToEnter) {
          if (bot.b.cx > x0 + 4.2 * TILE) {
            if (!mySafe() && bot.w.caller !== bot.slot) bot.action = true;
            else bot.left = true;
          } else {
            const dx = curbR - bot.b.cx;
            if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
          }
          yield;
          continue;
        }

        // Move cleanly to targetX (jumping over or Stone-shielding Dim 1's EvilLevi!)
        if (d === 1 && levi && levi.awake && bot.b.cx > x0 + 5.8 * TILE) {
          const dist = levi.x - bot.b.cx;
          if (Math.abs(dist) < 54) {
            if (bot.w.caller !== bot.slot) {
              bot.action = true;
              yield;
              continue;
            } else if (bot.p.grounded) {
              bot.jump = true;
              yield;
              continue;
            }
          }
        }
        const dx = targetX - bot.b.cx;
        if (Math.abs(dx) > 7 || Math.abs(bot.b.vx) > 95) {
          if (!(Math.abs(dx) < 26 && Math.abs(bot.b.vx) > 90 && Math.sign(bot.b.vx) === Math.sign(dx))) {
            bot.steer(Math.sign(dx));
          }
          yield;
          continue;
        }

        // Lined up right under the rune! Wait for caller to arm lock (and for EvilLevi to clear in Dim 1), then hop to headbutt!
        if (!lock.armed || (d === 1 && levi && levi.awake && Math.abs(levi.x - targetX) < 62)) {
          if (d === 1 && levi && levi.awake && Math.abs(levi.x - bot.b.cx) < 56 && bot.w.caller !== bot.slot) {
            bot.action = true;
          }
          yield;
          continue;
        }
        // Jump straight up to headbutt!
        bot.jump = true; yield;
        while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
          bot.jump = bot.b.vy < 0;
          const dAir = targetX - bot.b.cx;
          if (Math.abs(dAir) > 4) bot.steer(Math.sign(dAir));
          yield;
        }
        yield* bot.idle(0.1);
      }

      // Code unlocked! Everyone strolls out Exit Gate (staggered cleanly so nobody blocks rear teammates!).
      yield* bot.idle(0.15);
      while (bot.b.cx < exitX) {
        if (d === 1 && levi && levi.awake && Math.abs(levi.x - bot.b.cx) < 48 && bot.b.cx < x0 + 13.8 * TILE) {
          bot.action = true;
        } else {
          bot.right = true;
        }
        yield;
      }
    },
  };
};

/**
 * Room 4 (Lunar Pinball — Stretch):
 * ONLY Dim 1 has Flipper(need: 1, emits: flip)!
 * Dim 0 bounces Pink MoonZone + Pink Bumper (!flip & !d0), Stone anvil-drops onto 3.6t Mid-Deck `fan1`
 * -> powers Dim 1's silent Updraft 1 past Sleeping EvilLevi onto Dim 1's 3.6t Mid-Deck
 * -> Dim 1 jumps ONCE to flip Pink -> Teal
 * -> Dim 0 bounces Teal MoonZone + Teal Bumper (flip | d0) onto 6.4t Sky Penthouse `d0` (powering Dim 1's Updraft 2)
 * -> Dim 1 crosses Teal Bridge + Updraft 2 onto 6.4t Sky Penthouse `d1`
 * -> both drop right to `d0 & d1` Exit Gate!
 */
export const lunarPinball = (): Stretch => {
  const TOTAL = 14.8;
  return {
    width: () => TOTAL * TILE,
    both(b, r) {
      b.mark(r('start'));
    },
    lay(b, d, r) {
      const x0 = b.x, floor = b.y;
      const doneExpr = `${r('d0')} & ${r('d1')}`;

      if (d === 0) {
        // Pink MoonZone + Pink Bumper (!flip & !d0) -> 3.6t Mid-Deck `fan1`
        const pinkWhen = `!${r('flip')} & !${r('d0')}`;
        const tealWhen = `${r('flip')} | ${r('d0')}`;
        b.sign('Pink pinball ->\nAnvil-drop the fan!', 0.3, 3.8);
        b.sign('Hold for Teal!', 4.2, 6.2);
        b.sign('Penthouse A', 8.6, 8.8);
        b.add(MoonZone, { x: x0 + 0.4 * TILE, y: floor - 7.8 * TILE, w: 7.0 * TILE, h: 8.0 * TILE, gravity: 0.38, when: pinkWhen });
        b.add(Bumper, { x: x0 + 2.2 * TILE, y: floor - 1.75 * TILE, r: 22, power: 740, color: '#ff6f91', when: pinkWhen });
        b.mark(r('pinkBump'), 2.2 * TILE);

        // 3.6t Mid-Deck (one-way) + Button(fan1, non-latch)
        b.block(4.0, 3.6, 3.8, 0.45, true);
        b.add(Button, { x: x0 + 4.8 * TILE, y: floor - 3.6 * TILE, w: 56, emits: r('fan1'), need: 1, linger: 0.9, until: doneExpr });
        b.mark(r('fan1'), 4.8 * TILE + 28);

        // Teal MoonZone + Teal Bumper (flip | d0) -> 6.4t Sky Penthouse `d0`
        b.add(MoonZone, { x: x0 + 4.0 * TILE, y: floor - 10.2 * TILE, w: 8.4 * TILE, h: 6.8 * TILE, gravity: 0.38, when: tealWhen });
        b.add(Bumper, { x: x0 + 6.3 * TILE, y: floor - 5.35 * TILE, r: 22, power: 720, color: '#38c6c0', when: tealWhen });
        b.mark(r('tealBump'), 6.3 * TILE);

        // 6.4t Sky Penthouse (one-way) + Button(d0, non-latch)
        b.block(8.4, 6.4, 3.4, 0.45, true);
        b.add(Button, { x: x0 + 9.4 * TILE, y: floor - 6.4 * TILE, w: 56, emits: r('d0'), need: 1, linger: 0.9, until: doneExpr });
        b.mark(r('d0'), 9.4 * TILE + 28);

        b.flat(12.8);
        gate(b, doneExpr, r('gate0'), { stay: true });
        b.flat(1.2);
      } else {
        // ONLY Dim 1 has Flipper(need: 1, emits: flip)!
        b.sign('Shhh! Float up,\nNEVER jump down here!', 0.3, 3.8);
        b.sign('Jump ONCE -> Teal!', 3.8, 6.2);
        b.sign('Penthouse B', 9.2, 8.8);
        b.add(Flipper, { x: x0, y: floor - 10.5 * TILE, w: 12.8 * TILE, h: 11.0 * TILE, need: 1, emits: r('flip') });

        // Sleeping EvilLevi guards the entire ground floor: jumping on the floor wakes him!
        b.add(EvilLevi, { x: x0 + 0.8 * TILE, to: x0 + 10.6 * TILE, y: floor, startX: x0 + 5.6 * TILE, sleep: true, speed: 74 });

        // Silent Updraft 1 (when: fan1) lifts Dim 1 silently onto 3.6t Mid-Deck (> 120px wake height!)
        b.add(Updraft, { x: x0 + 1.6 * TILE, y: floor, w: 2.0 * TILE, h: 4.5 * TILE, speed: 330, when: r('fan1') });
        b.mark(r('fan1Zone'), 2.6 * TILE);

        // 3.6t Mid-Deck (one-way)
        b.block(3.8, 3.6, 2.6, 0.45, true);
        b.mark(r('mid1'), 5.1 * TILE);

        // Teal Bridge (FlipBlock, tone: 1, when: flip) + Updraft 2 (when: d0)
        b.add(FlipBlock, { x: x0 + 6.4 * TILE, y: floor - 3.6 * TILE, w: 2.6 * TILE, h: 0.45 * TILE, when: r('flip'), tone: 1, oneWay: true });
        b.add(Updraft, { x: x0 + 7.2 * TILE, y: floor - 3.6 * TILE, w: 1.8 * TILE, h: 3.8 * TILE, speed: 320, when: r('d0') });
        b.mark(r('fan2Zone'), 8.1 * TILE);

        // 6.4t Sky Penthouse (one-way) + Button(d1, non-latch)
        b.block(9.2, 6.4, 2.6, 0.45, true);
        b.add(Button, { x: x0 + 9.8 * TILE, y: floor - 6.4 * TILE, w: 56, emits: r('d1'), need: 1, linger: 0.9, until: doneExpr });
        b.mark(r('d1'), 9.8 * TILE + 28);

        b.flat(12.8);
        gate(b, doneExpr, r('gate1'), { stay: true });
        b.flat(1.2);
      }
    },
    *solve(bot, d, place, r) {
      const n = bot.w.n;
      const myCount = sideCount(n, d);
      const rank = myCount - 1 - place; // 0 = lead climber
      const x0 = bot.at(r('start')), floor = bot.floorAt(r('start'));
      const midY = floor - 3.6 * TILE, skyY = floor - 6.4 * TILE;
      const gateEnt = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.dim === d && e.props.when === `${r('d0')} & ${r('d1')}`)!;
      const unlocked = () => gateEnt.state.gone;

      // Spare teammates (rank > 0) wait cleanly near the start (silent in Dim 1!) until the Exit Gate pops open!
      const exitX = x0 + (TOTAL - 0.4) * TILE - rank * 34;
      const leadP = bot.w.players[(myCount - 1) * 2 + d];
      if (rank > 0) {
        const waitX = x0 + 0.2 * TILE - (rank - 1) * 28;
        while (!unlocked()) {
          // If we arrived ahead of our lead climber on the ground floor, step right past Updraft 1 so we never block them!
          if (d === 1 && bot.b.cx > leadP.body.cx - 8 && leadP.body.bottom > midY + 12) {
            if (bot.b.cx < x0 + 4.4 * TILE) bot.right = true;
          } else {
            const dx = waitX - bot.b.cx;
            if (Math.abs(dx) > 8) bot.steer(Math.sign(dx));
          }
          yield;
        }
        yield* bot.idle(0.15 + rank * 0.12);
        // Walk steadily (NEVER jump in Dim 1 near Sleeping EvilLevi!) straight out!
        while (bot.b.cx < exitX) {
          bot.right = true;
          yield;
        }
        return;
      }

      if (d === 0) {
        // Lead Dim 0:
        // Step 1: Bounce Pink MoonZone + Pink Bumper up to 3.6t Mid-Deck and STONE anvil-drop onto `fan1`!
        const fan1X = bot.at(r('fan1')), d0X = bot.at(r('d0'));
        const pinkX = bot.at(r('pinkBump')), tealX = bot.at(r('tealBump'));
        while (!bot.on(r('flip')) && !unlocked()) {
          if (bot.b.bottom <= midY + 4 && bot.b.cx >= x0 + 4.1 * TILE && bot.b.cx <= x0 + 7.3 * TILE) {
            if (bot.b.bottom < midY - 6 && Math.abs(bot.b.cx - fan1X) < 32) {
              bot.action = true; // Stone anvil-drop straight onto fan1!
            } else {
              const dx = fan1X - bot.b.cx;
              if (Math.abs(dx) > 5) bot.steer(Math.sign(dx));
            }
          } else if (bot.p.grounded && bot.b.bottom >= floor - 6) {
            // Stand RIGHT of Pink Bumper and jump LEFT straight into its right side (|nx| >> 0.35) to launch UP-RIGHT!
            const takeX = pinkX + 38;
            if (Math.abs(bot.b.cx - takeX) > 10) {
              bot.steer(Math.sign(takeX - bot.b.cx));
            } else {
              bot.jump = true;
              bot.left = true;
            }
          } else {
            bot.jump = bot.b.vy < 0;
            if (bot.b.bottom < midY - 12 && bot.b.cx > x0 + 4.3 * TILE && bot.b.cx < x0 + 6.8 * TILE) {
              bot.action = true;
            } else if (bot.b.vx > 80 || bot.b.bottom < midY + 24) {
              const dx = fan1X - bot.b.cx;
              if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
            } else {
              bot.left = true;
            }
          }
          yield;
        }

        // Step 2: `flip` is ON (Teal)! Bounce Teal MoonZone + Teal Bumper onto 6.4t Sky Penthouse and hold `d0`!
        while (!unlocked()) {
          if (bot.b.bottom <= skyY + 4 && bot.b.cx >= x0 + 8.5 * TILE && bot.b.cx <= x0 + 11.7 * TILE) {
            if (bot.b.bottom < skyY - 6 && Math.abs(bot.b.cx - d0X) < 32) {
              bot.action = true;
            } else {
              const dx = d0X - bot.b.cx;
              if (Math.abs(dx) > 5) bot.steer(Math.sign(dx));
            }
          } else if (bot.p.grounded && bot.b.bottom <= midY + 6 && bot.b.bottom >= midY - 6) {
            // Stand RIGHT of Teal Bumper and jump LEFT straight into its right side to launch UP-RIGHT!
            const takeX = tealX + 38;
            if (Math.abs(bot.b.cx - takeX) > 10) {
              bot.steer(Math.sign(takeX - bot.b.cx));
            } else {
              bot.jump = true;
              bot.left = true;
            }
          } else if (bot.p.grounded && bot.b.bottom >= floor - 6) {
            yield;
          } else {
            bot.jump = bot.b.vy < 0;
            if (bot.b.bottom < skyY - 12 && bot.b.cx > x0 + 8.7 * TILE && bot.b.cx < x0 + 11.3 * TILE) {
              bot.action = true;
            } else if (bot.b.vx > 80 || bot.b.bottom < skyY + 24) {
              const dx = d0X - bot.b.cx;
              if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
            } else {
              bot.left = true;
            }
          }
          yield;
        }

        // Exit Gate is permanently open! Drop right off Sky Penthouse (x = 12.1t) and walk out!
        while (bot.b.bottom < floor - 6) {
          const dx = (x0 + 12.1 * TILE) - bot.b.cx;
          if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
          yield;
        }
        yield* bot.idle(0.15);
        while (bot.b.cx < x0 + (TOTAL - 0.4) * TILE) { bot.right = true; yield; }
        return;
      }

      // --- LEAD DIM 1 ---
      const fan1Zone = bot.at(r('fan1Zone')), mid1X = bot.at(r('mid1')), fan2Zone = bot.at(r('fan2Zone')), d1X = bot.at(r('d1'));
      // Step 1: Walk SILENTLY (no jump!) into Updraft 1, float up past Sleeping EvilLevi onto 3.6t Mid-Deck!
      while (bot.b.bottom > midY + 4 || bot.b.cx < x0 + 3.9 * TILE) {
        if (bot.b.bottom <= midY - 6) {
          bot.right = true;
        } else {
          const dx = fan1Zone - bot.b.cx;
          if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
        }
        yield;
      }
      yield* bot.until(() => bot.p.grounded);
      // Walk to middle of 3.6t Mid-Deck and jump ONCE to flip Pink -> Teal!
      while (Math.abs(bot.b.cx - mid1X) > 6) { bot.steer(Math.sign(mid1X - bot.b.cx)); yield; }
      if (!bot.on(r('flip'))) {
        yield* bot.hop();
        yield* bot.until(() => bot.on(r('flip')));
      }

      // Step 2: Cross Teal Bridge into Updraft 2, wait for `d0`, float up onto 6.4t Sky Penthouse and hold `d1`!
      while (!unlocked()) {
        if (bot.b.bottom <= skyY + 4 && bot.b.cx >= x0 + 9.3 * TILE) {
          const dx = d1X - bot.b.cx;
          if (Math.abs(dx) > 5) bot.steer(Math.sign(dx));
        } else if (bot.b.bottom <= skyY - 6) {
          bot.right = true;
        } else {
          const dx = fan2Zone - bot.b.cx;
          if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
        }
        yield;
      }

      // Exit Gate is permanently open! Drop right off Sky Penthouse (12.1t, cleanly past Sleeping EvilLevi!) and exit!
      while (bot.b.bottom < floor - 6) {
        const dx = (x0 + 12.1 * TILE) - bot.b.cx;
        if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
        yield;
      }
      yield* bot.idle(0.15);
      while (bot.b.cx < x0 + (TOTAL - 0.4) * TILE) { bot.right = true; yield; }
    },
  };
};

/**
 * Room 5 (Ghost Shift — Penultimate Climax Stretch):
 * Shared Rec(need: n, live: true, stop: true) + shared Echo(seconds: lerpN(n, 8.5, 10.5)).
 * Dim 0 bounces MoonZone + Neon Bumper up to 5.2t Sky Perch (aligned identically with Dim 1's 4-walled
 * Sealed Glass Vault holding `vault` button need: side0!) while Dim 1 stands as Stone on bridge marks under
 * EvilLevi (rc at 4-7p) directly beneath Dim 0's 6.0t (2-3p) / 8.8t (4-7p) Bottomless Abyss!
 * On playback, Dim 0's ghosts materialize inside Dim 1's Sealed Vault to lift Dim 1's Toothed Crusher (vault | d1done)
 * while Dim 1's ghosts form a floating Ghost Bridge across Dim 0's abyss to `d0done` (rescue bridge stay: true)!
 */
export const ghostShift = (): Stretch => {
  const layout = (n: number) => {
    const s0 = sideCount(n, 0), s1 = sideCount(n, 1);
    const recW = Math.max(76, s0 * (PLAYER.w + 8) + 12); // px
    const perchW = Math.max(3.4 * TILE, s0 * 38 + 36); // px
    const leftBlock = Math.max(recW, perchW) + 3.0 * TILE; // px before abyss lip (plenty of clear room past Bumper!)
    const abyssW = n >= 4 ? 8.8 : 6.0; // tiles
    const farW = 4.6 * TILE; // far bank + crusher + buttons + exit gate
    const totalPx = Math.round(leftBlock + abyssW * TILE + farW);
    return { s0, s1, recW, perchW, leftBlock: Math.round(leftBlock), abyssW, totalPx };
  };

  return {
    width: (n) => layout(n).totalPx,
    both(b, r) {
      b.uses('stone');
      const { recW, totalPx } = layout(b.n);
      const x0 = b.x, floor = b.y;
      b.mark(r('start'));

      // Shared Rec button (need: n, live: true, stop: true)
      const recX = x0 + Math.round(0.4 * TILE);
      b.add(Button, { x: recX, y: floor, w: recW, emits: r('rec'), need: b.n, live: true, stop: true });
      b.mark(r('rec'), Math.round(0.4 * TILE) + recW / 2);

      // Shared Echo capturing BOTH dimensions across the entire arena!
      b.add(Echo, {
        x: x0 - 40,
        y: floor - 9.2 * TILE,
        w: totalPx + 40,
        h: 9.8 * TILE,
        seconds: lerpN(b.n, 8.5, 10.5),
        rec: r('rec'),
      });
    },
    lay(b, d, r) {
      const { s0, s1, perchW, leftBlock, abyssW, totalPx } = layout(b.n);
      const x0 = b.x, floor = b.y;
      const perchX = x0 + Math.round(0.4 * TILE);
      const perchY = floor - 5.2 * TILE;
      const abyssX = x0 + leftBlock;
      const farX = abyssX + Math.round(abyssW * TILE);
      const doneExpr = `${r('d0done')} & ${r('d1done')}`;

      if (d === 0) {
        // MoonZone + Neon Bumper launch bay up to 5.2t Sky Perch (exact x/y/w match to Dim 1's Sealed Vault!)
        const bumpX = perchX + perchW + Math.round(1.05 * TILE);
        b.sign('Record together!', 0.4, 2.8);
        b.sign('Perch here ->\nHaunt Dim B vault!', 0.5, 8.2);
        b.add(MoonZone, { x: x0 + 0.1 * TILE, y: floor - 9.0 * TILE, w: bumpX - x0 + Math.round(1.0 * TILE), h: 9.2 * TILE, gravity: 0.38 });
        b.add(Bumper, { x: bumpX, y: floor - 1.65 * TILE, r: 22, power: 750, color: '#ff2ec4' });
        b.mark(r('bump'), bumpX - x0);

        // 5.2t Sky Perch (one-way so players can soar up cleanly and Stone anvil-drop onto it!)
        b.block((perchX - x0) / TILE, 5.2, perchW / TILE, 0.45, true);
        b.mark(r('perch'), (perchX - x0) + perchW / 2);

        // Entry floor up to abyss lip
        b.flatPx(leftBlock).mark(r('abyss'));
        b.sign('Trust your\nghost bridge!', 0.6, 3.4);

        // Bottomless Abyss (6.0t / 8.8t) + permanent rescue bridge when `d0done` latches!
        bridge(b, abyssW, r('d0done'), { stay: true });
        b.mark(r('far0'));

        // Far bank: Latch `d0done` -> Exit Gate (`d0done & d1done`, stay: true)
        b.sign('Two worlds...', 0.2, 3.6);
        b.flat(0.6);
        button(b, r('d0done'), 1, { latch: true, w: 52 });
        b.flat(0.9);
        gate(b, doneExpr, r('gate0'), { stay: true });
        const rem = x0 + totalPx - b.x;
        if (rem > 0) b.flatPx(rem);
      } else {
        // Dim 1's 4-walled Sealed Glass Vault aligned pixel-for-pixel with Dim 0's 5.2t Sky Perch!
        const pDx = (perchX - x0) / TILE, pTw = perchW / TILE;
        b.sign('Stand on the marks!\n(Stone shields Levi!)', 0.4, 3.2);
        b.sign('Dim A ghosts\nunlock this vault!', 0.5, 9.2);
        b.block(pDx, 5.2, pTw, 0.45); // Vault floor (exact top = floor - 5.2 * TILE!)
        b.block(pDx, 7.6, pTw, 0.45); // Vault ceiling
        b.block(pDx - 0.45, 7.6, 0.45, 2.85); // Vault left wall
        b.block(pDx + pTw, 7.6, 0.45, 2.85); // Vault right wall
        b.add(Button, { x: perchX + 6, y: perchY, w: perchW - 12, emits: r('vault'), need: s0, linger: 0.7 });
        b.mark(r('vault'), (perchX - x0) + perchW / 2);

        // Solid floor under Dim 0's abyss recessed by PLAYER.h (36px) so Dim 1's ghosts form a FLUSH Ghost Bridge!
        b.flatPx(leftBlock);
        const trenchY = floor + PLAYER.h;
        for (let j = 0; j < s1; j++) {
          const mx = ((j + 1) / (s1 + 1)) * abyssW * TILE;
          b.mark(r(`mark${j}`), Math.round(mx));
        }
        b.add(EvilLevi, {
          x: abyssX + 1.0 * TILE,
          to: farX - 0.5 * TILE,
          y: trenchY,
          startX: abyssX + (abyssW * 0.65) * TILE,
          rc: b.n >= 4,
          speed: b.n >= 4 ? 104 : 64,
          lunge: false,
        });
        b.risePx(-PLAYER.h).flatPx(Math.round(abyssW * TILE)).risePx(PLAYER.h);

        // Toothed Crusher Gate (crush: true, when: vault | d1done) sealing Dim 1's far bank!
        b.sign('Dash when\nghosts arrive!', -3.2, 3.6);
        b.block(0, 30, 1.1, 30 - 3.0);
        b.add(Mover, {
          x: b.x,
          y: floor - 120,
          w: 44,
          h: 120,
          dy: -114,
          when: `${r('vault')} | ${r('d1done')}`,
          look: 'gate',
          crush: true,
          speed: 380,
          returnSpeed: 240,
        });
        b.mark(r('crusher'), 22).flat(1.1);

        // Latch `d1done` right past the Crusher -> Exit Gate (`d0done & d1done`, stay: true)!
        b.sign('...one crew!', 0.2, 3.6);
        b.flat(0.2);
        button(b, r('d1done'), 1, { latch: true, w: 52 });
        b.flat(0.4);
        gate(b, doneExpr, r('gate1'), { stay: true });
        const rem = x0 + totalPx - b.x;
        if (rem > 0) b.flatPx(rem);
      }
    },
    *solve(bot, d, place, r) {
      const n = bot.w.n;
      const { s0, s1, perchW, totalPx } = layout(n);
      const rank = (d === 0 ? s0 : s1) - 1 - place;
      const x0 = bot.at(r('start')), floor = bot.floorAt(r('start'));
      const recX = bot.at(r('rec')), perchY = floor - 5.2 * TILE;
      const tape = bot.w.entities.find((e): e is Echo => e instanceof Echo && e.props.rec === r('rec'))!;
      const gateEnt = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.dim === d && e.props.when === `${r('d0done')} & ${r('d1done')}`)!;
      const unlocked = () => gateEnt.state.gone;

      // Step 1: Everyone stands still on shared Rec button until Echo starts recording!
      // Use bot.hold so any player landing on a head steps cleanly down onto Rec with dir === 0!
      const recSpot = recX + ((d === 0 ? s0 : s1) === 1 ? 0 : (place - ((d === 0 ? s0 : s1) - 1) / 2) * 32);
      yield* bot.hold(recSpot, () => tape.mode === 'rec');

      if (d === 0) {
        // --- DIM 0 RECORDING PHASE ---
        // Bounce MoonZone + Neon Bumper up onto 5.2t Sky Perch and STONE anvil-drop onto our exact Vault slot!
        // Assign slots left-to-right by arrival order (`rank = 0` takes LEFTMOST) so later arrivals NEVER land on heads!
        const perchX = x0 + Math.round(0.4 * TILE);
        const bumpX = bot.at(r('bump'));
        const slotSpacing = s0 === 1 ? 0 : Math.min(36, (perchW - 44) / (s0 - 1));
        const myPerchX = s0 === 1 ? perchX + perchW / 2 : perchX + 22 + rank * slotSpacing;
        const abyssX = bot.at(r('abyss')), far0 = bot.at(r('far0')), d0doneX = bot.at(r('d0done'));

        // Stagger Dim 0 launches cleanly (0.65s apart) so nobody collides mid-air at bumpX!
        const stageRec = x0 + 0.6 * TILE + place * 26;
        for (let t = 0; t < Math.round(rank * 0.65 * 60) && tape.mode === 'rec'; t++) {
          const dx = stageRec - bot.b.cx;
          if (Math.abs(dx) > 8) bot.steer(Math.sign(dx));
          yield;
        }
        while (tape.mode === 'rec') {
          if (bot.b.bottom <= perchY + 4 && bot.b.cx >= perchX + 10 && bot.b.cx <= perchX + perchW - 10) {
            if (bot.p.grounded && Math.abs(bot.b.bottom - perchY) <= 2) {
              const dx = myPerchX - bot.b.cx;
              if (Math.abs(dx) > 5) bot.steer(Math.sign(dx));
              else bot.action = true; // Stone holds rock-steady ON the Sky Perch floor (-208)!
            } else if (!bot.p.grounded && bot.b.bottom < perchY - 8 && Math.abs(bot.b.cx - myPerchX) < 26) {
              bot.action = true; // Anvil-drop cleanly onto our unoccupied slot!
            } else {
              const dx = myPerchX - bot.b.cx;
              bot.steer(Math.abs(dx) > 4 ? Math.sign(dx) : 1); // Step off any friend's head onto perchY!
            }
          } else if (bot.p.grounded && bot.b.bottom >= floor - 6) {
            // Jump from 72px LEFT of the Neon Bumper in MoonZone so we arc onto its TOP-LEFT -> huge upward launch (> 5.2t)!
            const takeX = bumpX - 72;
            if (Math.abs(bot.b.cx - takeX) > 12) {
              bot.steer(Math.sign(takeX - bot.b.cx));
            } else {
              bot.jump = true;
              bot.right = true;
            }
          } else {
            bot.jump = bot.b.vy < 0;
            if (bot.b.bottom < perchY - 12 && Math.abs(bot.b.cx - myPerchX) < 24) {
              bot.action = true; // Stone anvil-drop straight onto our exact slot on Sky Perch!
            } else if (bot.b.bottom < perchY + 24 || bot.b.vy < -480) {
              const dx = myPerchX - bot.b.cx;
              if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
            } else {
              // Steer cleanly over the top-left of the Bumper to trampoline skyward!
              const dx = (bumpX - 10) - bot.b.cx;
              if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
            }
          }
          yield;
        }

        // --- DIM 0 PLAYBACK PHASE ---
        // Wait 1.2s on Sky Perch so Dim 1's ghosts finish jogging off leftBlock into the abyss (never ride a ghost head!).
        for (let t = 0; t < 72; t++) { bot.action = true; yield; }
        // Rightmost player on Sky Perch (rank === s0 - 1) drops off the RIGHT edge (Stone-dropping between Perch & Bumper),
        // then walks cleanly under the Bumper to cross the Ghost Bridge! All others (to their left) drop off the LEFT edge!
        const isCrosser = rank === s0 - 1;
        while (bot.b.bottom < floor - 6) {
          if (isCrosser) {
            if (bot.b.bottom >= floor - 42 && bot.b.cx > perchX + perchW + 24) {
              // If ever caught on a moving ghost's head near floor, step LEFT off it immediately!
              bot.left = true;
            } else if (bot.b.cx < perchX + perchW + 18) {
              bot.right = true;
            } else {
              bot.action = true; // Stone anvil-drops straight to floor cleanly LEFT of Bumper!
            }
          } else {
            if (bot.b.cx > perchX - 18) {
              bot.left = true;
            } else {
              bot.action = true; // Drop cleanly on the far left well clear of Bumper and Crosser!
            }
          }
          yield;
        }
        yield* bot.until(() => bot.p.grounded);

        const marks = Array.from({ length: s1 }, (_, j) => bot.at(r(`mark${j}`)));
        const ghostsReady = () => {
          if (tape.mode !== 'play' || tape.left < 2.2) return false;
          // Check that there is an active Echo figure stationed flush at every bridge mark (head at y = floor)!
          return marks.every((mx) =>
            tape.figures.some((f) => f.active && Math.abs(f.cx - mx) < 16 && Math.abs(f.y - floor) <= 4),
          );
        };

        if (isCrosser) {
          // Crosser hops across the floating Ghost Bridge to latch `d0done` (extending the permanent rescue bridge)!
          while (!bot.on(r('d0done'))) {
            if (bot.b.cx >= far0 + 4) {
              const dx = d0doneX - bot.b.cx;
              if (Math.abs(dx) > 5) bot.steer(Math.sign(dx));
              yield;
              continue;
            }
            // Wait at abyss lip (well right of Bumper!) until ghosts are solidly stationed at the bridge marks!
            while (!ghostsReady() && !bot.on(r('d0done'))) {
              const dx = (abyssX - 22) - bot.b.cx;
              if (Math.abs(dx) > 6) bot.steer(Math.sign(dx));
              yield;
            }
            if (bot.on(r('d0done'))) break;
            yield* bot.walk(abyssX - 14);
            for (const mx of marks) {
              yield* bot.hopTo(mx);
            }
            yield* bot.hopTo(far0 + 24);
          }
          // Wait near Exit Gate 0 until `d1done` also latches!
          while (!unlocked()) {
            const dx = (d0doneX + 18) - bot.b.cx;
            if (Math.abs(dx) > 8) bot.steer(Math.sign(dx));
            yield;
          }
        } else {
          // Other Dim 0 players wait on the far left until `d0done` slides the permanent rescue bridge out!
          const bridgeEnt = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.dim === 0 && e.props.when === r('d0done'))!;
          const waitX = x0 + 0.5 * TILE + rank * 26;
          while (!bot.on(r('d0done')) || bridgeEnt.slab.x < abyssX - 4) {
            const dx = waitX - bot.b.cx;
            if (Math.abs(dx) > 8) bot.steer(Math.sign(dx));
            yield;
          }
          yield* bot.idle(0.15 + rank * 0.12);
          yield* bot.go(d0doneX - (s0 - 1 - rank) * 24, { tol: 12, max: 5 });
          yield* bot.until(unlocked);
        }

        // Exit in physical arrival order: isCrosser is rightmost on far bank, followed by rank = s0 - 2 .. 0!
        const orderFromFront = isCrosser ? 0 : s0 - 1 - rank;
        yield* bot.idle(0.12 + orderFromFront * 0.08);
        yield* bot.go(x0 + totalPx - 18 - orderFromFront * 34, { through: true });
        return;
      }

      // --- DIM 1 RECORDING PHASE ---
      // Walk onto our assigned bridge mark under Dim 0's abyss and hold STONE under EvilLevi until playback starts!
      const myMark = bot.at(r(`mark${place}`));
      const levi = bot.w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.dim === 1 && e.props.x >= x0 && e.props.x <= x0 + totalPx)!;
      const crusherX = bot.at(r('crusher')), d1doneX = bot.at(r('d1done'));
      const crusher = bot.w.entities.find((e): e is Mover => e instanceof Mover && e.dim === 1 && e.crush && e.props.x >= x0 && e.props.x <= x0 + totalPx)!;

      while (tape.mode === 'rec') {
        const dx = myMark - bot.b.cx;
        if (Math.abs(dx) <= 6) {
          bot.action = true; // Hold Stone rock-steady on the bridge mark!
        } else if (levi.awake && Math.abs(levi.x - bot.b.cx) < 64 && bot.b.cx > x0 + 2 * TILE) {
          bot.action = true; // Shield briefly as EvilLevi passes!
        } else {
          bot.steer(Math.sign(dx));
        }
        yield;
      }

      // --- DIM 1 PLAYBACK PHASE ---
      // Wait for EvilLevi to clear our spot before releasing Stone, then move up to the Toothed Crusher!
      while (levi.awake && Math.abs(levi.x - bot.b.cx) < 64) { bot.action = true; yield; }

      const waitCrusher = crusherX - 46 - rank * 30;
      while (!bot.on(r('d1done'))) {
        const openNow = (bot.on(r('vault')) && crusher.slab.bottom < floor - 48 && tape.left > 1.2) || bot.on(r('d1done'));
        if (rank === 0 && openNow) {
          if (levi.awake && Math.abs(levi.x - bot.b.cx) < 64 && bot.b.cx < crusherX - 24) {
            bot.action = true;
          } else {
            const dx = d1doneX - bot.b.cx;
            if (Math.abs(dx) > 5) bot.steer(Math.sign(dx));
            if (bot.b.bottom > floor + 2 && bot.b.cx > crusherX - 60) bot.jump = bot.p.grounded || bot.b.vy < 0;
          }
          yield;
          continue;
        }
        if (levi.awake && Math.abs(levi.x - bot.b.cx) < 64) {
          bot.action = true;
        } else {
          const dx = waitCrusher - bot.b.cx;
          if (Math.abs(dx) > 8) bot.steer(Math.sign(dx));
        }
        yield;
      }

      // `d1done` is latched! Toothed Crusher stays open permanently — hop out of trench (always shielding EvilLevi!) and exit!
      while (bot.b.cx < d1doneX - rank * 22) {
        if (levi.awake && Math.abs(levi.x - bot.b.cx) < 64 && bot.b.cx < crusherX - 24) {
          bot.action = true;
        } else {
          bot.right = true;
          if (bot.b.bottom > floor + 2 && bot.b.cx > crusherX - 60) bot.jump = bot.p.grounded || bot.b.vy < 0;
        }
        yield;
      }
      yield* bot.until(unlocked);
      yield* bot.idle(0.15 + rank * 0.08);
      yield* bot.go(x0 + totalPx - 18 - rank * 34, { through: true });
    },
  };
};
