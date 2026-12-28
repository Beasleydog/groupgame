import { TILE } from '../core/constants.ts';
import { Player } from '../core/player.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Arrival } from '../entities/arrival.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { Ember } from '../entities/ember.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Mover } from '../entities/mover.ts';
import { PairDoor } from '../entities/pair-door.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { crowd } from '../level/scale.ts';
import { gate } from './parts.ts';
import type { Room } from './room.ts';

const SINK_DEPTH = 80;
const who = (bot: Bot, role: number) => bot.w.players[bot.n - 1 - role];

/** Place one SinkPad mounted over a spike pit of width `wPx`. Advances `b.x` by `wPx`. */
function placeSinkPad(
  b: Parameters<Room['lay']>[0],
  wPx: number,
  emits: string,
  o: { need?: number; linger?: number; sinkSpeed?: number; perRider?: number; riseSpeed?: number; until?: string } = {},
) {
  const x = b.x, y = b.y;
  b.add(SinkPad, { x, y, w: wPx, emits, depth: SINK_DEPTH, ...o });
  b.add(Spikes, { x: x + 2, y: y + SINK_DEPTH, w: wPx - 4, off: o.until });
  b.block(0, -(SINK_DEPTH + 22) / TILE, wPx / TILE, 22);
  b.x += Math.round(wPx);
}

/**
 * Hot Grate ("Bunk Beds"): two stacked lanes separated by a solid 10px (0.25t) steel grate.
 * Ember's vertical pass reach (16px) passes cleanly through the 10px grate whenever Bottom jumps up!
 * Bottom sneaks past a Sleeping Evil Levi while Top lights Ember in a 1.6t tunnel and holds topBtn to open GateB.
 * At Pass Window 1 (past Sleeping Levi's wake zone), Top passes Ember down through the grate to Bottom.
 * Bottom sprints past a patrolling Evil Levi (RC Car at 4–7p), latches botBtn to open GateT, and jumps at
 * Pass Window 2 to pass Ember back UP through the grate so Top detonates Goal and opens ExitGateB!
 */
