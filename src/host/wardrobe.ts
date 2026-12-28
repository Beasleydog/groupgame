import { edge, GOLD, INK, type Gfx } from '../game/core/gfx';

/** One of each fits on a person at a time. */
export type Place = 'head' | 'face' | 'neck' | 'back';
export interface Garment {
  name: string;
  place: Place;
  /** Head: origin where the brim sits. Face: between the eyes, which are 5 px either side. Neck: middle of the chest. Back: middle of the back. */
  draw(g: Gfx, t: number): void;
}
type Pt = [number, number];
/** A closed shape through quadratic curves: start, then pairs of control point and end point. */
const blob = (g: Gfx, fill: string, line: number, start: Pt, ...rest: Pt[]) => {
  const c = g.c; c.beginPath(); c.moveTo(...start);
  for (let i = 0; i < rest.length; i += 2) c.quadraticCurveTo(...rest[i], ...rest[i + 1]);
  c.closePath(); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = line; c.lineJoin = 'round'; c.strokeStyle = edge(fill); c.stroke(); }
};
const oval = (g: Gfx, x: number, y: number, rx: number, ry: number, fill: string, line = 1.8, turn = 0) => {
  const c = g.c; c.beginPath(); c.ellipse(x, y, rx, ry, turn, 0, 7); c.fillStyle = fill; c.fill(); if (line) { c.lineWidth = line; c.strokeStyle = edge(fill); c.stroke(); }
};
const stroke = (g: Gfx, color: string, width: number, ...pts: Pt[]) => {
  const c = g.c; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.lineWidth = width; c.lineCap = c.lineJoin = 'round'; c.strokeStyle = color; c.stroke();
};
/** A rounded crown, open side down. */
const dome = (g: Gfx, w: number, h: number, fill: string) => blob(g, fill, 2, [-w, 1], [-w, -h], [0, -h], [w, -h], [w, 1]);
const specs = (g: Gfx, l: string, r: string, frame: string, rx = 5, ry = 4.6) => {
  for (const [s, f] of [[-1, l], [1, r]] as [number, string][]) { const c = g.c; c.beginPath(); c.ellipse(s * 5.6, 0, rx, ry, 0, 0, 7); c.fillStyle = f; c.fill(); c.lineWidth = 1.9; c.strokeStyle = frame; c.stroke(); }
  stroke(g, frame, 1.9, [-1, -0.5], [1, -0.5]);
};

/**
 * What each level gives away, by level id. Only for looks, so nothing here may look useful: no wings, balloons, lamps,
 * armour or magic. Hats that do something are in game/core/powers.ts.
 */
