import { TILE } from '../core/constants.ts';
import type { Bot, Script } from '../bots/bot.ts';
import { Bells } from '../entities/bells.ts';
import { Box } from '../entities/box.ts';
import { Button } from '../entities/button.ts';
import { Catapult } from '../entities/catapult.ts';
import { DanceFloor } from '../entities/dance-floor.ts';
import { Ember } from '../entities/ember.ts';
import { EvilLevi } from '../entities/evil-levi.ts';
import { Mover } from '../entities/mover.ts';
import { SinkPad } from '../entities/sink-pad.ts';
import { Spikes } from '../entities/spikes.ts';
import { Stomper } from '../entities/stomper.ts';
import { crowd } from '../level/scale.ts';
import { sail, stepOff } from './flights.ts';
import { bridge, button, gate, trapdoor } from './parts.ts';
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
 * Local adjacent-pad SinkPad juggler: handles 2 pads (2–3p) or 3 pads (4–7p) using adjacent hops only so
 * holders never attempt a risky double-gap jump from a sunken pit.
 */
function* jugglePads(bot: Bot, pads: SinkPad[], idx: number, done: () => boolean): Script {
  const two = pads.length === 2;
  const home = two ? idx : idx === 0 ? 0 : 2;
  let cur = home;
  yield* bot.go(pads[cur].pad.cx, { tol: 6, max: 3 });
  while (!done()) {
    const p = pads[cur];
    if (two) {
      if (p.sunk > 0.54) {
        cur = 1 - cur;
        yield* bot.hopTo(pads[cur].pad.cx);
        continue;
      }
    } else if (cur === home) {
      const partnerHome = idx === 0 ? 2 : 0;
      const myTurn = idx === 0 ? p.sunk > 0.36 : p.sunk > 0.52;
      if (myTurn && pads[1].have === 0 && (pads[1].sunk < 0.25 || p.sunk > 0.66) && (pads[partnerHome].have > 0 || p.sunk > 0.64)) {
        cur = 1;
        yield* bot.hopTo(pads[cur].pad.cx);
        continue;
      }
    } else if (pads[home].sunk < 0.08 || p.sunk > 0.56) {
      cur = home;
      yield* bot.hopTo(pads[cur].pad.cx);
      continue;
    }
    const d = pads[cur].pad.cx - bot.b.cx;
    if (Math.abs(d) > 6) bot.steer(Math.sign(d));
    yield;
  }
}

/**
 * Mutually Assured (Opener): half the crew stands on a trapdoor button over spikes to lift the toothed crusher,
 * while runners hop clean over two evil red buttons separated by a 2.7t safe island. One clumsy red step dumps
 * the holders onto spikes — and drops the crusher on the runners!
 */
