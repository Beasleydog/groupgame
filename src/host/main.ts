import '@fontsource/darumadrop-one/latin-400.css';
import '@fontsource/m-plus-rounded-1c/latin-800.css';
import './style.css';
import QRCode from 'qrcode';
import { World } from '../game/core/world';
import { NO_INPUT, dirOf } from '../game/core/input';
import { ACTS, LEVELS, lobby } from '../game/levels';
import { POWERS } from '../game/core/powers';
import { abilities } from '../game/abilities';
import { BotCrew } from '../game/bots/bot';
import { HumanCrew } from '../game/bots/human';
import { SOLVERS } from '../game/bots/solvers';
import { Net } from './net';
import { Keyboard } from './input/keyboard';
import { Namer } from './namer';
import { Touch } from './input/touch';
import { Gamepads } from './input/gamepads';
import { Share, compose } from './share';
import { Recorder, type Scene } from './feed';
import { Audio } from './audio';
import { skipper, step } from './skip';
import { Save } from './save';
import { Prize } from './prize';
import { PRIZES, wear } from './wardrobe';
import { resume } from '../game/core/resume';
import { Renderer, color } from './renderer';
import type { PlayerSource, SourceEvents } from './source';
import { LEVEL_PICKS, type PadMenu } from '../shared/protocol';
import { mix } from '../game/core/gfx';

/** Made by tests/pictures.ts. */
const pictures = import.meta.glob<string>('./pictures/*.webp', { eager: true, query: '?url', import: 'default' });

const ui = document.querySelector<HTMLElement>('#ui')!;
const view = new Renderer(document.querySelector('canvas')!);
const options = new URLSearchParams(location.search);
/** ?watch: seven bots play whatever level is picked, and nobody joins. */
const watch = options.has('watch');
if (watch && !options.get('bots')) options.set('bots', '');
let speed = Math.min(20, Math.max(0.1, Number(options.get('speed')) || 1));
const escapeText = (s: string) =>
  s.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
const fmt = (t: number) => {
  const cs = Math.round(t * 100);
  return Math.floor(cs / 6000) + ':' + ((cs % 6000) / 100).toFixed(2).padStart(5, '0');
};
const all: PlayerSource[] = [];
let team: PlayerSource[] = [];
let world = new World(lobby, 1),
  crew: BotCrew | undefined;
type Screen = 'lobby' | 'select' | 'play' | 'pause' | 'lost' | 'prize' | 'results';
let screen: Screen = 'lobby',
  previous: Screen = 'play',
  cursor = 0,
  index = 0;
let code = '····',
  url = location.origin,
  qr = '',
  online = false;
let copy = false,
  drive = 0,
  serial = 0,
  /** Counts screens, so a late tap on a phone cannot choose from the wrong one. */
  visit = 0,
  buttons: string[] = [],
  lastDir = 0,
  /** Ticks the stick has been held over in a menu. */
  held = 0;
let prize: Prize | undefined,
  /** What bots have on. Not worth saving. */
  costumes = new Map<string, string[]>();
let banner = '',
  until = 0;
const save = new Save(),
  audio = new Audio();
audio.setVolume(save.settings.volume);
audio.music(save.settings.music);
// Every time, not just the first: some keys do not count, and a computer that slept goes quiet again.
for (const event of ['keydown', 'pointerdown'])
  window.addEventListener(event, () => audio.unlock(), { capture: true });
// Allowed straight away when this page was opened from the front page.
audio.unlock();
const mute = document.createElement('button');
mute.id = 'mute';
mute.textContent = 'Click here for sound';
document.body.append(mute);
setInterval(() => (mute.hidden = !audio.muted || save.settings.volume === 0), 400);
let best = false,
  told = '';
