import { BTN, type InputPacket } from '../shared/protocol';

/** Phones held upright show the pad turned on its side, so touches are turned to match. */
export function turn(x: number, y: number, w: number, h: number) {
  return h > w ? { u: y, v: w - x, w: h, h: w } : { u: x, v: y, w, h };
}
export type Zone = 'strip' | 'stick' | 'action';
/** What a finger landing here is for. Half is the stick and half is the button, so you never have to look. */
export function zone(x: number, y: number, w: number, h: number, strip: number): Zone {
  const p = turn(x, y, w, h);
  if (p.v < strip) return 'strip';
  return p.u / p.w < 0.5 ? 'stick' : 'action';
}

/**
 * A stick that appears under the thumb: left, right, and up to jump. Its middle is wherever the finger came down, and it
 * gets dragged along when the finger goes past the rim, so turning round or jumping again is always instant.
 */
export class Stick {
  x = 0;
  y = 0;
  /** How far the thumb is from the middle, -1 to 1. Up is negative. */
  tilt = 0;
  rise = 0;
  bits = 0;
  constructor(readonly radius = 60, private dead = 0.22, private jump = 0.45) {}
  start(x: number, y: number) {
    this.x = x;
    this.y = y;
    this.tilt = this.rise = this.bits = 0;
  }
  move(x: number, y: number) {
    const r = this.radius;
    this.x = Math.max(x - r, Math.min(x + r, this.x));
    this.y = Math.max(y - r, Math.min(y + r, this.y));
    this.tilt = (x - this.x) / r;
    this.rise = (y - this.y) / r;
    // Letting go takes a little more than starting, so it does not flicker at the edge.
    const up = this.rise < -this.jump * (this.bits & BTN.JUMP ? 0.65 : 1);
    // Nobody's thumb goes up perfectly straight. A small lean on the way does not count as walking.
    const edge = Math.max(this.dead * (this.bits & (BTN.LEFT | BTN.RIGHT) ? 0.7 : 1), up ? -this.rise * 0.36 : 0);
    this.bits = (this.tilt < -edge ? BTN.LEFT : this.tilt > edge ? BTN.RIGHT : 0) | (up ? BTN.JUMP : 0);
  }
  end() {
    this.tilt = this.rise = this.bits = 0;
  }
}

/**
 * Running by nudging. It goes by which way the thumb last moved, never by where it is, so there is no middle to find:
 * land anywhere, nudge right to run right, nudge back to turn round, lift to stop. With `flick`, a quick push up jumps.
 */
export class Slide {
  x = 0;
  y = 0;
  dir: -1 | 0 | 1 = 0;
  up = false;
  /** The furthest the thumb got this way. Coming back from here by a nudge is turning round. */
  private mark = { x: 0, y: 0 };
  private top = 0;
  private recent: { x: number; y: number; t: number }[] = [];
  constructor(readonly flick = false, private nudge = 12) {}
  get bits() {
    return (this.dir < 0 ? BTN.LEFT : this.dir > 0 ? BTN.RIGHT : 0) | (this.up ? BTN.JUMP : 0);
  }
  start(x: number, y: number, t = 0) {
    this.x = x;
    this.y = y;
    this.dir = 0;
    this.up = false;
    this.mark = { x, y };
    this.recent = [{ x, y, t }];
  }
  move(x: number, y: number, t = 0) {
    this.x = x;
    this.y = y;
    const m = this.mark,
      dx = x - m.x;
    // An old height says nothing about which way it is going now.
    m.y = Math.max(y - 30, Math.min(y + 30, m.y));
    if (this.dir && Math.sign(dx) === this.dir) this.mark = { x, y };
    // Mostly sideways, so that pushing up at a slant does not turn anybody round.
    else if (Math.abs(dx) > this.nudge && Math.abs(dx) > Math.abs(y - m.y) * 0.7) {
      this.dir = dx < 0 ? -1 : 1;
      this.mark = { x, y };
    }
    if (!this.flick) return;
    // Only a quick push counts. Thumbs creep upwards by themselves while they run.
    this.recent = [...this.recent.filter((p) => t - p.t < 130), { x, y, t }];
    const low = this.recent.reduce((a, b) => (b.y > a.y ? b : a));
    if (this.up) {
      this.top = Math.min(this.top, y);
      if (y - this.top <= 14) return;
      this.up = false;
    } else if (low.y - y > 24 && low.y - y > Math.abs(low.x - x) * 0.6) {
      this.up = true;
      this.top = y;
    } else return;
    this.mark = { x, y };
    this.recent = [{ x, y, t }];
  }
  end() {
    this.dir = 0;
    this.up = false;
  }
}