export const glassHouse = (): Room => {
  const holders = (n: number) => Math.max(1, Math.floor(n / 2));
  return {
    lay(b, r) {
      b.uses('careful');
      const h = holders(b.n), runners = b.n - h;
      const btnW = Math.max(52, h * 34 + 12);
      const trapW = Math.max(2.2, (btnW + 20) / TILE);

      b.flatPx(crowd(b.n, 0)).flat(0.6);
      const trapX = b.x;
      b.mark(r('trap')).sign('Trapdoor duty!', 0.0, 3.6);
      // Holder Trapdoor over spikes: snaps open whenever `oops & !far`
      b.add(Mover, { x: trapX, y: b.y, w: trapW * TILE, h: 26, dx: -trapW * TILE, when: `${r('oops')} & !${r('far')}`, speed: 1400, returnSpeed: 300, slick: true, look: 'floor' });
      b.add(Spikes, { x: trapX + 2, y: b.y + 64, w: trapW * TILE - 4, off: r('far') });
      b.block(0, -(64 + 22) / TILE, trapW, 22);
      const holdX = trapX + Math.round((trapW * TILE - btnW) / 2);
      b.add(Button, { x: holdX, y: b.y, w: btnW, emits: r('hold'), need: h, linger: 0, until: r('far') });
      b.mark(r('hold'), holdX - trapX + btnW / 2);
      b.gap(trapW);

      // Two 48px red buttons separated by a 2.7t safe island
      b.flat(2.2);
      b.add(Button, { x: b.x, y: b.y, w: 48, emits: r('oops'), evil: true, linger: 0.4 }).mark(r('red1'), 24).flatPx(48);
      b.sign('DO NOT STEP', 0.4, 3.2).flat(2.7);
      b.add(Button, { x: b.x, y: b.y, w: 48, emits: r('oops'), evil: true, linger: 0.4 }).mark(r('red2'), 24).flatPx(48);
      b.flat(1.4);

      // Toothed crusher gate + solid wall above
      b.mark(r('gate')).sign('Watch your head!', -0.4, 4.4);
      b.block(0, 30, 1.6, 30 - 3.0);
      b.add(Mover, { x: b.x, y: b.y - 120, w: 64, h: 120, dy: -114, when: `${r('hold')} | ${r('far')}`, crush: true, speed: 460, returnSpeed: 900, look: 'gate' });
      b.flat(1.6).flat(0.8);

      // Far latch requiring all runners
      const farW = Math.max(52, runners * 34 + 12);
      button(b, r('far'), runners, { latch: true, w: farW }).flat(2.0);
    },
    *solve(bot, r) {
      const h = holders(bot.n), runners = bot.n - h, { w } = bot;
      const trapX = bot.at(r('trap')), gateX = bot.at(r('gate')), floor = bot.floorAt(r('gate'));
      const crusher = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === gateX)!.slab;
      const holdBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('hold'))!;
      const farBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('far'))!;
      const far = () => bot.on(r('far'));

      const order = [
        ...Array.from({ length: runners }, (_, i) => bot.n - 1 - i),
        ...Array.from({ length: h }, (_, i) => bot.n - 1 - runners - i),
      ];
      yield* bot.lineUp(trapX - 20, order);

      if (bot.role >= runners) {
        // Holders: step straight onto the trapdoor button to lift the crusher until `far` latches!
        const hIdx = bot.role - runners;
        const holdSlot = h === 1
          ? holdBtn.props.x + holdBtn.width / 2
          : holdBtn.props.x + holdBtn.width - 18 - (hIdx / (h - 1)) * (holdBtn.width - 36);
        yield* bot.hold(holdSlot, far);
        yield* bot.idle(0.15 + hIdx * 0.25);
        yield* bot.go(farBtn.props.x + farBtn.width + 24, { through: true });
      } else {
        // Runners: stagger cleanly so nobody collides over a red button, then hop over both red buttons onto `far`!
        const rIdx = bot.role;
        const farSlot = runners === 1
          ? farBtn.props.x + farBtn.width / 2
          : farBtn.props.x + farBtn.width - 18 - (rIdx / (runners - 1)) * (farBtn.width - 36);
        const red1Left = bot.at(r('red1')) - 24;
        if (rIdx === 0) {
          yield* bot.go(red1Left - 30, { tol: 8, max: 3 });
          yield* bot.until(() => far() || (bot.on(r('hold')) && crusher.bottom < floor - 64));
        } else {
          // Wait safely behind the runner ahead until they have cleared past red1 so nobody hops over them onto red1!
          yield* bot.until(() => far() || (bot.on(r('hold')) && crusher.bottom < floor - 64 && who(bot, rIdx - 1).body.x > bot.at(r('red1')) + 48));
        }
        yield* bot.go(farSlot, { tol: 6, max: 6 });
        yield* bot.hold(farSlot, far);
        yield* bot.idle(0.2 + rIdx * 0.08);
      }
    },
  };
};

/**
 * Body Shop: juggle 2 or 3 hydraulic SinkPads to hold up a flush 4.6t bridge under a low 2.6t solid roof while
 * teammates heave a Trampoline Crate into an RC-Car Evil Levi vault (safe left 2.2t zone) and bounce onto the
 * one-way 5.5t Sky Loft to latch the exit!
 */
