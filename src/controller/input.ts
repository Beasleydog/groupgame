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

export function bind(pad: HTMLElement, strip: HTMLElement, change: (bits: number) => void, show: (s: StickView) => void = () => {}) {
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
  const stick = new Stick();
  /** The finger on the stick keeps it wherever it wanders, and so does one on the button. */
  let thumb: number | null = null;
  const fingers = new Set<number>();
  const update = () => {
    let b = stick.bits;
    if (fingers.size) b |= BTN.ACTION;
    for (const k of down) b |= keys[k];
    change(b);
  };
  const clear = () => {
    down.clear();
    fingers.clear();
    thumb = null;
    stick.end();
    show(null);
    update();
  };
  function at(id: number, p: { clientX: number; clientY: number }, first: boolean) {
    const z = zone(p.clientX, p.clientY, innerWidth, innerHeight, strip.offsetHeight);
    const t = turn(p.clientX, p.clientY, innerWidth, innerHeight);
    if (first && z === 'stick' && thumb === null) {
      thumb = id;
      stick.start(t.u, t.v);
    }
    if (id === thumb) {
      stick.move(t.u, t.v);
      show({ x: stick.x, y: stick.y, dx: stick.tilt * stick.radius, dy: stick.rise * stick.radius });
    } else if (first && z === 'action') fingers.add(id);
  }
  function lift(id: number) {
    fingers.delete(id);
    if (id === thumb) {
      thumb = null;
      stick.end();
      show(null);
    }
  }
  pad.addEventListener('touchstart', (e) => { for (const p of e.changedTouches) at(p.identifier, p, true); update(); }, { passive: true });
  pad.addEventListener('touchmove', (e) => { for (const p of e.changedTouches) at(p.identifier, p, false); update(); }, { passive: true });
  pad.addEventListener('touchend', (e) => {
    for (const p of e.changedTouches) lift(p.identifier);
    // A finger the browser forgot to tell us about must not keep running.
    if (!e.touches.length) { fingers.clear(); if (thumb !== null && thumb !== MOUSE) lift(thumb); }
    update();
  }, { passive: true });
  pad.addEventListener('touchcancel', clear);
  pad.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && !e.button && zone(e.clientX, e.clientY, innerWidth, innerHeight, strip.offsetHeight) !== 'strip') {
      pad.setPointerCapture(e.pointerId);
      at(MOUSE, e, true);
      update();
    }
  });
  pad.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && pad.hasPointerCapture(e.pointerId)) {
      at(MOUSE, e, false);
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
