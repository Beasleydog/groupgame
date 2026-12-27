import { edge, INK, mix, type Gfx } from './gfx.ts';
import { PLAYER } from './constants.ts';
import type { Player } from './player.ts';
import type { World } from './world.ts';

/** Things to eat. Each changes your body for a few seconds, and then it wears off wherever you happen to be. */
export type Snack = 'bun' | 'pea' | 'cake' | 'chili';
export const SNACKS: Record<Snack, { label: string; seconds: number; color: string; /** Body size, against the usual. */ size: number; /** How many people it weighs. */ weight: number }> = {
  bun: { label: 'BIG BUN', seconds: 12, color: '#e8a860', size: 2, weight: 3 },
  pea: { label: 'PEA', seconds: 12, color: '#7fd45f', size: 0.5, weight: 1 },
  cake: { label: 'UPSIDE-DOWN CAKE', seconds: 11, color: '#ff8fbf', size: 1, weight: 1 },
  chili: { label: 'HOT CHILI', seconds: 7, color: '#ff4b3a', size: 1, weight: 1 },
};
/** How fast you go with a mouth on fire, against the usual. */
export const HOT = 1.55;

export function eat(p: Player, kind: Snack, w: World, seconds = SNACKS[kind].seconds): boolean {
  const s = SNACKS[kind];
  if (!resize(p, s.size, w)) return false;
  p.snack = { kind, until: w.time + seconds };
  w.emit({ type: 'sound', name: 'munch', x: p.body.cx, y: p.body.y });
  w.emit({ type: 'burst', x: p.body.cx, y: p.body.cy, color: s.color, n: 14 });
  return true;
}
/** Runs every tick. Wears off when it is time, or as soon as there is room to be ourselves again. */
export function digest(p: Player, w: World) {
  if (!p.snack || w.time < p.snack.until) return;
  const was = p.snack.kind;
  if (!resize(p, 1, w)) return;
  p.snack = null;
  if (was === 'cake') p.grounded = false;
  w.emit({ type: 'sound', name: 'burp', x: p.body.cx, y: p.body.y });
}
/** Grow or shrink from the feet. False if there is no room. */
function resize(p: Player, size: number, w: World) {
  const b = p.body, width = Math.round(PLAYER.w * size), height = Math.round(PLAYER.h * size);
  if (width === b.w && height === b.h) return true;
  const y = b.bottom - height;
  for (const dx of [0, 4, -4, 8, -8, 14, -14, 20, -20]) {
    const x = Math.round(b.cx - width / 2) + dx;
    if (!w.physics.isFree({ x, y, w: width, h: height }, [b, ...w.physics.loadOn(b)])) continue;
    // Whoever is on our head goes up with it.
    const up = b.y - y, riders = [...w.physics.loadOn(b)];
    b.x = x; b.y = y; b.w = width; b.h = height;
    for (const r of riders) r.y -= up;
    return true;
  }
  return false;
}

/** The food, sitting at the origin. */
export function drawSnack(g: Gfx, kind: Snack, t: number) {
  const c = g.c, { color } = SNACKS[kind], line = edge(color);
  c.lineWidth = 2.4; c.strokeStyle = line; c.lineJoin = 'round';
  if (kind === 'bun') {
    c.beginPath(); c.ellipse(0, -10, 19, 13, 0, Math.PI, 0); c.quadraticCurveTo(20, 1, 12, 1); c.lineTo(-12, 1); c.quadraticCurveTo(-20, 1, -19, -10); c.fillStyle = color; c.fill(); c.stroke();
    c.fillStyle = mix(color, '#ffffff', 0.4); c.beginPath(); c.ellipse(-5, -18, 8, 3, -0.2, 0, 7); c.fill();
    for (const [x, y] of [[-9, -13], [0, -18], [8, -14], [2, -11]]) { c.fillStyle = '#fff6e5'; c.beginPath(); c.ellipse(x, y, 2, 1.2, x, 0, 7); c.fill(); }
  } else if (kind === 'pea') {
    c.save(); c.rotate(-0.2); c.beginPath(); c.moveTo(-21, -7); c.quadraticCurveTo(0, 9, 21, -7); c.quadraticCurveTo(0, -19, -21, -7); c.fillStyle = '#4fae4a'; c.fill(); c.stroke();
    for (const x of [-10, 0, 10]) g.circle(x, -7, 5, color, 1.8); c.restore();
  } else if (kind === 'cake') {
    // The right way up for somebody on the ceiling.
    c.save(); c.translate(0, -12); c.rotate(Math.PI + Math.sin(t * 2) * 0.1);
    g.box(-16, -5, 32, 15, '#ffe3b0', 4, 2.4); g.box(-17, -10, 34, 9, color, 4, 2.4); for (const x of [-10, 0, 10]) g.circle(x, -1, 3.4, color, 0);
    g.circle(0, -13, 4, '#ff4b5c', 2); c.restore();
  } else {
    c.beginPath(); c.moveTo(-15, -17); c.quadraticCurveTo(-3, -23, 5, -10); c.quadraticCurveTo(9, -3, 19, -2); c.quadraticCurveTo(5, 6, -7, -3); c.quadraticCurveTo(-15, -9, -15, -17); c.fillStyle = color; c.fill(); c.stroke();
    c.beginPath(); c.moveTo(-13, -18); c.quadraticCurveTo(-15, -24, -20, -23); c.lineWidth = 4; c.strokeStyle = '#4fae4a'; c.stroke();
    c.fillStyle = '#ffffff88'; c.beginPath(); c.ellipse(-5, -12, 2, 5, -0.7, 0, 7); c.fill();
  }
  c.fillStyle = INK;
}
