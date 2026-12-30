import { MAX_NAME } from '../shared/protocol';
import type { PlayerSource } from './source';

/** People playing on the host's own keyboard or glass have no phone to type their name on, so they do it here. */
const own = (s: PlayerSource) => s.kind === 'touch' || (s.kind === 'keyboard' && !s.id.startsWith('dummy:'));
/** The first person here is most likely whoever also joins from this device, so that is one name. */
const key = (s: PlayerSource) => (s.id === 'WASD' || s.kind === 'touch' ? 'name' : 'name:' + s.id);
const saved = (s: PlayerSource) => localStorage.getItem(key(s))?.trim().slice(0, MAX_NAME);
const call = (s: PlayerSource, label: string) => Object.assign(s, { label });

export class Namer {
  private who?: PlayerSource;
  private box = document.createElement('form');
  private input = document.createElement('input');
  constructor(private changed: () => void) {
    this.box.id = 'namer';
    this.box.hidden = true;
    const label = document.createElement('label'),
      ok = document.createElement('button');
    label.textContent = 'Your name';
    label.htmlFor = this.input.id = 'who';
    ok.textContent = 'OK';
    Object.assign(this.input, { maxLength: MAX_NAME, autocomplete: 'off', enterKeyHint: 'done', placeholder: 'So they know who to blame' });
    this.box.append(label, this.input, ok);
    document.body.append(this.box);
    this.box.onsubmit = (e) => {
      e.preventDefault();
      this.done();
    };
    this.input.onkeydown = (e) => {
      if (e.code === 'Escape') this.close();
    };
    // Playing on is as good as OK.
    window.addEventListener('pointerdown', (e) => this.who && !this.box.contains(e.target as Node) && this.done(), { capture: true });
  }
  can(s: PlayerSource) {
    return own(s);
  }
  /** Somebody new: what they were called last time, or ask. */
  greet(s: PlayerSource) {
    if (!own(s)) return;
    const name = saved(s);
    if (name) call(s, name);
    else this.ask(s);
  }
  ask(s: PlayerSource) {
    if (this.who) this.done();
    this.who = s;
    this.input.value = saved(s) ?? '';
    this.box.hidden = false;
    this.input.focus();
    this.input.select();
  }
  /** They left before saying. */
  forget(s: PlayerSource) {
    if (this.who === s) this.close();
  }
  private close() {
    this.who = undefined;
    this.input.blur();
    this.box.hidden = true;
  }
  private done() {
    const s = this.who,
      name = this.input.value.trim();
    this.close();
    if (!s || !name) return;
    localStorage.setItem(key(s), name);
    call(s, name);
    this.changed();
  }
}
