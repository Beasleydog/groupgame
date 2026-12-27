import type { MenuItem, PadMenu } from '../shared/protocol';
import type { Mode } from './input';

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
  box.className = '';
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

export const MODES: { id: Mode; name: string; how: string; art: string }[] = [
  { id: 'slide', name: 'Slide', how: 'Nudge your thumb to run, anywhere on the left. Lift to stop.', art: '<path d="M16 24h28m-20-7-8 7 8 7m12-14 8 7-8 7"/><rect x="66" y="5" width="48" height="14" rx="4"/><rect class="fill" x="66" y="23" width="48" height="20" rx="4"/>' },
  { id: 'flick', name: 'Flick', how: 'Nudge to run, flick up to jump. The whole right is Action.', art: '<path d="M16 32h28m-7-6 7 6-7 6M30 25V8m-7 7 7-7 7 7"/><rect class="fill" x="66" y="5" width="48" height="38" rx="6"/>' },
  { id: 'buttons', name: 'Buttons', how: 'Four big buttons that shift to meet your thumbs.', art: '<rect x="6" y="5" width="23" height="38" rx="4"/><rect x="33" y="5" width="23" height="38" rx="4"/><path d="m20 18-6 6 6 6m22-12 6 6-6 6"/><rect x="66" y="5" width="48" height="14" rx="4"/><rect class="fill" x="66" y="23" width="48" height="20" rx="4"/>' },
  { id: 'tilt', name: 'Tilt', how: 'Tip the phone to run. Left thumb jumps, right one acts.', art: '<g transform="rotate(12 60 24)"><rect x="24" y="8" width="72" height="32" rx="6"/><path class="fill" d="M60 8h30a6 6 0 0 1 6 6v20a6 6 0 0 1-6 6H60z"/></g><path d="M112 12c5 8 5 16 0 24m-5-5 5 6 6-4"/>' },
  { id: 'stick', name: 'Joystick', how: 'The old one. Push up to jump.', art: '<circle cx="31" cy="24" r="19"/><circle class="fill" cx="31" cy="24" r="8"/><rect class="fill" x="66" y="5" width="48" height="38" rx="6"/>' },
];
export function drawModes(box: HTMLElement, now: Mode, can: (m: Mode) => boolean, choose: (m: Mode) => void) {
  box.className = 'modes';
  box.replaceChildren(
    ...MODES.filter((m) => can(m.id)).map((m) => {
      const b = el('button', m.id === now ? 'on' : '');
      b.innerHTML = '<svg viewBox="0 0 122 48" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round">' + m.art + '</svg>';
      b.append(el('b', '', m.name), el('small', '', m.how));
      b.onclick = () => choose(m.id);
      return b;
    }),
  );
}
