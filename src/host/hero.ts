import { Gfx, GOLD, INK, PAPER } from '../game/core/gfx';
import { features } from '../game/core/faces';
import { REACTIONS, type Reaction } from '../game/core/reactions';
import type { Player } from '../game/core/player';
import type { World } from '../game/core/world';

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const STONE = '#a9a6b5';

/** How the body moves while acting something out. Offsets are for a 28 by 36 body, feet at 0,0. */
interface Pose {
  x?: number;
  y?: number;
  turn?: number;
  wide?: number;
  /** Hands, from the middle of the body, left then right. */
  hands?: [number, number][];
  feet?: number;
  tint?: string;
}
const poses: Record<Reaction, (t: number) => Pose> = {
  // Doubled over, slapping the floor.
  laugh: (t) => ({ x: Math.sin(t * 38) * 1.2, turn: Math.sin(t * 9) * 0.13, wide: Math.abs(Math.sin(t * 19)) * 0.13, hands: [[-9, 5], [15, -2 - Math.abs(Math.sin(t * 19)) * 9]] }),
  // Stamping, going red, fists up.
  rage: (t) => ({ x: Math.sin(t * 70) * 1.5, y: -Math.abs(Math.sin(t * 15)) * 5, feet: Math.sin(t * 15) * 5, wide: 0.06, tint: '#ff2f3f', hands: [[-18, -7 + Math.sin(t * 30) * 5], [18, -7 - Math.sin(t * 30) * 5]] }),
  // Side to side, one finger in the air, a spin at the end.
  dance: (t) => {
    const beat = Math.sin(t * 9.7), up = beat > 0;
    return { x: beat * 9, y: -Math.abs(Math.cos(t * 9.7)) * 6, turn: -beat * 0.2, wide: t > 1.9 && t < 2.4 ? -Math.abs(Math.sin((t - 1.9) * 12.6)) * 0.8 : 0, feet: beat * 6, hands: up ? [[-15, 4], [15, -27]] : [[-15, -27], [15, 4]] };
  },
  // Goes stiff, falls flat on its back, twitches once.
  dead: (t) => {
    const k = clamp((t - 0.15) * 4, 0, 1), up = clamp((t - 2.35) * 6, 0, 1);
    return { turn: -Math.PI / 2 * k * k * (1 - up), y: -13 * k * (1 - up), x: 9 * k * (1 - up), hands: [[-15, -10 * k], [15, -10 * k]], feet: t > 1.3 && t < 1.5 ? 5 : 0 };
  },
  cry: (t) => ({ y: 0, wide: 0.05 + Math.sin(t * 13) * 0.05, turn: Math.sin(t * 5) * 0.06, hands: [[-10, -6 + Math.sin(t * 13) * 2], [10, -6 - Math.sin(t * 13) * 2]] }),
  cheer: (t) => ({ y: -Math.abs(Math.sin(t * 8)) * 15, wide: -0.06, turn: Math.sin(t * 8) * 0.1, hands: [[-17, -26 + Math.sin(t * 25) * 3], [17, -26 - Math.sin(t * 25) * 3]] }),
};