export const PRIZES: Record<string, Garment> = {
  // First Steps
  'baby-steps': { name: 'Party hat', place: 'head', draw(g, t) {
    g.poly([[-9, 1], [0, -22], [9, 1]], '#ff6f91', 2); stroke(g, '#ffe27a', 2.4, [-6, -5], [5, -8]); stroke(g, '#7fe0d8', 2.4, [-3.6, -12], [3, -14]);
    for (let i = 0; i < 5; i++) { const a = t * 2 + i * 1.26; stroke(g, GOLD, 1.8, [0, -22], [Math.cos(a) * 5, -23 + Math.sin(a) * 4]); }
  } },
  'stand-on-me': { name: 'Flower pot', place: 'head', draw(g, t) {
    const s = Math.sin(t * 2) * 1.5; stroke(g, '#3f9a4f', 2.2, [0, -10], [s, -20]);
    for (let i = 0; i < 5; i++) { const a = i * 1.257 - 0.3; oval(g, s + Math.cos(a) * 4.6, -23 + Math.sin(a) * 4.6, 3.3, 3.3, '#ff8fbf', 1.4); } g.circle(s, -23, 3, GOLD, 1.4);
    g.poly([[-9, -9], [9, -9], [6.5, 2], [-6.5, 2]], '#d9794a', 2); g.box(-11, -12, 22, 5, '#e88b5a', 2, 2);
  } },
  'on-three': { name: 'Jingle bell', place: 'neck', draw(g, t) {
    stroke(g, '#d8344a', 3.6, [-11, -3], [-5, -0.5], [5, -0.5], [11, -3]); const s = Math.sin(t * 6) * 0.8; g.circle(s, 3.4, 4.6, GOLD, 1.8); stroke(g, edge(GOLD), 1.6, [s - 3, 4.4], [s + 3, 4.4]); g.circle(s, 6, 1, INK, 0);
  } },
  'heave-ho': { name: 'Newspaper hat', place: 'head', draw(g) { g.poly([[-9, -2], [0, -18], [9, -2]], '#f3efe2', 2); g.poly([[-16, 1], [-12, -5], [12, -5], [16, 1]], '#fffaf0', 2); for (const [x, y, w] of [[-3, -9, 6], [-10, -2, 7], [2, -2, 8]]) stroke(g, '#a9a3b5', 1.3, [x, y], [x + w, y]); } },
  'hold-the-door': { name: 'Doorman cap', place: 'head', draw(g) { g.box(-10, -12, 20, 13, '#c4343f', 3, 2); g.box(-10, -5, 20, 3.4, GOLD, 1, 1.4); oval(g, 0, -12, 10, 3, '#de4f58', 1.8); g.circle(0, -13, 2, GOLD, 1.2); } },
  'going-up': { name: 'School bag', place: 'back', draw(g) { g.box(-25, -11, 19, 25, '#46aef7', 6, 2); g.box(-26, 2, 13, 10, '#7cc8ff', 3, 1.7); stroke(g, GOLD, 2, [-22, 5], [-17, 5]); stroke(g, edge('#46aef7'), 2.2, [-19, -12], [-17, -15], [-13, -15], [-12, -12]); } },
  // Bad Ideas
  'trust-issues': { name: 'Honest disguise', place: 'face', draw(g) {
    specs(g, '#ffffff66', '#ffffff66', INK); oval(g, 0, 4.4, 3.4, 3.8, '#ffb59a', 1.6); for (const s of [-1, 1]) { blob(g, INK, 0, [0, 7.4], [s * 5, 6], [s * 8, 10.5], [s * 4, 11], [0, 9]); stroke(g, INK, 2.6, [s * 2.5, -7], [s * 9, -6.4]); }
  } },
  yeet: { name: 'Round glasses', place: 'face', draw(g) { g.box(-14, -9.6, 28, 4, '#7a4a35', 1, 1.6); specs(g, '#a8e6ff', '#a8e6ff', '#7a4a35', 5.6, 5.2); for (const s of [-7.4, 3.8]) oval(g, s, -1.6, 1.4, 1, '#ffffff', 0, -0.4); } },
  'lost-and-found': { name: 'Mittens on a string', place: 'neck', draw(g, t) {
    stroke(g, '#fff6e5', 1.8, [-11, 6], [-8, -3], [0, 0], [8, -3], [11, 6]);
    for (const [s, f] of [[-1, '#ff5d6e'], [1, '#5fd08a']] as [number, string][]) { const x = s * 11 + Math.sin(t * 4 + s) * 0.8; oval(g, x - s * 4, 9, 1.8, 2.4, f, 1.5, s * 0.6); oval(g, x, 10, 3.6, 4.4, f, 1.7); g.box(x - 3.4, 4.4, 6.8, 3, '#ffffff', 1, 1.4); }
  } },
  'chain-gang': { name: 'Gold chain', place: 'neck', draw(g) { for (let i = -4; i <= 4; i++) oval(g, i * 2.7, 3.6 - i * i * 0.4, 1.9, 1.5, GOLD, 1.3, i * 0.3); g.circle(0, 7, 3.6, GOLD, 1.5); g.text('$', 0, 7.5, 6, '#7a4a10'); } },
  'hot-potato': { name: 'Chef hat', place: 'head', draw(g) { for (const [x, y, r] of [[-7, -14, 6], [7, -14, 6], [0, -18, 7.5]]) g.circle(x, y, r, '#ffffff', 1.8); g.box(-9, -12, 18, 13, '#ffffff', 2, 1.8); g.c.fillStyle = '#ffffff'; g.c.fillRect(-7.5, -16, 15, 7); for (const x of [-4, 0, 4]) stroke(g, '#c9c3d8', 1.2, [x, -8], [x, -2]); } },
  nope: { name: 'Sweatband', place: 'head', draw(g) { g.box(-14, -1, 28, 6, '#ff5d6e', 2, 1.8); g.c.fillStyle = '#ffffff'; g.c.fillRect(-12.6, 1, 25, 1.8); oval(g, 13, -7, 1.7, 2.6, '#8fd8ff', 1.2, 0.5); } },
  'identity-crisis': { name: 'Fine moustache', place: 'face', draw(g) { for (const s of [-1, 1]) blob(g, '#6b3f2a', 1.4, [0, 6], [s * 5, 3.4], [s * 9, 7], [s * 12, 8.4], [s * 12.4, 4.2], [s * 11.4, 11.5], [s * 6, 10.6], [s * 2, 10.6], [0, 8.6]); } },
  // Dress Up
  'hat-shop': { name: 'Top hat', place: 'head', draw(g) { g.box(-9, -22, 18, 22, '#3a3358', 2, 2); g.box(-9, -7, 18, 4.4, '#d8344a', 0, 0); oval(g, 0, 0, 15, 3, '#3a3358', 2); } },
  'snack-time': { name: 'Doughnut', place: 'neck', draw(g) {
    const c = g.c; c.beginPath(); c.ellipse(0, 1, 16, 5.2, 0, 0, Math.PI); c.lineWidth = 9; c.strokeStyle = edge('#e8b06a'); c.stroke(); c.lineWidth = 6; c.strokeStyle = '#e8b06a'; c.stroke(); c.beginPath(); c.ellipse(0, -0.4, 16, 4.6, 0, 0.1, Math.PI - 0.1); c.lineWidth = 3.8; c.strokeStyle = '#ff8fbf'; c.stroke();
    for (const [x, y, f] of [[-10, 3, '#ffffff'], [-4, 4.6, '#7fe0d8'], [3, 3.8, GOLD], [9, 3.4, '#ffffff']] as [number, number, string][]) stroke(g, f, 1.5, [x, y], [x + 1.6, y - 1]);
  } },
  // As One
  'flip-out': { name: 'Backwards cap', place: 'head', draw(g) { blob(g, '#2f8fd8', 2, [-9, -1], [-20, -2], [-20, 2], [-14, 4], [-8, 1]); dome(g, 11.5, 15, '#46aef7'); g.circle(0, -13.6, 1.8, '#ffffff', 1.2); g.c.beginPath(); g.c.arc(4, 1, 4.4, Math.PI, 0); g.c.lineWidth = 1.6; g.c.strokeStyle = edge('#46aef7'); g.c.stroke(); } },
  'blowing-over': { name: 'Long scarf', place: 'neck', draw(g, t) { const f = Math.sin(t * 7) * 3; blob(g, '#ff7a3d', 1.8, [-9, -3], [-18, -4 + f], [-26, 1 + f], [-24, 5 + f], [-26, 7 + f], [-16, 3 + f], [-8, 2]); g.box(-13, -5, 26, 6.6, '#ff9f3d', 3, 1.8); for (const x of [-7, 0, 7]) stroke(g, '#fff0d0', 2, [x, -4], [x - 1, 0.6]); } },
  'big-guy': { name: 'Baby bib', place: 'neck', draw(g) { blob(g, '#ffffff', 1.9, [-9, -5], [0, -1], [9, -5], [12, 9], [0, 10], [-12, 9], [-9, -5]); oval(g, 0, 3.4, 2.6, 2.2, '#ff8fbf', 0); for (const s of [-1, 1]) oval(g, s * 2.4, 0.8, 1.2, 1.2, '#ff8fbf', 0); } },
  'nobody-move': { name: 'Sleep mask', place: 'head', draw(g) { blob(g, '#8b7bd8', 1.9, [-13, 1], [-13, -7], [-6, -6], [0, -4], [6, -6], [13, -7], [13, 1], [8, 6], [2, 2.6], [0, 1.4], [-2, 2.6], [-8, 6], [-13, 1]); for (const s of [-1, 1]) { g.c.beginPath(); g.c.arc(s * 6.6, -1.8, 2.8, 0.2, Math.PI - 0.2); g.c.lineWidth = 1.5; g.c.strokeStyle = '#ffffff'; g.c.stroke(); } } },
  'jump-budget': { name: 'Price tag', place: 'neck', draw(g, t) { const s = Math.sin(t * 3) * 0.12, c = g.c; stroke(g, '#8b7f9c', 1.4, [-10, -4], [0, 0], [10, -4]); c.save(); c.rotate(s); g.poly([[0, -1], [6, 3], [6, 12], [-6, 12], [-6, 3]], '#fff0b8', 1.8); g.circle(0, 2.8, 1, edge('#fff0b8'), 0); g.text('SALE', 0, 8.4, 5, '#d8344a'); c.restore(); } },
  // Better Halves
  'sun-and-moon': { name: 'Sunglasses', place: 'face', draw(g) { for (const s of [-1, 1]) blob(g, '#2a2440', 1.6, [s * 0.8, -4.4], [s * 6, -5.4], [s * 12, -4.4], [s * 12, 4], [s * 6.6, 4.4], [s * 1.6, 4], [s * 0.8, -4.4]); stroke(g, '#2a2440', 2, [-2, -3.6], [2, -3.6]); for (const s of [-8.6, 3]) stroke(g, '#ffffffaa', 1.4, [s, 0.6], [s + 2.4, -2.4]); } },
  'dead-weight': { name: 'Bow tie', place: 'neck', draw(g) { for (const s of [-1, 1]) g.poly([[0, 0], [s * 8.4, -4.4], [s * 8.4, 4.4]], '#d8344a', 1.8); g.circle(0, 0, 2.4, '#ff5d6e', 1.6); } },
  'long-way-down': { name: 'Teddy bag', place: 'back', draw(g) { for (const [x, y] of [[-25, -14], [-12, -14]]) g.circle(x, y, 3.6, '#c98d5a', 1.8); oval(g, -19, 7, 8.6, 8.4, '#c98d5a', 1.9); oval(g, -18.5, -8, 9, 8, '#c98d5a', 1.9); oval(g, -20, -5.4, 4, 3, '#f0cfa4', 0); for (const x of [-23, -17]) g.circle(x, -9.4, 1.1, INK, 0); g.circle(-20, -6.6, 1.2, INK, 0); } },
  bodyguard: { name: 'Paper crown', place: 'head', draw(g) { g.poly([[-12, 1], [-13.5, -13], [-6.5, -7], [0, -16], [6.5, -7], [13.5, -13], [12, 1]], '#ffd95a', 2); for (const [x, f] of [[-7, '#ff5d6e'], [0, '#46aef7'], [7, '#ff5d6e']] as [number, string][]) g.circle(x, -2.6, 1.9, f, 0); } },
  'the-climb': { name: 'Bobble hat', place: 'head', draw(g) { dome(g, 12, 17, '#38c6c0'); g.box(-13, -4, 26, 6.4, '#fff6e5', 3, 1.9); for (const x of [-7, 0, 7]) stroke(g, '#cfc3b0', 1.3, [x, -2.6], [x, 1]); stroke(g, '#ffffff', 2, [-9.4, -8], [9.4, -8]); g.circle(0, -18, 4.6, '#ff8fbf', 1.9); } },
  // Elsewhere
  whispers: { name: 'Detective hat', place: 'head', draw(g) { dome(g, 11.5, 16, '#a9825a'); for (const s of [-1, 1]) blob(g, '#8f6b46', 1.8, [s * 6, 0], [s * 20, 0], [s * 18, 5], [s * 10, 5], [s * 6, 0]); stroke(g, '#d9b98a', 1.3, [-8, -6], [8, -6]); stroke(g, '#d9b98a', 1.3, [-3.6, -13], [-3.6, 0]); stroke(g, '#d9b98a', 1.3, [3.6, -13], [3.6, 0]); g.circle(0, -14.4, 1.8, '#6b4a35', 1.2); } },
  'other-side': { name: 'Flower crown', place: 'head', draw(g) { stroke(g, '#4d9a52', 3, [-12, 1], [-6, -2], [6, -2], [12, 1]); for (const [x, y, f] of [[-11, 0, '#ffffff'], [-4, -3, '#ff8fbf'], [4, -3, '#ffffff'], [11, 0, '#b78cff']] as [number, number, string][]) { for (let i = 0; i < 5; i++) { const a = i * 1.257; oval(g, x + Math.cos(a) * 2.7, y + Math.sin(a) * 2.7, 2, 2, f, 1); } g.circle(x, y, 1.7, GOLD, 0); } } },
  'second-take': { name: 'Beret', place: 'head', draw(g) { blob(g, '#d8344a', 2, [-11, 1], [-20, -5], [-10, -10], [3, -15], [13, -6], [16, 0], [10, 1.6]); stroke(g, edge('#d8344a'), 2.4, [-1, -10], [1, -14]); } },
  'together-apart': { name: '3D glasses', place: 'face', draw(g) { g.box(-12.6, -5, 25.2, 10, '#ffffff', 2, 1.7); g.box(-10.4, -3, 8.8, 6, '#ff4b5c', 1, 0); g.box(1.6, -3, 8.8, 6, '#3fb8f0', 1, 0); } },
  'two-places': { name: 'Eye patch', place: 'face', draw(g) { stroke(g, INK, 1.8, [-13, -7], [12, -1]); blob(g, INK, 1, [0.6, -4.6], [6, -7], [11, -4], [11, 5], [6, 5.4], [0.6, 4], [0.6, -4.6]); } },
  // All At Once
  'stone-cold': { name: 'Earmuffs', place: 'head', draw(g) { const c = g.c; c.beginPath(); c.ellipse(0, 7, 15, 12, 0, Math.PI, 0); c.lineWidth = 4.4; c.strokeStyle = edge('#ff8fbf'); c.stroke(); c.lineWidth = 2.2; c.strokeStyle = '#ff8fbf'; c.stroke(); for (const s of [-1, 1]) for (const [x, y] of [[0, 0], [2, 3], [-1, 4]]) g.circle(s * (14.6 + x * 0.4), 8 + y * 0.7, 4.8, '#ffd9ea', x || y ? 0 : 1.9); } },
  'lights-out': { name: 'Night cap', place: 'head', draw(g, t) { const s = Math.sin(t * 2) * 1.2; blob(g, '#6f8fe8', 2, [-11, 0], [-9, -17], [4, -17], [18, -16], [19 + s, -1], [12, -8], [11, 0]); g.box(-13, -3, 26, 5.6, '#fff6e5', 3, 1.9); g.circle(19 + s, 1, 3.8, '#ffffff', 1.8); g.text('★', -3, -8, 7, '#ffe58a'); } },
  'tied-up': { name: 'Cowboy hat', place: 'head', draw(g) { blob(g, '#a8693f', 2, [-8, 0], [-10, -17], [-5, -17], [0, -13], [5, -17], [10, -17], [8, 0]); g.box(-8.4, -5, 16.8, 3.4, '#5a3324', 0, 0); blob(g, '#a8693f', 2, [-19, -6], [-10, 1], [0, 0], [10, 1], [19, -6], [16, 5], [0, 4.4], [-16, 5], [-19, -6]); } },
  'rush-hour': { name: 'Office tie', place: 'neck', draw(g, t) { const s = Math.sin(t * 5) * 0.8; g.poly([[-2, -1], [2, -1], [4 + s, 7], [s, 11], [-4 + s, 7]], '#3f6fd8', 1.7); stroke(g, '#ffffffaa', 1.4, [-2, 3], [3, 6]); g.poly([[-3.4, -4], [3.4, -4], [2, 0], [-2, 0]], '#3f6fd8', 1.7); } },
  'air-mail': { name: 'Postie cap', place: 'head', draw(g) { dome(g, 12, 14, '#3f6fd8'); blob(g, '#2f55ab', 1.9, [2, -1], [18, -3], [20, 3], [12, 4], [2, 1.6]); g.box(-6, -10, 12, 7.4, '#ffffff', 1, 1.5); stroke(g, edge('#ffffff'), 1.2, [-5, -9], [0, -5.6], [5, -9]); } },
  'weather-warning': { name: 'Straw hat', place: 'head', draw(g) { dome(g, 10.5, 14, '#f2cf7a'); g.box(-10.5, -5, 21, 4.4, '#ff6f91', 0, 1.4); oval(g, 0, 0, 18, 3.6, '#f2cf7a', 2); for (const x of [-11, -4, 4, 11]) stroke(g, '#d3a94e', 1.2, [x - 1.4, 1], [x + 1.4, 0]); } },
  shotgun: { name: 'Road bandana', place: 'neck', draw(g) { g.poly([[-12, -4], [12, -4], [0, 9]], '#ff5d6e', 1.9); for (const [x, y] of [[-5, -1], [0, 1], [5, -1], [0, 5]]) g.circle(x, y, 1.1, '#ffffff', 0); } },
  // Finals
  'bomb-squad': { name: 'Clown wig', place: 'head', draw(g) { const puffs: [number, number, number, string][] = [[-14, 1, 6, '#ff5d6e'], [14, 1, 6, '#8b7bd8'], [-11, -8, 7, '#ff9f3d'], [11, -8, 7, '#46aef7'], [-4, -14, 7, '#ffd95a'], [5, -14, 7, '#5fd08a']]; g.circle(0, -5, 9, '#ff9f3d', 0); for (const [x, y, r, f] of puffs) g.circle(x, y, r, f, 1.9); for (const [x, y, r, f] of puffs) g.circle(x * 0.86, y * 0.86, r * 0.76, f, 0); } },
  'musical-chairs': { name: 'Headphones', place: 'head', draw(g) { const c = g.c; c.beginPath(); c.ellipse(0, 8, 15.4, 13.4, 0, Math.PI, 0); c.lineWidth = 5; c.strokeStyle = edge('#5b4b8a'); c.stroke(); c.lineWidth = 2.6; c.strokeStyle = '#8b7bd8'; c.stroke(); for (const s of [-1, 1]) { g.box(s * 15.4 - 3.4, 3, 6.8, 11, '#ff5d6e', 3, 1.9); } } },
  eclipse: { name: 'Star glasses', place: 'face', draw(g) { for (const s of [-1, 1]) g.poly(Array.from({ length: 10 }, (_, i): Pt => { const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 3.7 : 7.4; return [s * 6.4 + Math.cos(a) * r, Math.sin(a) * r]; }), '#ffd95a', 1.8); stroke(g, edge('#ffd95a'), 2, [-1.4, 0], [1.4, 0]); for (const s of [-1, 1]) g.circle(s * 6.4, 0.4, 2.4, '#5b4bb8', 0); } },
  'parallel-lives': { name: 'Alien antennae', place: 'head', draw(g, t) { g.box(-10, -2, 20, 3.4, '#5fd08a', 2, 1.6); for (const s of [-1, 1]) { const x = s * 10 + Math.sin(t * 5 + s) * 1.6; g.c.beginPath(); g.c.moveTo(s * 5, -2); g.c.quadraticCurveTo(s * 4, -12, x, -17); g.c.lineWidth = 2; g.c.strokeStyle = '#3f9a5f'; g.c.stroke(); g.circle(x, -18, 3.8, '#b6ff8a', 1.8); } } },
  graduation: { name: 'Graduation cap', place: 'head', draw(g, t) { g.box(-9, -8, 18, 9, '#2f2b52', 3, 1.9); g.poly([[-18, -9], [0, -15.5], [18, -9], [0, -2.6]], '#3a3568', 2); const s = Math.sin(t * 4) * 1.6; stroke(g, GOLD, 1.8, [0, -9], [13, -7], [13 + s, 1]); g.box(11.2 + s, 0, 3.6, 5, GOLD, 1, 1.2); } },
};
/** The lot of them, for whoever wants to put on something at random. */
export const prizeFor = (level: string): Garment | undefined => PRIZES[level];
/** Everything in `outfit` that goes in this place. */
export function dress(g: Gfx, outfit: readonly string[], place: Place, t: number) {
  for (const id of outfit) { const it = PRIZES[id]; if (it?.place === place) { g.c.save(); it.draw(g, t); g.c.restore(); } }
}
/** Put `id` on over whatever was in the same place. */
export const wear = (outfit: readonly string[], id: string) => [...outfit.filter((o) => PRIZES[o] && PRIZES[o].place !== PRIZES[id].place), id];