export const hotGrate = (): Room => {
  const topCount = (n: number) => Math.floor(n / 2);
  const botCount = (n: number) => n - topCount(n);
  return {
    lay(b, r) {
      const fuse = b.n >= 4 ? 2.8 : 3.2;
      const botBtnNeed = b.n >= 4 ? 2 : 1;
      const botBtnW = b.n >= 4 ? 84 : 52;

      b.flatPx(crowd(b.n, 0)).flat(1.0).mark(r('drop'));
      const dropX = b.x, topY = b.y;
      b.rise(-2.8);
      const botY = b.y; // topY + 112px

      // 2.2t drop-in pit with 1.0t x 1.4t left re-entry step
      b.sign('Bunk beds!', -0.4, 6.4);
      b.block(0, 1.4, 1.0, 1.4);

      // Solid 0.25t (10px) floor grate separating Top (topY) and Bottom (botY, headroom 102px)
      b.block(2.2, 2.8, 19.0, 0.25, false);

      // Top 1.6t low entry tunnel over Ember so the bomb must be lit before advancing
      b.block(2.2, 30, 1.6, 30 - 4.4);
      const bombX = dropX + 3.0 * TILE, bombY = topY - 26;
      const goalX = dropX + 20.4 * TILE, goalY = topY;
      b.mark(r('bomb'), 3.0 * TILE).mark(r('goal'), 20.4 * TILE);
      b.add(Ember, { x: bombX, y: bombY, fuse, goalX, goalY, emits: r('boom') });

      // Section 1: Bottom Sleeping Evil Levi (3.4t..6.6t), Top topBtn, Bottom GateB (retracts DOWN!)
      b.sign("Shhh... Levi's napping", 3.6, 1.9);
      b.add(EvilLevi, { x: dropX + 3.4 * TILE, to: dropX + 6.6 * TILE, y: botY, sleep: true, lunge: true });
      b.add(Button, { x: dropX + 5.6 * TILE, y: topY, w: 48, emits: r('topBtn'), need: 1, linger: 0.6, until: r('boom') });
      b.mark(r('topBtn'), 5.6 * TILE + 24);
      b.add(Mover, {
        x: dropX + 7.2 * TILE, y: botY - 102, w: 32, h: 102, dy: 102,
        when: `${r('topBtn')} | ${r('botBtn')} | ${r('boom')}`, look: 'gate', speed: 540, returnSpeed: 340,
      });
      b.mark(r('gateB'), 7.2 * TILE);

      // Pass Window 1 (8.2t..9.0t, >40px past Sleeping Levi) + Top GateT (9.2t) with solid wall to sky
      b.sign('Pass through!', 7.8, 6.6);
      b.mark(r('win1'), 8.6 * TILE);
      b.add(Mover, {
        x: dropX + 9.2 * TILE, y: topY - 120, w: 32, h: 120, dy: -114,
        when: `${r('botBtn')} | ${r('boom')}`, stay: true, look: 'gate', speed: 540,
      });
      b.block(9.2, 30, 0.8, 30 - 5.8);
      b.mark(r('gateT'), 9.2 * TILE);

      // Section 2: Bottom Evil Levi (RC at 4–7p, lunge: false), latched botBtn, Pass Window 2, ExitGateB
      b.sign(b.n >= 4 ? 'Vroom vroom!' : 'Fetch!', 10.8, 1.9);
      b.add(EvilLevi, {
        x: dropX + 10.0 * TILE, to: dropX + 14.0 * TILE, y: botY,
        rc: b.n >= 4, speed: b.n >= 4 ? 114 : 72, lunge: false,
      });
      b.add(Button, { x: dropX + 14.5 * TILE, y: botY, w: botBtnW, emits: r('botBtn'), need: botBtnNeed, latch: true });
      b.mark(r('botBtn'), 14.5 * TILE + botBtnW / 2);
      b.mark(r('win2'), 17.2 * TILE);
      b.add(Mover, {
        x: dropX + 17.8 * TILE, y: botY - 102, w: 32, h: 102, dy: 102,
        when: r('boom'), stay: true, look: 'gate', speed: 700,
      });
      b.mark(r('exitB'), 17.8 * TILE);

      // Ground extends past the grate end (21.2t) so Top drops cleanly to rejoin Bottom
      b.flat(24.0).mark(r('out'), -1.2 * TILE);
    },
    *solve(bot, r) {
      const bN = botCount(bot.n), tN = topCount(bot.n), { w } = bot;
      const dropX = bot.at(r('drop')), topBtnX = bot.at(r('topBtn')), gateBX = bot.at(r('gateB'));
      const win1 = bot.at(r('win1')), gateTX = bot.at(r('gateT')), botBtnX = bot.at(r('botBtn'));
      const win2 = bot.at(r('win2')), exitBX = bot.at(r('exitB')), outX = bot.at(r('out'));
      const topY = bot.floorAt(r('drop')), botY = bot.floorAt(r('out'));
      const bomb = w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === r('boom'))!;
      const gateB = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - gateBX) < 4)!.slab;
      const gateT = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - gateTX) < 4)!.slab;
      const exitB = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - exitBX) < 4)!.slab;
      const sec2Levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.x > gateTX)!;
      const done = () => bomb.state.done;

      const isBotRole = (role: number) => role < bN;
      const botSlots = Array.from({ length: bN }, (_, i) => who(bot, i).slot);
      const topSlots = Array.from({ length: tN }, (_, i) => who(bot, bN + i).slot);
      const bombOnBot = () => bomb.by !== null && botSlots.includes(bomb.by);
      const bombOnTop = () => bomb.by !== null && topSlots.includes(bomb.by);

      const hopSec2Levi = (dir: number) => {
        if (!sec2Levi.awake || !bot.p.grounded || Math.abs(bot.b.bottom - botY) > 4) return;
        const d = sec2Levi.x - bot.b.cx;
        const margin = sec2Levi.props.rc ? 104 : 62;
        if (Math.sign(d) === dir && d * dir > -8 && Math.abs(d) < margin && bot.b.cx > gateBX + 48) bot.jump = true;
      };

      yield* bot.lineUp(dropX - 18);

      if (isBotRole(bot.role)) {
        // Bottom team: drop into pit, sneak gently (NO jumping!) past Sleeping Levi to GateB
        const bIdx = bot.role;
        const waitGateX = gateBX - 20 - bIdx * 26;
        while (bot.b.bottom < botY - 2) {
          bot.right = bot.b.cx < dropX + 64;
          yield;
        }
        while (bot.b.cx < waitGateX) {
          bot.right = true;
          yield;
        }
        // Wait for GateB to open, then walk gently past GateB!
        while (gateB.y < botY - 40 && !done()) {
          const d = waitGateX - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
        }
        // B0 stands at win1 to catch Pass #1; B1+ wait slightly behind (gateBX + 36) so B0 doesn't pass early at win1!
        const passSpot = bIdx === 0 ? win1 : gateBX + 40 - (bIdx - 1) * 18;
        while (bot.b.cx < passSpot - 4 && !done()) {
          bot.right = true;
          yield;
        }
        // Pass Window 1: B0 jumps up to touch the 10px grate when Top carrier is overhead!
        while (!bombOnBot() && !done()) {
          const carrier = bomb.by !== null ? w.players[bomb.by] : null;
          const aim = bIdx === 0 && carrier ? Math.min(gateTX - 16, Math.max(win1 - 14, carrier.body.cx)) : passSpot;
          const d = aim - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (bIdx === 0 && carrier && bombOnTop() && Math.abs(carrier.body.cx - bot.b.cx) < 28 && bomb.props.fuse - bomb.left >= 0.45) {
            bot.jump = bot.p.grounded || bot.b.vy < 0;
          }
          yield;
        }
        // Section 2: sprint past Evil Levi to latch botBtn! B1+ follow slightly behind so B0 -> B1 refreshes fuse RIGHT AT botBtn!
        const btnSlot = bN === 1 ? botBtnX : botBtnX + ((bN - 1) / 2 - bIdx) * 26;
        if (bIdx > 0) yield* bot.idle(0.28 + (bIdx - 1) * 0.14);
        while (!bot.on(r('botBtn')) && !done()) {
          const d = btnSlot - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          hopSec2Levi(Math.sign(d) || 1);
          if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
        // Pass Window 2: cluster near win2; refresh fuse among Bottom crew if low or if Top isn't ready yet!
        while (!done()) {
          // Step off anyone's head on Bottom!
          if (bot.p.grounded && bot.b.bottom < botY - 4) { bot.left = true; yield; continue; }
          const myHolder = bomb.by === bot.slot;
          const anyTopReady = topSlots.some((s) => bomb.ready(s, w));
          const readyTop = topSlots.map((s) => w.players[s]).find((p) => bomb.ready(p.slot, w));
          const readyBot = botSlots.map((s) => w.players[s]).find((p) => p.slot !== bot.slot && bomb.ready(p.slot, w));
          // Non-carriers wait left near botBtnX so they NEVER block the carrier from reaching win2!
          let dest = myHolder ? (readyTop && readyTop.body.cx > botBtnX - 20 ? Math.min(exitBX - 20, readyTop.body.cx) : win2) : botBtnX - 18 - bIdx * 18;
          if (myHolder && (!anyTopReady || (bomb.left < 1.35 && (!readyTop || Math.abs(readyTop.body.cx - bot.b.cx) > 40))) && readyBot) {
            dest = readyBot.body.cx;
          } else if (!myHolder && bomb.by !== null && bomb.ready(bot.slot, w) && (!anyTopReady || (bomb.left < 1.35 && (!readyTop || Math.abs(readyTop.body.cx - w.players[bomb.by].body.cx) > 40)))) {
            dest = w.players[bomb.by].body.cx;
          }
          const d = dest - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          hopSec2Levi(Math.sign(d) || 1);
          if (myHolder && readyTop && Math.abs(bot.b.cx - readyTop.body.cx) < 28 && bomb.props.fuse - bomb.left >= 0.45) {
            bot.jump = bot.p.grounded || bot.b.vy < 0;
          } else if (myHolder && bot.p.grounded && d > 20 && botSlots.some((s) => s !== bot.slot && w.players[s].body.cx > bot.b.cx && w.players[s].body.cx - bot.b.cx < 38)) {
            // Hop over a Bottom teammate blocking our path to win2!
            bot.jump = true;
          } else if (!bot.p.grounded && bot.b.vy < 0 && bot.b.cx < botBtnX) {
            bot.jump = true;
          }
          yield;
        }
        // ExitGateB opens on boom! Walk right out!
        yield* bot.until(() => exitB.y >= botY - 40);
        yield* bot.idle(0.1 + bIdx * 0.08);
        yield* bot.go(outX, { through: true });
        return;
      }

      // Top team (roles bN .. n-1): wait cleanly (NO jumping!) until all Bottom players drop in, then jump across 1-by-1!
      const tIdx = bot.role - bN;
      const botCrew = botSlots.map((s) => w.players[s]);
      const waitTopX = dropX - 24 - tIdx * 32;
      while (!(botCrew.every((p) => p.body.bottom >= botY - 4 && p.body.cx >= dropX + 3.0 * TILE) && (tIdx === 0 || who(bot, bN + tIdx - 1).body.cx > dropX + 2.4 * TILE)) && !done()) {
        const d = waitTopX - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      while (bot.b.cx < dropX + 2.4 * TILE) {
        bot.right = true;
        if (bot.p.grounded && bot.b.cx > dropX - 20 && bot.b.cx < dropX + 10) bot.jump = true;
        else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
        yield;
      }
      // Run through low tunnel (lights Ember!) to topBtn; whoever holds Ember goes to win1 while non-carriers hold topBtn!
      while (bot.b.cx < topBtnX - 2 && !done()) { bot.right = true; yield; }
      if (tIdx === 0 && tN === 1) {
        while (!botCrew.every((p) => p.body.cx > gateBX + 24) && !done()) {
          const d = topBtnX - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          yield;
        }
      }
      while (!bombOnBot() && !done()) {
        const iHold = bomb.by === bot.slot;
        const holdTopX = iHold || tIdx === 0 ? win1 : topBtnX - Math.max(0, tIdx - 1) * 16;
        const d = holdTopX - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
      // Wait for botBtn to open GateT, then sprint straight to Pass Window 2!
      while (gateT.bottom > topY - 64 && !done()) {
        const waitX = gateTX - 22 - tIdx * 28;
        const d = waitX - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        yield;
      }
      while (!done()) {
        if (bombOnTop()) {
          // Top caught the bomb! Everyone on Top sprints right so nobody ever blocks the carrier from Goal!
          bot.right = true;
        } else {
          // Non-ready Top players move PAST win2 (to the right, still well left of Goal!) so they NEVER block ready teammates!
          const ready = bomb.ready(bot.slot, w);
          const aim = ready ? win2 : win2 + 44 + tIdx * 16;
          const d = aim - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        }
        yield;
      }
      // Grate ends right after Goal — walk off to drop cleanly to botY and rejoin Bottom!
      while (bot.b.bottom < botY - 4 || bot.b.cx < outX - 20) {
        bot.right = true;
        yield;
      }
      yield* bot.idle(0.2);
    },
  };
};

