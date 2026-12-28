import { describe, expect, it } from 'vitest';
import { play, run } from '../../src/game/bots/play.ts';
import { NO_INPUT, type Input } from '../../src/game/core/input.ts';
import { World } from '../../src/game/core/world.ts';
import { Ball } from '../../src/game/entities/ball.ts';
import { EvilLevi } from '../../src/game/entities/evil-levi.ts';
import { otherSide } from '../../src/game/levels/other-side.ts';
import { THEMES } from '../../src/game/levels/themes.ts';
import { checkpoint, defineLevel, exit, rift, solverFor, start, type Stretch } from '../../src/game/rooms/index.ts';
import { blindSpotter, portalCrate, portalDunk, silentKennel, tailwindRun, twinPistonsA, twinPistonsB } from '../../src/game/rooms/other-side-rooms.ts';
import { skillsOf } from '../../src/game/rooms/skills.ts';

const SIZES = [2, 3, 4, 5, 6, 7] as const;

const riftLevel = (id: string, stretches: () => Stretch[]) =>
  defineLevel({
    id, name: id, hint: '', theme: THEMES.dusk, ability: 'grab', otherSide: THEMES.rift,
    rooms: () => [start(), rift(stretches()), checkpoint(), exit()],
  });

const stepFor = (w: World, seconds: number, of: (i: number, t: number) => Partial<Input> = () => ({})) => {
  let deaths = 0;
  for (let t = 0; t < seconds * 60; t++) {
    w.step(w.players.map((_, i) => ({ ...NO_INPUT, ...of(i, t) })));
    deaths += w.drainEvents().filter((e) => e.type === 'death').length;
  }
  return deaths;
};

