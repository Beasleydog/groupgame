import { describe, expect, it } from 'vitest';
import { BotCrew } from '../../src/game/bots/bot.ts';
import { run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Button } from '../../src/game/entities/button.ts';
import { Echo } from '../../src/game/entities/echo.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { Mover } from '../../src/game/entities/mover.ts';
import { SinkPad } from '../../src/game/entities/sink-pad.ts';
import { secondTake } from '../../src/game/levels/second-take.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, solverFor, start, type Room } from '../../src/game/rooms/index.ts';
import {
  againstTheTape,
  doubleBooked,
  ghostElevator,
  ghostUmbrella,
  partyOfNine,
  phantomBounce,
} from '../../src/game/rooms/second-take-rooms.ts';
import { skillsOf } from '../../src/game/rooms/skills.ts';

const ROOMS: Record<string, () => Room> = {
  doubleBooked,
  ghostUmbrella,
  againstTheTape,
  ghostElevator,
  partyOfNine,
  phantomBounce,
};

function makeFixture(name: keyof typeof ROOMS) {
  return defineLevel({
    id: name,
    name,
    hint: '',
    theme: THEMES.coral,
    ability: 'grab',
    rooms: () => [start(), ROOMS[name](), checkpoint(), exit()],
  });
}

function stepInputs(w: World, seconds: number, of: (i: number, t: number) => Partial<Input>) {
  for (let t = 0; t < Math.round(seconds * 60); t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
  }
}

/** Two active drivers + five coasting (held-right) passengers at 7 players. */
function coast(name: keyof typeof ROOMS) {
  const def = makeFixture(name);
  const w = new World(def, 7);
  const crew = new BotCrew(w, solverFor(def, 7));
  const end = w.level.marks['2/flag'] ?? w.level.marks['2/door'];
  const walk = { ...NO_INPUT, right: true };
  for (const p of w.players.slice(0, 5)) p.react = () => {};
  for (let i = 0; i < 60 * 40; i++) {
    const inputs = crew.inputs();
    inputs.fill(walk, 0, 5);
    w.step(inputs);
    if (w.lastDeath) return false;
    if (w.players.every((p) => p.exited || p.body.cx >= end - 36)) return true;
  }
  return false;
}

