import type { Input } from '../game/core/input.ts';
import type { HostMessage } from '../shared/protocol.ts';

/**
 * One person's controller, whatever it physically is: a phone, a gamepad, half a gamepad,
 * a corner of the keyboard. The rest of the host only ever sees this.
 */
export interface PlayerSource {
  /** Stable for as long as the same person holds the same thing, across dropouts. */
  readonly id: string;
  readonly kind: 'phone' | 'gamepad' | 'keyboard' | 'touch';
  /** What to call this device on screen: 'Sam', 'Joy-Con (left half)', 'WASD'. */
  readonly label: string;
  /** False while a phone is locked or a gamepad is asleep. The game pauses and waits. */
  readonly connected: boolean;
  /** Round trip in ms and how it is connected, for phones. */
  readonly link?: { ms: number | null; via: 'direct' | 'relay' };
  /**
   * Called exactly once per simulation tick (60/s). jumpPressed/actionPressed are true on one
   * call per physical press, even if the press began and ended between two calls. Several presses
   * between two calls come out on consecutive calls, not merged into one.
   */
  read(): Input;
  /** Say something to the device. Phones get the message; gamepads turn 'buzz' into rumble. */
  send(m: HostMessage): void;
  /** Forget this player for good. */
  drop(): void;
}

/** What a group of devices tells the host about. */
export interface SourceEvents {
  /** Someone wants to play. The same source is never announced twice. */
  join(s: PlayerSource): void;
  /** Left on purpose, or was dropped. A lost connection is only `connected = false`. */
  leave(s: PlayerSource): void;
  /** Pause menu button. */
  menu(s: PlayerSource): void;
  emote(s: PlayerSource, id: number): void;
}