/**
 * Chomp Pass ("Leapfrog Crushers"): hydraulic SinkPads alternate with toothed orange crushers under a solid
 * 3.0t ceiling. Each SinkPad holds open BOTH its own crusher AND the crusher behind it so the group leapfrogs
 * bay-by-bay while passing a live Ember through every bay into Goal!
 */
export const chompPass = (): Room => ({
  lay(b, r) {
    const three = b.n >= 4;
    const fuse = three ? 2.8 : 3.0;
    const s2Need = b.n >= 5 ? 2 : 1;
    const sinkOpts = { sinkSpeed: 26, perRider: 18, riseSpeed: 120, linger: 0.3, until: r('boom') };

    b.flatPx(crowd(b.n, 0)).flat(0.8);
    // 1.6t low entry tunnel over Ember
    b.sign('Chomp! Chomp!', -1.4, 3.6);
    b.block(0, 30, 1.6, 30 - 1.6);
    const bombX = b.x + 0.8 * TILE, bombY = b.y - 26;
    b.mark(r('bomb'), 0.8 * TILE).flat(2.2);

    const corrStart = b.x;
    const addCrusher = (name: string, when: string) => {
      b.mark(r(name));
      b.add(Mover, {
        x: b.x, y: b.y - 120, w: 1.2 * TILE, h: 120, dy: -114,
        when, crush: true, speed: 560, returnSpeed: 960, look: 'gate',
      });
      b.flat(1.2);
    };

    if (!three) {
      // 2–3p: 2 bays (Sink1 -> 3.4t -> C1 -> 1.0t -> Sink2 -> 3.4t -> C2 -> 2.2t -> Goal)
      b.mark(r('s1'), 32);
      placeSinkPad(b, 64, r('p1'), { ...sinkOpts, need: 1 });
      b.flat(3.4);
      addCrusher('c1', `${r('p1')} | ${r('p2')} | ${r('boom')}`);
      b.flat(1.0);
      b.mark(r('s2'), 32);
      placeSinkPad(b, 64, r('p2'), { ...sinkOpts, need: 1 });
      b.flat(3.4);
      addCrusher('c2', `${r('p2')} | ${r('boom')}`);
      const corrEnd = b.x;
      b.block(-(corrEnd - corrStart) / TILE, 26, (corrEnd - corrStart) / TILE, 26 - 3.0);
      b.flat(2.2).mark(r('goal'));
    } else {
      // 4–7p: 3 bays (Sink1 -> 3.2t -> C1 -> 0.8t -> Sink2 -> 3.2t -> C2 -> 0.8t -> Sink3 -> 3.2t -> C3 -> 2.2t -> Goal)
      const s2W = s2Need === 2 ? 92 : 64;
      b.mark(r('s1'), 32);
      placeSinkPad(b, 64, r('p1'), { ...sinkOpts, need: 1 });
      b.flat(3.2);
      addCrusher('c1', `${r('p1')} | ${r('p2')} | ${r('boom')}`);
      b.flat(0.8);
      b.mark(r('s2'), s2W / 2);
      placeSinkPad(b, s2W, r('p2'), { ...sinkOpts, need: s2Need });
      b.flat(3.2);
      addCrusher('c2', `${r('p2')} | ${r('p3')} | ${r('boom')}`);
      b.flat(0.8);
      b.mark(r('s3'), 32);
      placeSinkPad(b, 64, r('p3'), { ...sinkOpts, need: 1 });
      b.flat(3.2);
      addCrusher('c3', `${r('p3')} | ${r('boom')}`);
      const corrEnd = b.x;
      b.block(-(corrEnd - corrStart) / TILE, 26, (corrEnd - corrStart) / TILE, 26 - 3.0);
      b.flat(2.2).mark(r('goal'));
    }

    b.sign('BOOM!', -1.2, 3.6);
    b.add(Ember, { x: bombX, y: bombY, fuse, goalX: b.x, goalY: b.y, emits: r('boom') });
    b.flat(1.4);
    gate(b, r('boom'), r('gate'), { stay: true, speed: 900 }).flat(1.8);
  },
  *solve(bot, r) {
    const three = bot.n >= 4, s2Need = bot.n >= 5 ? 2 : 1, { w } = bot;
    const bombX = bot.at(r('bomb')), goalX = bot.at(r('goal')), gateX = bot.at(r('gate'));
    const floor = bot.floorAt(r('bomb'));
    const bomb = w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === r('boom'))!;
    const s1 = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p1'))!;
    const s2 = w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p2'))!;
    const s3 = three ? w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p3'))! : null;
    const c1 = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - bot.at(r('c1'))) < 4)!.slab;
    const c2 = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - bot.at(r('c2'))) < 4)!.slab;
    const c3 = three ? w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - bot.at(r('c3'))) < 4)!.slab : null;
    const done = () => bomb.state.done;
    const open = (slab: Mover['slab']) => slab.bottom < floor - 52;

    /** Move toward `x`, hopping cleanly if leaving a sunken SinkPad, stopping safely before a closed/unheld crusher. */
    const stepTo = (x: number, stopBefore?: Mover['slab'], allowCross = true) => {
      let tx = x;
      if (stopBefore && (!allowCross || !open(stopBefore)) && bot.b.right < stopBefore.x + 8) {
        tx = Math.min(tx, stopBefore.x - 18);
      }
      const d = tx - bot.b.cx;
      if (Math.abs(d) > 4) bot.steer(Math.sign(d));
      if (bot.b.bottom > floor + 3 && Math.abs(d) > 10) {
        bot.jump = bot.p.grounded || bot.b.vy < 0;
      }
    };

    /** Hold a SinkPad at `x`, doing a tiny short hop (< linger 0.3s) if sunk > 56% so the pad springs back up! */
    const holdPad = (pad: SinkPad, x: number) => {
      const d = x - bot.b.cx;
      if (Math.abs(d) > 4) bot.steer(Math.sign(d));
      if (bot.p.grounded && pad.sunk > 0.56) bot.jump = true;
    };

    yield* bot.lineUp(bombX - 38);

    if (!three) {
      // 2–3p (2 bays): rear role immediately holds Sink1 until p2 is ON, then sprints through!
      const s1Holder = who(bot, bot.n - 1);
      const s1Safe = () => s1Holder.body.cx >= s1.props.x - 6 && s1Holder.body.cx <= s1.pad.right + 6 && s1.have >= 1;
      if (bot.role === bot.n - 1) {
        while (!bot.on(r('p2')) && !done()) {
          holdPad(s1, s1.pad.cx);
          yield;
        }
        // Now p2 keeps BOTH C1 & C2 open! At 2p, sprint across Sink2 (catching pass!) straight to Goal!
        while (!done()) {
          if (bot.n === 2) stepTo(goalX + 20, c2, bot.on(r('p2')));
          else stepTo(s2.pad.x - 18, c1, bot.on(r('p2')));
          yield;
        }
      } else if (bot.n === 2) {
        // 2p front runner: light Ember, sprint through C1 onto Sink2, hold Sink2 (with safe short-hops) until partner clears C2!
        while (!done()) {
          if (bot.b.cx < s2.props.x + 8) {
            stepTo(s2.pad.cx, c1, s1Safe() || bot.on(r('p2')));
          } else if (s1Holder.body.x > c2.right + 4) {
            // Partner is past C2 — hop safely off Sink2!
            stepTo(s2.pad.right + 20);
          } else {
            holdPad(s2, s2.pad.cx);
          }
          yield;
        }
      } else {
        // 3p front pair (roles 0 & 1): run through C1, pass 0 -> 1 before Sink2; non-carrier holds Sink2, carrier hits Goal!
        while (!done()) {
          const iHold = bomb.by === bot.slot;
          const passed = bomb.passes >= 1;
          if (bot.b.x < c1.right + 4) {
            stepTo(s2.pad.cx, c1, s1Safe() || bot.on(r('p2')));
          } else if (!passed) {
            // Pause briefly just past C1 so role 1 catches up to role 0 and triggers pass 0 -> 1!
            const dest = bot.role === 0 ? c1.right + 28 : who(bot, 0).body.cx;
            stepTo(dest, c1, true);
          } else if (iHold) {
            stepTo(goalX + 20, c2, s2.have >= 1);
          } else {
            holdPad(s2, s2.pad.cx);
          }
          yield;
        }
      }
      yield* bot.idle(0.15 + bot.role * 0.08);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    // 4–7p (3 bays):
    // s1Holder = role n-1; s2Holders = roles (frontCount .. n-2); frontCrew = roles (0 .. frontCount - 1) [always >= 2!]
    const frontCount = bot.n - 1 - s2Need;
    const isS1 = bot.role === bot.n - 1;
    const isS2 = bot.role >= frontCount && !isS1;
    const s1Player = who(bot, bot.n - 1);
    const s1Held = () => s1Player.body.cx >= s1.props.x - 4 && s1Player.body.cx <= s1.pad.right + 4 && s1.have >= 1;
    const s2Held = () => s2.have >= s2Need;

    if (isS1) {
      // Go straight onto Sink1 immediately so C1 NEVER closes between frontCrew and s2Holders!
      while (!bot.on(r('p2')) && !done()) {
        holdPad(s1, s1.pad.cx);
        yield;
      }
      // p2 holds C1 open! Sprint past C1 and hold safely before C2 until C2 is held open!
      while (!done()) {
        const dest = open(c2) && (bot.on(r('p3')) || s2Held()) ? s3!.pad.x - 20 : c2.x - 22;
        stepTo(dest, c1, bot.on(r('p2')));
        yield;
      }
    } else if (isS2) {
      const idx = bot.role - frontCount; // 0 = rightmost slot on Sink2, 1 = leftmost slot on Sink2
      const slotX = s2Need === 1 ? s2.pad.cx : (idx === 0 ? s2.props.x + s2.width - 22 : s2.props.x + 22);
      // Stagger cleanly behind role 1 so Ember passes inside frontCrew (0 -> 1 right before C2), never onto s2Holders!
      yield* bot.idle(0.55 + idx * 0.06);
      while (!done()) {
        const s1ClearedC1 = s1Player.body.x > c1.right + 4;
        const handoffDone = bot.on(r('p3')) && s1ClearedC1;
        if (handoffDone) {
          stepTo(s3!.pad.x - 18 - idx * 24, c2, bot.on(r('p3')));
        } else if (bot.b.x < c1.right + 4) {
          stepTo(slotX, c1, s1Held() || bot.on(r('p2')));
        } else {
          holdPad(s2, slotX);
        }
        yield;
      }
    } else {
      // Front crew (roles 0 .. frontCount - 1, always >= 2 players):
      // Stagger role 1+ by 0.45s behind role 0 so role 0 carries Ember to C2 and refreshes onto role 1 right before C2!
      if (bot.role > 0) yield* bot.idle(0.45 + (bot.role - 1) * 0.06);
      const s3HolderRole = () => {
        const carrierRole = bomb.by !== null ? bot.n - 1 - bomb.by : -1;
        return carrierRole === 0 ? 1 : 0;
      };
      while (!done()) {
        const iHold = bomb.by === bot.slot;
        const pastC1 = bot.b.x > c1.right;
        const pastC2 = bot.b.x > c2.right;
        if (!pastC1) {
          stepTo(c2.x - 24 - bot.role * 16, c1, s1Held() || bot.on(r('p2')));
        } else if (!pastC2) {
          // Wait before C2 until s2Holders open C2 (and ensure 0 -> 1 pass happens cleanly right before C2!)
          if (bomb.passes === 0 && iHold) {
            const mate = who(bot, 1);
            const dest = Math.abs(mate.body.cx - bot.b.cx) > 22 ? mate.body.cx : c2.x - 24;
            stepTo(dest, c2, false);
          } else {
            stepTo(s3!.pad.cx, c2, s2Held() || bot.on(r('p3')));
          }
        } else {
          // Past C2! Non-carrier holds Sink3 (with safe short-hops); carrier sprints straight under C3 to Goal!
          const holder = who(bot, s3HolderRole());
          if (iHold) {
            const mate = Array.from({ length: frontCount }, (_, i) => who(bot, i)).find((p) => p.slot !== bot.slot && bomb.ready(p.slot, w));
            if (bomb.left < 1.35 && mate && Math.abs(mate.body.cx - bot.b.cx) < 90) {
              stepTo(mate.body.cx, c3!, s3!.have >= 1);
            } else {
              stepTo(goalX + 20, c3!, s3!.have >= 1);
              // Hop cleanly over s3Holder if they are standing on Sink3 ahead of us!
              if (holder.body.cx > bot.b.cx - 4 && holder.body.cx - bot.b.cx < 44 && bot.p.grounded) bot.jump = true;
            }
          } else if (bot.role === s3HolderRole()) {
            holdPad(s3!, s3!.pad.cx);
          } else {
            // Extra front crew (6–7p): stand right beside Sink3 (not on it!) ready to catch if needed
            stepTo(s3!.pad.right + 22 + (bot.role - 1) * 18, c3!, s3!.have >= 1);
          }
        }
        yield;
      }
    }

    yield* bot.idle(0.15 + bot.role * 0.08);
    yield* bot.go(gateX + 56, { through: true });
  },
});

