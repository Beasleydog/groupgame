import '@fontsource/darumadrop-one/latin-400.css';
import '@fontsource/m-plus-rounded-1c/latin-800.css';
import './style.css';
import { CODE_ALPHABET, CODE_LENGTH, MAX_NAME, type PadMenu } from '../shared/protocol';
import { bind, REACH } from './input';
import { drawMenu } from './panel';
import { haptics } from './haptic';
import { connect } from './link';
import { REACTIONS } from '../game/core/reactions';
import { face } from '../game/core/faces';
import { Gfx } from '../game/core/gfx';

const get = (id: string) => document.getElementById(id)!;
const home = get('home'),
  pad = get('pad'),
  badge = get('badge'),
  note = get('note');
const code = get('code') as HTMLInputElement,
  player = get('name') as HTMLInputElement;
const join = get('join') as HTMLButtonElement;
const form = document.querySelector('form')!;
let link: ReturnType<typeof connect> | undefined;
let line = '',
  online = false;
const stick = get('stick'),
  knob = get('knob'),
  hop = get('hop'),
  secret = get('secret');
const panel = get('panel'),
  buttons = document.querySelector<HTMLElement>('.buttons')!;
/** What the big screen is asking. */
let asked: { id: number; menu: PadMenu | null } = { id: 0, menu: null };
const tick = haptics(buttons);
let held = 0;
const clear = bind(pad, document.querySelector('header')!, {
  live: () => !!panel.hidden,
  change(bits, pace) {
    if (bits & ~held & 8) tick();
    held = bits;
    link?.change(bits, pace);
    if (trying()) say(['Left', 'Right', 'Jump', 'Action'].filter((_, i) => bits & (1 << i)).join(' + ') + (bits & 3 && pace < 100 ? ` ${pace}%` : ''));
    get('action').classList.toggle('down', !!(bits & 8));
    stick.dataset.go = [bits & 1 && 'left', bits & 2 && 'right', bits & 4 && 'up'].filter(Boolean).join(' ');
  },
  // Also felt, where there is anything to feel it with, because nobody is looking.
  felt: () => tick(),
  show(s) {
    stick.classList.toggle('held', !!s);
    stick.style.translate = s ? `${s.x}px ${s.y}px` : '';
    // No further than the rim.
    const k = s ? Math.min(1, REACH / (Math.hypot(s.lean.x, s.lean.y) || 1)) : 0;
    knob.style.translate = s ? `${s.lean.x * k}px ${s.lean.y * k}px` : '';
    // Fades in above the stick as the thumb slides up, and is solid once that is a jump.
    hop.style.opacity = s ? `${s.rise}` : '';
  },
});
/** Shows the pad, or a menu in its place. */
function layout() {
  const menu = asked.menu?.kind === 'extra' ? null : asked.menu;
  if (menu && panel.hidden) clear();
  panel.hidden = !menu;
  buttons.hidden = !!menu;
  if (menu) drawMenu(panel, asked.id, menu, (id) => link?.relay({ t: 'pick', menu: asked.id, id }));
  if (!trying()) {
    const back = menu?.kind === 'levels';
    get('menu').textContent = back ? '←' : '☰';
    get('menu').setAttribute('aria-label', back ? 'Back to the lobby' : 'Menu');
  }
  showNote();
}
const faces = get('faces');
REACTIONS.forEach((r, id) => {
  const button = document.createElement('button');
  button.setAttribute('aria-label', r.label);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 128;
  const c = canvas.getContext('2d')!;
  c.scale(3, 3);
  face(new Gfx(c, {} as never, 0), id, 64 / 3, 64 / 3, 19, 0.06);
  button.append(canvas);
  button.onclick = () => (trying() ? say(r.label) : link?.relay({ t: 'emote', id }));
  faces.append(button);
});
get('menu').onclick = () => (trying() ? (location.hash = '') : link?.relay({ t: 'menu' }));
/** The pad on its own, with no game behind it: #controller. A hash, so the back button leaves it too. */
function trying() {
  return !link && location.hash === '#controller';
}
function say(what: string) {
  line = what || 'Just trying it out';
  showNote();
}
function practise() {
  if (link) return;
  const on = trying();
  if (!on) clear();
  home.hidden = on;
  pad.hidden = !on;
  document.body.classList.toggle('playing', on);
  get('menu').textContent = on ? '✕' : '☰';
  get('menu').setAttribute('aria-label', on ? 'Leave' : 'Menu');
  if (!on) return;
  badge.querySelector('b')!.textContent = player.value.trim() || 'You';
  online = true;
  say('');
  void wake();
}
addEventListener('hashchange', practise);
async function wake() {
  if (!document.hidden && !pad.hidden) {
    try {
      await navigator.wakeLock?.request('screen');
    } catch {
      /* optional */
    }
  }
}
document.addEventListener('visibilitychange', wake);
if (/Android/i.test(navigator.userAgent)) {
  document.addEventListener(
    'click',
    () => document.documentElement.requestFullscreen?.().catch(() => {}),
    { once: true },
  );
}
pad.oncontextmenu = (e) => e.preventDefault();
function tint(color: string) {
  const ctx = document.createElement('canvas').getContext('2d')!;
  ctx.fillStyle = '#ffc531';
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
  pad.style.setProperty('--player', `rgb(${r},${g},${b})`);
  pad.style.setProperty('--text', r * 0.299 + g * 0.587 + b * 0.114 > 145 ? 'var(--ink)' : 'white');
}
function showNote() {
  const menu = asked.menu;
  note.classList.toggle('title', !!menu && menu.kind !== 'extra');
  if (!online) note.textContent = 'Reconnecting…';
  else if (menu?.kind === 'extra') {
    // Kept if it is there already, so that a tap is never on something being swapped out.
    if (note.firstElementChild?.textContent !== menu.item.label) {
      const b = document.createElement('button');
      b.textContent = menu.item.label;
      b.onclick = () => asked.menu?.kind === 'extra' && link?.relay({ t: 'pick', menu: asked.id, id: asked.menu.item.id });
      note.replaceChildren(b);
    }
  } else note.textContent = menu ? menu.title : line;
  badge.classList.toggle('online', online);
}
const phases = {
  lobby: 'Waiting for players',
  menu: 'Choose a level',
  play: 'Go!',
  dead: 'Try again!',
  done: 'Well played!',
  wait: 'Hang tight!',
};
function start() {
  const room = code.value.toUpperCase();
  if (room.length !== CODE_LENGTH || [...room].some((c) => !CODE_ALPHABET.includes(c))) {
    get('error').textContent = 'Enter the four letters on the host screen.';
    code.focus();
    return;
  }
  const name = player.value.trim();
  if (!name) {
    get('error').textContent = 'What do we call you? It goes on the big screen.';
    player.focus();
    return;
  }
  join.disabled = true;
  join.textContent = 'Joining…';
  localStorage.setItem('name', name);
  badge.querySelector('b')!.textContent = name;
  link = connect(room, name, {
    joined() {
      history.replaceState(null, '', '/' + room);
      home.hidden = true;
      pad.hidden = false;
      document.body.classList.add('playing');
      void wake();
    },
    failed(reason) {
      clear();
      asked = { id: 0, menu: null };
      layout();
      home.hidden = false;
      pad.hidden = true;
      document.body.classList.remove('playing');
      join.disabled = false;
      join.textContent = 'Join game';
      get('error').textContent = reason;
    },
    status(value) {
      online = value;
      showNote();
    },
    message(m) {
      if (m.t === 'you') {
        tint(m.color);
        badge.querySelector('b')!.textContent = m.name;
      } else if (m.t === 'state') {
        get('action').classList.toggle('off', m.action === null);
        get('action').firstElementChild!.textContent = m.action ?? 'Action';
        if (secret.lastElementChild!.textContent !== (m.secret ?? '')) {
          secret.lastElementChild!.textContent = m.secret ?? '';
          if (m.secret) navigator.vibrate?.(60);
        }
        secret.hidden = !m.secret;
        pad.dataset.team = m.team === undefined ? '' : ['sun', 'moon'][m.team];
        get('team').textContent = m.team === undefined ? '' : ['☀', '☾'][m.team];
        line = m.note || phases[m.phase];
        showNote();
      } else if (m.t === 'menu') {
        asked = m;
        layout();
      } else if (m.t === 'buzz') navigator.vibrate?.(m.ms);
    },
  });
}
player.maxLength = MAX_NAME;
player.value = localStorage.getItem('name') ?? '';
code.value = location.pathname.slice(1).toUpperCase();
// Arrived by scanning the code: the only thing left to say is who you are.
if (code.value.length === CODE_LENGTH) {
  document.body.classList.add('invited');
  if (!player.value) player.focus();
}
player.oninput = () => (get('error').textContent = '');
code.oninput = () => {
  code.value = code.value.toUpperCase();
  get('error').textContent = '';
};
code.onkeydown = (e) => {
  if (e.key === 'Enter' && !player.value) {
    e.preventDefault();
    player.focus();
  }
};
form.onsubmit = (e) => {
  e.preventDefault();
  if (!join.disabled) start();
};
if (sessionStorage.getItem('seat:' + code.value)) start();
else practise();