describe('second-take standalone rooms (2–7p, 0 RESET)', () => {
  for (const name of Object.keys(ROOMS) as (keyof typeof ROOMS)[]) {
    it.each([2, 3, 4, 5, 6, 7])(`${name} clears cleanly at %ip with 0 resets`, (n) => {
      const def = makeFixture(name);
      const r = run(new World(def, n), solverFor(def, n), 180, 75);
      expect(r.won, `${name} ${n}p stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `${name} ${n}p resets: ${r.log.join(' | ')}`).toBe(0);
    }, 300_000);
  }
});

describe('second-take full level (2–7p, 0 RESET)', () => {
  it.each([2, 3, 4, 5, 6, 7])('secondTake completes at %ip with 0 resets', (n) => {
    const r = run(new World(secondTake, n), solverFor(secondTake, n), 300, 90);
    expect(r.won, `secondTake ${n}p stuck: ${r.log.join(' | ')}`).toBe(true);
    expect(r.resets, `secondTake ${n}p resets: ${r.log.join(' | ')}`).toBe(0);
  }, 300_000);
});

describe('second-take coast checks (2 leaders + 5 passengers)', () => {
  it.each(Object.keys(ROOMS) as (keyof typeof ROOMS)[])(
    '%s blocks or requires the passengers to contribute',
    (name) => expect(coast(name)).toBe(false),
    15000,
  );
});

describe('second-take skillsOf coverage', () => {
  it('preserves ration and teaches echo combined with hold, wind, ride, ration, count, and crate', () => {
    const puzzles = skillsOf(secondTake, 4).filter((s) => s.size > 0);
    const all = new Set(puzzles.flatMap((s) => [...s]));
    expect(all.has('echo')).toBe(true);
    expect(all.has('hold')).toBe(true);
    expect(all.has('wind')).toBe(true);
    expect(all.has('ride')).toBe(true);
    expect(all.has('ration')).toBe(true);
    expect(all.has('count')).toBe(true);
    expect(all.has('crate')).toBe(true);
    // Every single puzzle room combines echo with at least one other skill
    expect(puzzles.length).toBe(6);
    expect(puzzles.every((s) => s.has('echo') && s.size >= 2)).toBe(true);
  });
});

describe('second-take anti-cheat checks', () => {
  it('doubleBooked cannot open the a & b gate without Echoes', () => {
    const w = new World(makeFixture('doubleBooked'), 4);
    const aX = w.level.marks['1/a'], bX = w.level.marks['1/b'], gateX = w.level.marks['1/gate'];
    const door = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === gateX - 16)!;
    // Split 4 live players across Pad A (need 3) and Pad B (need 3) without Echoes -> neither or only one triggers.
    w.players[0].body.x = aX - 30;
    w.players[1].body.x = aX;
    w.players[2].body.x = aX + 30;
    w.players[3].body.x = bX - 14;
    stepInputs(w, 0.5, () => ({}));
    expect(w.signals.test('1/a')).toBe(true);
    expect(w.signals.test('1/b')).toBe(false);
    expect(door.state.gone).toBe(false);
  });

  it('ghostUmbrella toasts players walking under unblocked lasers and ignores Echoes on SinkPad', () => {
    const w = new World(makeFixture('ghostUmbrella'), 2);
    const beam0 = w.level.marks['1/beam0'], sinkX = w.level.marks['1/sink'];
    const echo = w.entities.find((e): e is Echo => e instanceof Echo)!;
    const sink = w.entities.find((e): e is SinkPad => e instanceof SinkPad)!;
    // Place an active Echo body directly on top of SinkPad -> SinkPad must NOT count it (have === 0)!
    echo.figures[0].x = sinkX - 14;
    echo.figures[0].y = sink.pad.y - 36;
    echo.figures[0].active = true;
    w.players[0].body.x = beam0 - 50;
    w.players[1].body.x = beam0 - 85;
    stepInputs(w, 0.25, () => ({}));
    expect(sink.have).toBe(0);
    expect(w.signals.test('1/safe')).toBe(false);
    // Walking into the unblocked laser without SinkPad or Ghost Umbrella toasts the player!
    stepInputs(w, 0.6, () => ({ right: true }));
    expect(w.lastDeath?.cause).toBe('got toasted');
  });

  it('againstTheTape blows a split group backward when live players stay behind to hold the bridge', () => {
    const w = new World(makeFixture('againstTheTape'), 4);
    const brX = w.level.marks['1/br'], bridgeX = w.level.marks['1/bridge'];
    // 2 players hold `br` so the bridge extends; 2 players try to huddle across the Gale (need: 4) -> blown backward!
    w.players[0].body.x = brX - 18;
    w.players[1].body.x = brX + 18;
    w.players[2].body.x = bridgeX - 58;
    w.players[3].body.x = bridgeX - 28;
    stepInputs(w, 0.7, () => ({}));
    expect(w.signals.test('1/br')).toBe(true);
    stepInputs(w, 1.2, (i) => (i >= 2 ? { right: true } : {}));
    expect(w.signals.test('1/done')).toBe(false);
    expect(w.players[3].body.cx).toBeLessThan(bridgeX + 100);
  });

  it('ghostElevator enforces the Ration jump limit and prevents reaching 5.4t without the Updraft/Echo', () => {
    const w = new World(makeFixture('ghostElevator'), 2);
    const lineX = w.level.marks['1/line'], shaftX = w.level.marks['1/shaft'];
    w.players[0].body.x = lineX + 40;
    w.players[1].body.x = shaftX - 30;
    stepInputs(w, 0.15, () => ({}));
    // 2 jumps allowed at 2p; 3rd jump kills the team!
    stepInputs(w, 0.65, (i, t) => (i === 0 ? { jump: t < 8, jumpPressed: t === 0 } : {}));
    stepInputs(w, 0.65, (i, t) => (i === 0 ? { jump: t < 8, jumpPressed: t === 0 } : {}));
    expect(w.lastDeath).toBeNull();
    stepInputs(w, 0.2, (i, t) => (i === 0 ? { jump: t < 8, jumpPressed: t === 0 } : {}));
    expect(w.lastDeath?.cause).toBe('used a jump we did not have');
  });

  it('partyOfNine requires BOTH Echoes and a booped (+2 weight) Evil Levi to hit exact 2n + 2', () => {
    const w = new World(makeFixture('partyOfNine'), 3);
    const scaleL = w.level.marks['1/scaleL'], gateX = w.level.marks['1/gate'];
    const scale = w.entities.find((e): e is Button => e instanceof Button && e.props.exact === true)!;
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    const echo = w.entities.find((e): e is Echo => e instanceof Echo)!;
    const door = w.entities.find((e): e is Mover => e instanceof Mover && e.props.x === gateX - 16)!;
    expect(scale.props.need).toBe(8); // 2 * 3 + 2
    // Place 3 live players + 3 Echoes on the scale while Levi is AWAKE (weight 1) -> have === 7 !== 8!
    levi.x = scaleL + 160;
    levi.daze = 0;
    for (let i = 0; i < 3; i++) {
      w.players[i].body.x = scaleL + 20 + i * 32;
      echo.figures[i].x = scaleL + 20 + i * 32;
      echo.figures[i].y = -36;
      echo.figures[i].active = true;
    }
    stepInputs(w, 0.05, () => ({}));
    expect(scale.have).toBe(7);
    expect(door.state.gone).toBe(false);
    // Once Evil Levi is booped/dazed (+2 weight), have === 8 -> exact match opens gate!
    levi.daze = 4.0;
    stepInputs(w, 0.1, () => ({}));
    expect(scale.have).toBe(8);
    expect(door.state.gone).toBe(true);
  });

  it('phantomBounce wakes Sleeping Evil Levi if anyone jumps in the middle corridor and blocks live-only a & b', () => {
    const w = new World(makeFixture('phantomBounce'), 3);
    const leviX = w.level.marks['1/levi'], aX = w.level.marks['1/a'], bX = w.level.marks['1/b'];
    const levi = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi)!;
    expect(levi.asleep).toBe(true);
    // Put 2 live players on Left Balcony (`a`, need 2) and 1 on Right Balcony (`b`, need 2) -> cannot satisfy both!
    w.players[0].body.x = aX - 16; w.players[0].body.y = -5.4 * 40 - 36;
    w.players[1].body.x = aX + 16; w.players[1].body.y = -5.4 * 40 - 36;
    w.players[2].body.x = bX - 14; w.players[2].body.y = -5.4 * 40 - 36;
    stepInputs(w, 0.2, () => ({}));
    expect(w.signals.test('1/a')).toBe(true);
    expect(w.signals.test('1/b')).toBe(false);
    // Jumping in the middle corridor wakes Sleeping Evil Levi!
    w.players[2].body.x = leviX - 14;
    w.players[2].body.y = -36;
    stepInputs(w, 0.1, () => ({}));
    stepInputs(w, 0.2, (i, t) => (i === 2 ? { jump: t < 8, jumpPressed: t === 0 } : {}));
    expect(levi.asleep).toBe(false);
  });
});
