import { edge, Gfx, GOLD, INK, mix, PAPER } from '../game/core/gfx';
import { features } from '../game/core/faces';
import { REACTIONS, type Reaction } from '../game/core/reactions';
import type { Player } from '../game/core/player';
import type { World } from '../game/core/world';
import { SNACKS } from '../game/core/snacks';
import { dress, type Place } from './wardrobe';
import { drawHat } from '../game/core/powers';

const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
const ease = (k: number) => { const t = clamp(k, 0, 1); return t * t * (3 - 2 * t); };
const STONE = '#a9a6b5';
type Point = [number, number];

/** What stays the same about somebody: their outline and what grows on their head. */
interface Look {
  /** Width at the top and bottom of the body, as a share of the full 28. */
  top: number; bottom: number;
  /** How round the corners are. */
  round: number;
  crown: (c: Gfx, fill: string, sway: number) => void;
}
const ear = (g: Gfx, x: number, y: number, rx: number, ry: number, turn: number, fill: string, inner?: string) => {
  const c = g.c;
  c.save(); c.translate(x, y); c.rotate(turn);
  c.beginPath(); c.ellipse(0, -ry * 0.7, rx, ry, 0, 0, 7); c.fillStyle = fill; c.fill(); c.lineWidth = 2; c.strokeStyle = edge(fill); c.stroke();
  if (inner) { c.beginPath(); c.ellipse(0, -ry * 0.65, rx * 0.5, ry * 0.62, 0, 0, 7); c.fillStyle = inner; c.fill(); }
  c.restore();
};
const stalk = (g: Gfx, x: number, y: number, tx: number, ty: number, color: string) => {
  const c = g.c; c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo(x, (y + ty) / 2 - 2, tx, ty); c.lineWidth = 2.4; c.strokeStyle = color; c.stroke();
};
const LOOKS: Look[] = [
  // Bear
  { top: 0.96, bottom: 1, round: 13, crown: (g, f, s) => { for (const i of [-1, 1]) ear(g, i * 9.5, 2, 5, 5, i * 0.3 + s, f, mix(f, '#ffffff', 0.5)); } },
  // Sprout
  { top: 0.72, bottom: 1.04, round: 13, crown: (g, _f, s) => { stalk(g, 0, 2, s * 10, -6, '#3f9a4f'); ear(g, s * 10, -5, 3.6, 7, -0.95 + s, '#8fe07b'); ear(g, s * 10, -5, 3.6, 7, 0.95 + s, '#6fce63'); } },
  // Cat
  { top: 1, bottom: 0.86, round: 11, crown: (g, f, s) => { for (const i of [-1, 1]) { g.poly([[i * 3, 2.5], [i * (12.5 + s * 4), -8], [i * 13, 5]], f, 2); g.poly([[i * 6, 1], [i * (11.2 + s * 4), -4.5], [i * 11.2, 2.5]], '#ff9db5', 0); } } },
  // Robot
  { top: 1.02, bottom: 1.02, round: 7, crown: (g, f, s) => { stalk(g, 0, 2, s * 12, -7, edge(f)); g.circle(s * 12, -9, 3.6, GOLD, 2); for (const i of [-1, 1]) g.box(i * 14.6 - 2, 9, 4, 9, mix(f, '#ffffff', 0.35), 2, 1.8); } },
  // Bunny
  { top: 0.86, bottom: 1.02, round: 13, crown: (g, f, s) => { ear(g, -5, 3, 3.8, 10, -0.16 + s * 1.4, f, '#ffb8d2'); ear(g, 5.5, 3, 3.8, 10, 0.3 + s * 1.8, f, '#ffb8d2'); } },
  // Chick
  { top: 0.94, bottom: 0.98, round: 14, crown: (g, f, s) => { for (const [x, t] of [[-3.5, -0.5], [0, 0], [3.5, 0.5]] as Point[]) ear(g, x, 2, 2.6, 5, t + s, mix(f, '#ffffff', 0.25)); } },
  // Snail-eyed thing
  { top: 0.9, bottom: 1.04, round: 12, crown: (g, f, s) => { for (const i of [-1, 1]) { stalk(g, i * 5, 3, i * 7 + s * 9, -6, edge(f)); g.circle(i * 7 + s * 9, -7, 3.4, mix(f, '#ffffff', 0.45), 1.8); } } },
];