export const bodyShop = (): Room => {
  const holders = (n: number) => (n >= 4 ? 2 : 1);
  const padCount = (n: number) => (n >= 4 ? 3 : 2);
  const pushNeed = (n: number) => Math.max(1, Math.min(3, n - holders(n)));
  const loftNeed = (n: number) => (n >= 4 ? 2 : 1);
  return {
    lay(b, r) {
      const h = holders(b.n), pads = padCount(b.n), need = pushNeed(b.n), lNeed = loftNeed(b.n);
      const runners = b.n - h;
      const padW = pads === 3 ? 56 : 64;
      b.flatPx(crowd(b.n, 0)).flat(0.6).sign('Keep hopping!', 0.2, 3.8);

      for (let i = 0; i < pads; i++) {
        b.mark(r('pad' + i), padW / 2);
        placeSinkPad(b, padW, r('p' + i), { linger: 0.65, sinkSpeed: 28, perRider: 12, riseSpeed: 110, until: r('done') });
        if (i < pads - 1) b.flat(0.45);
      }

      // Staging bank sized for all runners behind the 96px Trampoline Crate (capped to stay inside PACK at 7p)
      const backRunway = Math.min(4.0, Math.max(2.6, runners * 0.78 + 0.5));
      b.flat(backRunway).sign('Push squad!', -0.4, 3.6).mark(r('crate'));
      b.add(Box, { x: b.x, y: b.y, w: 96, h: 60, need, bouncy: true });
      b.flat(2.55);

      const bridgeW = 4.6, bridgeX = b.x, floor = b.y;
      b.mark(r('bridge'));
      // Solid roof at 2.6t from -1.2t .. +5.2t prevents jumping or bouncing across the pit
      b.block(-1.2, 26, 6.4, 26 - 2.6);
      const expr = pads === 2
        ? `${r('p0')} | ${r('p1')} | ${r('done')}`
        : `${r('p0')} & ${r('p1')} | ${r('p1')} & ${r('p2')} | ${r('p0')} & ${r('p2')} | ${r('done')}`;
      // Flush rising bridge stops at exact y = floor so the Trampoline Crate glides smoothly across
      b.add(Mover, { x: bridgeX, y: floor + 140, w: bridgeW * TILE, h: 22, dy: -140, when: expr, speed: 650, returnSpeed: 900, slick: true, look: 'platform' });
      b.gap(bridgeW);

      // 6.0t vault: left 2.2t safe for pushers, right 3.7t patrolled by RC-Car Evil Levi, 5.5t one-way Sky Loft above
      const vaultStart = b.x, vaultW = 6.0;
      b.mark(r('vault')).sign('Penthouse!', 1.4, 7.8).sign('Beep beep!', 3.6, 3.4);
      // One-way 5.5t Sky Loft butts against the roof wall at 0.6t and leaves a 1.2t drop chute at the right end
      b.block(0.6, 5.5, 4.2, 0.45, true);
      const loftBtnW = lNeed === 2 ? 92 : 54;
      const loftBtnX = vaultStart + Math.round(2.45 * TILE - loftBtnW / 2);
      b.add(Button, { x: loftBtnX, y: floor - 5.5 * TILE, w: loftBtnW, emits: r('done'), need: lNeed, latch: true });
      b.mark(r('done'), loftBtnX - vaultStart + loftBtnW / 2);

      // RC-Car Evil Levi patrols the right 3.7t of the vault, leaving the left 2.2t safe for pushers!
      b.add(EvilLevi, { x: vaultStart + 2.3 * TILE, to: vaultStart + vaultW * TILE - 8, y: floor, startX: vaultStart + 4.4 * TILE, speed: 108, rc: true, lunge: true });
      b.flat(vaultW);
      gate(b, r('done'), r('gate'), { stay: true }).flat(2.4);
    },
    *solve(bot, r) {
      const h = holders(bot.n), count = padCount(bot.n), runners = bot.n - h, lNeed = loftNeed(bot.n), { w } = bot;
      const pads = Array.from({ length: count }, (_, i) => w.entities.find((e): e is SinkPad => e instanceof SinkPad && e.props.emits === r('p' + i))!);
      const crateStart = bot.at(r('crate')), bridgeX = bot.at(r('bridge')), vaultStart = bot.at(r('vault'));
      const doneX = bot.at(r('done')), gateX = bot.at(r('gate')), floor = bot.floorAt(r('bridge'));
      const loftY = floor - 5.5 * TILE;
      const crate = w.entities.find((e): e is Box => e instanceof Box && e.props.x === crateStart)!.crate;
      const bridgeSlab = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === bridgeX)!.slab;
      const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && e.props.x > bridgeX)!;
      const doneBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('done'))!;
      const done = () => bot.on(r('done'));
      const runnerList = Array.from({ length: runners }, (_, i) => who(bot, i));
      const crateInVault = () => crate.x >= vaultStart + 32;

      yield* bot.lineUp(pads[0].props.x - 18);

      if (bot.role >= runners) {
        // Holders juggle the SinkPads until `done` latches, then cross through the vault!
        const idx = h === 2 ? 1 - (bot.role - runners) : 0;
        yield* bot.hold(pads[0].props.x - 22 - (bot.role - runners) * 30, () => done() || runnerList.every((p) => p.body.x > pads[count - 1].pad.right + 4));
        yield* jugglePads(bot, pads, idx, done);
        while (bot.b.cx < bridgeX - 18) {
          bot.steer(1);
          if (bot.b.bottom > floor + 2) bot.jump = bot.p.grounded || bot.b.vy < 0;
          yield;
        }
        yield* bot.idle(0.2 + idx * 0.14);
        yield* bot.go(gateX + 56, { through: true });
        return;
      }

      // Runners: briskly cross the flush SinkPads straight into tight push slots (never wall-jumping onto the Trampoline Crate!)
      yield* bot.idle(bot.role * 0.14);
      const pushSlot = Math.max(pads[count - 1].pad.right + 22, crateStart - 18 - bot.role * 28);
      while (bot.b.cx < pushSlot - 4 && !done()) {
        bot.steer(1);
        if (bot.b.bottom > floor + 2 && bot.b.x <= pads[count - 1].pad.right + 4) {
          bot.jump = bot.p.grounded || bot.b.vy < 0;
        }
        yield;
      }
      yield* bot.until(() => done() || (runnerList.every((p) => p.body.x > pads[count - 1].pad.right + 4) && bridgeSlab.y <= floor + 2));

      // Heave Trampoline Crate smoothly across the flush bridge into the vault's safe left zone!
      while (!crateInVault() && !done()) {
        if (bot.b.bottom < floor - 4 || bot.b.cx > crate.x) {
          // If bounced onto the Trampoline Crate prematurely, steer left cleanly off its left edge!
          bot.steer(-1);
        } else if (bridgeSlab.y <= floor + 4) {
          bot.steer(bot.b.right < crate.x + 6 ? 1 : -1);
        } else if (bot.b.right > bridgeX - 8) {
          bot.steer(-1);
        }
        yield;
      }

      if (bot.role < lNeed) {
        // Flyers bounce off the Trampoline Crate onto the 5.5t Sky Loft and press `done`!
        const fIdx = bot.role;
        const spot = lNeed === 1 ? doneX : doneBtn.props.x + doneBtn.width - 18 - fIdx * (doneBtn.width - 36);
        if (fIdx > 0) {
          yield* bot.until(() => done() || who(bot, 0).body.bottom <= loftY + 8);
        }
        while (!done()) {
          if (bot.b.bottom <= loftY + 4 && bot.p.grounded) {
            const d = spot - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
            continue;
          }
          if (bot.p.grounded) {
            const approach = crate.x - 18;
            if (Math.abs(bot.b.cx - approach) > 14 && bot.b.bottom >= floor - 4) yield* bot.go(approach, { tol: 8, max: 1.5 });
            bot.jump = true;
            yield;
            for (let t = 0; t < 35 && bot.b.vy > -750 && !done(); t++) {
              bot.jump = bot.b.vy < 0;
              bot.steer(Math.sign(crate.x + 30 - bot.b.cx));
              yield;
            }
          }
          while ((!bot.p.grounded || bot.b.vy < 0) && !done()) {
            const d = spot - bot.b.cx;
            if (Math.abs(d) > 6) bot.steer(Math.sign(d));
            yield;
          }
          yield;
        }
        // Wait until RC-Car Evil Levi is safely left of the drop chute, then drop off the right edge and exit!
        const dropX = vaultStart + 5.15 * TILE;
        yield* bot.go(vaultStart + 4.4 * TILE, { tol: 8, max: 2 });
        yield* bot.until(() => !levi.awake || levi.x < vaultStart + 4.0 * TILE);
        while (bot.b.bottom < floor - 4) {
          if (Math.abs(dropX - bot.b.cx) > 6) bot.steer(Math.sign(dropX - bot.b.cx));
          yield;
        }
        yield* bot.go(gateX + 56, { through: true });
      } else {
        // Non-flyer pushers step back clear of the flyers' bounce lane until `done` latches!
        const waitX = Math.max(bridgeX + 18, vaultStart - 52 - (bot.role - lNeed) * 30);
        yield* bot.hold(waitX, done);
        yield* bot.idle(0.15 + (bot.role - lNeed) * 0.14);
        yield* bot.go(gateX + 56, { through: true });
      }
    },
  };
};

