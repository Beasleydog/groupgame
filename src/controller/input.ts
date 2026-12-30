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
export const RISE = 18;
/** Coming back down this far lets go of it, ready for the next one. */
const BACK = 8;
/** Thumbs creep upwards by themselves while they run. This much a second is forgiven, but not for a rest half way up. */
const CREEP = 30;
/** Sideways: nothing up to here, slowest just after it, flat out from FULL on. */
export const DEAD = 8, FULL = 46;
/** The stick comes along behind a thumb that goes further than this, so turning round is never far. */
export const REACH = 56;
/** The slowest walk, in percent. */
const SLOWEST = 20;
/**
 * A stick that is wherever the thumb lands. The further to a side, the faster that way. Sliding up from anywhere jumps.
 */
export class Stick {
  dir: -1 | 0 | 1 = 0;
  /** How fast, in percent. In steps, so that a phone does not have to report every pixel. */
  pace = 100;
  /** The thumb is up, and jump is held for as long as it stays there. */
  up = false;
  /** The middle of the stick. Its height is where the thumb would be if it had not slid up at all. */
  x = 0;
  y = 0;
  /** The highest it got since it went up. */
  private top = 0;
  private last = { x: 0, y: 0, t: 0 };
  get bits() {
    return this.dir < 0 ? BTN.LEFT : this.dir > 0 ? BTN.RIGHT : 0;
  }
  /** How far along the way to a jump, from 0 to 1. */
  get rise() {
    return this.up ? 1 : Math.max(0, Math.min(1, (this.y - this.last.y) / RISE));
  }
  /** Where the thumb is, from the middle. */
  get lean() {
    return { x: this.last.x - this.x, y: this.last.y - this.y };
  }
  start(x: number, y: number, t = 0) {
    this.end();
    this.x = x;
    this.y = y;
    this.last = { x, y, t };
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
        this.y = y;
      }
    } else {
      // Thumbs swing in an arc, so a slide across is not a slide up, however high it ends.
      if (Math.abs(dx) > Math.abs(dy)) this.y += dy;
      this.y = Math.max(y, this.y - (Math.max(0, Math.min(50, t - last.t)) / 1000) * CREEP);
      if (this.y - y >= RISE) {
        this.up = jumped = true;
        this.top = y;
      }
    }
    this.x = Math.max(x - REACH, Math.min(x + REACH, this.x));
    const far = Math.abs(x - this.x);
    // A little less to stop than to set off, so that nobody stutters on the edge.
    this.dir = far < (this.dir ? DEAD - 3 : DEAD) ? 0 : x < this.x ? -1 : 1;
    const k = Math.max(0, Math.min(1, (far - DEAD) / (FULL - DEAD)));
    this.pace = this.dir ? Math.round((SLOWEST + (100 - SLOWEST) * k) / 5) * 5 : 100;
    return jumped;
  }
  end() {
    this.dir = 0;
    this.pace = 100;
    this.up = false;
  }
}

export class Input {
  packet: InputPacket = { t: 'i', s: Date.now() * 1000, b: 0, v: 100, j: 0, a: 0 };
  set(bits: number, pace = 100) {
    const p = this.packet;
    if (bits === p.b && pace === p.v) return false;
    p.v = pace;
    const pressed = bits & ~p.b;
    if (pressed & BTN.JUMP) p.j = (p.j + 1) & 255;
    if (pressed & BTN.ACTION) p.a = (p.a + 1) & 255;
    p.b = bits;
    return true;
  }
}

/** Where the stick is, how far the thumb leans from its middle, and how close that is to a jump. In the pad's own (turned) pixels. */
export type Thumb = { x: number; y: number; lean: { x: number; y: number }; rise: number } | null;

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
  /** `pace` is how fast to go left or right, in percent. */
  change(bits: number, pace: number): void;
  show(s: Thumb): void;
  /** The thumb slid up far enough to jump. */
  felt(): void;
  /** False where a mouse has nothing to drag. */
  mouse?(): boolean;
  /** On the big screen itself: it is never turned on its side, and keys and mouse are somebody else's. */
  touchOnly?: boolean;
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
  const tall = () => (on.touchOnly ? Math.min(innerWidth, innerHeight) : innerHeight);
  const stick = new Stick();
  /** The finger that walks keeps doing so wherever it wanders, and Action stays down until its own finger lifts. */
  let thumb: number | null = null;
  const fingers = new Set<number>();
  /** The jump from the last slide up, and which way to keep going until it ends if the thumb flew off. */
  let jumping = 0,
    jumpedAt = 0,
    carry = 0,
    carried = 100;
  const update = () => {
    let b = stick.bits || carry;
    const keyed = [...down].some((k) => keys[k] & 3);
    if (jumping || stick.up) b |= BTN.JUMP;
    if (fingers.size) b |= BTN.ACTION;
    for (const k of down) b |= keys[k];
    on.change(b, keyed || !(b & 3) ? 100 : stick.bits ? stick.pace : carried);
  };
  const landed = () => {
    clearTimeout(jumping);
    jumping = carry = 0;
  };
  const jump = (time: number) => {
    // Let go first if the last one is still held, so that it counts as another press.
    landed();
    stick.up = false;
    update();
    stick.up = true;
    jumpedAt = time;
    jumping = window.setTimeout(() => {
      landed();
      update();
    }, JUMP_MS);
  };
  const letGo = () => {
    thumb = null;
    stick.end();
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
    const t = turn(p.clientX, p.clientY, innerWidth, tall());
    if (first && on.live()) {
      const z = zone(p.clientX, p.clientY, innerWidth, tall(), strip.offsetHeight);
      if (z === 'action') fingers.add(id);
      else if (z === 'stick' && thumb === null) {
        thumb = id;
        stick.start(t.u, t.v, time);
      }
    }
    if (id !== thumb) return;
    if (stick.move(t.u, t.v, time)) {
      jump(time);
      on.felt();
    }
    if (stick.dir) carry = 0;
    on.show({ x: stick.x, y: stick.y, lean: stick.lean, rise: stick.rise });
  }
  function lift(id: number, time: number) {
    fingers.delete(id);
    if (id !== thumb) return;
    if (jumping && time - jumpedAt < FLUNG) {
      carry = stick.bits;
      carried = stick.pace;
    }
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
  window.addEventListener('blur', clear);
  document.addEventListener('visibilitychange', clear);
  if (on.touchOnly) return clear;
  pad.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && !e.button && on.live() && on.mouse?.() !== false && zone(e.clientX, e.clientY, innerWidth, innerHeight, strip.offsetHeight) !== 'strip') {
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
      if (pad.hidden || !keys[e.code] || (e.type === 'keydown' && (e.ctrlKey || e.metaKey))) return;
      e.preventDefault();
      if (e.type === 'keydown') down.add(e.code);
      else down.delete(e.code);
      update();
    });
  return clear;
}
/** Finger numbers are never negative. */
const MOUSE = -1;
