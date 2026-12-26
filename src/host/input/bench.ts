import { Gamepads, decode } from './gamepads';
import { Audio, effects, uiSounds } from '../audio';
import { REACTIONS } from '../../game/core/reactions';
import type { SoundName, GameEvent } from '../../game/core/events';
const audio = new Audio();
function add(label: string, run: () => void) {
  const button = document.createElement('button');
  button.textContent = label;
  button.onclick = () => {
    audio.unlock();
    run();
  };
  document.getElementById('sounds')!.append(button);
}
for (const name of Object.keys(effects) as SoundName[])
  add(name, () => audio.event({ type: 'sound', name, x: 0, y: 0 }));
for (const name of Object.keys(uiSounds) as (keyof typeof uiSounds)[]) add(name, () => audio.ui(name));
for (const type of ['step', 'land', 'death', 'respawn', 'win', 'exit', 'checkpoint'])
  add(type, () =>
    audio.event({ type, x: 0, y: 0, player: 0, id: 0, cause: 'fell', blame: null } as GameEvent),
  );
for (let player = 0; player < 7; player++)
  add('jump ' + (player + 1), () => audio.event({ type: 'jump', player, x: 0, y: 0 }));
REACTIONS.forEach((r, id) => add(r.label, () => audio.event({ type: 'emote', player: 0, id, x: 0, y: 0 })));
let music = false;
add('Toggle music', () => audio.music((music = !music)));
let last = '';
const pads = new Gamepads({
  join() {},
  leave() {},
  menu() {
    last = 'Menu';
  },
  emote(_, id) {
    last = 'Emote ' + id;
  },
});
function draw() {
  pads.poll();
  document.querySelector('pre')!.textContent =
    Array.from(navigator.getGamepads())
      .filter((p) => !!p)
      .map(
        (p) =>
          p.id +
          '  ' +
          p.mapping +
          '\nButtons ' +
          p.buttons.map((b, i) => i + '=' + b.value.toFixed(2)).join(' ') +
          '\nAxes ' +
          p.axes.map((a, i) => i + '=' + a.toFixed(2)).join(' ') +
          '\nDecoded ' +
          JSON.stringify(decode(p)),
      )
      .join('\n\n') +
    '\n' +
    pads.sources.map((s) => s.label + ' ' + JSON.stringify(s.read())).join('\n') +
    '\n' +
    last;
  requestAnimationFrame(draw);
}
draw();