/**
 * Special Delivery: pick up a friend, catch the ticking Ember (3.8s fuse), pass it to them and throw them across
 * a 5.8t chasm while EVERYBODY jumps together on the near bank so Bells snaps the far shutter open in mid-air!
 * Delivering the bomb to `goalX` blows open the exit gate and extends the chasm bridge.
 */
export const hotAirmail = (): Room => ({
  lay(b, r) {
    const pit = 5.8, shutterH = 140;
    b.uses('throw');
    const startX = b.x;
    b.flatPx(crowd(b.n)).flat(3.6);
    const edge = b.x, bombX = edge - 2.0 * TILE;
    b.mark(r('edge')).mark(r('bomb'), -2.0 * TILE).sign('Catch + Toss!', -2.6, 4.0);

    // Chasm bridge ONLY extends on `boom`!
    bridge(b, pit, r('boom'), { stay: true });
    b.sign('EVERYBODY JUMP!', -4.2, 5.2);
    // Bells covers the near bank + chasm so the airborne flyer counts toward `need: n`!
    b.add(Bells, { x: startX, y: b.y, w: b.x - startX, need: b.n, emits: r('air') });

    // Far shutter + solid wall above
    b.block(0, 30, 0.8, 30 - shutterH / TILE);
    b.add(Mover, { x: b.x, y: b.y - shutterH, w: 32, h: shutterH, dy: -(shutterH - 6), when: `${r('air')} | ${r('boom')}`, look: 'gate', speed: 1200, returnSpeed: 650 });
    b.mark(r('shutter'), 16).flat(0.8);

    // 4.5t runway -> Ember goal -> exit gate
    b.flat(4.5).mark(r('goal')).sign('Hot delivery!', -1.6, 3.8);
    b.add(Ember, { x: bombX, y: b.y - 26, fuse: 3.8, goalX: b.x, goalY: b.y, emits: r('boom') });
    b.flat(1.2);
    gate(b, r('boom'), r('gate'), { stay: true, speed: 900 }).flat(2.0);
  },
  *solve(bot, r) {
    const edge = bot.at(r('edge')), bombX = bot.at(r('bomb')), goalX = bot.at(r('goal'));
    const bomb = bot.w.entities.find((e): e is Ember => e instanceof Ember && e.props.emits === r('boom'))!;
    const done = () => bomb.state.done;
    const order = bot.w.players.map((p) => p.slot).reverse();
    const place = order.indexOf(bot.slot);
    const flyer = bot.w.players[order[0]];

    yield* bot.lineUp(bombX - 68, order);

    if (place === 1) {
      // Thrower: pick up Flyer well left of the Ember, walk right through the Ember, throw the instant it passes to Flyer, then hop for Bells!
      yield* bot.until(() => flyer.grounded);
      while (bot.p.facing < 0) { bot.right = true; yield; }
      while (!bot.p.holding && !done()) {
        yield* bot.press();
        if (!bot.p.holding && flyer.body.x - bot.b.right > 8) { bot.right = true; yield; }
      }
      while (bot.b.cx < edge - 10 && !done()) { bot.right = true; yield; }
      yield* bot.until(() => bomb.by === flyer.slot || done());
      if (!done()) {
        yield* bot.press();
        yield* bot.idle(0.14);
        yield* bot.hop();
      }
    } else if (place === 0) {
      // Flyer: get carried through the Ember, fly through the open shutter, and sprint to `goalX`!
      yield* bot.until(() => bot.p.heldBy !== null || done());
      yield* bot.until(() => bot.p.heldBy === null || done());
      yield* sail(bot);
      while (!done()) {
        if (bot.b.cx < goalX) bot.right = true;
        yield;
      }
    } else {
      // Near-bank jumpers stay well behind Thrower (never near the Ember!), then jump together when Flyer is thrown!
      const spot = bombX - 140 - (place - 2) * 32;
      yield* bot.go(spot, { tol: 6, max: 3 });
      yield* bot.until(() => flyer.thrown > 0 || done());
      if (!done()) {
        yield* bot.idle(0.14);
        yield* bot.hop();
      }
    }

    yield* bot.until(done);
    yield* bot.idle(0.55 + place * 0.08);
  },
});