/** How the body moves while acting something out. Offsets are for a 28 by 36 body, feet at 0,0. */
interface Pose { x?: number; y?: number; turn?: number; wide?: number; /** Hands, from the middle of the body, left then right. */ hands?: Point[]; feet?: number; tint?: string }
const poses: Record<Reaction, (t: number) => Pose> = {
  // Doubled over, slapping the floor.
  laugh: (t) => ({ x: Math.sin(t * 38) * 1.2, turn: Math.sin(t * 9) * 0.13, wide: Math.abs(Math.sin(t * 19)) * 0.13, hands: [[-9, 5], [15, -2 - Math.abs(Math.sin(t * 19)) * 9]] }),
  // Stamping, going red, fists up.
  rage: (t) => ({ x: Math.sin(t * 70) * 1.5, y: -Math.abs(Math.sin(t * 15)) * 5, feet: Math.sin(t * 15) * 5, wide: 0.06, tint: '#ff2f3f', hands: [[-18, -7 + Math.sin(t * 30) * 5], [18, -7 - Math.sin(t * 30) * 5]] }),
  // Side to side, one finger in the air, a spin at the end.
  dance: (t) => {
    const beat = Math.sin(t * 9.7), up = beat > 0;
    return { x: beat * 9, y: -Math.abs(Math.cos(t * 9.7)) * 6, turn: -beat * 0.2, wide: t > 1.9 && t < 2.4 ? -Math.abs(Math.sin((t - 1.9) * 12.6)) * 0.8 : 0, feet: beat * 6, hands: up ? [[-15, 4], [15, -25]] : [[-15, -25], [15, 4]] };
  },
  // Goes stiff, falls flat on its back, twitches once.
  dead: (t) => {
    const k = clamp((t - 0.15) * 4, 0, 1), up = clamp((t - 2.35) * 6, 0, 1);
    return { turn: -Math.PI / 2 * k * k * (1 - up), y: -13 * k * (1 - up), x: 9 * k * (1 - up), hands: [[-15, -10 * k], [15, -10 * k]], feet: t > 1.3 && t < 1.5 ? 5 : 0 };
  },
  cry: (t) => ({ wide: 0.05 + Math.sin(t * 13) * 0.05, turn: Math.sin(t * 5) * 0.06, hands: [[-9, -4 + Math.sin(t * 13) * 2], [9, -4 - Math.sin(t * 13) * 2]] }),
  cheer: (t) => ({ y: -Math.abs(Math.sin(t * 8)) * 15, wide: -0.06, turn: Math.sin(t * 8) * 0.1, hands: [[-15, -25 + Math.sin(t * 25) * 3], [15, -25 - Math.sin(t * 25) * 3]] }),
};

/** Where somebody's limbs are right now. Kept between frames, so that every pose eases into the next. */
export class Rig {
  hands: [Point, Point] = [[-12, -14], [12, -14]];
  feet: [Point, Point] = [[-6, 0], [6, 0]];
  lean = 0; face = 1; squash = 0; crouch = 0; sway = 0; look = 0;
  /** How far round the walk cycle. */
  stride = 0;
  private x = NaN;
  private at = -1;

