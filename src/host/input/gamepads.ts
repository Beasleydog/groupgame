import type { PlayerSource, SourceEvents } from '../source';
import { Buttons } from './buttons';
import type { HostMessage } from '../../shared/protocol';
import { REACTIONS } from '../../game/core/reactions';

export function decode(p: Gamepad) {
  const left = /057e.*2006|joy.con.*\(l\)/i.test(p.id);
  const right = /057e.*2007|joy.con.*\(r\)/i.test(p.id);
  const joy = left || right;
  const label = joy
    ? 'Joy-Con (' + (left ? 'left' : 'right') + ')'
    : /pro controller|057e.*2009/i.test(p.id)
      ? 'Pro Controller'
      : /xbox|xinput|045e/i.test(p.id)
        ? 'Xbox pad'
        : /dualsense|dualshock|054c/i.test(p.id)
          ? 'PlayStation pad'
          : 'Gamepad';
  const b = (i: number) => !!p.buttons[i]?.pressed;
  const raw = p.mapping !== 'standard';
  const hat = raw ? p.axes[9] : undefined;
  const direction = hat != null && Math.abs(hat) <= 1 ? Math.round((hat + 1) * 3.5) : -1;
  const move = (x: number) => (x < -0.35 ? 1 : x > 0.35 ? 2 : 0);
  // Chrome standard Joy-Cons are already horizontal. Raw HID uses a hat for the stick.
  const hid = raw && joy;
  const face = hid ? (left ? [0, 2, 1, 3] : [3, 1, 2, 0]).map(b) : [0, 1, 2, 3].map(b);
  const L = b(4),
    R = b(5);
  const dpad =
    (b(14) || [5, 6, 7].includes(direction) ? 1 : 0) | (b(15) || [1, 2, 3].includes(direction) ? 2 : 0);
  const axis = hid && direction === -1 && p.axes.length === 2 ? (left ? 1 : -1) * p.axes[1] : p.axes[0];
  const dir = move(axis) | dpad;
  const pair = (jump: boolean, action: boolean) => (jump ? 4 : 0) | (action ? 8 : 0);
  return {
    label,
    face,
    menu: b(9) || (left && b(8)),
    both: L && R,
    shoulder: L || R,
    /** Goes through the reactions. Down for a whole pad or a left half, B or the stick for a right half. */
    react: [b(13) || direction === 4, b(1) || b(11)],
    single: dir | (L || R ? 0 : pair(face[0] || face[1], face[2] || face[3])),
    halves: [dir | pair(b(12) || direction === 0 || L, b(6)), move(p.axes[2]) | pair(R || b(0), b(7))],
  };
}
class Pad extends Buttons implements PlayerSource {
  readonly kind = 'gamepad';
  connected = true;
  reaction = 0;
  constructor(
    readonly id: string,
    public label: string,
    public device: Gamepad,
    readonly drop: () => void,
  ) {
    super();
  }
  send(m: HostMessage) {
    if (m.t !== 'buzz') return;
    try {
      this.device.vibrationActuator
        ?.playEffect('dual-rumble', {
          duration: typeof m.ms === 'number' ? m.ms : m.ms[0],
          strongMagnitude: 0.55,
          weakMagnitude: 0.7,
        })
        ?.catch(() => {});
    } catch {}
  }
}
interface Device {
  parts: Pad[];
  previous?: ReturnType<typeof decode>;
  chord: boolean;
}
export class Gamepads {
  private devices = new Map<string, Device>();
  get sources(): readonly PlayerSource[] {
    return [...this.devices.values()].flatMap((d) => d.parts);
  }
  constructor(private events: SourceEvents) {}
  poll() {
    const seen = new Set<string>();
    for (const p of navigator.getGamepads?.() ?? []) {
      if (!p || p.connected === false) continue;
      const id = p.index + ':' + p.id;
      seen.add(id);
      const d: Device = this.devices.get(id) ?? { parts: [], chord: false };
      this.devices.set(id, d);
      const now = decode(p),
        old = d.previous;
      const pressed = now.face.findIndex((v, i) => v && !old?.face[i]);
      const add = (label: string) => {
        const pad = new Pad(id + ':' + d.parts.length, label, p, () => {
          const i = d.parts.indexOf(pad);
          if (i >= 0) {
            d.parts.splice(i, 1);
            this.events.leave(pad);
          }
        });
        d.parts.push(pad);
        this.events.join(pad);
      };
      if (!d.parts.length && (pressed !== -1 || now.both)) add(now.label);
      if (now.both && !old?.both) {
        d.chord = true;
        if (d.parts.length === 2) {
          d.parts[0].label = now.label;
          d.parts[1].drop();
        } else {
          d.parts[0].label = now.label + ' (left half)';
          add(now.label + ' (right half)');
        }
      }
      if (!now.shoulder) d.chord = false;
      const first = d.parts[0];
      if (first && now.menu && !old?.menu) this.events.menu(first);
      if (first && now.shoulder && pressed >= 0 && !d.chord && d.parts.length === 1)
        this.events.emote(first, pressed);
      d.parts.forEach((s, i) => {
        if (now.react[i] && !old?.react[i]) {
          this.events.emote(s, s.reaction);
          s.reaction = (s.reaction + 1) % REACTIONS.length;
        }
        s.connected = true;
        s.device = p;
        s.set(d.chord ? 0 : d.parts.length === 1 ? now.single : now.halves[i]);
      });
      d.previous = now;
    }
    for (const [id, d] of this.devices)
      if (!seen.has(id)) {
        for (const s of d.parts) {
          s.connected = false;
          s.clear();
        }
        d.previous = undefined;
      }
  }
}
