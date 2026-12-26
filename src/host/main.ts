import '@fontsource/darumadrop-one/latin-400.css';
import '@fontsource/m-plus-rounded-1c/latin-800.css';
import './style.css';
import QRCode from 'qrcode';
import { World } from '../game/core/world';
import { NO_INPUT, dirOf } from '../game/core/input';
import { ACTS, LEVELS, lobby } from '../game/levels';
import { abilities } from '../game/abilities';
import { BotCrew } from '../game/bots/bot';
import { SOLVERS } from '../game/bots/solvers';
import { Net } from './net';
import { Keyboard } from './input/keyboard';
import { Gamepads } from './input/gamepads';
import { Audio } from './audio';
import { Save } from './save';
import { Renderer, color } from './renderer';
import type { PlayerSource, SourceEvents } from './source';

const ui = document.querySelector<HTMLElement>('#ui')!;
const view = new Renderer(document.querySelector('canvas')!);
const options = new URLSearchParams(location.search);
const speed = Math.min(20, Math.max(0.1, Number(options.get('speed')) || 1));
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
type Screen = 'lobby' | 'select' | 'play' | 'pause' | 'lost' | 'results';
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
  buttons: string[] = [],
  lastDir = 0;
let banner = '',
  until = 0;
const save = new Save(),
  audio = new Audio();
audio.setVolume(save.settings.volume);
audio.music(save.settings.music);
for (const event of ['keydown', 'pointerdown'])
  window.addEventListener(event, () => audio.unlock(), { once: true, capture: true });
let best = false,
  told = '';
