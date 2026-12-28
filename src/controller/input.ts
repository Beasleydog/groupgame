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

/** A flick is this far up, this quickly. Thumbs creep upwards by themselves while they run, but slower. */
const RISE = 14, WITHIN = 130;
/** Turning round takes a bigger nudge than setting off, and a thumb that only eases back (px a second) never gets there. */
const TURN = 18, EASE = 30;
/** After a flick the thumb comes back to where it was. For this long, that is not turning round. */
const SETTLE = 320;
/**
 * Running by nudging and jumping by flicking up. It goes by how the thumb last moved, never by where it is, so there is no
 * middle to find: land anywhere, nudge right to run right, nudge back to turn round, lift to stop.
 */
export class Flick {
  dir: -1 | 0 | 1 = 0;
  /** The furthest the thumb got this way. Coming back from here by a nudge is turning round. */
  private mark = { x: 0, y: 0 };
  private recent: { x: number; y: number; t: number }[] = [];
  /** The top of the flick that is still going on, so that one long push is one jump. */
  private top: { y: number; t: number } | null = null;
  /** Where the last flick set off from, until the thumb has had time to come back there. */
  private home: { x: number; until: number } | null = null;
  constructor(private nudge = 12) {}
  get bits() {
    return this.dir < 0 ? BTN.LEFT : this.dir > 0 ? BTN.RIGHT : 0;
  }
  start(x: number, y: number, t = 0) {
    this.dir = 0;
    this.top = this.home = null;
    this.mark = { x, y };
    this.recent = [{ x, y, t }];
  }
  /** True when this is what makes it a flick. */
  move(x: number, y: number, t = 0) {
    const last = this.recent.at(-1)!;
    this.recent = this.recent.filter((p) => t - p.t < WITHIN);
    // A thumb that keeps still says nothing, so the last place it was counts as just now.
    if (!this.recent.length) this.recent = [{ ...last, t: t - 16 }];
    this.recent.push({ x, y, t });
    if (this.top) {
      if (y < this.top.y && t - this.top.t < 70) {
        // Going on up. Slanting on the way is not turning round.
        this.top = { y, t };
        this.mark = { x, y };
        if (this.home) this.home.until = t + SETTLE;
        return false;
      }
      // Over once it stops rising or comes back a little, wherever that is.
      if (y - this.top.y > 4 || t - this.top.t >= 70) {
        this.top = null;
        this.recent = [{ ...last, t: t - 16 }, { x, y, t }];
      }
    }
    const m = this.mark;
    if (this.home && t > this.home.until) this.home = null;
    if (this.dir) {
      // Easing back towards the middle, or coming back from a flick.
      const back = (last.x - x) * this.dir;
      if (back > 0) m.x -= this.dir * Math.min((m.x - x) * this.dir, ((t - last.t) / 1000) * EASE);
      if (this.home && (m.x - this.home.x) * this.dir > 0) m.x = this.home.x;
    }
    const dx = x - m.x,
      enough = this.dir ? TURN : this.nudge;
    // An old height says nothing about which way it is going now.
    m.y = Math.max(y - 30, Math.min(y + 30, m.y));
    if (this.dir && Math.sign(dx) === this.dir) { if (!this.home) this.mark = { x, y }; }
    // Mostly sideways, so that pushing up at a slant does not turn anybody round.
    else if (Math.abs(dx) > enough && Math.abs(dx) > Math.abs(y - m.y) * 0.7) {
      this.dir = dx < 0 ? -1 : 1;
      this.mark = { x, y };
    }
    if (this.top) return false;
    const r = this.recent,
      low = r.reduce((a, p, i) => (p.y > r[a].y ? i : a), 0),
      rise = r[low].y - y;
    // All of the way sideways, there and back: turning round in an arc ends higher up in the same place.
    let across = 0;
    for (let i = low + 1; i < r.length; i++) across += Math.abs(r[i].x - r[i - 1].x);
    if (rise < RISE || rise < across * 0.9) return false;
    this.top = { y, t };
    this.mark = { x, y };
    this.home = { x: r[low].x, until: t + SETTLE };
    return true;
  }
  end() {
    this.dir = 0;
    this.top = null;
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

/** Where the thumb is, in the pad's own (turned) pixels. */
export type Thumb = { x: number; y: number } | null;

/**
 * How long a flick holds jump. Letting go early makes a smaller hop, and a flick is over long before the top of a jump, so
 * every flick is a whole one.
 */
const JUMP_MS = 300;
/** Lifting this soon after a flick is part of the flick, and does not stop anybody running in mid air. */
const FLUNG = 160;

export interface Hooks {
  /** False while a menu covers the pad. Keys still count, touches do not. */
  live(): boolean;
  change(bits: number): void;
  show(s: Thumb): void;
  /** A flick was caught. */
  flicked(): void;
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
  /** The jump from the last flick, and which way to keep going until it ends if the thumb flew off. */
  let jumping = 0,
    jumpedAt = 0,
    carry = 0;
  const update = () => {
    let b = flick.bits || carry;
    if (jumping) b |= BTN.JUMP;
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
    update();
    jumpedAt = time;
    jumping = window.setTimeout(() => {
      landed();
      update();
    }, JUMP_MS);
    on.flicked();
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
        flick.start(t.u, t.v, time);
      }
    }
    if (id !== thumb) return;
    if (flick.move(t.u, t.v, time)) jump(time);
    if (flick.dir) carry = 0;
    on.show({ x: t.u, y: t.v });
  }
  function lift(id: number, time: number) {
    fingers.delete(id);
    if (id !== thumb) return;
    if (jumping && time - jumpedAt < FLUNG) carry = flick.bits;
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