describe('other-side individual rift puzzles (2-7 players)', () => {
  const puzzles: [string, () => Stretch[]][] = [
    ['twinPistons', () => [twinPistonsA(), twinPistonsB()]],
    ['portalCrate', () => [portalCrate()]],
    ['silentKennel', () => [silentKennel()]],
    ['portalDunk', () => [portalDunk()]],
    ['blindSpotter+tailwindRun', () => [blindSpotter(), tailwindRun()]],
  ];

  for (const [name, make] of puzzles) {
    it(`${name} clears cleanly for 2-7 players with 0 resets`, () => {
      const def = riftLevel(name, make);
      for (const n of SIZES) {
        const r = run(new World(def, n), solverFor(def, n), 240, 85);
        expect(r.won, `${name} n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
        expect(r.resets, `${name} n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
      }
    }, 300_000);
  }
});

describe('other-side full level & skills', () => {
  it('clears the full level for 2-7 players with 0 resets', () => {
    for (const n of SIZES) {
      const r = play(otherSide, n, 420);
      expect(r.won, `otherSide n=${n} stuck: ${r.log.join(' | ')}`).toBe(true);
      expect(r.resets, `otherSide n=${n} had resets: ${r.log.join(' | ')}`).toBe(0);
    }
  }, 300_000);

  it('preserves rift, has 5 multi-skill puzzles, and zero echo/stone/dark', () => {
    const sets = skillsOf(otherSide, 4);
    const nonEmpty = sets.filter((s) => s.size > 0);
    const all = new Set(nonEmpty.flatMap((s) => [...s]));
    expect(all.has('rift')).toBe(true);
    expect(all.has('hold')).toBe(true);
    expect(all.has('ride')).toBe(true);
    expect(all.has('crate')).toBe(true);
    expect(all.has('ball')).toBe(true);
    expect(all.has('wind')).toBe(true);
    expect(all.has('echo')).toBe(false);
    expect(all.has('stone')).toBe(false);
    expect(all.has('dark')).toBe(false);
    expect(nonEmpty.filter((s) => s.size > 1).length).toBeGreaterThanOrEqual(5);

    // Verify exact skill signatures for each custom rift room
    expect([...skillsOf(riftLevel('tp', () => [twinPistonsA(), twinPistonsB()]), 4)[1]].sort()).toEqual(['hold', 'ride', 'rift']);
    expect([...skillsOf(riftLevel('pc', () => [portalCrate()]), 4)[1]].sort()).toEqual(['crate', 'hold', 'rift']);
    expect([...skillsOf(riftLevel('sk', () => [silentKennel()]), 4)[1]].sort()).toEqual(['hold', 'ride', 'rift']);
    expect([...skillsOf(riftLevel('pd', () => [portalDunk()]), 4)[1]].sort()).toEqual(['ball', 'crate', 'hold', 'rift']);
    expect([...skillsOf(riftLevel('bt', () => [blindSpotter(), tailwindRun()]), 4)[1]].sort()).toEqual(['hold', 'rift', 'wind']);
  });
});

describe('other-side anti-cheat checks', () => {
  it('twinPistonsA: Dim 0 cannot cross the 6.0t bridge gap without Dim 1 pumping SinkPads', () => {
    const w = new World(riftLevel('tpA', () => [twinPistonsA()]), 2);
    const gap0 = w.level.marks['1/0/gap0'], done0 = w.level.marks['1/0/done0'];
    w.players[0].body.dim = 0; w.players[0].body.x = gap0 - 40; w.players[0].body.y = -36;
    w.players[1].body.dim = 1; w.players[1].body.x = gap0 - 60; w.players[1].body.y = -36;
    const deaths = stepFor(w, 1.5, (i, t) => (i === 0 ? { right: true, jump: t >= 4 && t < 28, jumpPressed: t === 4 } : {}));
    expect(deaths).toBeGreaterThan(0);
    expect(w.signals.test('1/0/done0')).toBe(false);
    expect(done0).toBeGreaterThan(gap0);
  });

  it('twinPistonsB: Dim 1 cannot reach the 5.5t sheer cliff without Dim 0 pumping SinkPads', () => {
    const w = new World(riftLevel('tpB', () => [twinPistonsB()]), 4);
    const pit1 = w.level.marks['1/0/pit1'];
    w.players[0].body.dim = 0; w.players[0].body.x = pit1 - 60; w.players[0].body.y = -36;
    w.players[2].body.dim = 0; w.players[2].body.x = pit1 - 95; w.players[2].body.y = -36;
    // Stack both Dim 1 players right at the cliff pit edge and try jumping without Updraft
    w.players[1].body.dim = 1; w.players[1].body.x = pit1 - 32; w.players[1].body.y = -36;
    w.players[3].body.dim = 1; w.players[3].body.x = pit1 - 32; w.players[3].body.y = -72;
    stepFor(w, 1.4, (i, t) => (i === 3 ? { right: true, jump: t < 26, jumpPressed: t === 0 } : {}));
    expect(w.signals.test('1/0/done1')).toBe(false);
  });

  it('portalCrate: Dim 1 cannot reach 5.5t Loft 1 without the warped Trampoline Crate and Gate 1 stays locked', () => {
    const w = new World(riftLevel('pc', () => [portalCrate()]), 4);
    const cyan1 = w.level.marks['1/0/cyan1'], gate1 = w.level.marks['1/0/gate1'];
    w.players[0].body.dim = 0; w.players[0].body.x = gate1 - 48; w.players[0].body.y = -36;
    w.players[2].body.dim = 0; w.players[2].body.x = gate1 - 88; w.players[2].body.y = -36;
    // Stack both Dim 1 players under Chimney 1 without the Trampoline Crate
    w.players[1].body.dim = 1; w.players[1].body.x = cyan1 - 14; w.players[1].body.y = -36;
    w.players[3].body.dim = 1; w.players[3].body.x = cyan1 - 14; w.players[3].body.y = -72;
    stepFor(w, 1.4, (i, t) =>
      i === 3 ? { right: true, jump: t < 26, jumpPressed: t === 0 }
        : i === 0 ? { right: true } : {},
    );
    expect(w.signals.test('1/0/loft1')).toBe(false);
    expect(w.players[0].body.right).toBeLessThanOrEqual(gate1 + 8);
  });

  it('silentKennel: jumping wakes Sleeping Evil Levi and Cracked wall stays intact while fire is OFF', () => {
    const w = new World(riftLevel('sk', () => [silentKennel()]), 2);
    const entry0 = w.level.marks['1/0/entry0'];
    const sleepers = w.entities.filter((e): e is EvilLevi => e instanceof EvilLevi && !!e.props.sleep);
    expect(sleepers.length).toBe(3);
    expect(sleepers.filter((s) => s.dim === 0).length).toBe(2);
    expect(sleepers.filter((s) => s.dim === 1).length).toBe(1);
    expect(sleepers.every((s) => s.asleep)).toBe(true);
    w.players[0].body.dim = 0; w.players[0].body.x = entry0 + 100; w.players[0].body.y = -36;
    w.players[1].body.dim = 1; w.players[1].body.x = entry0 + 20; w.players[1].body.y = -36;
    stepFor(w, 0.5, (i, t) => (i === 0 && t === 4 ? { jump: true, jumpPressed: true } : {}));
    expect(sleepers.some((s) => s.dim === 0 && !s.asleep)).toBe(true);
    expect(sleepers.every((s) => s.dim !== 1 || s.asleep)).toBe(true);
    // Meanwhile with `fire` OFF, Shutter blocks LeviLauncher so RC-Car Evil Levi & Cracked wall stay intact
    stepFor(w, 2.5);
    const rc = w.entities.find((e): e is EvilLevi => e instanceof EvilLevi && !!e.props.rc)!;
    expect(rc.state.gone).toBe(false);
    expect(w.signals.test('1/0/done')).toBe(false);
  });

  it('portalDunk: Ball does not spawn without set, and kicking with lid OFF cannot score', () => {
    const w = new World(riftLevel('pd', () => [portalDunk()]), 2);
    const ball = w.entities.find((e): e is Ball => e instanceof Ball)!;
    expect(ball.state.out).toBe(false);
    // Even if `set` is triggered, kicking Ball while `lid` is OFF hits the closed Shutter and cannot enter Portal A
    const setX = w.level.marks['1/0/set'], ballX = w.level.marks['1/0/ball0'];
    w.players[0].body.dim = 0; w.players[0].body.x = ballX - 42; w.players[0].body.y = -36;
    w.players[1].body.dim = 1; w.players[1].body.x = setX - 140; w.players[1].body.y = -36;
    // Manually push crate onto set so Ball spawns, then kick with lid OFF
    const crate = w.entities.find((e) => 'crate' in e) as { crate: { x: number } };
    crate.crate.x = setX - 48;
    stepFor(w, 1.2);
    expect(ball.state.out).toBe(true);
    stepFor(w, 2.2, (i, t) => (i === 0 ? { right: t < 4, action: t === 6, actionPressed: t === 6 } : {}));
    expect(w.signals.test('1/0/in')).toBe(false);
  });

  it('blindSpotter: vertical Lasers kill Dim 0 when Dim 1 is not pumping cut1/cut2', () => {
    const w = new World(riftLevel('bs', () => [blindSpotter()]), 2);
    const startX = w.level.marks['1/0/start'];
    // Place Dim 0 on column 0 (6.4t..8.2t) and run right into Laser 1 (at 8.65t) with cut1/cut2 OFF
    w.players[0].body.dim = 0; w.players[0].body.x = startX + 7.2 * 40; w.players[0].body.y = -36;
    w.players[1].body.dim = 1; w.players[1].body.x = startX + 8; w.players[1].body.y = -36;
    const deaths = stepFor(w, 1.2, (i, t) => (i === 0 ? { right: true, jump: t >= 6 && t < 24, jumpPressed: t === 6 } : {}));
    expect(deaths).toBeGreaterThan(0);
    expect(w.signals.test('1/0/done0')).toBe(false);
  });

  it('tailwindRun: Dim 1 cannot jump the 5.8t spike canyon without gust, and lone Dim 0 or awake Levi alone cannot trigger gust', () => {
    const w = new World(riftLevel('tr', () => [tailwindRun()]), 2);
    const entry0 = w.level.marks['1/0/entry0'], canyon1 = w.level.marks['1/0/canyon1'];
    // Leave Dim 0 at left edge (RC-Car Levi patrols over `gust` alone with weight 1 < need 2!)
    w.players[0].body.dim = 0; w.players[0].body.x = entry0 + 12; w.players[0].body.y = -36;
    w.players[1].body.dim = 1; w.players[1].body.x = canyon1 - 44; w.players[1].body.y = -36;
    const deaths = stepFor(w, 1.5, (i, t) => (i === 1 ? { right: true, jump: t >= 4 && t < 28, jumpPressed: t === 4 } : {}));
    expect(w.signals.test('1/0/gust')).toBe(false);
    expect(deaths).toBeGreaterThan(0);
    expect(w.signals.test('1/0/finish')).toBe(false);
  });
});
