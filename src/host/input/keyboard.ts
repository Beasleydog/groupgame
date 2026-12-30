import type { PlayerSource, SourceEvents } from '../source';
import { REACTIONS } from '../../game/core/reactions';
import { Buttons } from './buttons';

/** Pressing down goes through the reactions. WASD can also pick one with 1 to 6. */
const REACT: Record<string, string> = { WASD: 'KeyS', Arrows: 'ArrowDown', IJKL: 'KeyK' };
const JUMP = 4;
const layouts: [string, Record<string, number>][] = [
  ['WASD', { KeyA: 1, KeyD: 2, KeyW: JUMP, Space: JUMP, KeyE: 8 }],
  ['Arrows', { ArrowLeft: 1, ArrowRight: 2, ArrowUp: JUMP, ShiftRight: 8, Slash: 8 }],
  ['IJKL', { KeyJ: 1, KeyL: 2, KeyI: JUMP, KeyO: 8 }],
];
export class Keyboard {
  readonly sources: PlayerSource[] = [];
  constructor(events: SourceEvents, target: Window = window) {
    const held = new Set<string>();
    const next = new Map<string, number>();
    const states = new Map<string, Buttons>();
    const update = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const down = e.type === 'keydown';
      if (down && (e.target as HTMLElement | null)?.closest?.('input,textarea,select,[contenteditable]'))
        return;
      if (e.code === 'Escape' && down && this.sources[0]) {
        events.menu(this.sources[0]);
        return;
      }
      for (const [label, codes] of layouts) {
        const seat = this.sources.find((s) => s.id === label);
        if (seat && down && e.code === REACT[label]) {
          e.preventDefault();
          const id = next.get(label) ?? 0;
          next.set(label, (id + 1) % REACTIONS.length);
          events.emote(seat, id);
        }
        const pick = label === 'WASD' && /^Digit\d$/.test(e.code) ? Number(e.code[5]) - 1 : -1;
        if (seat && down && pick >= 0 && pick < REACTIONS.length) events.emote(seat, pick);
        if (!(e.code in codes)) continue;
        e.preventDefault();
        if (down) held.add(e.code);
        else held.delete(e.code);
        if (down && codes[e.code] === JUMP && !states.has(label)) {
          const state = new Buttons();
          states.set(label, state);
          const s: PlayerSource = {
            id: label,
            kind: 'keyboard',
            label,
            connected: true,
            send() {},
            read: () => state.read(),
            drop: () => {
              if (states.delete(label)) {
                this.sources.splice(this.sources.indexOf(s), 1);
                events.leave(s);
              }
            },
          };
          this.sources.push(s);
          events.join(s);
        }
        states
          .get(label)
          ?.set(Object.keys(codes).reduce((b, c) => (held.has(c) ? b | codes[c] : b), 0));
      }
    };
    target.addEventListener('keydown', update);
    target.addEventListener('keyup', update);
    target.addEventListener('blur', () => {
      held.clear();
      for (const b of states.values()) b.clear();
    });
  }
}