/**
 * Ejector Seat (preserves `'ride'`): bait a Stomper onto a Catapult (`lift: 360`) to silently launch riders onto a
 * 7.4t Loft (holding the Loft's toothed shutter open at 4–7p). Catapult launches don't wake the Sleeping Evil Levi
 * on the Loft — walk gently past him without jumping to hit the `open` latch!
 */
export const ejectorSeat = (): Room => {
  const shutterHolders = (n: number) => (n >= 6 ? 2 : n >= 4 ? 1 : 0);
  const riders = (n: number) => Math.max(1, n - 1 - shutterHolders(n));
  const loftNeed = (n: number) => Math.min(riders(n), n >= 5 ? 3 : n >= 3 ? 2 : 1);
  const UP = 7.4, LIFT = 360, LOFT_W = 5.4, DOOR_H = 60;
  return {
    lay(b, r) {
      const sh = shutterHolders(b.n), rd = riders(b.n), need = loftNeed(b.n);
      const upPx = Math.round(UP * TILE);
      b.flatPx(crowd(b.n, 0)).flat(0.6);

      if (sh > 0) {
        const shW = Math.max(52, sh * 34 + 12);
        b.sign('Hold the roof!', -0.2, 3.6);
        button(b, r('shutter'), sh, { linger: 0.35, until: r('open'), w: shW });
        b.flat(2.2);
      } else {
        b.flat(1.6);
      }

      const pad = rd * 32 + 12;
      const catW = 4.0 * TILE + pad;
      b.mark(r('trap')).sign('Bait here!', -1.2, 4.2).add(Stomper, { x: b.x, y: b.y, emits: r('hit'), rest: 0.8 });
      b.add(Catapult, { x: b.x, y: b.y, w: catW, pad, lift: LIFT, when: r('hit') }).mark(r('pad'), catW - pad / 2).flatPx(catW);
      b.sign('Ejector seat!', -1.6, 3.8);

      // 7.4t Loft (5.4t wide) above a 60px ground pass-through gate
      const loftX = b.x, floor = b.y, loftY = floor - upPx;
      b.mark(r('loft'));
      b.block(0, UP, LOFT_W, UP - DOOR_H / TILE);
      b.add(Mover, { x: loftX, y: floor - DOOR_H, w: 24, h: DOOR_H, dy: -(DOOR_H - 4), when: r('open'), stay: true, look: 'gate', speed: 300 });

      if (sh > 0) {
        // Loft toothed shutter + solid wall sealing above it
        b.block(0, 30, 0.8, 30 - (UP + 3.0));
        b.add(Mover, { x: loftX, y: loftY - 120, w: 32, h: 120, dy: -114, when: `${r('shutter')} | ${r('open')}`, crush: true, speed: 520, returnSpeed: 840, look: 'gate' });
        b.mark(r('loftGate'), 16);
      }

      // Sleeping Evil Levi on the Loft: Catapult launches don't wake him; riders walk gently past!
      b.sign('Shhh... tiptoe!', 1.2, UP + 3.2);
      b.add(EvilLevi, { x: loftX + 0.9 * TILE, to: loftX + 2.6 * TILE, y: loftY, startX: loftX + 1.55 * TILE, sleep: true, lunge: false, speed: 74 });

      const openW = Math.max(52, need * 34 + 10);
      const openX = loftX + Math.round(LOFT_W * TILE - openW - 8);
      b.add(Button, { x: openX, y: loftY, w: openW, emits: r('open'), need, latch: true });
      b.mark(r('open'), openX - loftX + openW / 2);

      b.flat(LOFT_W).flat(3.2);
    },
    *solve(bot, r) {
      const sh = shutterHolders(bot.n), rd = riders(bot.n), { w } = bot;
      const trap = bot.at(r('trap')), padCx = bot.at(r('pad')), loftX = bot.at(r('loft'));
      const floor = bot.floorAt(r('trap')), loftY = floor - Math.round(UP * TILE);
      const open = () => bot.on(r('open'));
      const stomper = w.entities.find((e): e is Stomper => e instanceof Stomper && e.props.x === trap)!;
      const loftGate = sh > 0 ? w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === loftX && e.props.y < loftY)!.slab : null;
      const openBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('open'))!;
      const riderList = Array.from({ length: rd }, (_, i) => who(bot, i));
      const padLeft = trap + 4.0 * TILE;

      // Line up cleanly before the Stomper (or shutter button at 4–7p): riders in front, bait next, shutter holders in rear!
      const lineX = sh > 0 ? bot.at(r('shutter')) - 34 : trap - 68;
      yield* bot.lineUp(lineX);

      if (bot.role < rd) {
        // Riders: cross under Stomper onto Catapult launch pad, sail silently onto Loft, and WALK (never jump!) onto `open`!
        const rIdx = bot.role;
        const padSpot = padCx + ((rd - 1) / 2 - rIdx) * 30;
        const loftSpot = rd === 1
          ? openBtn.props.x + openBtn.width / 2
          : loftX + LOFT_W * TILE - 22 - rIdx * 30;
        yield* bot.idle(rIdx * 0.14);
        while (!open()) {
          if (bot.b.bottom <= loftY + 4 && bot.b.cx >= loftX + 6) {
            // Silently walk onto our Loft spot — NEVER jump near Sleeping Evil Levi!
            const d = loftSpot - bot.b.cx;
            if (Math.abs(d) > 4) bot.steer(Math.sign(d));
          } else if (!bot.p.grounded && bot.b.vy < -500) {
            yield* sail(bot);
          } else if (Math.abs(bot.b.cx - padSpot) > 10 || bot.b.x < padLeft - 4) {
            yield* bot.go(padSpot, { tol: 6, max: 4 });
          }
          yield;
        }
        // Step gently off the right edge of the Loft without jumping!
        if (bot.b.bottom <= loftY + 8) yield* stepOff(bot, loftX + LOFT_W * TILE + 24 + rIdx * 16);
        yield* bot.idle(0.3 + rIdx * 0.08);
      } else if (bot.role === rd) {
        // Bait: always get past shutterHolders into the pocket right before Stomper, then wait for riders + shutter!
        while (bot.b.cx < trap - 78 && !open()) {
          yield* bot.go(trap - 62, { tol: 6, max: 3 });
          yield;
        }
        yield* bot.until(() => open() || (riderList.every((p) => p.grounded && p.body.x > padLeft - 6) && (!loftGate || loftGate.bottom < loftY - 104)));
        while (!open()) {
          if (bot.b.x > trap - 20 || bot.b.cx < trap - 80) { yield* bot.go(trap - 62, { tol: 6, max: 2 }); yield; continue; }
          if (stomper.mode === 'up' && (!loftGate || loftGate.bottom < loftY - 104)) {
            if (bot.b.right < trap - 22) bot.right = true;
          } else if (bot.b.right > trap - 42) {
            bot.left = true;
          }
          yield;
        }
        yield* bot.idle(0.2);
        yield* bot.go(loftX + LOFT_W * TILE + 40, { through: true });
      } else {
        // Shutter holders (4–7p): let Bait pass first, then hold ground `shutter` button until `open` latches!
        const shIdx = bot.role - rd - 1;
        const shBtn = w.entities.find((e): e is Button => e instanceof Button && e.props.emits === r('shutter'))!;
        const shSlot = sh === 1 ? shBtn.props.x + shBtn.width / 2 : shBtn.props.x + shBtn.width - 18 - shIdx * (shBtn.width - 36);
        yield* bot.until(() => open() || who(bot, rd).body.x > shBtn.props.x + shBtn.width + 2);
        yield* bot.hold(shSlot, open);
        yield* bot.idle(0.3 + shIdx * 0.14);
        yield* bot.go(loftX + LOFT_W * TILE + 40, { through: true });
      }
    },
  };
};