/**
 * Two buttons side by side with no gap, along a line from 0 to 1. Each drifts towards where the thumb really lands, and the
 * border goes with them, because a thumb nobody is watching wanders. They cannot drift far enough to swap or vanish.
 */
export class Pair {
  private at: [number, number];
  constructor(private readonly home: readonly [number, number], private readonly give = 0.1) {
    this.at = [...home];
  }
  get split() {
    return (this.at[0] + this.at[1]) / 2;
  }
  press(v: number): 0 | 1 {
    const i = v < this.split ? 0 : 1,
      to = this.at[i] + (v - this.at[i]) * 0.25;
    this.at[i] = Math.max(this.home[i] - this.give, Math.min(this.home[i] + this.give, to));
    return i;
  }
}

/** Sine of how far a phone has to be tipped before anybody runs, and to keep running. */
const TIP = 0.17, KEEP = 0.1;
/**
 * Which way the phone is tipped, like a steering wheel or like a tray, from its deviceorientation angles in degrees. `angle`
 * is how far the page is turned from upright, plus 90 when the pad is drawn on its side.
 */
export function tipped(beta: number, gamma: number, angle: number, before: number) {
  const r = Math.PI / 180;
  // Which way is up, along the phone's own right and top edges, and then along the pad's right.
  const x = -Math.cos(beta * r) * Math.sin(gamma * r),
    y = Math.sin(beta * r);
  const lean = -(x * Math.cos(angle * r) - y * Math.sin(angle * r));
  if (lean > (before === BTN.RIGHT ? KEEP : TIP)) return BTN.RIGHT;
  if (lean < -(before === BTN.LEFT ? KEEP : TIP)) return BTN.LEFT;
  return 0;
}

export type Mode = 'slide' | 'flick' | 'buttons' | 'tilt' | 'stick';

export class Input {
  packet: InputPacket = { t: 'i', s: Date.now() * 1000, b: 0, j: 0, a: 0 };
  set(bits: number) {
    const p = this.packet;
    if (bits === p.b) return false;
    const pressed = bits & ~p.b;
    if (pressed & BTN.JUMP) p.j = (p.j + 1) & 255;
    if (pressed & BTN.ACTION) p.a = (p.a + 1) & 255;
    p.b = bits;
    return true;
  }
}

/** Where to draw the stick: its middle and the thumb, in the pad's own (turned) pixels. */
export type StickView = { x: number; y: number; dx: number; dy: number } | null;

export interface Hooks {
  mode(): Mode;
  /** False while something else covers the pad. Keys still count, touches do not. */
  live(): boolean;
  change(bits: number): void;
  show(s: StickView): void;
  /** Where the borders went: left from right as a part of the left half, and action from jump as a part of the height. */
  borders(walk: number, press: number): void;
}