/**
 * Hot Bounce ("Hot Trampoline"): light Ember in a 1.6t low tunnel, bounce a Flyer off the Trampoline Crate onto
 * Platform 1 (5.5t) to hit the `roof` latch while Pushers heave the Trampoline Crate across the 4.5t gap onto the
 * floor CratePad (stopper at 9.9t). Flyer drops back to pass Ember to the pushers, CratePad latches `pad`, opening
 * GoalGate (`roof & pad`), and the fresh carrier bounces off the Trampoline Crate onto Platform 2 to detonate Goal!
 */
export const hotBounce = (): Room => {
  const pushNeed = (n: number) => Math.max(1, Math.floor(n / 2));
  return {
    lay(b, r) {
      const fuse = b.n <= 3 ? 3.2 : 2.9;
      const need = pushNeed(b.n);
      const up = 5.5;

      b.flatPx(crowd(b.n, 0)).flat(0.6);
      // 1.6t low entry tunnel over Ember
      b.block(0, 30, 1.6, 30 - 1.6);
      const bombX = b.x + 0.8 * TILE, bombY = b.y - 26;
      b.mark(r('bomb'), 0.8 * TILE).flat(2.0);

      const p1X = b.x, floor = b.y;
      b.mark(r('p1')).sign('Boing delivery!', 0.4, 3.8);

      // One-way Platform 1 (up = 5.5t, w = 3.2t) with `roof` latch
      b.block(0, up, 3.2, 0.45, true);
      b.add(Button, { x: p1X + 1.0 * TILE, y: floor - up * TILE, w: 48, emits: r('roof'), need: 1, latch: true });
      b.mark(r('roof'), 1.0 * TILE + 24);

      // Trampoline Crate directly beneath Platform 1
      const crateX = p1X + 0.5 * TILE;
      b.add(Box, { x: crateX, y: floor, w: 96, h: 60, need, bouncy: true });
      b.mark(r('crate'), 0.5 * TILE);

      // 4.5t gap (3.2t..7.7t) to Platform 2 (7.7t..12.9t, w = 5.2t):
      // Landing bay (7.7t..9.9t) is one-way; Goal deck (9.9t..12.9t) is solid so nobody can jump up from below!
      b.block(7.7, up, 2.2, 0.45, true);
      b.block(9.9, up, 3.0, 0.45, false);

      // GoalGate (`roof & pad`, stay: true, solid wall to sky) + Goal (>=80px past GoalGate)
      b.add(Mover, {
        x: p1X + 9.9 * TILE, y: floor - up * TILE - 120, w: 32, h: 120, dy: -114,
        when: `${r('roof')} & ${r('pad')}`, stay: true, look: 'gate', speed: 540,
      });
      b.block(9.9, 30, 0.8, 30 - (up + 3.0));
      b.mark(r('goalGate'), 9.9 * TILE);

      const goalX = p1X + 12.2 * TILE, goalY = floor - up * TILE;
      b.sign('Sky dunk!', 10.6, up + 3.0);
      b.mark(r('goal'), 12.2 * TILE);
      b.add(Ember, { x: bombX, y: bombY, fuse, goalX, goalY, emits: r('boom') });

      // Floor CratePad directly beneath Platform 2's landing bay (7.5t..9.9t) + 0.7t x 0.7t floor stopper
      b.sign('Park crate here!', 7.6, 3.0);
      b.add(Button, { x: p1X + 7.5 * TILE, y: floor, w: 96, emits: r('pad'), need: b.n + 1, boxes: true, latch: true });
      b.mark(r('pad'), 7.5 * TILE + 48);
      b.block(9.9, 0.7, 0.7, 0.7);

      // Ground Exit Gate (`when: boom, stay: true`, retracts DOWN into floor so it never pokes through Platform 2!) + solid wall up to Platform 2
      b.block(10.6, up - 0.45, 0.8, up - 0.45 - 3.0);
      b.add(Mover, {
        x: p1X + 10.6 * TILE, y: floor - 120, w: 32, h: 120, dy: 120,
        when: r('boom'), stay: true, look: 'gate', speed: 700,
      });
      b.mark(r('exitGate'), 10.6 * TILE);

      b.flat(15.0).mark(r('out'), -1.2 * TILE);
    },
    *solve(bot, r) {
      const { w } = bot;
      const bombX = bot.at(r('bomb')), p1X = bot.at(r('p1')), roofX = bot.at(r('roof'));
      const crateStart = bot.at(r('crate')), goalGateX = bot.at(r('goalGate'));
      const exitGateX = bot.at(r('exitGate')), outX = bot.at(r('out'));
      const floor = bot.floorAt(r('p1')), loftY = floor - 5.5 * TILE;
      const bomb = w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === r('boom'))!;
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const goalGate = w.entities.find((e): e is Mover => e instanceof Mover && Math.abs(e.props.x - goalGateX) < 4)!.slab;
      const done = () => bomb.state.done;
      const crateParked = () => bot.on(r('pad')) && crate.right >= p1X + 9.7 * TILE;

      const bounceUp = function* (targetX: number, stop: () => boolean): Script {
        while (bot.b.bottom > loftY + 4 && !stop()) {
          if (bot.p.grounded && bot.b.bottom === floor) {
            const approach = crate.x - 20;
            if (Math.abs(bot.b.cx - approach) > 16) yield* bot.go(approach, { tol: 10, max: 1.5 });
            bot.jump = true; yield;
            for (let t = 0; t < 35 && bot.b.vy > -750 && !stop(); t++) {
              bot.jump = bot.b.vy < 0;
              bot.steer(Math.sign(crate.cx - bot.b.cx));
              yield;
            }
          }
          while ((!bot.p.grounded || bot.b.vy < 0) && !stop()) {
            const d = targetX - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
          yield;
        }
      };

      yield* bot.lineUp(bombX - 38);

      if (bot.role === 0) {
        // Role 0 (Roof Flyer): light Ember -> bounce onto Platform 1 -> hit roof latch -> drop off RIGHT edge (open sky!)
        yield* bounceUp(roofX, () => bot.on(r('roof')) || done());
        while (!bot.on(r('roof')) && !done()) {
          const d = roofX - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          yield;
        }
        // Drop cleanly off Platform 1's RIGHT edge (3.2t) into the 4.5t gap, steering left toward the pushers!
        while (bot.b.bottom < floor - 4 && !done()) {
          if (bot.b.cx < p1X + 3.2 * TILE + 18 && bot.b.bottom <= loftY + 8) bot.right = true;
          else bot.left = true;
          yield;
        }
      } else {
        // Pushers: tiny delay so Role 0 hops onto the crate first, then heave Trampoline Crate onto CratePad!
        yield* bot.idle(0.24);
      }

      // Phase 2 (Everyone on floor): heave Trampoline Crate onto CratePad while passing Ember cleanly among the group!
      while (!crateParked() && !done()) {
        if (bot.b.bottom < floor - 4) {
          bot.right = true;
        } else if (bot.b.x > crate.right - 2) {
          // If Role 0 landed slightly ahead of the crate, stay clear of its right side until it catches up, or hop back behind!
          bot.steer(1);
        } else {
          bot.steer(bot.b.right < crate.x + 4 ? 1 : -1);
        }
        yield;
      }

      // Phase 3: Crate is parked on CratePad and roof & pad are latched!
      // Whoever holds Ember (with >= 1.5s left, else pass to a ready mate first!) bounces onto Platform 2 -> Goal!
      while (!done()) {
        const iHold = bomb.by === bot.slot;
        const readyMate = w.players.find((p) => p.slot !== bot.slot && bomb.ready(p.slot, w));
        if (iHold && bomb.left < 1.5 && readyMate && bot.b.bottom > loftY + 20) {
          const d = readyMate.body.cx - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          yield;
          continue;
        }
        if (iHold) {
          if (bot.b.bottom > loftY + 4) {
            yield* bounceUp(p1X + 8.8 * TILE, () => done() || bomb.by !== bot.slot);
          } else {
            if (goalGate.bottom < loftY - 50) bot.right = true;
            else {
              const d = goalGateX - 24 - bot.b.cx;
              if (Math.abs(d) > 5) bot.steer(Math.sign(d));
            }
          }
        } else {
          const carrier = bomb.by !== null ? w.players[bomb.by] : null;
          if (carrier && bomb.left < 1.5 && bomb.ready(bot.slot, w) && carrier.body.bottom > loftY + 20) {
            const d = carrier.body.cx - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          } else {
            const waitX = crate.x - 42 - bot.role * 22;
            const d = waitX - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          }
        }
        yield;
      }

      // Phase 4: Goal detonated! Bounce over Platform 2 (since Trampoline Crate sits parked before ExitGate) and drop off right end!
      if (bot.b.cx < exitGateX + 32) {
        if (bot.b.bottom > loftY + 12) {
          yield* bot.idle(bot.role * 0.14);
          yield* bounceUp(p1X + 8.8 * TILE, () => bot.b.cx >= exitGateX + 48);
        }
        while (bot.b.bottom < floor - 4 || bot.b.cx < outX - 10) {
          bot.right = true;
          yield;
        }
      } else {
        yield* bot.go(outX, { through: true });
      }
    },
  };
};