const practice = () => options.has('bots') || team.some(dummy);
function playable(i: number) {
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
const names = () => team.map((s) => s.label);
const deaths = () => world.stats.reduce((n, s) => n + s.deaths, 0);
function tell() {
  all.forEach((s, i) => {
    const slot = team.indexOf(s),
      waiting = slot < 0 && screen !== 'select';
    const active = screen === 'lobby' || screen === 'play';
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
        : screen === 'results'
          ? 'done'
          : !active
            ? 'menu'
            : screen === 'lobby'
              ? 'lobby'
              : world.phase === 'dying'
                ? 'dead'
                : 'play',
      action: active && !waiting ? abilities[world.def.ability].label : null,
      note: waiting
        ? 'Joining next level'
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
}
function show(next: Screen) {
  screen = next;
  cursor = next === 'select' ? index : 0;
  ui.dataset.screen = next;
  tell();
  render();
}
function refreshLobby() {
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
  crew = undefined;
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
  world = new World(def, team.length, save.settings.mode, (Math.random() * 2 ** 31) | 0);
  audio.ui('start');
  if (!practice()) save.played(def.id);
  crew =
    options.has('bots') && SOLVERS[def.id]
      ? new BotCrew(world, SOLVERS[def.id](team.length))
      : undefined;
  until = 0;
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
const events: SourceEvents = {
  join(s) {
    if (all.includes(s)) return;
    audio.ui('join');
    if (screen === 'play' && s.kind === 'keyboard' && team.every(dummy)) {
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
    all.splice(i, 1);
    if (team.includes(s) && ['play', 'pause', 'lost'].includes(screen)) start(index);
    else change();
  },
  menu,
  emote(s, id) {
    const player = world.controls.indexOf(team.indexOf(s));
    world.players[player]?.react(world, id);
  },
};
const keyboard = new Keyboard(events);
const pads = new Gamepads(events);
const net = new Net({
  ...events,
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
net.start();
function choose(i: number) {
  audio.ui('pick');
  if (screen === 'select') {
    if (i === LEVELS.length) refreshLobby();
    else if (playable(i)) start(i);
  } else if (screen === 'pause') {
    if (i === 0) show('play');
    if (i === 1) {
      world.respawn();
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
    }
  } else if (screen === 'lost') {
    const missing = team.filter((s) => !s.connected);
    for (const s of missing) {
      const j = all.indexOf(s);
      if (j >= 0) all.splice(j, 1);
      s.drop();
    }
    start(index);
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
/** One row per act. */
function levels() {
  buttons = [...LEVELS.map((d) => d.name), 'Back to lobby'];
  let i = 0;
  const button = (cls: string, inside: string) =>
    '<button data-i="' + i + '" class="' + cls + (i++ === cursor ? ' selected' : '') + '">' + inside + '</button>';
  const rows = ACTS.map((act) => {
    const done = act.levels.filter((d) => save.level(d.id).cleared).length;
    return (
      '<h3>' + act.name + '<small>' + done + '/' + act.levels.length + '</small></h3><div>' +
      act.levels
        .map((d) => {
          const record = save.level(d.id),
            open = playable(i);
          return button(
            open ? (record.cleared ? 'cleared' : '') : 'locked',
            '<i style="background:' + d.theme.sky + '">' + (record.cleared ? '✓' : i + 1) + '</i><span>' + (open ? d.name : '???') + '</span>',
          );
        })
        .join('') +
      '</div>'
    );
  }).join('');
  const d = LEVELS[cursor],
    time = d && save.level(d.id).best[all.length];
  return (
    '<div class="levels">' + rows + '</div><p class="about">' +
    (!d ? 'Go and mess about' : playable(cursor) ? d.hint + (time ? ' <b>Best ' + fmt(time) + '</b>' : '') : 'Clear the ones before it first') +
    '</p>' + button('', 'Back to lobby')
  );
}
function roster() {
  return all
    .map(
      (s, i) =>
        '<span class="person"><i style="background:' +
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
                : 'Pad') +
        '</small></span>',
    )
    .join('');
}
function awards() {
  const titles = {
    kills: 'Most likely to be blamed',
    coins: 'Coin goblin',
    jumps: 'Never stopped jumping',
    shoves: 'Personal space invader',
    throws: 'Air traffic control',
    deaths: 'Frequent flyer',
  };
  return (
    '<div class="awards">' +
    world.stats
      .map((s, i) => {
        const stat = (Object.keys(titles) as (keyof typeof titles)[])
          .filter((k) => s[k] > 0)
          .sort((a, b) => {
            const score = (k: keyof typeof titles) =>
              s[k] / Math.max(1, ...world.stats.map((v) => v[k]));
            return score(b) - score(a);
          })[0];
        return (
          '<div><b style="background:' +
          color(i) +
          '">' +
          escapeText(team[i].label) +
          '</b> ' +
          (stat ? titles[stat] + ' · ' + s[stat] : 'Cool under pressure') +
          '</div>'
        );
      })
      .join('') +
    '</div>'
  );
}
function render() {
  const join = online ? code : 'Offline';
  let html = '';
  if (screen === 'lobby') {
    html =
      '<div class="lobby"><section><h1>Group Game</h1><p>Join on your phone</p><div class="invite">' +
      (qr ? '<img src="' + qr + '">' : '') +
      '<div><strong>' +
      join +
      '</strong><b>' +
      escapeText(url.split('://').pop()!) +
      '</b></div></div></section><section><h2>Players · ' +
      all.length +
      '</h2><div id="roster">' +
      roster() +
      '</div><p>Press a face button or W, ↑, I to join. Press down to react.</p></section></div><footer>Meet at the door <span>or press Enter</span></footer>';
  } else if (screen === 'play') {
    const waiting = all.filter((s) => !team.includes(s)).length;
    html =
      '<div class="hud"><b id="clock">' +
      fmt(world.time) +
      '</b><b>' +
      deaths() +
      (deaths() === 1 ? ' death' : ' deaths') +
      '</b>' +
      (waiting ? '<b>' + waiting + ' joining next level</b>' : '') +
      '<button id="pause">' +
      join +
      '　Ⅱ</button></div><section id="hint"><h2>' +
      world.def.name +
      '</h2>' +
      world.def.hint +
      '</section><div id="banner"></div>';
  } else {
    let title = '',
      content = '';
    if (screen === 'select') {
      title = 'Pick a level';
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
        awards() +
        list([index + 1 < LEVELS.length ? 'Next level' : 'All levels', 'Retry', 'Level select'], 'row');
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
  if (!strip.hidden && strip.textContent !== banner) strip.textContent = banner;
}
ui.onclick = (e) => {
  const b = (e.target as HTMLElement).closest('button');
  if (!b) return;
  if (b.id === 'pause') menu();
  else choose(Number(b.dataset.i));
};
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  if (e.code === 'Enter' && screen === 'lobby') {
    show('select');
  }
  if (e.code === 'KeyR' && screen === 'play') world.respawn();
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
  if (screen !== 'lobby' && screen !== 'play') {
    const dir = [...reads.values()].map(dirOf).find(Boolean) ?? 0;
    if (dir && dir !== lastDir) {
      audio.ui('move');
      cursor = (cursor + buttons.length + dir) % buttons.length;
      render();
    }
    lastDir = dir;
    if ([...reads.values()].some((i) => i.jumpPressed)) choose(cursor);
    return;
  }
  lastDir = 0;
  if (!team.length) return;
  // Bots play every seat nobody has taken, so a person can jump in beside them.
  const plan = crew?.inputs();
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
  view.before(world);
  world.step(inputs);
  const now = [...world.secrets].join();
  if (now !== told) {
    told = now;
    tell();
  }
  for (const e of world.drainEvents()) {
    audio.event(e, 'x' in e ? Math.max(-1, Math.min(1, (2 * e.x) / world.level.bounds.right - 1)) : 0);
    view.event(e, world);
    if (e.type === 'buzz') team[world.controls[e.player]]?.send({ t: 'buzz', ms: e.ms });
    if (e.type === 'respawn') {
      crew?.respawned();
      tell();
    }
    if (e.type === 'sound' && e.name === 'swap') tell();
    if (e.type === 'death') {
      team[world.controls[e.player]]?.send({ t: 'buzz', ms: 200 });
      if (world.lastDeath?.player === e.player) {
        const victim = team[world.controls[e.player]].label;
        const blamed = e.blame === null ? null : team[world.controls[e.blame]].label;
        if (!practice() && screen === 'play') save.addDeath(blamed);
        banner =
          victim +
          ' ' +
          e.cause +
          '.' +
          (blamed === null
            ? ''
            : ' ' + blamed + (deaths() % 2 ? ' did this.' : ' has some explaining to do.'));
        until = world.time + 1.65;
        render();
        tell();
      }
    }
    if (e.type === 'win') {
      if (screen === 'play')
        best = !practice() && save.finish(world.def.id, team.length, world.time, deaths()).newBest;
      team.forEach((s) => s.send({ t: 'buzz', ms: [70, 70, 140] }));
      show(screen === 'lobby' ? 'select' : 'results');
    }
  }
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
    view.draw(world, names(), acc, dt, (slot) =>
      team[world.controls[slot]]?.kind === 'phone' ? undefined : world.secrets.get(slot),
    );
    hud();
  }
  requestAnimationFrame(frame);
}
document.addEventListener('visibilitychange', () => {
  then = performance.now();
  acc = 0;
});
setInterval(() => {
  const r = document.getElementById('roster');
  if (r) r.innerHTML = roster();
}, 1000);
const initial = LEVELS.findIndex((d) => d.id === options.get('level'));
const count = Math.min(12, Math.max(0, Number(options.get('n')) || (initial >= 0 ? 2 : 0)));
for (let i = 0; i < count; i++) addDummy();
if (initial >= 0) start(initial);
else refreshLobby();
// ?skip=30 starts half a minute in, for looking at something far into a level.
for (let i = Math.min(600, Number(options.get('skip')) || 0) * 60; i > 0; i--) tick();
requestAnimationFrame(frame);
