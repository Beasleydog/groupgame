import '@fontsource/darumadrop-one/latin-400.css';
import '@fontsource/m-plus-rounded-1c/latin-800.css';
import './style.css';
import { CODE_ALPHABET, CODE_LENGTH, MAX_NAME } from '../shared/protocol';
import { bind } from './input';
import { connect } from './link';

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
const buttons = [get('left'), get('right'), get('jump'), get('action')];
const clear = bind(pad, document.querySelector('header')!, (bits) => {
  link?.change(bits);
  buttons.forEach((el, i) => el.classList.toggle('down', !!(bits & (1 << i))));
});
document.querySelectorAll('header button').forEach((el, id) => {
  el.addEventListener('click', () => link?.relay(id === 4 ? { t: 'menu' } : { t: 'emote', id }));
});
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
  note.textContent = online ? line : 'Reconnecting…';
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
  join.disabled = true;
  join.textContent = 'Joining…';
  const name = player.value.trim() || 'Player';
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
        line = m.note || phases[m.phase];
        showNote();
      } else if (m.t === 'buzz') navigator.vibrate?.(m.ms);
    },
  });
}
player.maxLength = MAX_NAME;
player.value = localStorage.getItem('name') ?? '';
code.value = location.pathname.slice(1).toUpperCase();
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