/**
 * Carry-On Express (Level 10 Finale):
 * Light Ember in a 1.6t low tunnel -> pair up through PairDoor (odd player counts require a rescue trip!) ->
 * trigger Arrival (`all`, opening GoalGate) -> dismount to cross the 2.4t piggyback-breaking pit -> dodge the
 * patrolling Evil Levi (RC Car at 4–7p) across the 5.4t runway -> throw the live bomb-carrier across the 6.6t
 * throw pit straight through GoalGate into Goal -> permanently extend the bridge & open ExitGate!
 */
export const carryOn = (): Room => ({
  lay(b, r) {
    const fuse = b.n >= 4 ? 3.1 : 3.4;
    b.uses('throw');

    b.flatPx(crowd(b.n, 0)).flat(0.8);
    // 1.6t low entry tunnel over Ember
    b.block(0, 30, 1.6, 30 - 1.6);
    const bombX = b.x + 0.8 * TILE, bombY = b.y - 26;
    b.mark(r('bomb'), 0.8 * TILE).flat(1.6);

    // Open grabbing vestibule before PairDoor
    b.sign('Carry-on only!', 0.4, 3.6).flat(3.2);
    const doorX = b.x;
    b.block(0, 30, 0.8, 30 - 84 / TILE);
    b.add(PairDoor, { x: doorX, y: b.y, w: 32, h: 84 }).mark(r('door')).flatPx(32);

    // 2.2t landing pad with Arrival(all)
    b.add(Arrival, { x: b.x + 14, emits: r('all') });
    b.mark(r('land'), 1.1 * TILE).flat(2.2);

    // 2.4t piggyback-breaking pit
    b.mark(r('pit1')).gap(2.4);

    // 5.4t runway patrolled by Evil Levi (RC Car at 4–7p, lunge: false), leaving 0.6t entry landing & 2.2t safe throw deck
    const runX = b.x;
    b.mark(r('runway')).sign(b.n >= 4 ? 'Beep beep!' : 'Watch toes!', 0.8, 3.6);
    b.add(EvilLevi, {
      x: runX + 0.6 * TILE, to: runX + 3.2 * TILE, y: b.y,
      rc: b.n >= 4, speed: b.n >= 4 ? 116 : 74, lunge: false,
    });
    b.flat(5.4);

    // 6.6t throw pit (bridge ONLY on boom, stay: true — tucked inside the far right cliff so it never pokes into the 2.4t pit!)
    b.mark(r('edge')).sign('Express airmail!', -1.8, 4.2);
    const bridgeW = 6.6 * TILE;
    b.add(Mover, {
      x: b.x + bridgeW, y: b.y + 1, w: bridgeW, h: 22, dx: -bridgeW,
      when: r('boom'), stay: true, speed: 650, returnSpeed: 900, slick: true, look: 'platform',
    });
    b.gap(6.6);

    // 1.2t landing -> GoalGate (all | boom, solid wall above) -> 2.2t -> Goal -> Exit Gate (boom)
    b.mark(r('far')).flat(1.2);
    gate(b, `${r('all')} | ${r('boom')}`, r('goalGate'), { stay: true, speed: 600 });
    b.flat(2.2).mark(r('goal'));
    b.add(Ember, { x: bombX, y: bombY, fuse, goalX: b.x, goalY: b.y, emits: r('boom') });
    b.flat(1.4);
    gate(b, r('boom'), r('exitGate'), { stay: true, speed: 900 }).flat(2.0);
  },
  *solve(bot, r) {
    const { n, w } = bot;
    const bombX = bot.at(r('bomb')), doorX = bot.at(r('door')), pastDoor = doorX + 32;
    const pit1 = bot.at(r('pit1')), runX = bot.at(r('runway')), edge = bot.at(r('edge'));
    const exitGateX = bot.at(r('exitGate')), floor = bot.floorAt(r('door'));
    const bomb = w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === r('boom'))!;
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && e.props.x >= runX)!;
    const done = () => bomb.state.done;

    const place = bot.role; // 0 = frontmost, n-1 = rearmost
    const odd = n % 2 === 1;
    const last = n - 1;
    const overDoor = (role: number) => {
      const p = who(bot, role);
      return p.body.x > pastDoor + 6 && !p.heldBy && !p.holding;
    };

    const carryThroughDoor = function* (riderRole: number): Script {
      const rider = who(bot, riderRole);
      while (!bot.p.holding && !done()) {
        const target = Math.min(doorX - 54, rider.body.cx - 28);
        const d = target - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        if (bot.p.grounded && rider.grounded && Math.abs(rider.body.cx - (doorX - 24)) < 14 && Math.abs(bot.b.cx - (rider.body.cx - 28)) < 14) {
          if (bot.p.facing < 0) { bot.right = true; yield; continue; }
          yield* bot.press();
        }
        yield;
      }
      while (bot.b.x < pastDoor + 22 && !done()) {
        bot.right = true;
        yield;
      }
      while (bot.p.holding && !done()) yield;
    };

    const rideThroughDoor = function* (): Script {
      while (!bot.p.heldBy && !done()) {
        const d = (doorX - 24) - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
      while (bot.b.x < pastDoor + 18 && bot.p.heldBy && !done()) yield;
      while (bot.p.heldBy && !done()) {
        bot.jump = w.ticks % 2 === 0;
        yield;
      }
      // Drop cleanly onto the 2.2t landing pad just ahead of our carrier (never back onto their head, never into the 2.4t pit!)
      while (!bot.p.grounded && !done()) {
        if (bot.b.cx > pit1 - 28) bot.left = true;
        else if (bot.b.cx < pastDoor + 44) bot.right = true;
        yield;
      }
    };

    /** Cross the 2.4t pit & 5.4t EvilLevi runway safely onto the throw deck using Bot.go's built-in pit & EvilLevi navigation! */
    const crossToThrowDeck = function* (targetX: number): Script {
      // Wait briefly before the 2.4t pit if Evil Levi is on the left landing zone so we never jump onto his nose!
      while (bot.b.cx < pit1 - 12 && levi.awake && levi.x < runX + 2.0 * TILE && !done()) {
        const d = (pit1 - 36) - bot.b.cx;
        if (Math.abs(d) > 6) bot.steer(Math.sign(d));
        yield;
      }
      const nav = bot.go(targetX, { tol: 10, max: 6 });
      while (!done() && !(bot.b.cx >= runX + 70 && bot.p.grounded) && !nav.next().done) yield;
    };

    yield* bot.lineUp(bombX - 40);

    // Phase 1: Pair through PairDoor (odd player counts have role n-2 return to rescue role n-1)!
    if (odd && place === last) {
      // Wait just behind the last full pair, then walk cleanly up to doorX - 24 (NEVER jump — rescuer hops over us if needed!)
      const waitX = doorX - 96;
      while (!(overDoor(last - 2) && who(bot, last - 1).body.x > pastDoor) && !done()) {
        const d = waitX - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        yield;
      }
      while (!bot.p.heldBy && !done()) {
        const d = (doorX - 24) - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
      while (bot.b.x < pastDoor + 18 && bot.p.heldBy && !done()) yield;
      while (bot.p.heldBy && !done()) { bot.jump = w.ticks % 2 === 0; yield; }
      while (!bot.p.grounded && !done()) { if (bot.b.cx > pit1 - 28) bot.left = true; yield; }
    } else {
      const pairStart = place - (place % 2);
      if (pairStart > 0) {
        const waitX = doorX - 96 - (place - pairStart) * 28;
        while (!(overDoor(pairStart - 1) && overDoor(pairStart - 2)) && !done()) {
          const d = waitX - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
          yield;
        }
      }
      if (place % 2 === 0) {
        yield* rideThroughDoor();
      } else {
        yield* carryThroughDoor(place - 1);
      }
      if (odd && place === last - 1 && !done()) {
        // Walk back left cleanly PAST `last` and land on the floor to `last`'s left (never stuck on `last`'s head!)
        const lastP = who(bot, last);
        while ((bot.b.cx > Math.min(doorX - 58, lastP.body.cx - 32) || bot.b.bottom < floor - 4) && !done()) {
          bot.left = true;
          if (bot.p.grounded && bot.b.bottom >= floor - 4 && lastP.body.cx < bot.b.cx && bot.b.cx - lastP.body.cx < 44) bot.jump = true;
          else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          yield;
        }
        yield* carryThroughDoor(last);
      }
    }

    // Phase 2: Cross 2.4t pit & 5.4t EvilLevi runway onto the safe throw deck (edge - 76 .. edge - 32)!
    // Pair 1 (and Pair 2 at 6–7p) briefly hand off Ember on the landing pad to the pair right behind them for maximum fuse margin!
    if ((n >= 4 && place === 1) || (n >= 6 && place === 3)) {
      while (bomb.by === bot.slot && !done()) {
        const d = (pastDoor + 36) - bot.b.cx;
        if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        yield;
      }
    }
    const deckSpot = edge - 34 - (place % 3) * 18;
    yield* crossToThrowDeck(deckSpot);

    // Phase 3: Coordinate bomb freshness + safe throw across the 6.6t throw pit!
    // Frontmost floor player on the deck is Flyer; second-frontmost floor player is Thrower!
    const allOnRunway = () => bot.on(r('all')) && w.players.every((p) => p.body.cx >= runX + 12);
    const deckRanked = () =>
      w.players
        .filter((p) => !p.heldBy && Math.abs(p.body.bottom - floor) < 6 && p.body.cx >= edge - 140 && p.body.cx <= edge + 4)
        .sort((a, b) => b.body.cx - a.body.cx);

    while (!done()) {
      if (bot.b.cx > edge + 4 * TILE) {
        bot.right = true;
        yield;
        continue;
      }
      if (bot.p.heldBy) {
        yield;
        continue;
      }
      if (bot.p.thrown > 0 || (!bot.p.grounded && bot.b.cx > edge + 2 * TILE)) {
        bot.right = true;
        yield;
        continue;
      }
      // If we somehow bounced past edge without being thrown, steer immediately back left onto the runway!
      if (!bot.p.grounded && bot.b.cx > edge - 14 && bot.b.cx <= edge + 2 * TILE) {
        bot.left = true;
        yield;
        continue;
      }
      // Step cleanly off anyone's head if we landed on top of a teammate on the throw deck!
      if (bot.p.grounded && bot.b.bottom < floor - 6) {
        bot.left = true;
        yield;
        continue;
      }

      const iHold = bomb.by === bot.slot;
      const carrier = bomb.by !== null ? w.players[bomb.by] : null;
      const ranked = deckRanked();
      const flyer = ranked[0] ?? null;
      const thrower = ranked[1] ?? null;

      // Holding a rider on our head: walk right to edge - 8 (just like bombMail!) and throw as soon as they have the bomb!
      if (bot.p.holding) {
        const rider = bot.p.holding.owner;
        const riderSlot = rider instanceof Player ? rider.slot : -1;
        if (allOnRunway() && bomb.by === riderSlot && bomb.left >= 1.45) {
          if (bot.b.cx < edge - 8) {
            bot.right = true;
            yield;
          } else {
            if (bot.p.facing < 0) { bot.right = true; yield; continue; }
            yield* bot.press();
          }
          continue;
        }
        // Hold steady at edge - 24 so whoever holds the bomb walks up and passes it onto our rider!
        const d = (edge - 24) - bot.b.cx;
        if (Math.abs(d) > 5) bot.steer(Math.sign(d));
        yield;
        continue;
      }

      if (allOnRunway() && flyer && thrower) {
        const stack = w.players.find((p) => p.holding);
        if (stack) {
          const rider = stack.holding!.owner;
          const riderSlot = rider instanceof Player ? rider.slot : -1;
          if (iHold) {
            // Deliver Ember to the Thrower/Flyer stack (stopping beside stack, NEVER jumping onto their head near edge!)
            const target = (bomb.ready(riderSlot, w) || bomb.ready(stack.slot, w))
              ? stack.body.cx - 20
              : (w.players.find((p) => p.slot !== bot.slot && bomb.ready(p.slot, w) && p.body.cx >= runX + 12)?.body.cx ?? stack.body.cx - 20);
            const aim = Math.max(edge - 82, Math.min(edge - 34, target));
            const d = aim - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            if (bot.p.grounded && bot.b.cx < edge - 76 && Math.abs(d) > 22 && w.players.some((p) => p !== bot.p && p !== stack && Math.sign(p.body.cx - bot.b.cx) === Math.sign(d) && Math.abs(p.body.cx - bot.b.cx) < 38)) {
              bot.jump = true;
            } else if (!bot.p.grounded && bot.b.vy < 0 && bot.b.cx < edge - 70) {
              bot.jump = true;
            }
          } else if (bot.b.cx > stack.body.cx) {
            // Anyone who slipped ahead of the Thrower/Flyer stack hops cleanly back LEFT so the Thrower has a clear path to edge!
            bot.left = true;
            if (bot.p.grounded && bot.b.cx - stack.body.cx < 44) bot.jump = true;
            else if (!bot.p.grounded && bot.b.vy < 0) bot.jump = true;
          } else {
            // Step cleanly left of the stack so the Thrower has a clear path to edge - 8 (or rush to catch a dying bomb!)
            const urgent = carrier && bomb.left < 1.2 && bomb.ready(bot.slot, w);
            const needPass = urgent || (carrier && !bomb.ready(riderSlot, w) && !bomb.ready(stack.slot, w) && bomb.ready(bot.slot, w));
            const minX = urgent ? runX + 20 : edge - 86;
            const dest = needPass ? Math.max(minX, Math.min(edge - 34, carrier!.body.cx)) : Math.max(edge - 82, stack.body.cx - 46);
            const d = dest - bot.b.cx;
            if (Math.abs(d) > 8) bot.steer(Math.sign(d));
            if (needPass && bot.p.grounded && Math.abs(d) > 22 && w.players.some((p) => p !== bot.p && Math.sign(p.body.cx - bot.b.cx) === Math.sign(d) && Math.abs(p.body.cx - bot.b.cx) < 38)) {
              bot.jump = true;
            }
          }
        } else if (flyer.slot === bot.slot) {
          // Flyer stands cleanly at edge - 32 waiting to be grabbed by Thrower right behind us!
          const d = (edge - 32) - bot.b.cx;
          if (Math.abs(d) > 4) bot.steer(Math.sign(d));
        } else if (thrower.slot === bot.slot) {
          // Thrower immediately grabs Flyer (standing directly ahead — zero obstruction!)
          const aim = Math.max(edge - 76, flyer.body.cx - 28);
          const d = aim - bot.b.cx;
          if (Math.abs(d) > 5) bot.steer(Math.sign(d));
          if (bot.p.grounded && flyer.grounded && Math.abs(bot.b.cx - (flyer.body.cx - 28)) < 16) {
            if (bot.p.facing < 0) { bot.right = true; yield; continue; }
            yield* bot.press();
          }
        } else if (iHold) {
          const target = bomb.ready(flyer.slot, w) || bomb.ready(thrower.slot, w)
            ? thrower.body.cx
            : (w.players.find((p) => p.slot !== bot.slot && bomb.ready(p.slot, w) && p.body.cx >= runX + 12)?.body.cx ?? thrower.body.cx);
          const aim = Math.max(runX + 20, Math.min(edge - 34, target));
          const d = aim - bot.b.cx;
          if (Math.abs(d) > 6) bot.steer(Math.sign(d));
          if (bot.p.grounded && bot.b.cx < edge - 76 && Math.abs(d) > 22 && w.players.some((p) => p !== bot.p && Math.sign(p.body.cx - bot.b.cx) === Math.sign(d) && Math.abs(p.body.cx - bot.b.cx) < 38)) {
            bot.jump = true;
          }
        } else {
          const urgent = carrier && bomb.left < 1.2 && bomb.ready(bot.slot, w);
          const needPass = urgent || (carrier && (bomb.left < 2.2 || !bomb.ready(flyer.slot, w)) && bomb.ready(bot.slot, w));
          const minX = urgent ? runX + 20 : edge - 86;
          const dest = needPass ? Math.max(minX, Math.min(edge - 34, carrier!.body.cx)) : edge - 76;
          const d = dest - bot.b.cx;
          if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        }
      } else {
        // Still waiting for everyone to cross onto the runway: stay safely on the throw deck and keep bomb fresh!
        const needPass = (iHold && bomb.left < 2.2) || (carrier && bomb.left < 2.2 && bomb.ready(bot.slot, w));
        let dest = Math.max(edge - 76, Math.min(edge - 32, deckSpot));
        if (iHold && needPass) {
          const mate = w.players.find((p) => p.slot !== bot.slot && bomb.ready(p.slot, w) && p.body.cx >= runX + 12);
          if (mate) dest = Math.max(runX + 20, Math.min(edge - 34, mate.body.cx));
        } else if (!iHold && needPass && carrier) {
          dest = Math.max(bomb.left < 1.2 ? runX + 20 : edge - 86, Math.min(edge - 34, carrier.body.cx));
        }
        const d = dest - bot.b.cx;
        if (Math.abs(d) > 8) bot.steer(Math.sign(d));
        if (needPass && bot.p.grounded && bot.b.cx < edge - 70 && Math.abs(d) > 22 && w.players.some((p) => p !== bot.p && Math.sign(p.body.cx - bot.b.cx) === Math.sign(d) && Math.abs(p.body.cx - bot.b.cx) < 38)) {
          bot.jump = true;
        }
      }
      yield;
    }

    // Phase 4: Goal detonated! Bridge extends and ExitGate opens!
    if (bot.b.cx < edge + 2 * TILE) {
      yield* bot.idle(0.55 + place * 0.1);
      yield* bot.go(exitGateX + 60, { through: true });
    } else {
      yield* bot.go(exitGateX + 60, { through: true });
    }
  },
});