/** ?bots=people: bots that fumble and mess about, instead of ones that know what they are doing. */
const people = options.get('bots') === 'people';
const practice = () => options.has('bots') || team.some(dummy);
/** Every level `by` can pick, in order: what the group has got to, or all of them for the skipper. The rest are not even hinted at. */
const reached = (by?: PlayerSource) => LEVELS.map((_, i) => i).filter((i) => skipper(by) || playable(i));
/** The levels on the big screen. */
const shown = () => reached(all.find(skipper));
function playable(i: number) {
  if (watch) return true;
  const ids = LEVELS.map((d) => d.id);
  const cleared = (id: string) => save.level(id).cleared;
  return cleared(ids[i]) || ids.slice(0, i).filter((id) => !cleared(id)).length < 2;
}
const dummy = (s: PlayerSource) => s.id.startsWith('dummy:');
function addDummy() {
  const n = ++serial;
  all.push({
    id: 'dummy:' + n,
    label: (options.has('bots') ? 'Bot ' : 'Pal ') + n,
    kind: 'keyboard',
    connected: true,
    read: () => NO_INPUT,
    send() {},
    drop() {},
  });
}
/** Which of the seven gets each level's prize, when bots play the whole game. */
const lucky = (level: number, n: number) => (level * 5 + ((level * level) % 3) + 2) % n;
const outfitOf = (s: PlayerSource) => (dummy(s) ? (costumes.get(s.id) ?? []) : save.outfit(s.label));
const dressUp = () => (view.outfits = team.map(outfitOf));
/** Bots start from nothing every time. */
const botTolls = new Map<string, number>();
const tally = () => (view.tolls = team.map((s) => (dummy(s) ? (botTolls.get(s.id) ?? 0) : save.toll(s.label))));
const names = () => team.map((s) => s.label);
const deaths = () => world.stats.reduce((n, s) => n + s.deaths, 0);
function tell() {
  all.forEach((s, i) => {
    const slot = team.indexOf(s),
      waiting = slot < 0 && screen !== 'select';
    const active = screen === 'lobby' || screen === 'play',
      grab = screen === 'prize' && !waiting;
    const hero = world.controls.indexOf(slot);
    s.send({
      t: 'you',
      name: s.label,
      slot: Math.max(0, hero < 0 ? i : hero),
      color: color(hero < 0 ? i : hero),
    });
    s.send({
      t: 'state',
      phase: waiting
        ? 'wait'
        : grab
          ? 'play'
        : screen === 'results'
          ? 'done'
          : !active
            ? 'menu'
            : screen === 'lobby'
              ? 'lobby'
              : world.phase === 'dying'
                ? 'dead'
                : 'play',
      action: grab ? (prize!.open ? 'GRAB IT' : null) : active && !waiting ? (world.caller === hero ? 'ACTION' : world.players[hero]?.power ? POWERS[world.players[hero].power!].label : abilities[world.def.ability].label) : null,
      note: waiting
        ? screen === 'play'
          ? 'You are in at the next flag'
          : 'Joining next level'
        : grab
          ? prize!.item.name
        : screen === 'lost'
          ? 'Waiting for a player'
          : !active
            ? 'Jump to choose'
            : screen === 'lobby'
              ? 'Meet at the door'
              : world.def.name,
      secret: active && !waiting && hero >= 0 ? world.secrets.get(hero) : undefined,
      team: active && !waiting && hero >= 0 && world.def.teams ? world.players[hero]?.team : undefined,
    });
  });
  offer();
}
/** The same choices as on the big screen, for thumbs. Ids are what `choose` takes, but for quieter. */
const QUIETER = 7;
function phoneMenu(s: PlayerSource): PadMenu | null {
  const settings = save.settings;
  if (screen === 'lobby') return { kind: 'extra', item: { id: 0, label: 'Pick a level' } };
  if (screen === 'select') {
    const levels = reached(s).map((id) => ({ id, name: LEVELS[id].name, color: LEVELS[id].theme.sky, cleared: save.level(LEVELS[id].id).cleared }));
    return { kind: 'levels', title: 'Pick a level', at: { id: cursor, label: LEVELS[cursor]?.name ?? 'Back to lobby' }, levels };
  }
  if (screen === 'pause') {
    const volume = 'Volume ' + Math.round(settings.volume * 100) + '%';
    return {
      kind: 'choices',
      title: 'Paused',
      main: { id: 0, label: 'Resume' },
      rows: [
        [{ id: 1, label: 'Back to checkpoint' }],
        [{ id: 2, label: 'Restart level', hold: true }, { id: 3, label: 'Level select', hold: true }],
        [
          { id: 4, label: settings.mode, small: 'Deaths' },
          { id: QUIETER, label: '−', small: volume },
          { id: 5, label: '+', small: volume },
          { id: 6, label: settings.music ? 'On' : 'Off', small: 'Music' },
        ],
      ],
    };
  }
  if (screen === 'lost') {
    const gone = team.filter((s) => !s.connected).map((s) => s.label);
    return { kind: 'choices', title: 'Connection lost', text: gone.join(', ') + ' disconnected', main: { id: 0, label: 'Carry on without them' }, rows: [] };
  }
  if (screen === 'results') {
    const next = LEVELS[index + 1];
    return {
      kind: 'choices',
      title: 'Everybody made it!',
      main: next ? { id: 0, label: 'Next level', small: next.name } : { id: 0, label: 'All levels' },
      rows: [[{ id: 1, label: 'Retry' }], ...(next ? [[{ id: 2, label: 'Level select' }]] : [])],
    };
  }
  return null;
}
function offer() {
  for (const s of all) s.send({ t: 'menu', id: visit, menu: phoneMenu(s) });
}
function pick(by: PlayerSource, menu: number, id: number) {
  // The first tap wins. Anybody else's was for a screen that has gone.
  if (menu !== visit) return;
  if (screen === 'lobby') {
    audio.ui('pick');
    show('select');
  } else if (screen === 'select') {
    if (id === LEVEL_PICKS.go) choose(cursor, by);
    else if (id === LEVEL_PICKS.back || id === LEVEL_PICKS.on) move(id === LEVEL_PICKS.on ? 1 : -1, by);
    else if (reached(by).includes(id)) look(id);
  } else if (screen === 'pause' && id === QUIETER) {
    save.settings.volume = Math.max(0, Math.round(save.settings.volume * 10 - 1) / 10);
    audio.setVolume(save.settings.volume);
    audio.ui('pick');
    save.saveSettings();
    render();
    offer();
  } else if (screen === 'pause' && id === 5 && save.settings.volume >= 1) return;
  else choose(id);
}
/** Which level to open the level screen on. */
function landing() {
  if (watch) return index;
  // Coming from the lobby or a win, that is whatever is next. From a pause, it is where you were.
  const fresh = reached().find((i) => !save.level(LEVELS[i].id).cleared);
  if (screen === 'lobby') return fresh ?? index;
  return screen === 'results' && playable(index + 1) && LEVELS[index + 1] ? index + 1 : index;
}
function look(i: number) {
  if (i === cursor) return;
  cursor = i;
  audio.ui('move');
  render();
  offer();
}
/** One step along whatever menu is up. The level screen has ends; the short lists go round. */
function move(dir: number, by?: PlayerSource) {
  if (screen === 'select' && !watch) {
    look(step([...reached(by), LEVELS.length], cursor, dir));
  } else look((cursor + buttons.length + dir) % buttons.length);
}
function show(next: Screen) {
  if (next !== screen) visit++;
  cursor = next === 'select' ? landing() : 0;
  screen = next;
  ui.dataset.screen = next;
  tell();
  render();
}
const feed = new Recorder();
function respawn() {
  world.respawn();
  feed.add(['r']);
}
function refreshLobby() {
  if (watch) {
    location.href = '/';
    return;
  }
  const old = world,
    prior = team;
  team = [...all];
  world = new World(lobby, Math.max(1, team.length));
  team.forEach((s, i) => {
    const b = world.players[i].body;
    const prev = old.def === lobby ? old.players[prior.indexOf(s)] : undefined;
    if (prev?.present) {
      b.x = prev.body.x;
      b.y = prev.body.y;
      b.vx = prev.body.vx;
      b.vy = prev.body.vy;
    } else b.y -= 210;
  });
  feed.add(['l', world.n, world.players.map(({ body: b }) => [b.x, b.y, b.vx, b.vy])]);
  crew = undefined;
  dressUp();
  show('lobby');
}
function start(i: number) {
  if (!all.length) {
    refreshLobby();
    return;
  }
  index = i;
  team = [...all];
  drive = 0;
  const def = LEVELS[index];
  // A new seed each time, so codes and paths cannot be learned by heart.
  const seed = Number(options.get('seed')) || (Math.random() * 2 ** 31) | 0;
  world = new World(def, team.length, save.settings.mode, seed);
  feed.add(['s', def.id, team.length, save.settings.mode, seed]);
  audio.ui('start');
  if (!practice()) save.played(def.id);
  hire(seed);
  until = 0;
  show('play');
}
/** Bots for the seats nobody has taken. */
function hire(seed: number) {
  const def = world.def;
  crew =
    options.has('bots') && SOLVERS[def.id]
      ? people
        ? new HumanCrew(world, SOLVERS[def.id](team.length), seed)
        : new BotCrew(world, SOLVERS[def.id](team.length))
      : undefined;
  if (crew instanceof HumanCrew) crew.names.forEach((label, i) => dummy(team[i]) && Object.assign(team[i], { label }));
  // Whoever won something in the levels before this one is wearing it.
  if (people || watch) {
    costumes = new Map();
    LEVELS.slice(0, index).forEach((d, i) => {
      const s = team[lucky(i, team.length)];
      if (dummy(s) && PRIZES[d.id]) costumes.set(s.id, wear(costumes.get(s.id) ?? [], d.id));
    });
  }
  dressUp();
}
/** Somebody came or went halfway: the same level, from the last flag, built for however many we are now. */
function regroup() {
  if (!all.length) {
    refreshLobby();
    return;
  }
  const before = team;
  team = [...all];
  const was = team.map((s) => (before.includes(s) ? before.indexOf(s) : null));
  world = resume(world, was);
  feed.add(['g', was]);
  drive = 0;
  hire(world.seed);
  crew?.event({ type: 'respawn' });
  const fresh = team.filter((s) => !before.includes(s)).map((s, i) => chip(s, before.length + i));
  if (fresh.length) {
    banner = fresh.join(' and ') + (fresh.length > 1 ? ' join in!' : ' joins in!');
    until = world.time + 1.8;
    audio.ui('join');
  }
  show('play');
}
function change() {
  if (screen === 'lobby') refreshLobby();
  else {
    tell();
    render();
  }
}
function menu() {
  audio.ui('back');
  if (screen === 'play') show('pause');
  else if (screen === 'pause') show('play');
  else if (screen === 'select') refreshLobby();
}
const namer = new Namer(() => {
  dressUp();
  tell();
  render();
});
const events: SourceEvents = {
  join(s) {
    if (watch || all.includes(s)) return;
    namer.greet(s);
    audio.ui('join');
    if (screen === 'play' && (s.kind === 'keyboard' || s.kind === 'touch') && team.every(dummy)) {
      all[all.indexOf(team[0])] = s;
      team[0] = s;
      drive = 0;
      change();
      return;
    }
    all.push(s);
    change();
  },
  leave(s) {
    const i = all.indexOf(s);
    if (i < 0) return;
    audio.ui('leave');
    namer.forget(s);
    all.splice(i, 1);
    if (team.includes(s) && ['play', 'pause', 'lost'].includes(screen)) regroup();
    else change();
  },
  menu,
  emote(s, id) {
    const player = world.controls.indexOf(team.indexOf(s));
    if (!world.players[player]) return;
    world.players[player].react(world, id);
    feed.add(['e', player, id]);
  },
};
const keyboard = new Keyboard(events);
const pads = new Gamepads(events);
/** Hosting on a phone or tablet, which has no keys to press. */
const handheld = matchMedia('(pointer: coarse)').matches;
if (!watch) new Touch(events, document.querySelector('#touch')!, () => ['lobby', 'play', 'prize'].includes(screen));
if (handheld) {
  const wake = () => document.hidden || navigator.wakeLock?.request('screen').catch(() => {});
  document.addEventListener('visibilitychange', wake);
  void wake();
  if (/Android/i.test(navigator.userAgent))
    document.addEventListener('click', () => document.documentElement.requestFullscreen?.().catch(() => {}), { once: true });
}
const share = new Share();
const net = new Net({
  ...events,
  pick,
  history() {
    // Hours of messing about in the lobby are not worth doing again.
    if (screen === 'lobby' && feed.ticks > 60 * 120) refreshLobby();
    net.tell(feed.take());
    sent = JSON.stringify(scene());
    return [...feed.history(), ['v', scene()]];
  },
  picture: () => share.track(),
  online(up) {
    online = up;
    render();
  },
  room(c, u) {
    code = c;
    url = u;
    render();
    QRCode.toDataURL(url + '/' + code, { margin: 1, width: 340, color: { dark: '#1d1a2b' } }).then(
      (src) => {
        if (u === url && c === code) {
          qr = src;
          render();
        }
      },
    );
  },
});
if (!watch) net.start();
function choose(i: number, by?: PlayerSource) {
  audio.ui('pick');
  if (screen === 'select') {
    if (i === LEVELS.length) refreshLobby();
    else if (reached(by).includes(i)) start(i);
  } else if (screen === 'pause') {
    if (i === 0) show('play');
    if (i === 1) {
      respawn();
      show('play');
    }
    if (i === 2) start(index);
    if (i === 3) show('select');
    const settings = save.settings;
    if (i === 4) {
      settings.mode =
        settings.mode === 'together' ? 'gentle' : settings.mode === 'gentle' ? 'brutal' : 'together';
      // World reads this field on each death. Preserve the current checkpoint.
      Object.assign(world, { mode: settings.mode });
      feed.add(['m', settings.mode]);
    }
    if (i === 5) {
      settings.volume =
        settings.volume >= 1 ? 0 : Math.min(1, Math.round(settings.volume * 10 + 1) / 10);
      audio.setVolume(settings.volume);
    }
    if (i === 6) {
      settings.music = !settings.music;
      audio.music(settings.music);
    }
    if (i >= 4) {
      save.saveSettings();
      render();
      offer();
    }
  } else if (screen === 'lost') {
    const missing = team.filter((s) => !s.connected);
    for (const s of missing) {
      const j = all.indexOf(s);
      if (j >= 0) all.splice(j, 1);
      s.drop();
    }
    regroup();
  } else if (screen === 'results') {
    if (i === 0 && index + 1 < LEVELS.length) start(index + 1);
    else if (i === 1) start(index);
    else show('select');
  }
}
function list(items: string[], cls = '') {
  buttons = items;
  return (
    '<div class="choices ' +
    cls +
    '">' +
    items
      .map(
        (s, i) =>
          '<button data-i="' +
          i +
          '" class="' +
          (i === cursor ? 'selected' : '') +
          '">' +
          s +
          '</button>',
      )
      .join('') +
    '</div>'
  );
}
/** Every level there is, a row per act: for watching bots, where nothing is locked. */
function levels() {
  const back = 'Back';
  buttons = [...LEVELS.map((d) => d.name), back];
  let i = 0;
  const button = (cls: string, inside: string) =>
    '<button data-i="' + i + '" class="' + cls + (i++ === cursor ? ' selected' : '') + '">' + inside + '</button>';
  const rows = ACTS.map((act) => {
    return (
      '<h3>' + act.name + '</h3><div>' +
      act.levels
        .map((d) => {
          return button('', '<i style="background:' + d.theme.sky + '">' + (i + 1) + '</i><span>' + d.name + '</span>');
        })
        .join('') +
      '</div>'
    );
  }).join('');
  return '<div class="levels">' + rows + '</div><p class="about">' + (LEVELS[cursor]?.hint ?? 'Back to the start') + '</p>' + button('', back);
}
/** One big picture at a time. It is only built once, so that it can slide. */
function shelf() {
  const open = shown();
  // The skipper left while looking at something only they can pick.
  if (LEVELS[cursor] && !open.includes(cursor)) cursor = landing();
  const d = LEVELS[cursor],
    // On the way out, the last level stays where it was.
    at = d ? open.indexOf(cursor) : open.length - 1,
    now = LEVELS[open[at]];
  let box = ui.querySelector<HTMLElement>('.shelf');
  if (!box || Number(box.dataset.n) !== open.length) {
    ui.innerHTML =
      '<div class="shelf" data-n="' + open.length + '"><h1>Pick a level</h1>' +
      open
        .map((i) => {
          const l = LEVELS[i];
          return (
            '<button class="card' + (save.level(l.id).cleared ? ' cleared' : '') + '" data-i="' + i + '" style="--ground:' + l.theme.ground + '"><img alt="" draggable="false"><b>' +
            (i + 1) + '<span>' + l.name + '</span></b></button>'
          );
        })
        .join('') +
      '<p class="about"></p><button class="out" data-i="' + LEVELS.length + '">Back to lobby</button><p class="guide">← → Move　 •　 Jump to choose</p></div>';
    box = ui.querySelector<HTMLElement>('.shelf')!;
  }
  box.style.background = mix(now.theme.sky, '#ffffff', 0.25);
  box.querySelectorAll<HTMLElement>('.card').forEach((card, j) => {
    const off = j - at,
      far = Math.abs(off);
    card.classList.toggle('selected', !off && !!d);
    card.classList.toggle('near', !off);
    card.style.setProperty('--off', String(off));
    card.style.visibility = far > 2 ? 'hidden' : '';
    // The next few either side are fetched early, so they are there by the time they slide in.
    const img = card.querySelector('img')!;
    if (far < 5 && !img.src) img.src = pictures['./pictures/' + LEVELS[open[j]].id + '.webp'] ?? '';
  });
  const time = d && save.level(d.id).best[all.length];
  box.querySelector('.about')!.innerHTML = d ? d.hint + (time ? ' <b>Best ' + fmt(time) + '</b>' : '') : 'Go and mess about';
  box.querySelector('.out')!.classList.toggle('selected', !d);
}
function roster() {
  return all
    .map(
      (s, i) =>
        (namer.can(s) ? '<button class="person" title="Change name" data-who="' + s.id + '">' : '<span class="person">') +
        '<i style="background:' +
        color(i) +
        '"></i>' +
        escapeText(s.label) +
        '<small>' +
        (!s.connected
          ? 'Away'
          : s.link
            ? 'Phone · ' + s.link.via + ' ' + (s.link.ms ?? '–') + ' ms'
            : dummy(s)
              ? 'Practice'
              : s.kind === 'keyboard'
                ? 'Keyboard'
                : s.kind === 'touch'
                  ? 'This screen'
                : 'Pad') +
        '</small>' +
        (namer.can(s) ? ' ✎</button>' : '</span>'),
    )
    .join('');
}
/** Somebody's name in their own colour. */
const chip = (s: PlayerSource, i: number) => '<b style="background:' + color(i) + '">' + escapeText(s.label) + '</b>';
function render() {
  if (screen === 'select' && !watch) return shelf();
  const join = online ? code : 'Offline';
  let html = '';
  if (screen === 'lobby') {
    html =
      '<div class="lobby"><section><h1>Group Game</h1><p>Join on a phone or computer</p><div class="invite">' +
      (qr ? '<img src="' + qr + '">' : '') +
      '<div><strong>' +
      join +
      '</strong><b>' +
      escapeText(url.split('://').pop()!) +
      '</b></div></div></section><section><h2>Players · ' +
      all.length +
      '</h2><div id="roster">' +
      roster() +
      '</div><p>' +
      (handheld
        ? 'Playing on this one too? Touch the screen.'
        : 'Playing on this computer too? Press W or Space.<br>↑ and I are for a second and third person. Gamepads: any face button.') +
      '</p></section></div><footer>Meet at the door ' +
      (handheld ? '<button id="pick">or pick a level</button>' : '<span>or press Enter</span>') +
      '</footer>';
  } else if (screen === 'play') {
    const waiting = all.filter((s) => !team.includes(s)).length;
    html =
      '<div class="hud"><b id="clock">' +
      fmt(world.time) +
      '</b><b>' +
      deaths() +
      (deaths() === 1 ? ' death' : ' deaths') +
      '</b>' +
      (waiting ? '<b>' + waiting + ' joining at the next flag</b>' : '') +
      (watch ? '<button id="speed">Speed ' + speed + '×</button>' : '') +
      '<button id="pause">' +
      (watch ? 'Levels' : join + '　Ⅱ') +
      '</button></div><section id="hint"><h2>' +
      world.def.name +
      '</h2>' +
      world.def.hint +
      '</section><div id="banner"></div>';
  } else if (screen === 'prize') {
    html = '<canvas id="prize"></canvas>';
  } else {
    let title = '',
      content = '';
    if (screen === 'select') {
      title = 'Watch bots play';
      content = levels();
    } else if (screen === 'pause') {
      title = 'Paused';
      content = list([
        'Resume',
        'Back to checkpoint',
        'Restart level',
        'Level select',
        'Deaths · ' + save.settings.mode,
        'Volume · ' + Math.round(save.settings.volume * 100) + '%',
        'Music · ' + (save.settings.music ? 'On' : 'Off'),
      ]);
    } else if (screen === 'lost') {
      title = 'Connection lost';
      content =
        '<p>' +
        team
          .filter((s) => !s.connected)
          .map((s) => escapeText(s.label))
          .join(', ') +
        ' disconnected</p>' +
        list(['Carry on without them']);
    } else {
      title = 'Everybody made it!';
      content =
        '<p>' +
        world.def.name +
        '　' +
        fmt(world.time) +
        (best ? ' · New best!' : '') +
        '　' +
        deaths() +
        (deaths() === 1 ? ' death</p>' : ' deaths</p>') +
        (prize?.by != null ? '<p>' + chip(team[prize.by], prize.by) + ' won the ' + prize.item.name + '</p>' : '') +
        list([index + 1 < LEVELS.length ? 'Next level' : 'All levels', watch ? 'Watch again' : 'Retry', 'Level select'], 'row');
    }
    html =
      '<div class="overlay"><section><h1>' +
      title +
      '</h1>' +
      content +
      '<p class="guide">← → Move　 •　 Jump to choose</p></section></div>';
  }
  ui.innerHTML = html;
  hud();
}
function hud() {
  if (screen !== 'play') return;
  const clock = document.getElementById('clock')!;
  const time = fmt(world.time);
  if (clock.textContent !== time) clock.textContent = time;
  document.getElementById('hint')!.hidden = world.time > 2.5;
  const strip = document.getElementById('banner')!;
  strip.hidden = world.time >= until;
  if (!strip.hidden && strip.dataset.text !== banner) {
    strip.dataset.text = banner;
    strip.innerHTML = banner;
  }
}
ui.onclick = (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (b.dataset.who) namer.ask(all.find((s) => s.id === b.dataset.who)!);
  else if (b.id === 'speed') {
    speed = speed >= 3 ? 1 : Math.floor(speed) + 1;
    render();
  } else if (b.id === 'pick') show('select');
  else if (b.id === 'pause') {
    if (watch) show('select');
    else menu();
  }
  else if (b.classList.contains('card') && !b.classList.contains('selected')) look(Number(b.dataset.i));
  else choose(Number(b.dataset.i));
};
window.addEventListener('keydown', (e) => {
  if (e.repeat || (e.target as HTMLElement).closest?.('input')) return;
  if (e.code === 'Enter' && screen === 'lobby') {
    show('select');
  }
  if (e.code === 'KeyR' && screen === 'play') respawn();
  if (e.code === 'KeyF') copy = !copy;
  if (e.code === 'Tab') {
    e.preventDefault();
    drive = (drive + 1) % (team.filter(dummy).length + 1);
  }
  if (e.code === 'KeyN') {
    if (e.shiftKey) {
      const d = [...all].reverse().find(dummy);
      if (d) all.splice(all.indexOf(d), 1);
    } else addDummy();
    if (screen === 'play' || screen === 'pause') start(index);
    else change();
  }
});
function tick() {
  const reads = new Map(all.map((s) => [s, s.read()]));
  if (['play', 'pause'].includes(screen) && team.some((s) => !s.connected)) {
    previous = screen;
    show('lost');
    return;
  }
  if (screen === 'lost' && team.every((s) => s.connected)) {
    show(previous);
    return;
  }
  if (screen === 'prize') {
    const p = prize!,
      closed = !p.open;
    p.t += 1 / 60;
    if (closed && p.open) {
      audio.ui('start');
      tell();
    }
    if (p.open) {
      // In turn, so that nobody wins every tie.
      const order = team.map((_, i) => (i + Math.floor(p.t * 60)) % team.length);
      const quick = order.find((i) => reads.get(team[i])?.actionPressed);
      const bot = crew && p.t > 2.4 ? order.find((i) => dummy(team[i]) && (!(people || watch) || i === lucky(index, team.length))) : undefined;
      const seat = quick ?? bot;
      if (seat !== undefined) {
        p.claim(seat);
        const s = team[seat];
        if (dummy(s)) costumes.set(s.id, wear(outfitOf(s), p.level));
        else save.award(s.label, p.level, team.filter((o) => !dummy(o) && o !== s).map((o) => o.label));
        dressUp();
        s.send({ t: 'buzz', ms: [60, 60, 60, 60, 200] });
        audio.ui('prize');
        tell();
      }
    }
    if (p.over) show('results');
    return;
  }
  if (screen !== 'lobby' && screen !== 'play') {
    const mover = [...reads.keys()].find((s) => dirOf(reads.get(s)!)),
      dir = mover ? dirOf(reads.get(mover)!) : 0;
    // Held, it runs along the levels, and stops at the last one rather than on the way out.
    held = dir && dir === lastDir ? held + 1 : 0;
    const run = screen === 'select' && held > 24 && held % 6 === 0 && (watch || dir < 0 || cursor < reached(mover).at(-1)!);
    if (dir && (dir !== lastDir || run)) move(dir, mover);
    lastDir = dir;
    const chooser = [...reads.keys()].filter((s) => reads.get(s)!.jumpPressed).sort((a, b) => +skipper(b) - +skipper(a))[0];
    if (chooser) choose(cursor, chooser);
    return;
  }
  lastDir = 0;
  if (!team.length) return;
  // Bots play every seat nobody has taken, so a person can jump in beside them.
  const plan = crew?.inputs();
  // Bots wait at the edge of the screen for the slow ones. People do as they like.
  world.players.forEach((p) => { if (!dummy(team[world.controls[p.slot]])) p.polite = false; });
  const inputs = team.map((s, i) => (plan && dummy(s) ? plan[i] : (reads.get(s) ?? NO_INPUT)));
  const first = keyboard.sources[0],
    keys = reads.get(first);
  if (keys && (drive || copy || (!crew && !team.includes(first)))) {
    const target = team.filter(dummy)[Math.max(0, drive - 1)];
    team.forEach((s, i) => {
      if (dummy(s) && (copy || s === target)) inputs[i] = keys;
      if (s === first && target && !copy) inputs[i] = NO_INPUT;
    });
  }
  if ((people || watch) && crew?.stuck) respawn();
  view.before(world);
  feed.step(world, inputs);
  world.step(inputs);
  feed.check(world);
  const now = [...world.secrets].join() + world.players.map((p) => p.power).join();
  if (now !== told) {
    told = now;
    tell();
  }
  let again = false;
  for (const e of world.drainEvents()) {
    audio.event(e, 'x' in e ? Math.max(-1, Math.min(1, (2 * e.x) / world.level.bounds.right - 1)) : 0);
    view.event(e, world);
    if (e.type === 'buzz') team[world.controls[e.player]]?.send({ t: 'buzz', ms: e.ms });
    crew?.event(e);
    if (e.type === 'respawn') tell();
    if ((e.type === 'respawn' || e.type === 'checkpoint') && screen === 'play') again = all.some((s) => !team.includes(s));
    if (e.type === 'sound' && e.name === 'swap') tell();
    if (e.type === 'death') {
      team[world.controls[e.player]]?.send({ t: 'buzz', ms: 200 });
      if (world.lastDeath?.player === e.player) {
        const seat = world.controls[e.player],
          culprit = e.blame === null ? null : world.controls[e.blame];
        const blamed = culprit === null ? null : team[culprit].label;
        if (screen === 'play') {
          if (dummy(team[seat])) botTolls.set(team[seat].id, (botTolls.get(team[seat].id) ?? 0) + 1);
          else save.died(team[seat].label);
        }
        if (!practice() && screen === 'play') save.addDeath(blamed);
        banner =
          chip(team[seat], e.player) +
          ' ' +
          e.cause +
          '.' +
          (blamed === null
            ? ''
            : '<br>' + chip(team[culprit!], e.blame!) + (deaths() % 2 ? ' did this.' : ' has some explaining to do.'));
        until = world.time + 1.65;
        render();
        tell();
      }
    }
    if (e.type === 'win') {
      if (screen === 'play')
        best = !practice() && save.finish(world.def.id, team.length, world.time, deaths()).newBest;
      team.forEach((s) => s.send({ t: 'buzz', ms: [70, 70, 140] }));
      if (screen === 'lobby') show('select');
      else {
        prize = PRIZES[world.def.id] && new Prize(world.def.id, team.length);
        show(prize ? 'prize' : 'results');
      }
    }
  }
  // Not while the world is still telling us what happened in it.
  if (again) regroup();
}
/** What is on this screen besides the world, for computers that draw it themselves. What can be chosen is in their own menu. */
function scene(): Scene {
  const words = document.createElement('div'),
    said = screen === 'play' && world.time < until;
  return {
    screen,
    names: names(),
    outfits: view.outfits,
    tolls: view.tolls,
    aloud: team.map((s) => s.kind !== 'phone'),
    level: screen === 'select' ? (LEVELS[cursor]?.id ?? null) : undefined,
    banner: said ? banner.split('<br>').map((l) => ((words.innerHTML = l), words.textContent!)) : undefined,
    until: said ? until : undefined,
    prize: screen === 'prize' ? { level: prize!.level, n: team.length, by: prize!.by, at: prize!.since, t: prize!.t } : undefined,
  };
}
let sent = '';
function broadcast() {
  const ops = feed.take();
  if (!net.followed) return;
  const now = scene(),
    // The clock runs by itself over there.
    key = JSON.stringify(now.prize ? { ...now, prize: { ...now.prize, t: 0 } } : now);
  if (key !== sent) {
    sent = key;
    ops.push(['v', now]);
  }
  net.tell(ops);
}
let then = performance.now(),
  acc = 0;