/**
 * Panic Buttons: 3 bays (2–3p) or 4 bays (4–7p) of 2.7t trapdoors + 48px red buttons (`evil: true, emits: oops`),
 * with a `rise(1)` step in Bay 1 and `rise(-1)` step in Bay 2! Designed to be wrapped in `chase` + `tied`.
 */
export const panicButtons = (): Room => ({
  lay(b, r) {
    b.uses('careful');
    const bays = b.n >= 4 ? 4 : 3;
    b.sign('Tied + Swapped?!', 0.0, 3.8).flat(1.8);
    for (let i = 0; i < bays; i++) {
      if (i === 1) b.flat(0.6).rise(1).sign('Hop the red!', 0.0, 3.4).flat(1.0);
      if (i === 2) b.flat(0.6).rise(-1).sign("Don't blink!", 0.0, 3.4).flat(1.0);
      trapdoor(b, 2.7, r('oops'));
      b.add(Button, { x: b.x + 9, y: b.y, w: 48, emits: r('oops'), evil: true, linger: 0.35 }).flat(1.65);
    }
    trapdoor(b, 2.7, r('oops'));
    b.flat(2.0).mark(r('end'), -20);
  },
  *solve(bot, r) {
    yield* bot.idle(bot.role * 0.14);
    yield* bot.go(bot.at(r('end')), { through: true });
  },
});

