import { BTN, type InputPacket } from '../shared/protocol';

/** Phones held upright show the pad turned on its side, so touches are turned to match. */
export function turn(x: number, y: number, w: number, h: number) {
  return h > w ? { u: y, v: w - x, w: h, h: w } : { u: x, v: y, w, h };
}
export type Zone = 'strip' | 'stick' | 'action' | 'jump';
/** What a finger landing here is for. The whole left half is the stick; you never have to look for it. */
export function zone(x: number, y: number, w: number, h: number, strip: number): Zone {
  const p = turn(x, y, w, h);
  if (p.v < strip) return 'strip';
  const at = p.u / p.w;
  return at < 0.5 ? 'stick' : at < 0.71 ? 'action' : 'jump';
}

/**
 * A stick that appears under the thumb. Its middle is wherever the finger came down, and it gets
 * dragged along when the finger goes past the rim, so turning round is always instant.
 */
export class Stick {
  x = 0;
  /** How far the thumb is from the middle, -1 to 1. */
  tilt = 0;
  bits = 0;
  constructor(readonly radius = 52, private dead = 0.24) {}
  start(x: number) {
    this.x = x;
    this.tilt = this.bits = 0;
  }
  move(x: number) {
    this.x = Math.max(x - this.radius, Math.min(x + this.radius, this.x));
    this.tilt = (x - this.x) / this.radius;
    // Letting go takes a little more than starting, so it does not flicker at the edge.
    const edge = this.bits ? this.dead * 0.7 : this.dead;
    this.bits = this.tilt < -edge ? BTN.LEFT : this.tilt > edge ? BTN.RIGHT : 0;
  }
  end() {
    this.tilt = this.bits = 0;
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
export type StickView = { x: number; y: number; dx: number } | null;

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
  /** The finger on the stick keeps it wherever it wanders; the others press what they are over. */
  let thumb: number | null = null,
    anchor = 0;
  const fingers = new Map<number, number>();
  const update = () => {
    let b = stick.bits;
    for (const bit of fingers.values()) b |= bit;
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
  const press = (z: Zone) => (z === 'jump' ? BTN.JUMP : z === 'action' ? BTN.ACTION : 0);
  function at(id: number, p: { clientX: number; clientY: number }, first: boolean) {
    const z = zone(p.clientX, p.clientY, innerWidth, innerHeight, strip.offsetHeight);
    const t = turn(p.clientX, p.clientY, innerWidth, innerHeight);
    if (first && z === 'stick' && thumb === null) {
      thumb = id;
      anchor = t.v;
      stick.start(t.u);
    }
    if (id === thumb) {
      stick.move(t.u);
      show({ x: stick.x, y: anchor, dx: stick.tilt * stick.radius });
    } else if (first ? z !== 'strip' && z !== 'stick' : fingers.has(id)) fingers.set(id, press(z));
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
