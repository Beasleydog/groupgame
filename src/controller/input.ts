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

/** Sliding up this far is a jump, from however low the thumb last was. */
export const RISE = 24;
/** Coming back down this far lets go of it, ready for the next one. */
const BACK = 8;
/** Thumbs creep upwards by themselves while they run. This much a second is forgiven, but not for a rest half way up. */
const CREEP = 30;
/** Half of the gap between left and right, where you stand still, and how far past an edge it takes to leave a side. */
export const GAP = 22;
const EDGE = 6;
/** Two buttons, left and right, and sliding up from either of them (or from the gap between) to jump. */
export class Walk {
  dir: -1 | 0 | 1 = 0;
  /** The thumb is up, and jump is held for as long as it stays there. */
  up = false;
  /** Where the thumb would be if it had not slid up at all. */
  private base = 0;
  /** The highest it got since it went up. */
  private top = 0;
  private last = { x: 0, y: 0, t: 0 };
  /** `middle` is where left meets right. */
  constructor(private middle = 0) {}
  get bits() {
    return this.dir < 0 ? BTN.LEFT : this.dir > 0 ? BTN.RIGHT : 0;
  }
  /** How far along the way to a jump, from 0 to 1. */
  get rise() {
    return this.up ? 1 : Math.max(0, Math.min(1, (this.base - this.last.y) / RISE));
  }
  /** How high the thumb has to get to jump. */
  get line() {
    return this.base - RISE;
  }
  start(x: number, y: number, t = 0, middle = this.middle) {
    this.middle = middle;
    this.up = false;
    this.base = y;
    this.last = { x, y, t };
    const from = x - middle;
    this.dir = Math.abs(from) < GAP ? 0 : from < 0 ? -1 : 1;
  }
  /** True when this is what makes it a jump. */
  move(x: number, y: number, t = 0) {
    const { last } = this,
      dx = x - last.x,
      dy = y - last.y;
    this.last = { x, y, t };
    let jumped = false;
    if (this.up) {
      this.top = Math.min(this.top, y);
      if (y > this.top + BACK) {
        this.up = false;
        this.base = y;
      }
    } else {
      // Thumbs swing in an arc, so a slide across is not a slide up, however high it ends.
      if (Math.abs(dx) > Math.abs(dy)) this.base += dy;
      this.base = Math.max(y, this.base - (Math.max(0, Math.min(50, t - last.t)) / 1000) * CREEP);
      if (this.base - y >= RISE) {
        this.up = jumped = true;
        this.top = y;
      }
    }
    const from = x - this.middle;
    if (Math.abs(from) > GAP + EDGE) this.dir = from < 0 ? -1 : 1;
    // Slanting into the gap on the way up does not stop anybody.
    else if (this.rise < 0.3 && from * this.dir < GAP - EDGE) this.dir = 0;
    return jumped;
  }
  end() {
    this.dir = 0;
    this.up = false;
  }
}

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

/** How close the thumb is to a jump, and how high it has to get for one, in the pad's own (turned) pixels. */
export type Thumb = { rise: number; line: number } | null;

/**
 * How long a jump is held at least. Letting go early makes a smaller hop, and a quick slide is over long before the top of
 * a jump, so every one is a whole one.
 */
const JUMP_MS = 300;
/** Lifting this soon after a jump is part of the slide, and does not stop anybody running in mid air. */
const FLUNG = 160;

export interface Hooks {
  /** False while a menu covers the pad. Keys still count, touches do not. */
  live(): boolean;
  change(bits: number): void;
  show(s: Thumb): void;
  /** The thumb slid onto the other side, or up far enough to jump. */
  felt(): void;
}

export function bind(pad: HTMLElement, strip: HTMLElement, gap: HTMLElement, on: Hooks) {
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
  const walk = new Walk();
  /** The finger that walks keeps doing so wherever it wanders, and Action stays down until its own finger lifts. */
  let thumb: number | null = null;
  const fingers = new Set<number>();
  /** The jump from the last slide up, and which way to keep going until it ends if the thumb flew off. */
  let jumping = 0,
    jumpedAt = 0,
    carry = 0;
  const update = () => {
    let b = walk.bits || carry;
    if (jumping || walk.up) b |= BTN.JUMP;
    if (fingers.size) b |= BTN.ACTION;
    for (const k of down) b |= keys[k];
    on.change(b);
  };
  const landed = () => {
    clearTimeout(jumping);
    jumping = carry = 0;
  };
  const jump = (time: number) => {
    // Let go first if the last one is still held, so that it counts as another press.
    landed();
    walk.up = false;
    update();
    walk.up = true;
    jumpedAt = time;
    jumping = window.setTimeout(() => {
      landed();
      update();
    }, JUMP_MS);
  };
  const letGo = () => {
    thumb = null;
    walk.end();
    on.show(null);
  };
  const clear = () => {
    down.clear();
    fingers.clear();
    letGo();
    landed();
    update();
  };
  function at(id: number, p: { clientX: number; clientY: number }, first: boolean, time: number) {
    const t = turn(p.clientX, p.clientY, innerWidth, innerHeight);
    if (first && on.live()) {
      const z = zone(p.clientX, p.clientY, innerWidth, innerHeight, strip.offsetHeight);
      if (z === 'action') fingers.add(id);
      else if (z === 'stick' && thumb === null) {
        thumb = id;
        walk.start(t.u, t.v, time, gap.offsetLeft + gap.offsetWidth / 2);
      }
    }
    if (id !== thumb) return;
    const was = walk.dir,
      jumped = walk.move(t.u, t.v, time);
    if (jumped) jump(time);
    if (jumped || (walk.dir && walk.dir !== was)) on.felt();
    if (walk.dir) carry = 0;
    on.show({ rise: walk.rise, line: walk.line });
  }
  function lift(id: number, time: number) {
    fingers.delete(id);
    if (id !== thumb) return;
    if (jumping && time - jumpedAt < FLUNG) carry = walk.bits;
    letGo();
  }
  pad.addEventListener('touchstart', (e) => { for (const p of e.changedTouches) at(p.identifier, p, true, e.timeStamp); update(); }, { passive: true });
  pad.addEventListener('touchmove', (e) => { for (const p of e.changedTouches) at(p.identifier, p, false, e.timeStamp); update(); }, { passive: true });
  pad.addEventListener('touchend', (e) => {
    for (const p of e.changedTouches) lift(p.identifier, e.timeStamp);
    // A finger the browser forgot to tell us about must not keep running.
    if (!e.touches.length) { fingers.clear(); if (thumb !== null && thumb !== MOUSE) letGo(); }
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
    lift(MOUSE, performance.now());
    update();
  };
  pad.addEventListener('lostpointercapture', release);
  window.addEventListener('pointerup', (e) => {
    if (e.pointerType === 'mouse') release();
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