function frame(now: number) {
  const dt = Math.max(0, (now - then) / 1000);
  then = now;
  if (!document.hidden) {
    pads.poll();
    acc = Math.min(5, acc + dt * 60 * speed);
    while (acc >= 1) {
      tick();
      acc--;
    }
    tally();
    view.draw(world, names(), acc, dt, (slot) =>
      team[world.controls[slot]]?.kind === 'phone' ? undefined : world.secrets.get(slot),
    );
    hud();
    const stage = screen === 'prize' && document.querySelector<HTMLCanvasElement>('#prize');
    if (stage) prize!.draw(stage, world, names(), view.outfits);
    broadcast();
    if (net.watched) share.draw(document.querySelector<HTMLCanvasElement>('#game')!, screen === 'prize' ? document.querySelector<HTMLCanvasElement>('#prize') : null, compose(scene(), world), world);
  }
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => {
  then = performance.now();
  acc = 0;
});
let listed = '';
setInterval(() => {
  const r = document.getElementById('roster'),
    now = roster();
  // Left alone while it says the same, or a click on it could land on something that has just been replaced.
  if (r && (now !== listed || !r.firstChild)) r.innerHTML = listed = now;
}, 1000);
const initial = LEVELS.findIndex((d) => d.id === options.get('level'));
const count = Math.min(12, Math.max(0, Number(options.get('n')) || (watch ? 7 : initial >= 0 ? 2 : 0)));
for (let i = 0; i < count; i++) addDummy();
if (initial >= 0) start(initial);
else if (watch) show('select');
else refreshLobby();
// ?skip=30 starts half a minute in, for looking at something far into a level.
for (let i = Math.min(600, Number(options.get('skip')) || 0) * 60; i > 0; i--) tick();
requestAnimationFrame(frame);