  /** Move everything towards where it should be. `landed`: when they last hit the ground. */
  update(w: World, p: Player, t: number, landed: number, underLoad: boolean) {
    const b = p.body, dt = this.at < 0 ? 1 : clamp(t - this.at, 0, 0.1), d = p.facing;
    const moved = Number.isNaN(this.x) ? 0 : b.x - this.x - b.carriedX;
    this.at = t; this.x = b.x;
    const fast = 1 - Math.exp(-dt * 24), slow = 1 - Math.exp(-dt * 11);
    const speed = Math.abs(b.vx), going = p.grounded && p.dir !== 0 && speed > 20, run = clamp(speed / 265, 0, 1);
    if (Math.abs(moved) < 40) this.stride += Math.abs(p.pushing ? dt * 90 : moved) * 0.155;
    const swing = Math.sin(this.stride), other = Math.cos(this.stride);

    let hands: [Point, Point], feet: [Point, Point] = [[-5.5, 0], [5.5, 0]], lean = 0, crouch = 0, stiff = fast;
    const since = p.act ? w.time - p.act.at : 9;
    if (going) {
      feet = [-1, 1].map((s) => [d * swing * s * (4 + run * 6) - s, -Math.max(0, d * d * other * s) * (2 + run * 5)] as Point) as [Point, Point];
      hands = [-1, 1].map((s) => [s * 12 - d * swing * s * 7, -10 - Math.max(0, -swing * s) * 3] as Point) as [Point, Point];
      lean = d * run * 0.13; crouch = Math.abs(other) * 1.6;
    } else {
      const breathe = Math.sin(t * 2.6 + p.slot);
      hands = [[-15, -9.5 + breathe], [15, -9.5 + breathe]]; crouch = 0.5 + breathe * 0.5;
    }
    if (!p.grounded) {
      const up = b.vy < 0;
      feet = up ? [[-6 - d * 3, -3], [6 - d * 5, -7]] : [[-8, -2 + Math.sin(t * 22) * 2], [8, -4 - Math.sin(t * 22) * 2]];
      hands = up ? [[-18, -25], [18, -25]] : [[-17, -24 + Math.sin(t * 26) * 5], [17, -24 - Math.sin(t * 26) * 5]];
      if (up && speed > 60) hands = [[d > 0 ? -15 : -19, d > 0 ? -10 : -26], [d > 0 ? 19 : 15, d > 0 ? -26 : -10]];
      lean = clamp(b.vx / 2400, -0.16, 0.16);
    }
    if (p.pushing && p.grounded) {
      hands = [[d * 17, -18], [d * 17, -12]]; lean = d * 0.24; crouch = 3;
      feet = [-1, 1].map((s) => [-d * 5 + d * swing * s * 6, -Math.max(0, other * s) * 3] as Point) as [Point, Point];
    }
    // Something is on our head: palms up.
    if (p.holding || underLoad) { hands = [[-13.5, -38], [13.5, -38]]; crouch = 1.5 + Math.abs(Math.sin(t * 17)) * 0.7; if (!going) lean = 0; }
    if (p.act && since < 0.42) {
      const k = since;
      if (p.act.kind === 'throw') {
        const out = ease(k / 0.13), back = ease((k - 0.2) / 0.22);
        hands = [[-13.5 + d * out * 28 * (1 - back) - (1 - out) * d * 4, -38 + out * 20], [13.5 + d * out * 13 * (1 - back), -38 + out * 20]]; lean = d * (0.32 * out - 0.12) * (1 - back); feet = [[-d * 8, 0], [d * 8, 0]];
      } else if (p.act.kind === 'grab') {
        const low = 1 - ease(k / 0.2);
        hands = [[-13.5 + d * low * 20, -38 + low * 26], [13.5 + d * low * 8, -38 + low * 26]]; crouch = 6 * low;
      } else if (p.act.kind === 'poke') {
        const out = k < 0.09 ? ease(k / 0.09) : 1 - ease((k - 0.12) / 0.2);
        const front = d > 0 ? 1 : 0; hands[front] = [d * (13 + out * 14), -15]; lean = d * out * 0.16;
      } else {
        // Using a hat: one hand out, the other holds the hat on.
        const out = k < 0.08 ? ease(k / 0.08) : 1 - ease((k - 0.24) / 0.18), front = d > 0 ? 1 : 0;
        hands[front] = [d * (13 + out * 13), -14 - out * 4]; hands[1 - front] = [-d * (13 - out * 6), -13 - out * 22]; lean = -d * out * 0.12;
      }
      stiff = 1 - Math.exp(-dt * 45);
    }
    if (p.heldBy) {
      hands = [[-19, -22 + Math.sin(t * 31) * 7], [19, -22 - Math.sin(t * 31) * 7]];
      feet = [[-7 + Math.sin(t * 27) * 5, 0], [7 + Math.sin(t * 27 + 2) * 5, 0]]; crouch = 0; lean = Math.sin(t * 13) * 0.1;
    } else if (p.stun > 0) { hands = [[-17, -27], [17, -27]]; lean = clamp(b.vx / 900, -0.4, 0.4); }
    if (p.stone) { hands = [[-13, -11], [13, -11]]; feet = [[-6, 0], [6, 0]]; lean = 0; crouch = 0; }

    for (const i of [0, 1] as const) for (const j of [0, 1] as const) {
      this.hands[i][j] += (hands[i][j] - this.hands[i][j]) * stiff;
      this.feet[i][j] += (feet[i][j] - this.feet[i][j]) * fast;
    }
    this.lean += (lean - this.lean) * (stiff > fast ? stiff : slow * 1.4);
    this.crouch += (crouch - this.crouch) * fast;
    this.face += (d - this.face) * fast;
    this.sway += (clamp(-b.vx / 900 + (p.grounded ? 0 : -this.face * b.vy / 5000), -0.45, 0.45) + Math.sin(t * 2.2 + p.slot * 2) * 0.05 - this.sway) * slow;
    const land = clamp(1 - (w.time - landed) * 6, 0, 1);
    const squash = p.stone ? 0 : p.grounded ? -0.24 * land * Math.cos((1 - land) * 5) : clamp(Math.abs(b.vy) / 4400, 0, 0.16);
    this.squash += (squash - this.squash) * (1 - Math.exp(-dt * 40));
  }
}

