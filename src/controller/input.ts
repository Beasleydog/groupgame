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
 * Running by nudging, jumping by flicking up. It goes by which way the thumb last moved, never by where it is, so there is no middle to find:
 * land anywhere, nudge right to run right, nudge back to turn round, lift to stop.
 */
export class Flick {
  x = 0;
  y = 0;
  dir: -1 | 0 | 1 = 0;
  up = false;
  /** The furthest the thumb got this way. Coming back from here by a nudge is turning round. */
  private mark = { x: 0, y: 0 };
  private top = 0;
  private recent: { x: number; y: number; t: number }[] = [];
  constructor(private nudge = 12) {}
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
  /** False while a menu covers the pad. Keys still count, touches do not. */
  live(): boolean;
  change(bits: number): void;
  show(s: StickView): void;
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
  const flick = new Flick();
  /** The finger that walks keeps doing so wherever it wanders, and Action stays down until its own finger lifts. */
  let thumb: number | null = null;
  const fingers = new Set<number>();
  const update = () => {
    let b = flick.bits;
    if (fingers.size) b |= BTN.ACTION;
    for (const k of down) b |= keys[k];
    on.change(b);
  };
  const letGo = () => {
    thumb = null;
    flick.end();
    on.show(null);
  };
  const clear = () => {
    down.clear();
    fingers.clear();
    letGo();
    update();
  };
  function at(id: number, p: { clientX: number; clientY: number }, first: boolean, time: number) {
    const t = turn(p.clientX, p.clientY, innerWidth, innerHeight);
    if (first && on.live()) {
      const z = zone(p.clientX, p.clientY, innerWidth, innerHeight, strip.offsetHeight);
      if (z === 'action') fingers.add(id);
      else if (z === 'stick' && thumb === null) {
        thumb = id;
        flick.start(t.u, t.v, time);
      }
    }
    if (id !== thumb) return;
    flick.move(t.u, t.v, time);
    on.show({ x: t.u, y: t.v, dx: flick.dir * 26, dy: flick.up ? -26 : 0 });
  }
  function lift(id: number) {
    fingers.delete(id);
    if (id === thumb) letGo();
  }
  pad.addEventListener('touchstart', (e) => { for (const p of e.changedTouches) at(p.identifier, p, true, e.timeStamp); update(); }, { passive: true });
  pad.addEventListener('touchmove', (e) => { for (const p of e.changedTouches) at(p.identifier, p, false, e.timeStamp); update(); }, { passive: true });
  pad.addEventListener('touchend', (e) => {
    for (const p of e.changedTouches) lift(p.identifier);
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
