import { LEVEL_PICKS, type MenuItem, type PadMenu } from '../shared/protocol';

/** How long something that cannot be undone has to be held. The fill in the stylesheet takes as long. */
const HOLD = 900;
/** Thumbs that were still mashing when this came up are not choosing anything. */
const SETTLE = 450;

function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '') {
  const e = document.createElement(tag);
  e.className = cls;
  e.textContent = text;
  return e;
}
function button(item: MenuItem, pick: (id: number) => void, cls = '') {
  const b = el('button', cls);
  const words = el('span', '', item.label);
  if (item.small || item.hold) words[item.hold || cls ? 'append' : 'prepend'](el('small', '', item.small ?? 'hold'));
  b.append(words);
  if (!item.hold) {
    b.onclick = () => pick(item.id);
    return b;
  }
  b.classList.add('hold');
  let timer = 0;
  const stop = () => {
    clearTimeout(timer);
    b.classList.remove('holding');
  };
  b.onpointerdown = () => {
    b.classList.add('holding');
    timer = window.setTimeout(() => {
      stop();
      pick(item.id);
    }, HOLD);
  };
  b.onpointerup = b.onpointercancel = b.onpointerleave = stop;
  return b;
}

/** Held, an arrow keeps going. The timer outlives nothing: lifting anywhere stops it. */
let running = 0;
const halt = () => clearInterval(running);
for (const type of ['pointerup', 'pointercancel', 'blur']) window.addEventListener(type, halt);
function arrow(sign: string, name: string, step: () => void) {
  const b = el('button', 'arrow', sign);
  b.setAttribute('aria-label', name);
  b.onpointerdown = () => {
    halt();
    step();
    const from = performance.now();
    running = window.setInterval(() => {
      if (!b.isConnected || !b.offsetParent) halt();
      else if (performance.now() - from > 400) step();
    }, 110);
  };
  return b;
}
type Levels = Extract<PadMenu, { kind: 'levels' }>;
/** The big screen has the picture. Here are two arrows and a button too big to miss, and a strip for going far. */
function drawLevels(box: HTMLElement, menu: Levels, pick: (id: number) => void) {
  // Built once per visit: replacing a button under a thumb would let go of it.
  if (!box.querySelector('.strip')) {
    const top = el('div', 'turn'),
      strip = el('div', 'strip'),
      go = el('button', 'go');
    go.append(el('small', '', 'Play'), el('span'));
    go.onclick = () => pick(LEVEL_PICKS.go);
    top.append(arrow('‹', 'Level before', () => pick(LEVEL_PICKS.back)), go, arrow('›', 'Level after', () => pick(LEVEL_PICKS.on)));
    for (const l of menu.levels) {
      const b = el('button'),
        n = el('em', '', l.cleared ? '✓' : String(l.id + 1));
      n.style.background = l.color;
      b.dataset.id = String(l.id);
      b.append(n, el('span', '', l.name));
      b.onclick = () => pick(l.id);
      strip.append(b);
    }
    const all = el('div', 'browse');
    all.append(top, strip);
    box.replaceChildren(all);
  }
  const real = menu.levels.some((l) => l.id === menu.at.id);
  box.querySelector('.go span')!.textContent = menu.at.label;
  box.querySelector<HTMLElement>('.go small')!.hidden = !real;
  for (const b of box.querySelectorAll<HTMLElement>('.strip button')) {
    const on = b.dataset.id === String(menu.at.id);
    b.classList.toggle('on', on);
    // Not scrollIntoView, which moves the page as well.
    const strip = b.parentElement!;
    if (on) strip.scrollLeft = b.offsetLeft - (strip.clientWidth - b.offsetWidth) / 2;
  }
}

let shown = -1;
/** Draws a menu from the big screen. `id` says which one, so that one that only changed a number keeps its place. */
export function drawMenu(box: HTMLElement, id: number, menu: Exclude<PadMenu, { kind: 'extra' }>, choose: (id: number) => void) {
  const fresh = id !== shown;
  if (fresh) {
    shown = id;
    halt();
    box.replaceChildren();
    box.dataset.since = String(performance.now());
  }
  const pick = (n: number) => {
    if (performance.now() - Number(box.dataset.since) > SETTLE) choose(n);
  };
  if (menu.kind === 'choices') {
    box.replaceChildren(button(menu.main, pick, 'go'));
    if (menu.text) box.prepend(el('p', '', menu.text));
    if (!menu.rows.length) return;
    const side = el('div', 'rows');
    for (const r of menu.rows) {
      const row = el('div');
      row.append(...r.map((i) => button(i, pick)));
      side.append(row);
    }
    box.append(side);
    return;
  }
  drawLevels(box, menu, pick);
}