/** A bent limb from a to b, `len` long when straight, with the joint on the `bend` side. */
function limb(c: CanvasRenderingContext2D, a: Point, b: Point, len: number, bend: number, wide: number, fill: string) {
  const dx = b[0] - a[0], dy = b[1] - a[1], d = Math.hypot(dx, dy) || 1, h = Math.sqrt(Math.max(0, (len / 2) ** 2 - (d / 2) ** 2)) * bend;
  c.beginPath(); c.moveTo(a[0], a[1]);
  c.quadraticCurveTo((a[0] + b[0]) / 2 - (dy / d) * h * 1.5, (a[1] + b[1]) / 2 + (dx / d) * h * 1.5, b[0], b[1]);
  c.lineWidth = wide + 3; c.strokeStyle = edge(fill); c.stroke();
  c.lineWidth = wide; c.strokeStyle = fill; c.stroke();
}
function bodyPath(c: CanvasRenderingContext2D, l: Look) {
  const t = 14 * l.top, b = 14 * l.bottom, r = l.round, y0 = -36, y1 = -10.5;
  c.beginPath();
  c.moveTo(-t + r, y0); c.lineTo(t - r, y0); c.quadraticCurveTo(t, y0, t + (b - t) * 0.3, y0 + r);
  c.quadraticCurveTo(b + 0.6, y1 - r, b, y1 - r * 0.8); c.quadraticCurveTo(b, y1, b - r, y1);
  c.lineTo(-b + r, y1); c.quadraticCurveTo(-b, y1, -b, y1 - r * 0.8); c.quadraticCurveTo(-b - 0.6, y1 - r, -t - (b - t) * 0.3, y0 + r); c.quadraticCurveTo(-t, y0, -t + r, y0);
  c.closePath();
}