/** One player, feet at the origin. `landed`: when they last hit the ground. */
export function drawHero(g: Gfx, w: World, p: Player, hue: string, landed: number) {
  const c = g.c, t = g.time, b = p.body, { slot } = p;
  const act = p.emote && p.emote.until > t ? p.emote : null;
  const kind = act ? REACTIONS[act.id].id : null, at = act ? t - act.from : 0;
  const pose: Pose = kind && p.grounded ? poses[kind](at) : {};
  const fill = p.stone ? STONE : hue;

  if (kind) effects(g, kind, at);
  c.save();
  c.translate(pose.x ?? 0, pose.y ?? 0);
  if (pose.turn) c.rotate(pose.turn);

  const run = p.stone ? 0 : Math.sin(t * 24 + p.slot) * Math.min(1, Math.abs(b.vx) / 120);
  const strain = !act && !p.stone && (p.pushing || !!p.holding || w.players.some((q) => q !== p && q.present && Math.abs(q.body.bottom - b.y) < 2 && Math.abs(q.body.cx - b.cx) < 26 && q.body.dim === b.dim));
  const stretch = p.grounded ? -0.19 * clamp(1 - (t - landed) * 7, 0, 1) : Math.min(0.14, Math.abs(b.vy) / 4800);
  c.scale(1 - stretch + (pose.wide ?? 0), 1 + stretch - Math.max(0, pose.wide ?? 0));
  for (const side of [-1, 1]) {
    const kick = p.heldBy ? Math.sin(t * 35) * 7 : pose.feet ?? run * 4;
    g.box(side * 7 - 4 + (pose.feet ? 0 : kick), -9 - Math.max(0, side * kick), 8, 9, INK, 4, 1);
    if (p.heldBy || strain) g.circle(14 * side, -15 + side * kick, 4, fill, 2);
  }
  c.save();
  c.translate(0, -34);
  switch (slot % 12) {
    case 0:
      for (const i of [-1, 1]) g.circle(9 * i, 0, 5, fill, 2.5);
      break;
    case 1:
      g.poly(
        [
          [0, 2],
          [-9, -7],
          [-1, -6],
          [1, -3],
          [5, -10],
          [10, -9],
          [8, -4],
        ],
        '#89e977',
        2,
      );
      break;
    case 2:
      for (const i of [-1, 1])
        g.poly(
          [
            [5 * i, 2],
            [13 * i, -9],
            [12 * i, 5],
          ],
          PAPER,
          2,
        );
      break;
    case 3:
      g.box(-1, -9, 2, 12, INK, 1, 1);
      g.circle(0, -10, 4, GOLD, 2);
      break;
    case 4:
      for (const i of [-1, 1])
        g.poly(
          [
            [0, -1],
            [10 * i, -7],
            [10 * i, 4],
          ],
          '#ff658b',
          2,
        );
      g.circle(0, -1, 3, GOLD, 2);
      break;
    case 5:
      g.poly(
        [
          [-9, 3],
          [-6, -7],
          [-2, -4],
          [2, -10],
          [5, -5],
          [10, -7],
          [8, 3],
        ],
        '#ff505f',
        2,
      );
      break;
    case 6:
      g.box(-8, -9, 16, 10, INK, 3);
      g.box(-12, -3, 24, 5, GOLD, 2, 2);
      break;
    default:
      for (let i = 0; i < slot - 5; i++) g.circle((i - (slot - 6) / 2) * 4, -2, 3, fill, 2);
  }
  c.restore();
  g.box(-b.w / 2, -b.h, b.w, b.h - 4, fill, 9, 2.8);
  if (pose.tint) {
    c.globalAlpha = 0.25 + 0.3 * Math.abs(Math.sin(at * 8));
    g.box(-b.w / 2, -b.h, b.w, b.h - 4, pose.tint, 9, 0);
    c.globalAlpha = 1;
  }
  if (p.stone) {
    // Cracks, and a face that has stopped caring.
    c.strokeStyle = '#7c7990'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-9, -33); c.lineTo(-5, -28); c.lineTo(-8, -25); c.moveTo(10, -14); c.lineTo(5, -10); c.lineTo(7, -6); c.stroke();
    for (const i of [-1, 1]) g.box(i * 5 - 3, -21, 6, 2, INK, 1, 0);
    g.box(-4, -13, 8, 2, INK, 1, 0);
  } else if (kind) {
    c.save(); c.translate(p.facing * 1.5, -18); features(g, REACTIONS.findIndex((r) => r.id === kind), 0.92, at); c.restore();
  } else {
    const blink = (t + p.slot * 0.69) % 3.7 < 0.11;
    for (const i of [-1, 1]) {
      const x = i * 5 + p.facing * 2;
      if (b.vy > 450) g.circle(x, -22, 4.6, 'white', 1.2);
      g.box(x - 1.9, -23, 3.8, blink ? 1 : 6, INK, 2, 0);
      if (strain) g.poly([[x - 3 * i, -24], [x + 3 * i, -28], [x + 3 * i, -26]], INK, 1);
    }
    if (strain) g.box(-5, -14, 10, 5, PAPER, 2, 1.6);
    else if (p.heldBy || b.vy > 450) g.circle(0, -12, 2.5, INK, 0);
  }
  for (const [x, y] of pose.hands ?? []) g.circle(x, -16 + y, 4.2, fill, 2);
  // A badge on the chest, where the level cares which side you are on.
  if (w.def.teams && !act) { g.circle(8, -8, 7, PAPER, 2); g.emblem(p.team, 8, -8, 5, 1.2); }
  c.restore();
}

/** What comes flying off somebody. */
function effects(g: Gfx, kind: Reaction, t: number) {
  const c = g.c;
  c.save();
  const puff = (i: number, every: number, life: number) => { const k = ((t - i * every) % (every * 4) + every * 4) % (every * 4) / life; return t > i * every && k < 1 ? k : -1; };
  if (kind === 'laugh') for (let i = 0; i < 4; i++) {
    const k = puff(i, 0.22, 0.75); if (k < 0) continue;
    c.globalAlpha = 1 - k; g.text('HA', (i % 2 ? 1 : -1) * (18 + k * 15), -44 - k * 30, 15 + k * 7, INK);
  }
  if (kind === 'rage') for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
    const k = (t * 2.4 + i * 0.5) % 1;
    c.globalAlpha = 1 - k; g.circle(s * (15 + k * 20), -34 - k * 14, 4 + k * 7, PAPER, 2);
  }
  if (kind === 'dance') for (let i = 0; i < 4; i++) {
    const k = puff(i, 0.3, 1.1); if (k < 0) continue;
    c.globalAlpha = 1 - k; g.text(i % 2 ? '♪' : '♫', (i % 2 ? 1 : -1) * 23 + Math.sin(k * 8) * 7, -40 - k * 40, 24, INK);
  }
  if (kind === 'dead' && t > 0.5) {
    const k = Math.min(1, (t - 0.5) / 1.7);
    c.globalAlpha = 0.85 * (1 - k); c.translate(Math.sin(t * 5) * 6, -26 - k * 46);
    g.box(-9, -15, 18, 20, PAPER, 9, 2); g.box(-8, -22, 16, 3.5, GOLD, 2, 1.5);
    for (const s of [-1, 1]) g.circle(s * 3.5, -7, 1.5, INK, 0);
  }
  if (kind === 'cry') for (const s of [-1, 1]) for (let i = 0; i < 4; i++) {
    const k = (t * 1.7 + i / 4) % 1;
    c.globalAlpha = 1 - k * k; g.circle(s * (10 + k * 22), -24 - 34 * k + 58 * k * k, 3, '#5fbcff', 1.5);
  }
  if (kind === 'cheer') for (let i = 0; i < 9; i++) {
    const k = (t * 1.1 + i * 0.37) % 1, a = i * 2.4;
    c.globalAlpha = 1 - k; g.box(Math.cos(a) * (8 + k * 34), -46 - Math.sin(k * 3.1) * 26 + k * 26, 5, 5, ['#ff6f91', '#38c6c0', '#ffc531'][i % 3], 1, 1.2);
  }
  c.restore();
}
