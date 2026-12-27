import type { MenuItem, PadMenu } from '../shared/protocol';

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

/** Which act somebody was looking at, for as long as the list is up. */
let act = -1;
let shown = -1;
/** Draws a menu from the big screen. `id` says which one, so that one that only changed a number keeps its place. */
export function drawMenu(box: HTMLElement, id: number, menu: Exclude<PadMenu, { kind: 'extra' }>, choose: (id: number) => void) {
  const fresh = id !== shown;
  if (fresh) {
    shown = id;
    act = -1;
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
  if (act < 0) act = menu.at;
  const tabs = el('div', 'acts'),
    grid = el('div', 'grid');
  menu.acts.forEach((a, i) => {
    const b = el('button', i === act ? 'on' : '', a.name);
    b.append(el('small', '', a.levels.filter((l) => l.cleared).length + '/' + a.levels.length));
    b.onclick = () => {
      act = i;
      drawMenu(box, id, menu, choose);
    };
    tabs.append(b);
  });
  for (const l of menu.acts[act].levels) {
    const b = el('button'),
      n = el('em', '', l.cleared ? '✓' : String(l.id + 1));
    n.style.background = l.color;
    b.append(n, el('span', '', l.name ?? '???'));
    b.disabled = l.name === null;
    b.onclick = () => pick(l.id);
    grid.append(b);
  }
  box.replaceChildren(tabs, grid);
}
