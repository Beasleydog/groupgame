import type { Rect } from './body.ts';
import { edge, type Gfx } from './gfx.ts';
import { Player } from './player.ts';
import type { World } from './world.ts';

/** What a hat can do. One of each in a room, one to a head: see entities/hat.ts. */
export type Power = 'fire' | 'water' | 'wind' | 'spark';
export const POWERS: Record<Power, { label: string; color: string; glow: string; /** How far it goes, and how tall it is, in px. */ reach: number; tall: number }> = {
  fire: { label: 'FIRE', color: '#ff7a3d', glow: '#ffd34f', reach: 84, tall: 52 },
  water: { label: 'SPLASH', color: '#46aef7', glow: '#c5ecff', reach: 130, tall: 52 },
  wind: { label: 'GUST', color: '#8fe3cf', glow: '#ffffff', reach: 190, tall: 84 },
  spark: { label: 'ZAP', color: '#ffd23f', glow: '#fff7c2', reach: 84, tall: 52 },
};

/** Use the hat p is wearing on everything in front of it, friends included. */
export function usePower(p: Player, w: World) {
  const kind = p.power;
  if (!kind || p.cooldown > 0 || p.stun > 0) return;
  const { reach, tall } = POWERS[kind], b = p.body, d = p.facing;
  p.cooldown = 0.45;
  p.act = { kind: 'power', at: w.time };
  const area: Rect = { x: d > 0 ? b.cx : b.cx - reach, y: b.bottom - tall, w: reach, h: tall + 6 };
  w.emit({ type: 'power', kind, x: b.cx + d * 18, y: b.cy - 4, dir: d, player: p.slot });
  for (const e of w.entities) e.struck?.(kind, area, p, w);
  for (const o of w.physics.query(area, (o) => o !== b && o.owner instanceof Player)) {
    const v = o.owner as Player;
    if (v.stone || v.heldBy) continue;
    // Nothing here kills. It is only ever inconvenient, unless you wanted it.
    if (kind === 'fire') v.launch(v.body.vx, -POP);
    if (kind === 'water') { v.launch(d * 260, -120); v.stun = 0.12; }
    if (kind === 'wind') { v.launch(d * GUST.vx, -GUST.vy); v.thrown = 0.5; }
    if (kind === 'spark') { v.stun = 0.5; v.body.vy = -200; }
    w.blame(v, p.slot);
    w.emit({ type: 'buzz', player: v.slot, ms: 60 });
  }
}
/** How hard a flame under somebody sends them straight up: nearly five tiles, twice what a jump does. */
export const POP = 960;
/** How a gust sends a person off: about eight tiles. */
export const GUST = { vx: 500, vy: 690 };

/** The hat itself, brim at the origin. Also used on its stand and on signs. */
export function drawHat(g: Gfx, kind: Power, t: number) {
  const c = g.c, { color, glow } = POWERS[kind], flick = Math.sin(t * 13), line = edge(color);
  c.save(); c.lineJoin = 'round'; c.lineWidth = 2; c.strokeStyle = line;
  if (kind === 'fire') {
    const flame = (k: number, fill: string) => { c.beginPath(); c.moveTo(-9 * k, 0); c.quadraticCurveTo(-13 * k, -9 * k, -5 * k, -13 * k); c.quadraticCurveTo(-4 * k, -9 * k, -1 * k, -9 * k); c.quadraticCurveTo(-2 * k, -17 * k, (4 + flick * 2) * k, -22 * k); c.quadraticCurveTo(4 * k, -14 * k, 8 * k, -12 * k); c.quadraticCurveTo(13 * k, -6 * k, 9 * k, 0); c.closePath(); c.fillStyle = fill; c.fill(); };
    flame(1, color); c.stroke(); flame(0.55, glow);
  } else if (kind === 'water') {
    c.beginPath(); c.moveTo(0, -23); c.quadraticCurveTo(3, -15, 9, -8); c.quadraticCurveTo(12, 1, 0, 1); c.quadraticCurveTo(-12, 1, -9, -8); c.quadraticCurveTo(-3, -15, 0, -23); c.fillStyle = color; c.fill(); c.stroke();
    c.beginPath(); c.ellipse(-3.5, -7, 1.9, 3.6, 0.35, 0, 7); c.fillStyle = glow; c.fill();
  } else if (kind === 'wind') {
    // A beanie with a propeller.
    c.beginPath(); c.arc(0, 0, 10, Math.PI, 0); c.closePath(); c.fillStyle = color; c.fill(); c.stroke();
    c.beginPath(); c.moveTo(0, -10); c.lineTo(0, -15); c.stroke();
    const k = Math.cos(t * 16); c.beginPath(); c.ellipse(k * 6, -16, Math.abs(k) * 6 + 0.8, 2.4, 0, 0, 7); c.ellipse(-k * 6, -16, Math.abs(k) * 6 + 0.8, 2.4, 0, 0, 7); c.fillStyle = '#ff7f8e'; c.fill(); c.stroke();
  } else {
    g.box(-10, -5, 20, 6, '#5b4b8a', 3, 2);
    g.poly([[1, -25], [-8, -12], [-1.5, -12], [-3, -4], [8, -16], [1.5, -16]], color, 2);
    if (flick > 0.6) for (const s of [-1, 1]) g.circle(s * 11, -14 + flick * 3, 1.6, glow, 0);
  }
  c.restore();
}