/**
 * Crash the Party (Act 2 Finale): a non-secret 2-round DanceFloor patrolled by Evil Levi (7.5t at 2–3p) or
 * split into two non-overlapping halves with Normal Evil Levi (Left) + RC-Car Evil Levi (Right) at 4–7p.
 * Moving or jumping cancels your reaction, so boop Levi(s) dizzy for 4.2s, freeze, and dance!
 */
export const crashTheParty = (): Room => ({
  lay(b, r) {
    const two = b.n >= 4;
    const w = (two ? 12.0 : 7.5) * TILE;
    b.flatPx(crowd(b.n, 0)).flat(0.8);
    const x0 = b.x, y = b.y;
    b.sign('Boop + Jam!', -2.4, 3.8);
    b.add(DanceFloor, { x: x0, y, w, rounds: 2, emits: r('done') }).mark(r('floor'), w / 2);
    if (!two) {
      b.add(EvilLevi, { x: x0 + 12, to: x0 + w - 12, y, startX: x0 + w * 0.6, speed: 68, lunge: true });
    } else {
      const half = 6.0 * TILE;
      b.add(EvilLevi, { x: x0 + 12, to: x0 + half - 12, y, startX: x0 + 3.0 * TILE, speed: 68, lunge: true });
      b.add(EvilLevi, { x: x0 + half + 12, to: x0 + w - 12, y, startX: x0 + 9.0 * TILE, speed: 112, rc: true, lunge: true });
    }
    b.flatPx(w).flat(1.0);
    gate(b, r('done'), r('gate'), { stay: true }).sign('VIP Exit!', 0.2, 4.0).flat(2.0);
  },
  *solve(bot, r) {
    const two = bot.n >= 4, { w } = bot;
    const club = w.entities.find((e): e is DanceFloor => e instanceof DanceFloor && e.props.emits === r('done'))!;
    const x0 = club.props.x, width = club.props.w, floor = club.props.y;
    const gateX = bot.at(r('gate'));
    const done = () => bot.on(r('done'));
    const levis = w.entities
      .filter((e): e is EvilLevi => e instanceof EvilLevi && e.props.y === floor && e.props.x >= x0 && e.props.to <= x0 + width)
      .sort((a, b) => a.props.x - b.props.x);

    yield* bot.lineUp(x0 - 20);

    // Helper: boop a specific Evil Levi dizzy!
    const boop = function* (levi: EvilLevi, waitLeft?: number): Script {
      const margin = levi.props.rc ? 78 : 56;
      while (!done() && levi.daze < 1.2) {
        if (waitLeft !== undefined && bot.b.cx < waitLeft) {
          yield* bot.go(waitLeft + 16, { tol: 12, max: 3 });
          continue;
        }
        const dx = levi.x - bot.b.cx;
        if (bot.p.grounded) {
          if (Math.abs(dx) < margin) {
            bot.jump = true;
            bot.steer(Math.sign(dx) || 1);
          } else {
            bot.steer(Math.sign(dx));
          }
        } else {
          bot.jump = bot.b.vy < 0;
          if (Math.abs(dx) > 4) bot.steer(Math.sign(dx));
        }
        yield;
      }
    };

    if (!two) {
      const levi = levis[0];
      const spot = x0 + 48 + (bot.n - 1 - bot.role) * 52;
      while (!done()) {
        if (bot.role === 0 && levi.daze < 0.7) {
          yield* boop(levi);
          continue;
        }
        if (levi.daze < 0.65) {
          // Stay safely off the DanceFloor while Booper refreshes the daze!
          const safe = x0 - 22 - bot.role * 30;
          if (Math.abs(bot.b.cx - safe) > 10) yield* bot.go(safe, { tol: 8, max: 1.5 });
          yield;
          continue;
        }
        // Levi is dizzy! Step onto the DanceFloor, freeze, and perform the dance!
        if (!bot.p.grounded || bot.b.cx < x0 + 14 || bot.b.cx > x0 + width - 14) {
          yield* bot.walk(spot);
        }
        if (Math.abs(bot.b.vx) > 8) { yield; continue; }
        if (!club.state.done && bot.p.emote?.id !== club.wants) bot.p.react(w, club.wants);
        yield;
      }
      yield* bot.idle(0.25);
      yield* bot.go(gateX + 56, { through: true });
      return;
    }

    // 4–7p: Role 1 boops Left Normal Levi, Role 0 boops Right RC-Car Levi, everyone else dances safely on the Left half!
    const leviL = levis[0], leviR = levis[1];
    const halfX = x0 + 6.0 * TILE;
    const isRightBooper = bot.role === 0;
    const isLeftBooper = bot.role === 1;
    const danceSpot = isRightBooper
      ? halfX + 3.0 * TILE
      : x0 + 30 + ((bot.n - 1 - bot.role) / Math.max(1, bot.n - 2)) * (5.2 * TILE - 60);

    while (!done()) {
      if (isLeftBooper && leviL.daze < 0.8) {
        yield* boop(leviL);
        continue;
      }
      if (isRightBooper && leviR.daze < 0.8) {
        // Wait until Left Levi is dazed so crossing the left half is effortless!
        if (bot.b.cx < halfX && leviL.daze < 0.8) {
          const safe = x0 - 22;
          if (Math.abs(bot.b.cx - safe) > 10) yield* bot.go(safe, { tol: 8, max: 1.5 });
          yield;
          continue;
        }
        yield* boop(leviR, halfX);
        continue;
      }
      const myLevi = isRightBooper ? leviR : leviL;
      if (myLevi.daze < 0.65 || (!isRightBooper && leviR.daze < 0.4 && bot.b.cx > halfX - 18)) {
        const safe = isRightBooper ? halfX + 20 : x0 - 22 - Math.max(0, bot.role - 1) * 30;
        if (Math.abs(bot.b.cx - safe) > 10) yield* bot.go(safe, { tol: 8, max: 1.5 });
        yield;
        continue;
      }
      // Our half's Levi is dizzy! Walk to our dance spot, freeze, and dance!
      const minX = isRightBooper ? halfX + 14 : x0 + 14;
      const maxX = isRightBooper ? x0 + width - 14 : halfX - 14;
      if (!bot.p.grounded || bot.b.cx < minX || bot.b.cx > maxX) {
        yield* bot.walk(danceSpot);
      }
      if (Math.abs(bot.b.vx) > 8) { yield; continue; }
      if (!club.state.done && bot.p.emote?.id !== club.wants) bot.p.react(w, club.wants);
      yield;
    }
    yield* bot.idle(0.25 + bot.role * 0.08);
    yield* bot.go(gateX + 56, { through: true });
  },
});
