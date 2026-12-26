import { BTN, type InputPacket } from '../shared/protocol';

export function hit(x: number, y: number, w: number, h: number, strip: number) {
  const rotated = h > w;
  const u = rotated ? y / h : x / w;
  const v = rotated ? w - x : y;
  if (v < strip) return 0;
  return u < 0.25 ? BTN.LEFT : u < 0.5 ? BTN.RIGHT : u < 0.7 ? BTN.ACTION : BTN.JUMP;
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

export function bind(pad: HTMLElement, strip: HTMLElement, change: (bits: number) => void) {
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
  let touches = 0,
    mouse = 0;
  const update = () => {
    let b = touches | mouse;
    for (const k of down) b |= keys[k];
    change(b);
  };
  const clear = () => {
    down.clear();
    touches = mouse = 0;
    update();
  };
  const map = (p: MouseEvent | Touch) =>
    hit(p.clientX, p.clientY, innerWidth, innerHeight, strip.offsetHeight);
  function touch(e: TouchEvent) {
    touches = 0;
    for (const p of e.touches) touches |= map(p);
    update();
  }
  for (const type of ['touchstart', 'touchmove', 'touchend'] as const)
    pad.addEventListener(type, touch, { passive: true });
  pad.addEventListener('touchcancel', clear);
  pad.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && !e.button && map(e)) {
      pad.setPointerCapture(e.pointerId);
      mouse = map(e);
      update();
    }
  });
  pad.addEventListener('pointermove', (e) => {
    if (e.pointerType === 'mouse' && pad.hasPointerCapture(e.pointerId)) {
      mouse = map(e);
      update();
    }
  });
  pad.addEventListener('lostpointercapture', () => {
    mouse = 0;
    update();
  });
  window.addEventListener('pointerup', (e) => {
    if (mouse && e.pointerType === 'mouse') {
      mouse = 0;
      update();
    }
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