export function bind(pad: HTMLElement, strip: HTMLElement, on: Hooks) {
  const keys: Record<string, number> = {
    ArrowLeft: 1,
    KeyA: 1,
    ArrowRight: 2,
    KeyD: 2,
    Space: 4,
    KeyW: 4,
    ArrowUp: 4,
    KeyE: 8,
    ShiftLeft: 8,
    ShiftRight: 8,
  };
  const down = new Set<string>();
  const thumbs = { stick: new Stick(), slide: new Slide(), flick: new Slide(true) };
  const walk = new Pair([0.25, 0.75]),
    press = new Pair([0.19, 0.69]);
  /** The finger that walks keeps doing so wherever it wanders, and a button stays down until its own finger lifts. */
  let thumb: number | null = null;
  const walkers = new Map<number, number>(),
    fingers = new Map<number, number>();
  let tip = 0;
  const thumbMode = () => {
    const m = on.mode();
    return m === 'stick' || m === 'slide' || m === 'flick' ? m : null;
  };
  const update = () => {
    const m = thumbMode();
    let b = (m && thumb !== null ? thumbs[m].bits : 0) | tip;
    // With a finger on each, the one that came last decides.
    b |= [...walkers.values()].at(-1) ?? 0;
    for (const f of fingers.values()) b |= f;
    for (const k of down) b |= keys[k];
    on.change(b);
  };
  const letGo = () => {
    thumb = null;
    for (const t of Object.values(thumbs)) t.end();
    on.show(null);
  };
  const clear = () => {
    down.clear();
    fingers.clear();
    walkers.clear();
    tip = 0;
    letGo();
    update();
  };
  function at(id: number, p: { clientX: number; clientY: number }, first: boolean, time: number) {
    const t = turn(p.clientX, p.clientY, innerWidth, innerHeight),
      top = strip.offsetHeight,
      z = zone(p.clientX, p.clientY, innerWidth, innerHeight, top);
    const mode = on.mode(),
      half = Math.min(1, t.u / t.w / 0.5);
    if (first) {
      if (!on.live() || z === 'strip') return;
      if (mode === 'tilt') fingers.set(id, z === 'stick' ? BTN.JUMP : BTN.ACTION);
      else if (z === 'action')
        fingers.set(id, mode === 'flick' || mode === 'stick' || !press.press((t.v - top) / (t.h - top)) ? BTN.ACTION : BTN.JUMP);
      else if (mode === 'buttons') walkers.set(id, walk.press(half) ? BTN.RIGHT : BTN.LEFT);
      else if (thumb === null) {
        thumb = id;
        thumbs[mode].start(t.u, t.v, time);
      }
      on.borders(walk.split, press.split);
    } else if (walkers.has(id)) {
      // Rolling over from one to the other, with a little room so that it does not flicker on the border.
      const now = walkers.get(id)!;
      if (now === BTN.LEFT ? half > walk.split + 0.04 : half < walk.split - 0.04) walkers.set(id, now ^ 3);
    }
    if (id !== thumb) return;
    if (mode === 'stick') {
      const s = thumbs.stick;
      s.move(t.u, t.v);
      on.show({ x: s.x, y: s.y, dx: s.tilt * s.radius, dy: s.rise * s.radius });
    } else if (mode === 'slide' || mode === 'flick') {
      const s = thumbs[mode];
      s.move(t.u, t.v, time);
      on.show({ x: s.x, y: s.y, dx: s.dir * 26, dy: s.up ? -26 : 0 });
    }
  }
  function lift(id: number) {
    fingers.delete(id);
    walkers.delete(id);
    if (id === thumb) letGo();
  }
  pad.addEventListener('touchstart', (e) => { for (const p of e.changedTouches) at(p.identifier, p, true, e.timeStamp); update(); }, { passive: true });
  pad.addEventListener('touchmove', (e) => { for (const p of e.changedTouches) at(p.identifier, p, false, e.timeStamp); update(); }, { passive: true });
  pad.addEventListener('touchend', (e) => {
    for (const p of e.changedTouches) lift(p.identifier);
    // A finger the browser forgot to tell us about must not keep running.
    if (!e.touches.length) { fingers.clear(); walkers.clear(); if (thumb !== null && thumb !== MOUSE) letGo(); }
    update();
  }, { passive: true });
  pad.addEventListener('touchcancel', clear);
  pad.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && !e.button && on.live() && zone(e.clientX, e.clientY, innerWidth, innerHeight, strip.offsetHeight) !== 'strip') {
      pad.setPointerCapture(e.pointerId);
      at(MOUSE, e, true, e.timeStamp);
      update();
    }
  });
  pad.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && pad.hasPointerCapture(e.pointerId)) {
      at(MOUSE, e, false, e.timeStamp);
      update();
    }
  });
  const release = () => {
    lift(MOUSE);
    update();
  };
  pad.addEventListener('lostpointercapture', release);
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') release();
  });
  window.addEventListener('deviceorientation', (e) => {
    if (e.beta === null || e.gamma === null) return;
    const angle = (screen.orientation?.angle ?? Number(window.orientation) ?? 0) + (innerHeight > innerWidth ? 90 : 0);
    const next = on.mode() === 'tilt' && on.live() && !pad.hidden ? tipped(e.beta, e.gamma, angle, tip) : 0;
    if (next === tip) return;
    tip = next;
    update();
  });
  for (const type of ['keydown', 'keyup'] as const)
    window.addEventListener(type, (e) => {
      if (pad.hidden || !keys[e.code]) return;
      e.preventDefault();
      if (e.type === 'keydown') down.add(e.code);
      else down.delete(e.code);
      update();
    });
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  return clear;
}
/** Finger numbers are never negative. */
const MOUSE = -1;