/** One player, feet at the origin. `landed`: when they last hit the ground. */
export function drawHero(g: Gfx, w: World, p: Player, hue: string, landed: number, rig = new Rig(), outfit: readonly string[] = [], toll?: number, name = '') {
  const c = g.c, t = g.time, b = p.body, look = LOOKS[p.slot % LOOKS.length];
  const act = p.emote && p.emote.until > t ? p.emote : null;
  const kind = act ? REACTIONS[act.id].id : null, at = act ? t - act.from : 0;
  const pose: Pose = kind && p.grounded ? poses[kind](at) : {};
  const fill = p.stone ? STONE : hue, limbs = mix(fill, '#3b2350', 0.14), shoe = mix(fill, '#3b2350', 0.48);
  const loaded = w.players.some((q) => q !== p && q.present && Math.abs(q.body.bottom - b.y) < 2 && Math.abs(q.body.cx - b.cx) < 26 && q.body.dim === b.dim);
  rig.update(w, p, t, landed, loaded && !p.holding);
  const strain = !act && !p.stone && (p.pushing || !!p.holding || loaded);

  // Whoever is upside down stands on the ceiling, so turn the whole of them over.
  c.save();
  if (p.upside) { c.translate(0, -b.h); c.scale(1, -1); }
  const size = b.h / 36; if (size !== 1) c.scale(size, size);
  if (p.snack) wearing(c, p, t, w);
  if (p.grounded) { c.beginPath(); c.ellipse(0, 1, 15, 3, 0, 0, 7); c.fillStyle = '#3b235030'; c.fill(); }
  if (kind) effects(g, kind, at);
  c.save();
  c.lineCap = 'round'; c.lineJoin = 'round';
  c.translate(pose.x ?? 0, pose.y ?? 0);
  if (pose.turn) c.rotate(pose.turn);

  // Prizes from earlier levels. A power hat goes on instead of whatever is on their head.
  const wears = (place: Place) => dress(g, outfit, place, t);
  if (outfit.length) { c.save(); c.translate(0, rig.crouch - 9); c.rotate(rig.lean); c.translate(0, -11); c.scale(rig.face < 0 ? -1 : 1, 1); wears('back'); c.restore(); }

  // Legs stay under us; everything above the hips leans and squashes.
  const drop = rig.crouch, feet = pose.feet === undefined ? rig.feet : ([[-6 + pose.feet, -Math.max(0, pose.feet)], [6 + pose.feet, -Math.max(0, -pose.feet)]] as [Point, Point]);
  feet.forEach(([x, y], i) => {
    const s = i ? 1 : -1;
    limb(c, [s * 5, -13 + drop * 0.6], [x, y - 3], 13.5, p.facing * (y < -1 ? -1 : -0.6), 4.6, limbs);
    c.beginPath(); c.ellipse(x + rig.face * 1.8, y - 2.4, 5.4, 3.3, 0, 0, 7); c.fillStyle = shoe; c.fill();
  });
  c.save();
  c.translate(0, drop - 9); c.rotate(rig.lean); c.translate(0, 9);
  const wide = pose.wide ?? 0;
  c.translate(0, -8); c.scale(1 - rig.squash + wide, 1 + rig.squash - Math.max(0, wide)); c.translate(0, 8);
  const hands: Point[] = pose.hands ? pose.hands.map(([x, y]) => [x, -16 + y] as Point) : rig.hands;
  const arm = (i: number) => {
    const s = i ? 1 : -1, [x, y] = hands[i];
    limb(c, [s * 11.5, -17], [x, y], 15, s * (y < -20 ? -1 : 1) * 0.8, 4, limbs);
    c.beginPath(); c.arc(x, y, 3.9, 0, 7); c.fillStyle = mix(fill, '#ffffff', 0.22); c.fill(); c.lineWidth = 1.7; c.strokeStyle = edge(fill); c.stroke();
  };
  // The far arm goes behind the body, the near one in front, whichever way we face.
  const far = rig.face > 0 ? 0 : 1, both = !!pose.hands || !!p.holding || loaded;
  if (!both) arm(far);
  c.save(); c.translate(0, -35); look.crown(g, fill, p.stone ? 0 : rig.sway); c.restore();
  bodyPath(c, look);
  c.fillStyle = fill; c.fill();
  // No clipping anywhere in here: masks are what makes a small graphics card drop frames.
  c.fillStyle = mix(fill, '#ffffff', 0.4); c.beginPath(); c.ellipse(rig.face * 1.5, -13.2, 8, 4.4, 0, 0, 7); c.fill();
  c.fillStyle = '#ffffff55'; c.beginPath(); c.ellipse(-4.5, -31.4, 5.4, 2.6, -0.25, 0, 7); c.fill();
  if (pose.tint) { c.save(); c.globalAlpha = 0.25 + 0.3 * Math.abs(Math.sin(at * 8)); c.fillStyle = pose.tint; bodyPath(c, look); c.fill(); c.restore(); }
  bodyPath(c, look); c.lineWidth = 2.4; c.strokeStyle = edge(fill); c.stroke();

  if (p.stone) {
    // Cracks, and a face that has stopped caring.
    c.strokeStyle = '#7c7990'; c.lineWidth = 1.6;
    c.beginPath(); c.moveTo(-9, -33); c.lineTo(-5, -28); c.lineTo(-8, -25); c.moveTo(10, -16); c.lineTo(5, -12); c.lineTo(7, -8); c.stroke();
    for (const i of [-1, 1]) g.box(i * 5 - 3, -23, 6, 2, INK, 1, 0);
    g.box(-4, -16, 8, 2, INK, 1, 0);
  } else if (kind) {
    c.save(); c.translate(rig.face * 1.5, -22.5); features(g, REACTIONS.findIndex((r) => r.id === kind), 0.86, at); c.restore();
  } else {
    const blink = (t + p.slot * 0.69) % 3.7 < 0.11, scared = b.vy > 450 || !!p.heldBy || p.stun > 0, fx = rig.face * 3;
    c.save(); c.translate(0, -2.8);
    for (const i of [-1, 1]) {
      const x = i * 5.2 + fx;
      c.beginPath(); c.ellipse(x + i * 2.4, -17.2, 2.6, 1.7, 0, 0, 7); c.fillStyle = '#ff6f8f66'; c.fill();
      if (strain) { c.beginPath(); c.moveTo(x - i * 2.6, -23.5); c.lineTo(x + i * 1.2, -21.5); c.lineTo(x - i * 2.6, -19.7); c.lineWidth = 2; c.strokeStyle = INK; c.stroke(); continue; }
      if (scared) g.circle(x, -22, 4.6, '#ffffff', 1.4);
      c.beginPath(); c.ellipse(x, -22, scared ? 1.8 : 2.4, blink ? 0.6 : scared ? 1.8 : 3.4, 0, 0, 7); c.fillStyle = INK; c.fill();
      if (!blink && !scared) { c.beginPath(); c.arc(x + 0.8, -23.4, 1, 0, 7); c.fillStyle = '#ffffff'; c.fill(); }
    }
    c.lineWidth = 1.8; c.strokeStyle = INK; c.beginPath();
    if (scared) { c.ellipse(fx, -14.6, 2.3, 2.9, 0, 0, 7); c.fillStyle = '#8c1c34'; c.fill(); }
    else if (strain) { c.moveTo(fx - 3, -15); c.lineTo(fx - 1, -16.2); c.lineTo(fx + 1, -15); c.lineTo(fx + 3, -16.2); }
    else c.arc(fx, -17.6, 2.5, 0.35, Math.PI - 0.35);
    c.stroke();
    c.restore();
  }
  c.save(); c.translate(0, -12.5); wears('neck'); c.restore();
  c.save(); c.translate(kind ? rig.face * 1.5 : rig.face * 3, -24.6); wears('face'); c.restore();
  if (!p.power) { c.save(); c.translate(0, -34); c.rotate(rig.sway * 0.25); c.scale(rig.face < 0 ? -1 : 1, 1); wears('head'); c.restore(); }
  // A badge on the chest, where the level cares which side you are on.
  if (w.def.teams && !act) { const y = name ? -4.5 : -9; g.circle(-rig.face * 6, y, 6.4, PAPER, 1.6); g.emblem(p.team, -rig.face * 6, y, 4.6, 1); }
  if (p.power) { c.save(); c.translate(0, -34); c.rotate(rig.sway * 0.35); drawHat(g, p.power, t); c.restore(); }
  if (both) arm(far);
  arm(1 - far);
  // Who they are, and under it how often they have died, ever.
  const print = (text: string, x: number, y: number, size: number, widest = Infinity) => {
    c.font = `800 ${size}px "M PLUS Rounded 1c", sans-serif`;
    const k = Math.min(1, widest / (c.measureText(text).width || 1));
    c.save(); c.translate(x, y); c.scale(k, p.upside ? -k : k);
    c.lineWidth = 2.4 / k; c.strokeStyle = edge(fill); c.strokeText(text, 0, 0);
    c.fillStyle = '#ffffff'; c.fillText(text, 0, 0);
    c.restore();
  };
  c.textAlign = 'center'; c.textBaseline = 'middle'; c.lineJoin = 'round';
  if (toll !== undefined) print(String(toll), w.def.teams ? rig.face * 5 : 0, name ? -5.2 : -7.5, name ? 7.5 : 8.5);
  if (name) print(name, 0, -13.5, 11.5, 36);
  c.restore();
  c.restore();
  c.restore();
}

/** Signs that somebody ate something, and how long it has left. */
function wearing(c: CanvasRenderingContext2D, p: Player, t: number, w: World) {
  const s = p.snack!, { color, seconds } = SNACKS[s.kind], k = clamp((s.until - w.time) / seconds, 0, 1);
  c.save();
  c.beginPath(); c.arc(0, -21, 27, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * k); c.lineWidth = 3; c.lineCap = 'round'; c.strokeStyle = color; c.globalAlpha = k < 0.25 ? 0.5 + 0.5 * Math.sin(t * 22) : 0.75; c.stroke();
  if (s.kind === 'chili') for (let i = 0; i < 5; i++) {
    const q = (t * 3 + i * 0.2) % 1; c.globalAlpha = 1 - q; c.fillStyle = q < 0.4 ? '#ffe27a' : '#ff7a3d';
    c.beginPath(); c.arc(-p.facing * (12 + q * 24), -12 - ((i * 7) % 16) - q * 6, 6 * (1 - q) + 1.5, 0, 7); c.fill();
  }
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
